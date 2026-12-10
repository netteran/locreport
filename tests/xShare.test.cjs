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

test('a fact post is the fact, its permalink and the Fact Flow page', () => {
  const fact = { id: 'f1', content: 'RWS reported revenue of £1.1bn.' }
  const expected = 'RWS reported revenue of £1.1bn.\n\n🔗 https://locreport.com/fact-flow#f1\nMore facts on Fact Flow: https://locreport.com/fact-flow'
  assert.equal(factShareText(fact), expected)
  assert.equal(factShareText(fact, null), expected)
})

test('a long fact is cut at a word so the X post fits 280 with links as 23 and the emoji as 2', () => {
  const text = factShareText({ id: '0b5c1e2a-1111-2222-3333-444455556666', content: 'word '.repeat(100).trim() })
  const weighted = [...text.replace(/https?:\/\/\S+/g, 'x'.repeat(X_LINK_LENGTH))].length + 1
  assert.ok(weighted <= X_POST_LIMIT, `weighted ${weighted}`)
  assert.ok(weighted > X_POST_LIMIT - 6, `uses the room: ${weighted}`)
  assert.match(text, /word…\n\n🔗 https:\/\/locreport\.com\/fact-flow#0b5c1e2a/)
  assert.equal(clampForX('short', 10), 'short')
  // LinkedIn gets the whole fact.
  assert.ok(factShareText({ id: 'x', content: 'word '.repeat(100).trim() }, null).startsWith('word '.repeat(99) + 'word\n'))
})

test('the intent URL encodes the text and every published type is shareable', () => {
  assert.equal(xIntentUrl('a & b #c'), 'https://x.com/intent/post?text=a%20%26%20b%20%23c')
  assert.equal(isShareableArticle({ content_type: 'brief' }), true)
  assert.equal(isShareableArticle({ content_type: 'analysis' }), true)
  assert.equal(isShareableArticle({ article_type: 'monthly-summary' }), true)
})

test('the LinkedIn button opens the composer by numeric id, else the public page', () => {
  const { linkedinCompanyShareUrl, LINKEDIN_COMPANY_PAGE_URL } = load('lib/xShare.ts')
  assert.equal(
    linkedinCompanyShareUrl('12345678'),
    'https://www.linkedin.com/company/12345678/admin/page-posts/published/?share=true',
  )
  assert.equal(linkedinCompanyShareUrl(undefined), 'https://www.linkedin.com/company/locreport/')
  assert.equal(linkedinCompanyShareUrl(''), LINKEDIN_COMPANY_PAGE_URL)
  // The slug admin path redirects to /company/unavailable/, so a non-numeric value never builds one.
  assert.equal(linkedinCompanyShareUrl('locreport'), LINKEDIN_COMPANY_PAGE_URL)
})
