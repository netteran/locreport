const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
function load(file, dependencies = {}) {
  const m = { exports: {} }
  new Function('exports', 'require', 'module', ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }
  }).outputText)(m.exports, id => dependencies[id] || require(id), m)
  return m.exports
}
const editorial = load('lib/editorialPitches.ts')
const subjects = load('lib/storyGroupMerge.ts')
const oneHot = i => Array.from({ length: 8 }, (_, j) => j === i ? 1 : 0)
const vectors = {}
const base = {
  title: 'Who pays for faster translation?', question: 'Could cheaper translation raise operating costs?',
  rationale: 'A buyer decision', candidate_ids: ['source-1'], stage: 'ready', why_now: 'A new pricing model',
  audience: 'Buyers deciding budgets', originality: 'Compare total cost rather than unit price',
  counterargument: 'Workflow automation could reduce total cost', missing_evidence: [],
  source_contributions: [{ candidate_id: 'source-1', contribution: 'Documents pricing changes' }],
  scores: { reader_value: 5, originality: 4, evidence: 4 }
}
const normalize = value => editorial.normalizePitch(value, new Set(['source-1', 'source-2']))
test('missing evidence or a weak premise prevents a ready-to-develop classification', () => {
  assert.equal(normalize(base).pitch.stage, 'ready')
  const lead = normalize({ ...base, missing_evidence: ['Interview a buyer about integration costs'] })
  assert.equal(lead.pitch.stage, 'investigate')
  assert.deepEqual(lead.pitch.missing_evidence, ['Interview a buyer about integration costs'])
  const weak = normalize({ ...base, scores: { ...base.scores, evidence: 2 } })
  assert.equal(weak.pitch.stage, 'investigate')
  assert.ok(weak.pitch.missing_evidence.length)
  assert.equal(normalize({ ...base, stage: 'investigate' }).pitch.stage, 'investigate')
})
test('pitches require known sources, distinct contributions and complete editorial reasoning', () => {
  for (const patch of [
    { candidate_ids: [] }, { candidate_ids: ['invented'] }, { candidate_ids: Array(9).fill(0).map((_, i) => `source-${i}`) },
    { source_contributions: [] }, { source_contributions: [{ candidate_id: 'invented', contribution: 'Made up' }] },
    { missing_evidence: undefined }, { audience: '' }, { originality: '' }, { counterargument: '' }, { why_now: '' }, { stage: 'publish' }
  ]) assert.equal(normalize({ ...base, ...patch }), null)
  assert.equal(normalize(null), null)
  assert.equal(normalize({ ...base, scores: { reader_value: Infinity, originality: -4, evidence: 50 } }).pitch.score, 25)
})
function fixture({ results, history = [], pool = [], coverage = [], prior = null, schemaError = null, existing = null, candidateRows, topicVersion = subjects.TOPIC_GROUPING_VERSION } = {}) {
  const requests = [], judgeRequests = [], writes = [], selects = []
  const rows = candidateRows ?? [{ id: 'source-1', title: 'Pricing announcement', extracted_facts: 'Prices changed.', topics: [], entities: [], event_id: null }]
  const service = {
    from(table) {
      let from = 0, to = rows.length, poolQuery = false, key = null
      const q = {
        select(columns) { selects.push([table, columns]); poolQuery = table === 'story_groups' && /embedding/.test(columns || ''); return q }, eq(column, value) { if (column === 'key') key = value; return q }, is() { return q }, order() { return q }, limit(size) { to = size; return q }, range(start, end) { from = start; to = end + 1; return q }, lte() { return q },
        maybeSingle: async () => ({ data: table === 'story_groups' ? existing
          : key === 'story_group_topic_version' ? (topicVersion ? { value: topicVersion } : null)
          : prior ? { value: prior } : null, error: null }),
        update(data) { writes.push({ table, data, update: true }); return q },
        upsert(data, options) {
          writes.push({ table, data, options })
          const done = { data: null, error: null }
          return { select: async () => ({ data: [{ id: 'inserted', created_at: '2026-12-03' }], error: null }), then: (resolve, reject) => Promise.resolve(done).then(resolve, reject) }
        },
        then(resolve, reject) { return Promise.resolve({
          data: table === 'source_candidates' ? rows.slice(from, to) : table === 'articles' ? coverage : poolQuery ? pool : history,
          error: table === 'story_groups' ? schemaError : null
        }).then(resolve, reject) }
      }
      return q
    }, rpc: async () => ({ data: [], error: null })
  }
  const research = load('lib/research.ts', {
    '@/lib/editorialPitches': editorial, '@/lib/eventMatching': {}, '@/lib/revalidate': {},
    '@/lib/storyGroupMerge': subjects,
    // Distinct pitches get orthogonal vectors unless a test names an embedding for a subject.
    '@/lib/embeddings': {
      embedTexts: async texts => texts.map((text, i) => vectors[text] ?? oneHot(i)),
      embedText: async text => vectors[text] ?? oneHot(7)
    },
    '@/lib/openai': { getOpenAI: () => ({ chat: { completions: { create: async input => {
      if (input.messages[0].content.startsWith(subjects.SUBJECT_JUDGE_PROMPT)) {
        // Topic judgements are counted apart from the pitching calls; by default nothing matches
        // and the topic keeps the pitch's own title.
        judgeRequests.push(input)
        let answer
        try { answer = typeof results === 'function' ? results(input) : undefined } catch { answer = undefined }
        const fallback = { same_subject_ids: [], topic_title: JSON.parse(input.messages[1].content).new_pitch.title }
        return { choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(answer?.same_subject_ids ? { ...fallback, ...answer } : fallback) } }] }
      }
      requests.push(input)
      const result = (typeof results === 'function' ? results(input) : results?.[requests.length - 1]) ?? { groups: [base] }
      return { choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(result) } }] }
    } } } }) }
  })
  return { run: () => research.refreshStoryGroups(service), requests, judgeRequests, writes, selects, research, service }
}
test('draft then critique receive coverage and pitch memory; only critiqued ideas are saved', async () => {
  const f = fixture({
    results: [{ groups: [{ ...base, title: 'Speculative draft' }] }, { groups: [{ ...base, missing_evidence: ['Check buyer costs'] }] }],
    coverage: [{ title: 'Our earlier pricing article', excerpt: 'Unit prices', published_at: '2026-11-01' }],
    history: [{ title: 'Old pitch', question: 'Old question', dismissed: true }]
  })
  await f.run()
  assert.equal(f.requests.length, 2)
  assert.equal(f.requests[0].temperature, 0.7)
  assert.equal(f.requests[1].temperature, 0)
  const input = JSON.parse(f.requests[1].messages[1].content)
  assert.equal(input.recent_coverage[0].title, 'Our earlier pricing article')
  assert.equal(input.previous_pitches[0].dismissed, true)
  assert.equal(input.proposed_pitches[0].title, 'Speculative draft')
  const saved = f.writes.find(w => w.table === 'story_groups')
  assert.equal(saved.data.title, base.title)
  assert.equal(saved.data.pitch.stage, 'investigate')
  assert.equal(saved.options.ignoreDuplicates, true, 'refresh must not revive dismissed identical pitches')
  assert.ok(f.writes.some(w => w.table === 'settings'))
})
test('one refresh opens at most one new topic, while cache also tracks coverage changes', async () => {
  const f = fixture({ results: [{ groups: [base] }, { groups: [base, { ...base, question: 'Who captures the savings?' }] }] })
  await f.run()
  const saved = f.writes.filter(w => w.table === 'story_groups')
  assert.equal(saved.length, subjects.MAX_NEW_TOPICS_PER_REFRESH)
  assert.equal(saved[0].data.subject_checked, true)
  assert.ok(!f.writes.some(w => w.table === 'settings' && w.data.key === 'research_group_signature'),
    'a held-back pitch leaves the batch unmarked so the next refresh reconsiders it')
  const single = fixture({ results: [{ groups: [base] }, { groups: [base] }] })
  await single.run()
  const signature = single.writes.find(w => w.table === 'settings' && w.data.key === 'research_group_signature').data.value
  const cached = fixture({ prior: signature })
  await cached.run()
  assert.equal(cached.requests.length, 0)
  const changed = fixture({ prior: signature, coverage: [{ title: 'Newly published analysis' }] })
  await changed.run()
  assert.equal(changed.requests.length, 2)
})
test('missing schema, model errors and invented evidence do not cache a successful refresh', async () => {
  const missing = fixture({ schemaError: { code: '42703', message: 'column story_groups.pitch does not exist' } })
  await assert.rejects(missing.run(), /20261118_editorial_pitches.sql/)
  assert.equal(missing.requests.length, 0)
  for (const results of [[{}], [{ groups: [base] }, {}, {}], [{ groups: [base] }, { groups: [{ ...base, candidate_ids: ['invented'] }] }, { groups: [{ ...base, candidate_ids: ['invented'] }] }]]) {
    const f = fixture({ results })
    await assert.rejects(f.run(), /pitch|critique/)
    assert.equal(f.writes.length, 0)
  }
})


