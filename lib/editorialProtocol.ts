import { marked, type Token, type Tokens } from 'marked'
import { type ContentType } from './contentTaxonomy'
import { domainToPublisher } from './utils'

export const BRIEF_PROTOCOL = 'Write about one development in at most 450 words. There is no minimum: two or three sentences are enough when that is all the news there is. Never pad with background, significance or restatement. Do not add a “Why this matters”, “Key takeaways” or similar bullet summary. End with *Sources: [Source Name](exact supplied URL)*.'
export const ANALYSIS_PROTOCOL = 'Write at least 600 words. There is no upper limit: when the evidence and any requested length support it, write a long, complex analysis with as many sections as the argument needs. Connect the evidence, explain market implications, and cite named sources naturally in body paragraphs. Avoid a generic source list at the end. A references list is appropriate for official multi-page documents or PDFs only.'

function sourceUrl(value: string | null | undefined): URL | null {
  try {
    const url = new URL(value ?? '')
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null
    url.hash = ''
    return url
  } catch {
    return null
  }
}

const TRACKING_PARAM = /^(?:utm_[a-z]+|fbclid|gclid|mc_cid|mc_eid|si|feature|ref)$/i

/**
 * A comparison key for "is this the same source?". Model-written links drift in
 * ways that don't change the destination: `www.`, a trailing slash, tracking
 * parameters, or YouTube's short `youtu.be/ID` form for `youtube.com/watch?v=ID`
 * (the Signal Room podcast briefs). Exact string equality rejected those.
 */
export function sourceKey(value: string | null | undefined): string | null {
  const url = sourceUrl(value)
  if (!url) return null
  const host = url.hostname.toLowerCase().replace(/^(?:www|m)\./, '')
  if (host === 'youtu.be' || host === 'youtube.com') {
    const id = host === 'youtu.be' ? url.pathname.slice(1).split('/')[0]
      : url.pathname === '/watch' ? url.searchParams.get('v')
      : url.pathname.match(/^\/(?:shorts|live|embed)\/([^/]+)/)?.[1]
    if (id) return `youtube:${id}`
  }
  const params = [...url.searchParams].filter(([key]) => !TRACKING_PARAM.test(key))
    .sort(([a], [b]) => a.localeCompare(b))
  const query = params.length ? '?' + new URLSearchParams(params).toString() : ''
  return `${host}${url.pathname.replace(/\/+$/, '')}${query}`
}

const sameSource = (href: string, key: string | null) => key !== null && sourceKey(href) === key

function links(tokens: Token[]) {
  const result: Tokens.Link[] = []
  marked.walkTokens(tokens, token => {
    if (token.type === 'link') result.push(token as Tokens.Link)
  })
  return result
}

function meaningfulTokens(markdown: string) {
  return marked.lexer(markdown).filter(token => token.type !== 'space' && token.type !== 'def')
}

const whyHeading = /^why this matters[.:]?$/i
const sourcesLine = /^\*Sources:\s[\s\S]+\*$/i
const genericAnchor = /^(?:sources?|here|links?|read more|click here|\d+)$/i

const BREAK_ONLY_LINE = /^[ \t]*(?:<br\s*\/?>[ \t]*)+$/i

/**
 * Locate the closing *Sources: …* line by text, not by markdown token: a model
 * (or an editor) often runs it straight on from the last paragraph, or puts a
 * `<br />` line above it, and markdown then folds it into that paragraph.
 */
function closingSources(markdown: string) {
  const text = markdown.trimEnd()
  const at = text.search(/(?:^|\n)[ \t]*\*Sources:[^\n]*(?:\n(?![ \t]*\n)[^\n]*)*$/)
  if (at < 0) return null
  const start = text[at] === '\n' ? at + 1 : at
  const line = text.slice(start).trim()
  if (!sourcesLine.test(line)) return null
  return { body: text.slice(0, start), line }
}

/**
 * Tidy a brief's closing Sources line so it renders and validates as one: drop
 * `<br>`-only lines just above it, give it its own paragraph, and rejoin
 * `[Name]` and `(url)` when a line break split them. Nothing else changes.
 */
export function tidyBriefSources(markdown: string) {
  const found = closingSources(markdown)
  if (!found) return markdown
  const lines = found.body.trimEnd().split('\n')
  while (lines.length && BREAK_ONLY_LINE.test(lines.at(-1)!)) lines.pop()
  const body = lines.join('\n').trimEnd()
  const line = found.line.replace(/\]\s*\n\s*\(/g, '](').replace(/\s*\n\s*/g, ' ')
  return body ? `${body}\n\n${line}` : line
}

