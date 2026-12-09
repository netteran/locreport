// Box-drawing, block and arrow characters: a code block made of these is a
// diagram (a flow chart drawn in text), not code.
const DIAGRAM_CHARS = /[─-▟←-⇿■-◿]/g

/**
 * Finishing touches on an article's rendered Markdown, for long-form pieces:
 * - every table sits in a scroll box, so a wide table scrolls sideways on a
 *   phone instead of crushing its columns or being cut off;
 * - a code block drawn with box characters is marked as a diagram, so it gets
 *   tight line spacing (the vertical lines join up) and shrinks to fit a phone.
 */
export function enhanceArticleHtml(html: string): string {
  return html
    .replace(/<table>/g, '<div class="post-table" role="region" aria-label="Table" tabindex="0"><table>')
    .replace(/<\/table>/g, '</table></div>')
    .replace(/<pre><code(?: class="[^"]*")?>([\s\S]*?)<\/code><\/pre>/g, (block, code: string) => {
      const marks = code.match(DIAGRAM_CHARS)?.length ?? 0
      if (marks < 12) return block
      const columns = Math.max(...decode(code).split('\n').map(line => [...line].length))
      return `<pre class="post-diagram" style="--diagram-cols:${columns}" role="img" aria-label="Diagram"><code>${code}</code></pre>`
    })
}

function decode(text: string) {
  return text.replace(/&(?:lt|gt|amp|quot|#39);/g, ' ')
}
