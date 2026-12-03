const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
function load(file) {
  const m = { exports: {} }
  new Function('exports', 'require', 'module', ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }
  }).outputText)(m.exports, require, m)
  return m.exports
}
const merge = load('lib/storyGroupMerge.ts')
const pitch = (ids, note = 'note') => ({
  stage: 'investigate', why_now: 'w', audience: 'a', originality: 'o', counterargument: 'c', missing_evidence: ['m'],
  source_contributions: ids.map(candidate_id => ({ candidate_id, contribution: `${note} ${candidate_id}` })),
  scores: { reader_value: 4, originality: 3, evidence: 2 }, score: 70
})
const group = (id, extra = {}) => ({ id, title: `Title ${id}`, question: `Question ${id}`, rationale: 'r',
  candidate_ids: ['s1'], pitch: pitch(['s1']), dismissed: false, previous_titles: [], ...extra })

test('pgvector strings and arrays parse; junk does not', () => {
  assert.deepEqual(merge.parseEmbedding('[0.1,0.2]'), [0.1, 0.2])
  assert.deepEqual(merge.parseEmbedding([1, 2]), [1, 2])
  assert.equal(merge.parseEmbedding('nope'), null)
  assert.equal(merge.parseEmbedding(null), null)
})

test('shortlist keeps only close subjects, most similar first, and excludes itself', () => {
  const pool = [group('a', { embedding: [1, 0] }), group('b', { embedding: [0.9, 0.1] }), group('c', { embedding: [0, 1] }), group('d')]
  const list = merge.subjectShortlist([1, 0], pool, 'a')
  assert.deepEqual(list.map(e => e.group.id), ['b'])
})

test('an open match wins over a dismissed one; a dismissed-only match is skipped', () => {
  const dismissed = { group: group('x', { dismissed: true }), similarity: 0.9 }
  const open = { group: group('y'), similarity: 0.7 }
  assert.equal(merge.resolveSubjectMatch([dismissed, open], ['x', 'y']).into.id, 'y')
  assert.equal(merge.resolveSubjectMatch([dismissed, open], ['x']).action, 'skip')
  assert.equal(merge.resolveSubjectMatch([dismissed, open], []).action, 'new')
  assert.equal(merge.resolveSubjectMatch([open], ['unknown']).action, 'new')
})

test('merging keeps the topic name, adds the new angle, accumulates sources and keeps old source notes', () => {
  const existing = group('old', { title: 'Minority languages and AI', candidate_ids: ['s1', 's2'], pitch: pitch(['s1', 's2'], 'old'), previous_titles: ['First wording'] })
  const incoming = { title: 'Who pays for minority-language AI?', question: 'New q', rationale: '', candidate_ids: ['s2', 's3'], pitch: pitch(['s2', 's3'], 'new') }
  const merged = merge.mergeSubject(existing, incoming)
  assert.equal(merged.title, 'Minority languages and AI')
  assert.equal(merged.question, 'New q')
  assert.equal(merged.rationale, 'r')
  assert.deepEqual(merged.candidate_ids, ['s2', 's3', 's1'])
  assert.deepEqual(merged.pitch.source_contributions.map(c => c.contribution), ['new s2', 'new s3', 'old s1'])
  assert.deepEqual(merged.previous_titles, ['Who pays for minority-language AI?', 'First wording'])
  const renamed = merge.mergeSubject(existing, incoming, 'Low-resource languages in AI')
  assert.equal(renamed.title, 'Low-resource languages in AI')
  assert.deepEqual(renamed.previous_titles, ['Who pays for minority-language AI?', 'Minority languages and AI', 'First wording'])
})

test('angle titles skip the topic name and repeats, and sources are capped', () => {
  const ids = Array.from({ length: 50 }, (_, i) => `s${i}`)
  const existing = group('old', { title: 'Same', candidate_ids: ids })
  const merged = merge.mergeSubject(existing, { title: 'same', question: 'q', rationale: 'r', candidate_ids: ['n'], pitch: pitch(['n']) })
  assert.deepEqual(merged.previous_titles, [])
  assert.equal(merged.candidate_ids.length, merge.MAX_SUBJECT_SOURCES)
  assert.equal(merged.candidate_ids[0], 'n')
  assert.deepEqual(merge.angleTitles('Topic', ['A', 'a', ' topic ', null, 'B']), ['A', 'B'])
})

test('topic names are trimmed and bounded', () => {
  assert.equal(merge.topicTitle('  "AI dubbing   quality" '), 'AI dubbing quality')
  assert.equal(merge.topicTitle(''), null)
  assert.equal(merge.topicTitle('x'.repeat(91)), null)
  assert.equal(merge.topicTitle(undefined), null)
  assert.deepEqual(merge.subjectJudgeSchema([]).properties.same_subject_ids.items.enum, ['none'])
})

test('cleanup keeps an assessment even when only the older duplicate has one', () => {
  const survivor = group('old', { candidate_ids: ['s1'] })
  const newer = group('new', { pitch: null, candidate_ids: ['s9'] })
  const merged = merge.mergeExisting(survivor, newer)
  assert.ok(merged.pitch)
  assert.equal(merged.title, 'Title old')
  assert.deepEqual(merged.candidate_ids.sort(), ['s1', 's9'])
  assert.ok(merged.previous_titles.includes('Title new'))
  const both = merge.mergeExisting(survivor, group('newer', { candidate_ids: ['s2'], pitch: pitch(['s2'], 'n') }), 'Broad topic')
  assert.equal(both.title, 'Broad topic')
  assert.equal(both.question, 'Question newer')
  assert.deepEqual(both.previous_titles, ['Title newer', 'Title old'])
})
