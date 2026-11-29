const { test } = require('node:test')
const assert = require('node:assert/strict')
const { load } = require('./fixtures/typescript.cjs')

const { excerptRepeatsLead } = load('lib/articleDeck.ts')

const lead = "Diego Cresceri, the CEO and founder of [Creative Words](https://creativewords.it), has joined the board of the European Language Industry Association (ELIA). He began his tenure after the Networking Days event in Seville."

test('an excerpt copied from the opening paragraph is a repeat', () => {
  const excerpt = 'Diego Cresceri, the CEO and founder of Creative Words, has joined the board of the European Language Industry Association (ELIA). He began his tenure after the Networking Days event in Seville.'
  assert.equal(excerptRepeatsLead(excerpt, `${lead}\n\nSecond paragraph.`), true)
})

test('the first sentence or a truncated copy of the lead is a repeat', () => {
  assert.equal(excerptRepeatsLead('Diego Cresceri, the CEO and founder of Creative Words, has joined the board of the European Language Industry Association (ELIA).', lead), true)
  assert.equal(excerptRepeatsLead('Diego Cresceri, the CEO and founder of Creative Words, has joined the board…', lead), true)
})

test('headings and images before the lead are skipped', () => {
  const body = `## Overview\n\n![Logo](https://x.test/a.png)\n\n${lead}`
  assert.equal(excerptRepeatsLead('Diego Cresceri, the CEO and founder of Creative Words, has joined the board of ELIA.', body), false)
  assert.equal(excerptRepeatsLead('Diego Cresceri, the CEO and founder of Creative Words, has joined the board', body), true)
})

test('a distinct dek is kept', () => {
  assert.equal(excerptRepeatsLead('Creative Words founder wants ELIA members to turn AI curiosity into capability.', lead), false)
  assert.equal(excerptRepeatsLead('Diego Cresceri joins ELIA.', 'Diego Cresceri joins ELIA. More text.'), false)
  assert.equal(excerptRepeatsLead(null, lead), false)
  assert.equal(excerptRepeatsLead('Some long enough excerpt that is not in the body at all.', ''), false)
})

test('an excerpt with a section heading run into the lead is a repeat', () => {
  const body = `## The Resilience of Translation Services\n\nIn an unprecedented move, General Translation has secured funding from investors. More follows.`
  assert.equal(excerptRepeatsLead('The Resilience of Translation Services  In an unprecedented move, General Translation has secured funding…', body), true)
})

test('a deck that starts with a short lead but adds its own text is kept', () => {
  const body = 'Translation is changing.\n\nThe market grew by 10 percent last year.'
  assert.equal(excerptRepeatsLead('Translation is changing. Our exclusive survey explains what buyers should do next.', body), false)
  assert.equal(excerptRepeatsLead('Translation is changing. The market grew by 10 percent last year.', body), true)
})
