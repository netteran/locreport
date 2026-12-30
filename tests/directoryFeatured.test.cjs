const { test } = require('node:test')
const assert = require('node:assert/strict')
const { load } = require('./fixtures/typescript.cjs')

const { FEATURED_COMPANIES, featuredEntries } = load('lib/directoryFeatured.ts')
const entries = [{ slug: 'phrase' }, { slug: 'deepl' }]

test('the directory has exactly two featured places', () => {
  assert.equal(FEATURED_COMPANIES.length, 2)
  assert.equal(featuredEntries(entries).length, 2)
})

test('empty, unknown and repeated slugs show a placeholder instead of breaking the page', () => {
  assert.deepEqual(featuredEntries(entries, [null, null]), [null, null])
  assert.deepEqual(featuredEntries(entries, ['deepl', 'gone']), [entries[1], null])
  assert.deepEqual(featuredEntries(entries, ['deepl', 'deepl']), [entries[1], null])
  assert.deepEqual(featuredEntries(entries, ['deepl', 'phrase']), [entries[1], entries[0]])
})
