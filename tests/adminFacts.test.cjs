const { test } = require('node:test')
const assert = require('node:assert/strict')
const React = require('react')
const { renderToStaticMarkup } = require('react-dom/server')
const { load } = require('./fixtures/typescript.cjs')
const schema = load('lib/researchSchema.ts')
const { loadAdminFacts, countAdminFacts } = load('lib/adminFacts.ts', { '@/lib/researchSchema': schema })
function client(results) {
  const calls = []
  return { calls, from(table) {
    const call = { table }
    calls.push(call)
    const q = {
      select(value) { call.select = value; return q },
      order() { return q }, limit(n) { call.limit = n; return q },
      eq(key, value) { call[key] = value; return q }, or(value) { call.or = value; return q },
      in(key, values) { call[key] = values; return q },
      then(resolve, reject) { const r = results[table]; return Promise.resolve(typeof r === 'function' ? r(call) : r || {data:[],error:null}).then(resolve, reject) }
    }
    return q
  } }
}
const facts = [
  { id: 'pending', content: 'Funding announcement', status: 'pending', article_id: null },
  { id: 'published', content: 'Published news', status: 'published', article_id: 'article' }
]
test('admin loads pending and published facts without an inferred article relationship', async () => {
  const db = client({ facts: { data: facts, error: null }, articles: { data: [{ id: 'article', slug: 'analysis' }], error: null } })
  const rows = await loadAdminFacts(db)
  assert.equal(rows.length, 2)
  assert.equal(rows[0].status, 'pending')
  assert.equal(rows[0].articles, null)
  assert.deepEqual(rows[1].articles, [{ slug: 'analysis', href: '/analysis/analysis/' }])
  assert.ok(!db.calls[0].select.includes('('), 'must not depend on inferred foreign keys')
  assert.deepEqual(db.calls.find(c => c.table === 'articles').id, ['article'])
})
for (const error of [
  { code: '42703', message: 'column facts.status does not exist' },
  { code: 'PGRST204', message: "Could not find the 'review_reason' column of 'facts' in the schema cache" }
]) {
  test(`missing publication schema explains which migration to apply: ${error.code}`, async () => {
    await assert.rejects(loadAdminFacts(client({ facts: { data: null, error } })), /20261113_research_publications.sql/)
  })
}
test('database and permission errors cannot become an empty admin list', async () => {
  await assert.rejects(loadAdminFacts(client({ facts: { data: null, error: { code: '42501', message: 'permission denied for table facts' } } })), /Could not load Fact Flow: permission denied/)
})
test('article-link errors remain visible instead of discarding facts', async () => {
  await assert.rejects(loadAdminFacts(client({ facts: { data: facts, error: null }, articles: { data: null, error: { message: 'connection failed' } } })), /Fact Flow article links: connection failed/)
})
test('a genuinely empty facts table returns an empty list without querying articles', async () => {
  const db = client({ facts: { data: [], error: null } })
  assert.deepEqual(await loadAdminFacts(db), [])
  assert.equal(db.calls.length, 1)
})
test('admin page displays loading failure instead of the empty-list component', async () => {
  const { default: Page } = load('app/(public)/admin/fact-flow/page.tsx', {
    '@/lib/supabase/server': { createServiceClient: () => ({}) },
    '@/components/AdminOperations': { AdminOperations: () => null },
    '@/lib/adminFacts': { countAdminFacts: async () => ({}), loadAdminFacts: async () => { throw new Error('Could not load Fact Flow: database unavailable') } },
    './FactFlowAdmin': { FactFlowAdmin: () => assert.fail('must not render an empty list on error') }
  })
  const html = renderToStaticMarkup(await Page())
  assert.match(html, /role="alert"/)
  assert.match(html, /database unavailable/)
  assert.ok(!html.includes('No facts yet'))
})
test('admin defaults to pending and keeps fact actions inside their card', () => {
  const { FactFlowAdmin } = load('app/(public)/admin/fact-flow/FactFlowAdmin.tsx')
  const html = renderToStaticMarkup(React.createElement(FactFlowAdmin, { initialFacts: facts, initialCounts: { pending: 1, published: 1234, rejected: 0, withdrawn: 0, all: 1235 } }))
  assert.match(html, /1,235 facts/)
  assert.match(html, /published<span>1,234</)
  assert.match(html, /Funding announcement/)
  assert.ok(!html.includes('Published news'))
  assert.match(html, /aria-pressed="true"[^>]*>pending<span>/)
  const card = html.match(/<article[^>]*class="fact-flow-card"[^>]*>([\s\S]*?)<\/article>/)?.[1]
  assert.ok(card)
  assert.ok(card.indexOf('Funding announcement') < card.indexOf('Publish fact'))
  assert.match(card, /fact-flow-card__actions/)
  assert.match(card, /Publish fact/)
  assert.match(card, /Reject/)
  assert.match(card, /Edit/)
})

test('status totals are counted by the database, not capped by the loaded page', async () => {
  const totals = { pending: 3, published: 1500, rejected: 400, withdrawn: 7 }
  const counts = await countAdminFacts(client({ facts: call => ({ count: totals[call.status], error: null }) }))
  assert.deepEqual(counts, { ...totals, all: 1910 })
  await assert.rejects(countAdminFacts(client({ facts: { count: null, error: { message: 'timeout' } } })), /timeout/)
})
test('a later page is filtered by status and starts after the last loaded fact', async () => {
  const db = client({ facts: { data: [], error: null } })
  await loadAdminFacts(db, { status: 'rejected', after: { created_at: '2026-12-01T00:00:00+00:00', id: 'last' } })
  assert.equal(db.calls[0].status, 'rejected')
  assert.equal(db.calls[0].or, 'created_at.lt."2026-12-01T00:00:00+00:00",and(created_at.eq."2026-12-01T00:00:00+00:00",id.lt."last")')
})
