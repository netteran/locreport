// Prefilled "Share to X" posts for the admin. Nothing here talks to the X API
// or stores credentials: the button opens X's web intent in a new tab, the
// editor reviews the text there and presses Post themselves (owner's call,
// 2026-12-10, chosen over automated API posting).
import { articleHref, getContentType, type PostReference } from './contentTaxonomy'
import { splitSentences } from './utils'

export const X_POST_LIMIT = 280
/** X counts every link as 23 characters, whatever its real length (t.co wrapping). */
export const X_LINK_LENGTH = 23
const SITE = 'https://locreport.com'

/** Shorten to at most `max` characters, at a word boundary, ending in an ellipsis. */
export function clampForX(text: string, max: number): string {
  const clean = text.replace(/\s+/g, ' ').trim()
  if ([...clean].length <= max) return clean
  const chars = [...clean].slice(0, max - 1).join('')
  const cut = chars.lastIndexOf(' ')
  return `${(cut > max * 0.6 ? chars.slice(0, cut) : chars).replace(/[\s,;:.–—-]+$/, '')}…`
}

/** First sentence of the summary (falls back to the title), plus the article's locreport.com link. */
export function articleShareText(article: PostReference & { title: string; excerpt?: string | null }): string {
  const excerpt = article.excerpt?.replace(/\s+/g, ' ').trim() || ''
  const summary = splitSentences(excerpt)[0] || excerpt || article.title
  const url = `${SITE}${articleHref(article)}`
  // One space between summary and link.
  return `${clampForX(summary, X_POST_LIMIT - X_LINK_LENGTH - 1)} ${url}`
}

export const FACT_FLOW_URL = `${SITE}/fact-flow`

/** The fact's permalink: its anchor on /fact-flow (each entry is <article id={fact.id}>). */
export function factPermalink(id: string): string {
  return `${FACT_FLOW_URL}#${encodeURIComponent(id)}`
}

function factFooter(id: string): string {
  return `\n\n🔗 ${factPermalink(id)}\nMore facts on Fact Flow: ${FACT_FLOW_URL}`
}

/**
 * A fact post: the fact as it is, then its permalink and the Fact Flow page.
 * For X the fact is shortened at a word if needed: each link counts 23 and the 🔗 emoji 2.
 */
export function factShareText(fact: { id: string; content: string }, limit: number | null = X_POST_LIMIT): string {
  const footer = factFooter(fact.id)
  const text = fact.content.replace(/\s+/g, ' ').trim()
  if (limit === null) return text + footer
  const footerLength = [...footer.replace(/https?:\/\/\S+/g, 'x'.repeat(X_LINK_LENGTH))].length + 1 // 🔗 weighs 2
  return clampForX(text, limit - footerLength) + footer
}

export function xIntentUrl(text: string): string {
  return `https://x.com/intent/post?text=${encodeURIComponent(text)}`
}

/** Analyses and briefs can be shared; monthly reports are left out. */
export function isShareableArticle(article: Pick<PostReference, 'content_type' | 'article_type'>): boolean {
  const type = getContentType(article)
  return type === 'analysis' || type === 'brief'
}

// LinkedIn has no share URL that prefills text or picks a company page as the author, so the
// LinkedIn button copies the post text and opens the LocReport page's admin composer; the
// editor pastes the text there. The pasted locreport.com link brings LinkedIn's link preview.
export const LINKEDIN_COMPANY_SHARE_URL = 'https://www.linkedin.com/company/locreport/admin/page-posts/published/?share=true'