function words(markdown: string) {
  const body = markdown.replace(/^#\s[^\n]*\n?/m, '')
    .replace(/\]\(<[^>]+>\)/g, ']')
    .replace(/https?:\/\/[^\s]+/g, '')
  return body.match(/[\p{L}\p{N}]+(?:['’–-][\p{L}\p{N}]+)*/gu)?.length ?? 0
}

/** Check the structure at publication, independent of how a draft was written. */
export function validateEditorialProtocol(type: ContentType, markdown: string, originalSource?: string | null) {
  if (type === 'brief') {
    const url = sourceUrl(originalSource)
    if (!url) throw new Error('An industry brief needs one valid original source URL.')
    // Neither an opening-paragraph link (dropped 2026-11-26) nor a closing
    // *Sources: …* line (dropped 2026-12-08) is required any more: owner's calls.
    // Generation still adds the Sources line when missing (ensureBriefSourcing),
    // but publishing no longer refuses a brief without one. The word count
    // leaves out a closing Sources line when there is one.
    const tidy = tidyBriefSources(markdown)
    const count = words(closingSources(tidy)?.body ?? tidy)
    // No minimum (owner's call, 2026-12-29): a floor made the writer pad thin news.
    if (count === 0) throw new Error('This brief has no text.')
    if (count > 450) throw new Error(`Keep industry briefs to 450 words. This brief has ${count} words.`)
  }

  if (type === 'analysis') {
    const tokens = meaningfulTokens(markdown)
    const last = tokens.at(-1)
    if (last?.type !== 'list') return
    const previous = tokens.at(-2)
    const namedSourceSection = previous?.type === 'heading' && /^(?:sources?|references|links|further reading)[.:]?$/i.test(previous.text.trim())
    const linkOnly = last.items.every((item: Tokens.ListItem) => {
      const cited = links(item.tokens)
      const remainder = cited.reduce((text, link) => text.replace(link.raw, ''), item.text)
      return cited.length > 0 && !/[\p{L}\p{N}]/u.test(remainder)
    })
    if (!namedSourceSection && !linkOnly) return
    const references = links([last])
    if (references.length && !references.every(link => /\.(?:pdf|docx?|odt)$/i.test(sourceUrl(link.href)?.pathname ?? ''))) {
      throw new Error('Place analysis citations naturally in body paragraphs. Reserve end lists for official documents.')
    }
  }
}

/**
 * Remove a "Why this matters" heading and the bullet list under it. Briefs used to
 * be required to carry one; the generic bullets read as automated aggregation, so
 * stored copy is cleaned at render time instead of rewriting the articles. A
 * heading followed by prose is real writing and is left alone.
 */
export function stripTakeaways(markdown: string) {
  const tokens = marked.lexer(markdown)
  let result = markdown
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]
    if (token.type !== 'heading' || !whyHeading.test(token.text.trim())) continue
    let next = i + 1
    while (tokens[next]?.type === 'space') next++
    const list = tokens[next]
    if (list?.type !== 'list') continue
    const from = result.indexOf(token.raw)
    const to = from < 0 ? -1 : result.indexOf(list.raw, from + token.raw.length)
    if (to < 0) continue
    result = `${result.slice(0, from).trimEnd()}\n\n${result.slice(to + list.raw.length).trimStart()}`.trim()
    i = next
  }
  return result
}

const escapeLinkText = (text: string) => text.replace(/([\\`*_{}\[\]<>!#|])/g, '\\$1')
const linkTarget = (url: URL) => url.href.replace(/\(/g, '%28').replace(/\)/g, '%29')

/**
 * Make a brief end with the *Sources: [Name](url)* line validateEditorialProtocol
 * requires. A generator is told to write it but doesn't always; this appends it
 * when missing (or replaces a Sources line that cites something else) and leaves
 * a brief that already has it untouched. The opening paragraph is never changed.
 */
export function ensureBriefSourcing(
  markdown: string,
  originalSource: string | null | undefined,
  sourceName?: string | null,
  { replaceFootnote = true }: { replaceFootnote?: boolean } = {},
) {
  const source = sourceUrl(originalSource)
  if (!source) return markdown
  const key = sourceKey(source.href)
  const name = sourceName?.trim() || domainToPublisher(source.hostname)
  const link = `[${escapeLinkText(name)}](${linkTarget(source)})`
  const credits = (found: Tokens.Link) => sameSource(found.href, key) && !genericAnchor.test(found.text.trim())
  const result = tidyBriefSources(markdown).trimEnd()
  const closing = closingSources(result)
  if (!closing) return `${result}\n\n*Sources: ${link}*`
  const cited = links(marked.lexer(closing.line))
  if (!replaceFootnote || (cited.length === 1 && credits(cited[0]))) return result
  return `${closing.body.trimEnd()}\n\n*Sources: ${link}*`
}

/** Briefs without a Sources line get one for their saved original source at render; the copy is not rewritten. */
export function presentBrief(markdown: string, originalSource: string | null) {
  const stripped = stripTakeaways(markdown)
  // Rendering never rewrites an existing Sources line: published copy may cite several.
  return sourceUrl(originalSource) ? ensureBriefSourcing(stripped, originalSource, null, { replaceFootnote: false }) : stripped
}