test('evidence changes can advance an existing lead without reviving a dismissed idea', async () => {
  const active = fixture({ existing: { id: 'lead', dismissed: false } })
  await active.run()
  const saved = active.writes.find(w => w.table === 'story_groups')
  assert.equal(saved.update, true)
  assert.equal(saved.data.pitch.stage, 'ready')
  const dismissed = fixture({ existing: { id: 'dismissed', dismissed: true } })
  await dismissed.run()
  assert.equal(dismissed.writes.filter(w => w.table === 'story_groups').length, 0)
})


test('both editorial passes constrain structure and source IDs, with one bounded repair', async () => {
  const f = fixture({ results: [{ groups: [base] }, { groups: [{ ...base, source_contributions: [] }] }, { groups: [base] }] })
  await f.run()
  assert.equal(f.requests.length, 3)
  for (const request of f.requests) {
    assert.equal(request.response_format.type, 'json_schema')
    assert.equal(request.response_format.json_schema.strict, true)
    const item = request.response_format.json_schema.schema.properties.groups.items
    assert.deepEqual(item.properties.candidate_ids.items.enum, ['source-1'])
    assert.ok(item.required.includes('source_contributions'))
    assert.ok(item.required.includes('counterargument'))
  }
  assert.match(JSON.parse(f.requests[2].messages[1].content).correction, /exactly one/)
  assert.equal(f.writes.filter(w => w.table === 'story_groups').length, 1)
})

