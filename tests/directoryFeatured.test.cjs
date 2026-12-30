const { test } = require('node:test')
const assert = require('node:assert/strict')
const { load } = require('./fixtures/typescript.cjs')

const { parseFeatured, featuredPlaces, toggleFeatured } = load('lib/directoryFeatured.ts')
const entries = [{ slug: 'phrase' }, { slug: 'deepl' }, { slug: 'rws' }]
const known = entries.map(e => e.slug)

test('a missing or damaged setting means no featured companies', () => {
  for (const value of [null, undefined, '', 'nope', '{"a":1}']) assert.deepEqual(parseFeatured(value), [])
  assert.deepEqual(parseFeatured('["deepl","deepl",3,""]'), ['deepl'])
})

test('there are always two places, and empty or unknown ones are placeholders', () => {
  assert.deepEqual(featuredPlaces(entries, []), [null, null])
  assert.deepEqual(featuredPlaces(entries, ['gone', 'deepl']), [entries[1], null])
  assert.deepEqual(featuredPlaces(entries, ['deepl', 'phrase', 'rws']), [entries[1], entries[0]])
})

test('ticking fills a free place, refuses a third company, and unticking frees one', () => {
  assert.deepEqual(toggleFeatured([], 'deepl', true, known), ['deepl'])
  assert.deepEqual(toggleFeatured(['deepl'], 'deepl', true, known), ['deepl'])
  assert.equal(toggleFeatured(['deepl', 'phrase'], 'rws', true, known), null)
  assert.deepEqual(toggleFeatured(['deepl', 'phrase'], 'deepl', false, known), ['phrase'])
})

test('a company deleted from the directory does not keep its place', () => {
  assert.deepEqual(toggleFeatured(['gone', 'deepl'], 'rws', true, known), ['deepl', 'rws'])
})
