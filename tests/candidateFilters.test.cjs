const { test } = require('node:test')
const assert = require('node:assert/strict')
const ts = require('typescript')
const fs = require('node:fs')
const mod = { exports: {} }
new Function('exports', 'require', 'module', ts.transpileModule(fs.readFileSync('lib/candidateFilters.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS }
}).outputText)(mod.exports, require, mod)
const { filterCandidates, publisherName, matchesAllTerms, searchTerms } = mod.exports
const defaults = { status: 'available', query: '', publisher: '', dateFrom: '', dateTo: '', sort: 'published-desc' }
const candidates = [
  { id: 'early', title: 'First report', source_name: ' Publisher A ', source_feed_id: 'shared-feed', source_published_at: '2026-11-01T00:00:00Z', created_at: '2026-11-15', status: 'available', topics: ['AI'], entities: [] },
  { id: 'late', title: 'Last report', source_name: 'Publisher B', source_feed_id: 'shared-feed', source_published_at: '2026-11-14T23:59:59Z', created_at: '2026-11-14', status: 'available', topics: [], entities: [] },
  { id: 'unknown', title: 'Undated report', source_name: null, source_published_at: null, created_at: '2026-11-13', status: 'available', topics: [], entities: [] },
  { id: 'used', title: 'Used report', source_name: 'Publisher A', source_published_at: '2026-11-10T12:00:00Z', created_at: '2026-11-12', status: 'used', topics: ['AI'], entities: [] }
]
const ids = filters => filterCandidates(candidates, { ...defaults, ...filters }).map(c => c.id)
test('filters by original publisher independently of shared feed and combines search/status', () => {
  assert.deepEqual(ids({ publisher: 'Publisher A', query: ' AI ' }), ['early'])
  assert.deepEqual(ids({ publisher: 'Publisher A', status: 'all' }), ['used', 'early'])
  assert.equal(publisherName(candidates[2]), 'Unknown publisher')
  assert.deepEqual(ids({ publisher: 'Unknown publisher' }), ['unknown'])
})
test('publication boundaries include entire end day and exclude undated candidates', () => {
  assert.deepEqual(ids({ dateFrom: '2026-11-01', dateTo: '2026-11-14' }), ['late', 'early'])
  assert.deepEqual(ids({ dateFrom: '2026-11-14' }), ['late'])
  assert.deepEqual(ids({ dateTo: '2026-11-01' }), ['early'])
  assert.deepEqual(ids({ dateFrom: '2026-11-15', dateTo: '2026-11-01' }), [])
})
test('sorts by publication or collection and leaves undated publications last', () => {
  assert.deepEqual(ids({}), ['late', 'early', 'unknown'])
  assert.deepEqual(ids({ sort: 'published-asc' }), ['early', 'late', 'unknown'])
  assert.deepEqual(ids({ sort: 'collected-desc' }), ['early', 'late', 'unknown'])
  assert.deepEqual(candidates.map(c => c.id), ['early', 'late', 'unknown', 'used'])
})

test('evidence search takes + or spaces between keywords and needs every one', () => {
  const text = 'The hidden cost of AI translation — Slator'
  assert.deepEqual(searchTerms(' cost+AI  hidden+ '), ['cost', 'ai', 'hidden'])
  assert.equal(matchesAllTerms(text, 'cost+AI+hidden'), true)
  assert.equal(matchesAllTerms(text, 'cost AI hidden'), true)
  assert.equal(matchesAllTerms(text, 'cost+AI+budget'), false)
  assert.equal(matchesAllTerms(text, ''), true)
  assert.equal(matchesAllTerms(text, '+'), true)
})

test('evidence search matches at word starts, not inside words', () => {
  assert.equal(matchesAllTerms('The CEO said revenue grew', 'ai'), false)
  assert.equal(matchesAllTerms('Rising costs of localization', 'cost'), true)
  assert.equal(matchesAllTerms('Open-source AI (2026)', 'source+2026'), true)
  assert.equal(matchesAllTerms('Języki mniejszościowe i AI', 'mniejsz'), true)
  assert.equal(matchesAllTerms('C++ tooling', 'c+tooling'), true)
})

test('evidence search looks inside the evidence as well as the title', () => {
  const pool = [{ ...candidates[0], id: 'facts', title: 'Quarterly results', extracted_facts: 'MTPE rates fell 20 percent' }]
  const search = query => filterCandidates(pool, { ...defaults, query }).length
  assert.equal(search('mtpe rates'), 1)
  assert.equal(search('mtpe funding'), 0)
})

test('a pool search asks the database for every term and drops matches inside words', async () => {
  const { load } = require('./fixtures/typescript.cjs'), { NextRequest } = require('next/server')
  const { createClient } = require('@supabase/supabase-js')
  const urls = []
  const row = (id, title) => ({ id, title, source_name: 'P', topics: [], entities: [], extracted_facts: '' })
  const service = createClient('http://db.test', 'key', { global: { fetch: async url => {
    urls.push(new URL(String(url)))
    return Response.json([row('hit', 'AI costs rise'), row('inside', 'The CEO said costs rise')])
  } } })
  const { GET } = load('app/api/candidates/route.ts', {
    '@/lib/adminAuth': { requireAdmin: async () => true, requireResearchSchema: async () => null },
    '@/lib/supabase/server': { createServiceClient: () => service },
    '@/lib/research': { checked: r => { if (r.error) throw new Error(r.error.message); return r.data } },
    '@/lib/revalidate': {}
  })
  const response = await GET(new NextRequest('http://localhost/api/candidates?q=' + encodeURIComponent('AI cost,%)')))
  assert.deepEqual((await response.json()).candidates.map(c => c.id), ['hit'])
  assert.deepEqual(urls[0].searchParams.getAll('or'), ['ai', 'cost'].map(t => `(title.ilike.%${t}%,source_name.ilike.%${t}%,extracted_facts.ilike.%${t}%)`))
})
