import type { SourceCandidate } from './researchTypes'

export function publisherName(candidate: Pick<SourceCandidate, 'source_name'>): string {
  return candidate.source_name?.trim() || 'Unknown publisher'
}

/** Every search term starts a word in the title, publisher, topics, entities or evidence. */
export function candidateMatches(c: Pick<SourceCandidate, 'title' | 'source_name' | 'topics' | 'entities' | 'extracted_facts'>, query: string): boolean {
  return matchesAllTerms([c.title, publisherName(c), ...c.topics, ...c.entities, c.extracted_facts ?? ''].join(' '), query)
}

export function filterCandidates(candidates: SourceCandidate[], filters: {
  status: string; query: string; publisher: string; dateFrom: string; dateTo: string; sort: string
}): SourceCandidate[] {
  const { status, publisher, dateFrom, dateTo, sort } = filters
  return candidates.filter(c => {
    const date = c.source_published_at?.slice(0, 10)
    return (status === 'all' || c.status === status) &&
      (!publisher || publisherName(c) === publisher) &&
      (!dateFrom || (!!date && date >= dateFrom)) &&
      (!dateTo || (!!date && date <= dateTo)) &&
      candidateMatches(c, filters.query)
  }).sort((a, b) => {
    if (sort === 'collected-desc') return b.created_at.localeCompare(a.created_at)
    // Keep undated sources last in either publication-date direction.
    if (!a.source_published_at) return b.source_published_at ? 1 : 0
    if (!b.source_published_at) return -1
    const difference = Date.parse(a.source_published_at) - Date.parse(b.source_published_at)
    return sort === 'published-asc' ? difference : -difference
  })
}

/** Search terms, separated by spaces or "+" ("cost+AI+hidden"), lowercased. */
export function searchTerms(query: string): string[] {
  return query.toLowerCase().split(/[\s+]+/).filter(Boolean)
}

/**
 * True when every term starts a word somewhere in `text`, so "cost" finds "costs" but
 * "ai" does not match inside "said". An empty query matches everything.
 */
export function matchesAllTerms(text: string, query: string): boolean {
  const haystack = text.toLowerCase()
  return searchTerms(query).every(term => {
    const escaped = term.replace(/[.*?^${}()|[\]\\]/g, '\\$&')
    return new RegExp(`(^|[^\\p{L}\\p{N}])${escaped}`, 'u').test(haystack)
  })
}

/** Search every collected source on the server (admin pages only). */
export async function searchEvidence(query: string): Promise<SourceCandidate[]> {
  const response = await fetch(`/api/candidates?q=${encodeURIComponent(query.trim())}`)
  const data = await response.json()
  if (!response.ok) throw new Error(data.error || 'Could not search the evidence pool')
  return data.candidates
}
