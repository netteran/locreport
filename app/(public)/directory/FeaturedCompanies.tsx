import Link from 'next/link'
import { CATEGORY_SHORT } from '@/lib/data/directory'
import { CompanyLogo } from './CompanyLogo'
import type { DirectoryListing } from './DirectoryClient'

function Placeholder() {
  return (
    <div className="dir-feature dir-feature--empty">
      <span className="dir-logo dir-logo--empty" aria-hidden="true">
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 21V5a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v16M15 10h4a1 1 0 0 1 1 1v10M2.5 21h19M8 8h3M8 12h3M8 16h3" />
        </svg>
      </span>
      <div className="dir-feature-body">
        <h3 className="dir-feature-name">Company name</h3>
        <p className="dir-meta">Category · Headquarters</p>
        <p className="dir-feature-desc">A featured company will be introduced here, with a short look at what it does and who it works with.</p>
      </div>
    </div>
  )
}

export function FeaturedCompanies({ places }: { places: (DirectoryListing | null)[] }) {
  return (
    <section className="dir-featured" aria-labelledby="dir-featured-title">
      <h2 id="dir-featured-title" className="dir-section-title">Featured companies</h2>
      <div className="dir-featured-grid">
        {places.map((entry, i) => entry ? (
          <Link key={entry.slug} href={`/directory/${entry.slug}`} className="dir-feature">
            <CompanyLogo name={entry.name} src={entry.logo_url} eager />
            <div className="dir-feature-body">
              <h3 className="dir-feature-name">{entry.name}</h3>
              <p className="dir-meta">{[CATEGORY_SHORT[entry.category] ?? entry.category, entry.hq].filter(Boolean).join(' · ')}</p>
              <p className="dir-feature-desc">{entry.description}</p>
              <span className="dir-feature-more">View profile</span>
            </div>
          </Link>
        ) : <Placeholder key={`empty-${i}`} />)}
      </div>
    </section>
  )
}
