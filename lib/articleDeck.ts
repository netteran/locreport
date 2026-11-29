// The article header shows the excerpt as a deck under the title. Most briefs
// and analysis pieces were generated with the excerpt taken from the opening
// paragraph, so the reader saw the same text twice in a row. The deck is only
// shown when it adds something the opening paragraph doesn't already say.

function plainText(markdown: string): string {
  return markdown
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')            // images
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')          // links → text
    .replace(/<[^>]+>/g, '')                          // HTML tags
    .replace(/&[a-z]+;|&#\d+;/gi, ' ')                // entities
    .replace(/[…]|\.{3}/g, ' ')                       // ellipses
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')                 // punctuation, markup, quotes
    .trim()
}

/** First prose paragraph of a markdown body (headings, images, rules and quotes skipped). */
function leadParagraph(markdown: string): string {
  for (const block of markdown.split(/\n\s*\n/)) {
    const text = block.trim()
    if (!text) continue
    if (/^(#{1,6}\s|!\[|[-*_]{3,}\s*$|>|```|\||<(figure|img|div)\b)/.test(text)) continue
    return text
  }
  return ''
}

/**
 * True when the excerpt repeats the article's opening paragraph — the same
 * text, the first sentence(s) of it, a truncated copy, or a copy with the
 * section heading above it run in — so the deck should
 * be left out. Short excerpts never count, so a genuine one-line dek survives.
 */
export function excerptRepeatsLead(excerpt: string | null | undefined, body: string): boolean {
  const deck = plainText(excerpt ?? '')
  if (deck.length < 40) return false
  const lead = plainText(leadParagraph(body))
  if (lead.startsWith(deck)) return true
  // An excerpt spanning more than the lead, or one cut from the raw body with
  // a section heading run into the lead, must repeat the body's opening text
  // in full; a deck that merely starts with the lead keeps its unique part.
  return plainText(body.slice(0, deck.length * 3)).startsWith(deck)
}