test('a critique can return no supported ideas without failing Fact Flow or inventing pitches', async () => {
  const f = fixture({ results: [{ groups: [base] }, { groups: [] }] })
  await f.run()
  assert.equal(f.requests.length, 2)
  assert.equal(f.writes.filter(w => w.table === 'story_groups').length, 0)
  assert.ok(f.writes.some(w => w.table === 'settings'))
})

test('archive pitching considers every database page in mixed-age batches', async () => {
  const candidateRows = Array.from({ length: 501 }, (_, index) => ({
    id: `source-${index}`, title: 'Evidence', extracted_facts: 'Collected evidence.',
    source_published_at: new Date(Date.UTC(2026, 10, 19 - index)).toISOString()
  }))
  const oldest = candidateRows.at(-1).id
  const archivePitch = {
    ...base, candidate_ids: [oldest],
    source_contributions: [{ candidate_id: oldest, contribution: 'Establishes the historical baseline.' }]
  }
  const f = fixture({ candidateRows, results: input => {
    const context = JSON.parse(input.messages[1].content)
    if (context.proposed_pitches) {
      assert.deepEqual(context.sources.map(source => source.id), [oldest])
      return { groups: context.proposed_pitches }
    }
    return { groups: context.sources.some(source => source.id === oldest) ? [archivePitch] : [] }
  } })
  await f.run()
  const batches = f.requests.filter(request => request.temperature === 0.7)
    .map(request => JSON.parse(request.messages[1].content).sources)
  assert.equal(new Set(batches.flat().map(source => source.id)).size, candidateRows.length)
  assert.ok(batches.every(batch => batch.length <= 60 && batch[0].source_published_at.slice(0, 4) === '2026'
    && batch.at(-1).source_published_at.slice(0, 4) === '2025'))
  assert.deepEqual(f.writes.find(write => write.table === 'story_groups').data.candidate_ids, [oldest])
})

