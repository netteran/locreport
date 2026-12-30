'use client'
import { useMemo, useState } from 'react'
import Link from 'next/link'
import { CATEGORY_SHORT, DIRECTORY_CATEGORIES, type DirectoryEntry } from '@/lib/data/directory'
import { CompanyLogo } from './CompanyLogo'

/** Only what a card shows, so the cached page doesn't carry every full profile. */
export type DirectoryListing = Pick<DirectoryEntry,
  'name' | 'slug' | 'category' | 'description' | 'founded' | 'hq' | 'logo_url'>

interface Props {
  entries: DirectoryListing[]
  /** Already shown above, so left out of the plain listing but still searchable. */
  featuredSlugs: string[]
}

const SORT_OPTIONS = [
  { value: 'az',     label: 'A to Z' },
  { value: 'za',     label: 'Z to A' },
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
]

export function DirectoryClient({ entries, featuredSlugs }: Props) {
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('all')
  const [sort, setSort] = useState('az')

  const categories = useMemo(() => {
    const used = new Set(entries.map(e => e.category))
    return DIRECTORY_CATEGORIES.filter(c => used.has(c.value))
  }, [entries])

  const query = search.trim().toLowerCase()
  const filtering = query !== '' || category !== 'all'

  const results = useMemo(() => {
    const filtered = entries.filter(e =>
      (filtering || !featuredSlugs.includes(e.slug)) &&
      (category === 'all' || e.category === category) &&
      (!query || e.name.toLowerCase().includes(query) || e.description.toLowerCase().includes(query))
    )
    return filtered.sort((a, b) => {
      if (sort === 'az') return a.name.localeCompare(b.name)
      if (sort === 'za') return b.name.localeCompare(a.name)
      // An unknown founding year (0/null) sinks to the end either way.
      if (!a.founded || !b.founded) return (b.founded ? 1 : 0) - (a.founded ? 1 : 0)
      return sort === 'newest' ? b.founded - a.founded : a.founded - b.founded
    })
  }, [entries, featuredSlugs, filtering, query, category, sort])

  function reset() {
    setSearch('')
    setCategory('all')
  }

  return (
    <section aria-labelledby="dir-all-title">
      <div className="dir-list-head">
        <h2 id="dir-all-title" className="dir-section-title">All companies</h2>
        <p className="dir-count" role="status">
          {results.length} {results.length === 1 ? 'company' : 'companies'}
        </p>
      </div>

      <div className="dir-controls" role="search">
        <div className="dir-search-wrap">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
          </svg>
          <input
            type="search"
            className="dir-search"
            placeholder="Search tools and companies"
            value={search}
            onChange={e => setSearch(e.target.value)}
            aria-label="Search the directory"
          />
        </div>
        <select className="dir-select" value={category} onChange={e => setCategory(e.target.value)} aria-label="Category">
          <option value="all">All categories</option>
          {categories.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>
        <select className="dir-select" value={sort} onChange={e => setSort(e.target.value)} aria-label="Sort by">
          {SORT_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </div>

      {results.length === 0 ? (
        <div className="dir-empty">
          <p>No companies match your search.</p>
          <button type="button" onClick={reset}>Show all companies</button>
        </div>
      ) : (
        <div className="dir-grid">
          {results.map(entry => (
            <Link key={entry.slug} href={`/directory/${entry.slug}`} className="dir-card" prefetch={false}>
              <div className="dir-card-head">
                <CompanyLogo name={entry.name} src={entry.logo_url} />
                <div className="dir-card-title">
                  <h3 className="dir-card-name">{entry.name}</h3>
                  <p className="dir-meta">{CATEGORY_SHORT[entry.category] ?? entry.category}</p>
                </div>
              </div>
              <p className="dir-card-desc">{entry.description}</p>
              <p className="dir-meta">
                {[entry.hq, entry.founded ? `Est. ${entry.founded}` : ''].filter(Boolean).join(' · ')}
              </p>
            </Link>
          ))}
        </div>
      )}
    </section>
  )
}
