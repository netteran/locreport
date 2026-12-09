const { test } = require('node:test')
const assert = require('node:assert/strict')
const { marked } = require('marked')
const { load } = require('./fixtures/typescript.cjs')

const { enhanceArticleHtml } = load('lib/articleHtml.ts')

test('tables are wrapped in a scroll box', () => {
  const html = enhanceArticleHtml(marked.parse('| A | B |\n|---|---|\n| 1 | 2 |\n'))
  assert.match(html, /^<div class="post-table"[^>]*><table>/)
  assert.match(html, /<\/table><\/div>\s*$/)
})

test('a box-drawing code block becomes a diagram sized to its widest line', () => {
  const diagram = ['┌──────────┐', '│  SOURCE  │', '└────┬─────┘', '     ▼'].join('\n')
  const html = enhanceArticleHtml(marked.parse('```\n' + diagram + '\n```\n'))
  assert.match(html, /<pre class="post-diagram" style="--diagram-cols:12"/)
})

test('ordinary code blocks are left alone', () => {
  const source = marked.parse('```ts\nconst a = b -> c\n```\n')
  assert.equal(enhanceArticleHtml(source), source)
})