test('a pitch on an existing subject updates that suggestion instead of adding another', async () => {
  const subject = 'Who pays for faster translation?\nCould cheaper translation raise operating costs?'
  vectors[subject] = [1, 0, 0, 0, 0, 0, 0, 0]
  try {
    const open = { id: 'minority', title: 'Minority languages and pricing', question: 'Old wording', rationale: 'Earlier',
      candidate_ids: ['older-source'], dismissed: false, previous_titles: [], subject_checked: true, created_at: '2026-11-01',
      embedding: '[0.9,0.1,0,0,0,0,0,0]', pitch: { ...editorial.normalizePitch(base, new Set(['source-1'])).pitch,
        source_contributions: [{ candidate_id: 'older-source', contribution: 'Earlier evidence' }] } }
    const f = fixture({ pool: [open], results: input => {
      if (/BROAD TOPICS/.test(input.messages[0].content)) {
        assert.deepEqual(JSON.parse(input.messages[1].content).existing.map(e => e.id), ['minority'])
        return { same_subject_ids: ['minority'], topic_title: '' }
      }
      return { groups: [base] }
    } })
    await f.run()
    const saved = f.writes.filter(w => w.table === 'story_groups')
    assert.equal(saved.length, 1)
    assert.equal(saved[0].update, true)
    assert.equal(saved[0].data.title, 'Minority languages and pricing', 'the topic keeps its name')
    assert.deepEqual(saved[0].data.candidate_ids, ['source-1', 'older-source'])
    assert.deepEqual(saved[0].data.previous_titles, [base.title], 'the new angle is kept')
    assert.ok(saved[0].data.pitch.source_contributions.some(c => c.contribution === 'Earlier evidence'))

    const declined = fixture({ pool: [{ ...open, dismissed: true }], results: input =>
      /BROAD TOPICS/.test(input.messages[0].content) ? { same_subject_ids: ['minority'] } : { groups: [base] } })
    await declined.run()
    assert.equal(declined.writes.filter(w => w.table === 'story_groups').length, 0, 'a dismissed subject is not revived')

    const distinct = fixture({ pool: [open], results: input =>
      /BROAD TOPICS/.test(input.messages[0].content) ? { same_subject_ids: [] } : { groups: [base] } })
    await distinct.run()
    const inserted = distinct.writes.filter(w => w.table === 'story_groups')
    assert.equal(inserted.length, 1)
    assert.equal(inserted[0].data.subject_checked, true)
  } finally {
    delete vectors[subject]
  }
})

test('cleanup folds earlier same-subject duplicates into the first and hides the rest', async () => {
  const row = (id, title, extra = {}) => ({ id, title, question: 'q', rationale: 'r', candidate_ids: [id + '-src'], dismissed: false,
    previous_titles: [], subject_checked: false, created_at: '2026-11-0' + id.length, embedding: '[1,0,0,0,0,0,0,0]', pitch: null, ...extra })
  const pool = [row('a', 'Minority languages'), row('bb', 'Minority languages and AI'), row('ccc', 'Dubbing costs', { embedding: '[0,1,0,0,0,0,0,0]' })]
  const f = fixture({ pool, results: input => {
    if (/BROAD TOPICS/.test(input.messages[0].content)) {
      const asked = JSON.parse(input.messages[1].content)
      // Alone, a suggestion keeps its own name; matched, the judge names the broad topic.
      return asked.existing.length
        ? { same_subject_ids: ['a'], topic_title: 'Minority languages and AI' }
        : { same_subject_ids: [], topic_title: asked.new_pitch.title }
    }
    return { groups: [] }
  } })
  const result = await f.research.consolidateStoryGroups(f.service)
  assert.deepEqual(result, { merged: 1, remaining: 0, open: 2 })
  const updates = f.writes.filter(w => w.table === 'story_groups').map(w => w.data)
  const survivor = updates.find(d => d.candidate_ids)
  assert.equal(survivor.title, 'Minority languages and AI', 'the judge names the broad topic')
  assert.deepEqual(survivor.candidate_ids.sort(), ['a-src', 'bb-src'])
  assert.deepEqual(survivor.previous_titles, ['Minority languages'])
  assert.ok(updates.some(d => d.merged_into === 'a'))
  assert.equal(f.judgeRequests.filter(r => JSON.parse(r.messages[1].content).existing.length).length, 1,
    'only the close pair is compared')
  assert.equal(f.requests.length, 0)
})

test('an exact repeat of a merged suggestion keeps the evidence it absorbed', async () => {
  const absorbed = { id: 'lead', title: base.title, question: base.question, rationale: 'r', candidate_ids: ['source-1', 'absorbed'],
    dismissed: false, previous_titles: ['Earlier wording'], subject_checked: true, created_at: '2026-11-01', embedding: null,
    pitch: { ...editorial.normalizePitch(base, new Set(['source-1'])).pitch,
      source_contributions: [{ candidate_id: 'source-1', contribution: 'x' }, { candidate_id: 'absorbed', contribution: 'Absorbed evidence' }] } }
  const f = fixture({ existing: { id: 'lead', dismissed: false }, pool: [absorbed] })
  await f.run()
  const saved = f.writes.find(w => w.table === 'story_groups' && w.update && w.data.candidate_ids)
  assert.deepEqual(saved.data.candidate_ids, ['source-1', 'absorbed'])
  assert.ok(saved.data.pitch.source_contributions.some(c => c.contribution === 'Absorbed evidence'))
  assert.deepEqual(saved.data.previous_titles, ['Earlier wording'])
})
