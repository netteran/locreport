const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript')
const {NextRequest}=require('next/server')
const { load } = require('./fixtures/typescript.cjs')
function fixture() {
 let admin=true, readError=null, links=[];const writes=[]
 const current={source_url:'https://publisher.test/original',article_id:null,published_at:'2026-11-17T10:00:00Z',status:'published'}
 const service={from(table){let patch=null;const q={select(){return q},eq(){return patch?Promise.resolve({error:null}):q},single:async()=>({data:{...current},error:readError}),limit:async()=>({data:links,error:null}),update(v){patch=v;writes.push(v);return q},upsert:async()=>({error:null}),delete(){return q}};return q}}
 const api=load('app/api/facts/[id]/route.ts',{'@/lib/adminAuth':{requireAdmin:async()=>admin?{}:null,requireResearchSchema:async()=>null},'@/lib/supabase/server':{createServiceClient:()=>service},'@/lib/revalidate':{revalidateFactSurfaces(){}}})
 return {current,writes,admin:v=>admin=v,error:v=>readError=v,links:v=>links=v,patch:body=>api.PATCH(new NextRequest('http://localhost/api/facts/fact',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),{params:Promise.resolve({id:'fact'})})}
}
test('fact editor authenticates and validates original source links without altering unrelated fields',async()=>{
 const f=fixture();f.admin(false);assert.equal((await f.patch({source_url:'https://new.test'})).status,401);f.admin(true)
 for(const source_url of ['javascript:alert(1)','file:///secret','https://user:password@example.test',42])assert.equal((await f.patch({source_url})).status,400)
 assert.equal((await f.patch({content:''})).status,400)
 assert.equal(f.writes.length,0)
 assert.equal((await f.patch({source_url:'https://new.test/path',content:' Updated content '})).status,200)
 assert.deepEqual(f.writes[0],{source_url:'https://new.test/path',content:'Updated content'})
})
test('fact editor saves the source text shown beside the source link',async()=>{
 const f=fixture()
 for(const source_name of [42,{},'x'.repeat(201)])assert.equal((await f.patch({source_name})).status,400)
 assert.equal(f.writes.length,0)
 assert.equal((await f.patch({source_url:'https://slator.test/story',source_name:'  Slator   News '})).status,200)
 assert.deepEqual(f.writes[0],{source_url:'https://slator.test/story',source_name:'Slator News'})
 assert.equal((await f.patch({source_name:'   '})).status,200)
 assert.deepEqual(f.writes[1],{source_name:null},'blank text clears it so the site falls back to "Original reporting"')
})
test('publishing uses the effective new source and never leaves a published fact without a usable destination',async()=>{
 const f=fixture();assert.equal((await f.patch({source_url:null})).status,400)
 f.current.source_url=null;f.current.status='pending'
 assert.equal((await f.patch({source_url:'https://publisher.test/new',status:'published'})).status,200)
 assert.equal(f.writes[0].status,'published');assert.equal(f.writes[0].published_at,f.current.published_at)
 f.current.status='published';f.links([{article_id:'article'}]);assert.equal((await f.patch({source_url:null})).status,200)
 f.error({code:'42501',message:'permission denied'});assert.equal((await f.patch({content:'A change'})).status,500)
})
test('the fact text links only to LocReport coverage; the original source is credited separately',()=>{
 const {factMainLink,additionalAnalyses,sourceLinkRel}=load('lib/publicFacts.ts',{'@/lib/researchSchema':{}})
 const main={id:'m',slug:'2026/11/17/analysis'},extra={id:'e',slug:'other'}
 const fact={source_url:'https://publisher.test/original',analyses:[main,extra]}
 assert.equal(factMainLink(fact),'/analysis/analysis/');assert.equal(fact.source_url,'https://publisher.test/original')
 assert.equal(factMainLink({...fact,analyses:[]}),null,'no article means plain text, never an external main link')
 assert.deepEqual(additionalAnalyses(fact),[extra],'the article the fact text links to is not repeated')
 assert.deepEqual(additionalAnalyses({analyses:[main]}),[])
 assert.equal(sourceLinkRel('https://publisher.test/original'),'noopener')
 assert.equal(sourceLinkRel('https://news.google.com/rss/articles/abc'),'noopener nofollow')
 assert.equal(sourceLinkRel('not a url'),'noopener')
})
test('rejecting all pending facts is admin only and touches nothing but pending facts up to the cutoff',async()=>{
 let admin=false,failure=null;const calls=[]
 const q={from(t){calls.push(['from',t]);return q},update(v,o){calls.push(['update',v,o]);return q},eq(...a){calls.push(['eq',...a]);return q},lte:async(...a)=>{calls.push(['lte',...a]);return {error:failure,count:failure?null:7}}}
 const api=load('app/api/facts/route.ts',{'@/lib/adminAuth':{requireAdmin:async()=>admin?{}:null,unauthorized:()=>new Response('{}',{status:401}),requireResearchSchema:async()=>null},'@/lib/supabase/server':{createServiceClient:()=>q},'@/lib/revalidate':{},'@/lib/articleLookup':{},'@/lib/adminFacts':{},'@/lib/contentTaxonomy':{}})
 const patch=body=>api.PATCH(new NextRequest('http://localhost/api/facts',{method:'PATCH',body:JSON.stringify(body)}))
 const through='2026-12-29T15:00:00.123456+00:00',valid={action:'reject_pending',through}
 assert.equal((await patch(valid)).status,401);admin=true
 for(const body of [null,{},{action:'delete_all',through},{action:'reject_pending'},{action:'reject_pending',through:'now'}])assert.equal((await patch(body)).status,400)
 assert.equal(calls.length,0)
 const done=await patch(valid);assert.equal(done.status,200);assert.deepEqual(await done.json(),{rejected:7})
 assert.deepEqual(calls,[['from','facts'],['update',{status:'rejected'},{count:'exact'}],['eq','status','pending'],['lte','created_at',through]])
 failure={message:'down'};assert.equal((await patch(valid)).status,500)
})
