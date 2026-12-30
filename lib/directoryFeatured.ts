import type { DirectoryEntry } from '@/lib/data/directory'

// The two featured places at the top of /directory, ticked on /admin/directory.
// The slugs live in `settings` as a JSON array rather than as a column on the
// `directory` table, because curated companies in lib/data/directory.ts have no
// row there until they are edited. Client-safe: reads are in directoryFeaturedStore.ts.
export const FEATURED_KEY = 'directory_featured'
export const FEATURED_LIMIT = 2

export function parseFeatured(value: string | null | undefined): string[] {
  try {
    const parsed: unknown = JSON.parse(value || '[]')
    if (!Array.isArray(parsed)) return []
    return [...new Set(parsed.filter((s): s is string => typeof s === 'string' && s !== ''))]
  } catch {
    return []
  }
}

/** The places in order; null is an empty one, shown as a placeholder. */
export function featuredPlaces<T extends Pick<DirectoryEntry, 'slug'>>(entries: T[], slugs: string[]): (T | null)[] {
  const found = slugs.flatMap(slug => entries.find(e => e.slug === slug) ?? []).slice(0, FEATURED_LIMIT)
  return Array.from({ length: FEATURED_LIMIT }, (_, i) => found[i] ?? null)
}

/**
 * The list after ticking or unticking one company, or null when every place is
 * taken. Companies no longer in the directory are dropped, so they can't hold a place.
 */
export function toggleFeatured(slugs: string[], slug: string, on: boolean, known: string[]): string[] | null {
  const rest = slugs.filter(s => s !== slug && known.includes(s))
  if (!on) return rest
  if (slugs.includes(slug)) return slugs.filter(s => known.includes(s))
  return rest.length >= FEATURED_LIMIT ? null : [...rest, slug]
}
