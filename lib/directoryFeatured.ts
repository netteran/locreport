import type { DirectoryEntry } from '@/lib/data/directory'

// The two featured places at the top of /directory. Put a directory slug in a
// place to feature that company; null shows a placeholder card instead.
export const FEATURED_COMPANIES: readonly [string | null, string | null] = [null, null]

/**
 * Resolve the featured places against the directory. An unknown slug falls back
 * to the placeholder, and a slug used twice only fills its first place.
 */
export function featuredEntries<T extends Pick<DirectoryEntry, 'slug'>>(
  entries: T[],
  slugs: readonly (string | null)[] = FEATURED_COMPANIES
): (T | null)[] {
  return slugs.map((slug, i) =>
    slug && slugs.indexOf(slug) === i ? entries.find(e => e.slug === slug) ?? null : null
  )
}
