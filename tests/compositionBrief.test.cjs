const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs'), ts = require('typescript')
const { NextRequest } = require('next/server')
function load(file, dependencies = {}) {
  const module = { exports: {} }
  new Function('exports', 'require', 'module', ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }
  }).outputText)(module.exports, id => dependencies[id] || require(id), module)
  return module.exports
}
const brief = load('lib/compositionBrief.ts'), schema = load('lib/researchSchema.ts')
test('an analysis needs the editor\'s claim, observation, counterargument and some evidence', () => {
  const full = { claim: 'The 80% saving is a sales number.', personal_experience: 'A client budget grew.', counterargument: 'Low-risk content is never reviewed.', own_evidence: '' }
  assert.deepEqual(brief.briefGaps(full, 1), [])
  assert.deepEqual(brief.briefGaps(full, 0), ['at least one source or your own evidence'])
  assert.deepEqual(brief.briefGaps({ ...full, own_evidence: 'My notes' }, 0), [])
  assert.equal(brief.briefGaps({ claim: '  ' }, 0).length, 4)
})
test('links are found in pasted evidence without the punctuation around them', () => {
  assert.deepEqual(brief.evidenceLinks('See https://a.example/one. Also (https://b.example/two), https://c.example/wiki_(x) and https://a.example/one'),
    ['https://a.example/one', 'https://b.example/two', 'https://c.example/wiki_(x)'])
  assert.deepEqual(brief.evidenceLinks('No links, only "a quote".'), [])
  assert.equal(brief.evidenceLinks(Array.from({ length: 9 }, (_, i) => `https://x.example/${i}`).join(' ')).length, 5)
})
test('an article can start from a claim with no source, and a missing migration is explained', async () => {
  const run = async (error) => {
    const calls = [], updates = []
    const service = { rpc: async (name, params) => { calls.push([name, params]); return { data: 'c', error: name === 'reserve_composition' ? error : null } },
      from() { const q = { update(v) { updates.push(v); return q }, eq: async () => ({ data: null, error: null }) }; return q } }
    const route = load('app/api/compositions/route.ts', { '@/lib/compositionBrief': brief, '@/lib/researchSchema': schema,
      '@/lib/adminAuth': { requireAdmin: async () => ({ id: 'editor' }), requireResearchSchema: async () => null },
      '@/lib/supabase/server': { createServiceClient: () => service }, '@/lib/research': { checked: r => { if (r.error) throw new Error(r.error.message); return r.data } } })
    const post = body => route.POST(new NextRequest('http://localhost/api/compositions', { method: 'POST', body: JSON.stringify(body) }))
    return { response: await post({ candidate_ids: [], claim: 'My claim.' }), calls, updates, post }
  }
  const ok = await run(null)
  assert.equal(ok.response.status, 201)
  assert.deepEqual(ok.calls[0][1].p_candidates, [])
  assert.equal(ok.updates[0].claim, 'My claim.')
  assert.equal((await ok.post({ candidate_ids: [], claim: 'x'.repeat(601) })).status, 400)
  const old = await run({ message: 'Select 1–8 source candidates' })
  assert.equal(old.response.status, 503)
  assert.match((await old.response.json()).error, /20261230_claim_first_compositions.sql/)
})
test('composition creation and editing retain long directions and reject invalid input before source reservation', async () => {
  const writes = [], reservations = []; let authorized = true
  const service = { rpc: async (name, params) => { reservations.push([name, params]); return { data: 'composition', error: null } }, from() {
    const query = { update(value) { writes.push(value); return query }, eq() { return query }, in() { return query }, select() { return query },
      maybeSingle: async () => ({ data: { id: 'composition', ...writes.at(-1) }, error: null }),
      then(resolve, reject) { return Promise.resolve({ data: null, error: null }).then(resolve, reject) }
    }; return query
  } }
  const dependencies = { '@/lib/compositionBrief': brief, '@/lib/adminAuth': { requireAdmin: async () => authorized ? { id: 'editor' } : null, unauthorized: () => Response.json({}, { status: 401 }), requireResearchSchema: async () => null }, '@/lib/supabase/server': { createServiceClient: () => service }, '@/lib/research': { checked(result) { if (result.error) throw new Error(result.error.message); return result.data } }, '@/lib/researchSchema': schema }
  const create = load('app/api/compositions/route.ts', dependencies), edit = load('app/api/compositions/[id]/route.ts', dependencies)
  const request = body => new NextRequest('http://localhost/api/compositions', { method: 'POST', body: JSON.stringify(body) })
  const direction = 'Saved editorial context. '.repeat(900)
  assert.equal((await create.POST(request({ candidate_ids: ['source'], title: 'Investigation', angle: direction }))).status, 201)
  assert.equal(writes[0].angle, direction)
  assert.equal((await edit.PATCH(request({ angle: direction + ' Final task.' }), { params: Promise.resolve({ id: 'composition' }) })).status, 200)
  assert.equal(writes[1].angle, direction + ' Final task.')
  for (const angle of [42, null, 'x'.repeat(brief.EDITORIAL_DIRECTION_LIMIT + 1)]) assert.equal((await create.POST(request({ candidate_ids: ['source'], angle }))).status, 400)
  assert.equal(reservations.length, 1)
  assert.equal((await edit.PATCH(request({ angle: 'x'.repeat(brief.EDITORIAL_DIRECTION_LIMIT + 1) }), { params: Promise.resolve({ id: 'composition' }) })).status, 400)
  authorized = false
  assert.equal((await create.POST(request({ candidate_ids: ['source'], angle: direction }))).status, 401)
})
