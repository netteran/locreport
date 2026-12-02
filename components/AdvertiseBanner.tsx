import Link from 'next/link'

/**
 * Thin house strip at the very top of the homepage (between the site menu and
 * the story filter tabs), offering the space to sponsors. Plain markup, no ad
 * script: it renders into the cached homepage at no runtime cost. Replace its
 * copy and link with the sponsor's once one is booked.
 */
export function AdvertiseBanner() {
  return (
    <aside className="advertise-strip" aria-label="Advertise on LocReport">
      <span className="advertise-strip__label">Advertise</span>
      <span className="advertise-strip__copy">
        Reach localization and language-technology decision-makers on LocReport.
      </span>
      <span className="advertise-strip__copy advertise-strip__copy--short">Your brand here</span>
      <Link className="advertise-strip__cta" href="/contact?subject=Advertising%20on%20LocReport">
        Advertise with us <span aria-hidden="true">→</span>
      </Link>
    </aside>
  )
}
