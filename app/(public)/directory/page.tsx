import type { Metadata } from 'next'
import { fetchDirectoryEntries } from '@/lib/directory'
import { createPublicClient } from '@/lib/supabase/server'
import { featuredPlaces } from '@/lib/directoryFeatured'
import { readFeatured } from '@/lib/directoryFeaturedStore'
import { DirectoryClient, type DirectoryListing } from './DirectoryClient'
import { FeaturedCompanies } from './FeaturedCompanies'
import './directory.css'

// Only directory rows feed this page, and every directory edit revalidates it on
// demand (lib/revalidate.ts), so the window is a safety net. The page is ~400 KB,
// so each needless daily rebuild cost ~50 ISR write units.
export const revalidate = 604800

export const metadata: Metadata = {
  title: 'Language Technology Directory',
  description: 'Comprehensive directory of language technology tools — TMS platforms, CAT tools, AI translation engines, LSPs, interpreting platforms, and more.',
  alternates: { canonical: '/directory' },
}

async function getListings(): Promise<DirectoryListing[]> {
  const entries = await fetchDirectoryEntries(createPublicClient())
  return entries.map(({ name, slug, category, description, founded, hq, logo_url }) => (
    { name, slug, category, description, founded, hq, logo_url }
  ))
}

export default async function DirectoryPage() {
  const [entries, slugs] = await Promise.all([getListings(), readFeatured()])
  const featured = featuredPlaces(entries, slugs)

  return (
    <main className="container public-page dir-page">
      <header className="public-page-heading dir-hero">
        <h1>Language Technology Directory</h1>
        <p>The companies and tools behind translation, localization, interpreting and language AI.</p>
      </header>
      <FeaturedCompanies places={featured} />
      <DirectoryClient entries={entries} featuredSlugs={featured.flatMap(e => e ? [e.slug] : [])} />
    </main>
  )
}
