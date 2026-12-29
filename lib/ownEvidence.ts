import { evidenceLinks } from '@/lib/compositionBrief'
import { fetchArticleSource } from '@/lib/rss'
import { domainToPublisher } from '@/lib/utils'

export interface LinkedEvidence { url: string; publisher: string | null; evidence: string }

/** A page shorter than this is a cookie wall, a login page or a script shell, not an article. */
const MIN_READABLE = 400

/**
 * Read the pages the editor linked in "Your own evidence". A page that cannot be read is
 * reported by its address, so the editor can paste the relevant part instead.
 */
export async function readOwnLinks(text: string): Promise<{ read: LinkedEvidence[]; unread: string[] }> {
  const read: LinkedEvidence[] = [], unread: string[] = []
  const pages = await Promise.all(evidenceLinks(text).map(async url => ({ url, page: await fetchArticleSource(url) })))
  for (const { url, page } of pages) {
    if (page && page.text.length >= MIN_READABLE) read.push({ url, publisher: domainToPublisher(new URL(page.url).hostname), evidence: page.text })
    else unread.push(url)
  }
  return { read, unread }
}
