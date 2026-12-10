const { test } = require('node:test')
const assert = require('node:assert/strict')
const { load } = require('./fixtures/typescript.cjs')

const { articleShareText, factShareText, xIntentUrl, isShareableArticle, clampForX, X_POST_LIMIT, X_LINK_LENGTH } = load('lib/xShare.ts')

// X counts the link as 23 characters, whatever its real length.
function xLength(text) {
  return [...text.replace(/https?:\/\/\S+/g, 'x'.repeat(X_LINK_LENGTH))].length
}

test('an article post is its first summary sentence plus the canonical locreport.com link', () => {
  const text = articleShareText({ title: 'Title', slug: 'deepl-voice', content_type: 'brief', excerpt: 'DeepL launched Voice for meetings. It covers 30 languages.' })
  assert.equal(text, 'DeepL launched Voice for meetings. https://locreport.com/briefs/deepl-voice/')
  assert.match(articleShareText({ title: 'Fallback title', slug: 'x', content_type: 'analysis', excerpt: '' }), /^Fallback title https:\/\/locreport\.com\/analysis\/x\/$/)
})

test('a long summary is shortened so the whole post fits X', () => {
  const excerpt = 'word '.repeat(200).trim()
  const text = articleShareText({ title: 'T', slug: 'long', content_type: 'analysis', excerpt })
  assert.ok(xLength(text) <= X_POST_LIMIT, `length ${xLength(text)}`)
  assert.match(text, /… https:\/\/locreport\.com\/analysis\/long\/$/)
})

test('a fact is posted as it is, shortened only past the limit', () => {
  assert.equal(factShareText('RWS reported revenue of £1.1bn.'), 'RWS reported revenue of £1.1bn.')
  assert.ok([...factShareText('a '.repeat(300))].length <= X_POST_LIMIT)
  assert.equal(clampForX('short', 10), 'short')
})

test('the intent URL encodes the text and only analyses and briefs are shareable', () => {
  assert.equal(xIntentUrl('a & b #c'), 'https://x.com/intent/post?text=a%20%26%20b%20%23c')
  assert.equal(isShareableArticle({ content_type: 'brief' }), true)
  assert.equal(isShareableArticle({ content_type: 'analysis' }), true)
  assert.equal(isShareableArticle({ article_type: 'monthly-summary' }), false)
})

test('the LinkedIn button opens the LocReport company page composer', () => {
  const { LINKEDIN_COMPANY_SHARE_URL } = load('lib/xShare.ts')
  assert.match(LINKEDIN_COMPANY_SHARE_URL, /^https:\/\/www\.linkedin\.com\/company\/locreport\/admin\//)
})
