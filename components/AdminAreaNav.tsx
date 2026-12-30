'use client'
import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import { Suspense, useEffect, useState } from 'react'
import { ADMIN_LINKS, ARTICLES_AREA, ARTICLE_LINKS, COLLECTION_AREA, COLLECTION_LINKS, activeAdminLink, activeAreaPage, type AdminLink } from '@/lib/adminNav'

export function AdminAreaNav() {
  const pathname = usePathname()
  const area = activeAdminLink(pathname)
  // Editor topics that have gathered enough evidence to write. Purely informational: a failed
  // request (or the topics migration not yet applied) simply shows no badge.
  const [readyTopics, setReadyTopics] = useState(0)
  useEffect(() => {
    let live = true
    fetch('/api/topics?summary=1').then(r => r.ok ? r.json() : null)
      .then(d => { if (live && d) setReadyTopics(d.ready || 0) }).catch(() => {})
    return () => { live = false }
  }, [pathname])
  const badge = readyTopics > 0 &&
    <span className="admin-badge" title={`${readyTopics} topic${readyTopics === 1 ? '' : 's'} ready to write`}>{readyTopics}</span>
  const pages = area === COLLECTION_AREA ? COLLECTION_LINKS : area === ARTICLES_AREA ? ARTICLE_LINKS : null
  return <>
    <nav className="admin-area-nav" aria-label="Admin areas">{ADMIN_LINKS.map(link =>
      <Link key={link.href} href={link.href} aria-current={area === link ? 'page' : undefined}>{link.label}
        {link === ARTICLES_AREA && badge}
      </Link>
    )}</nav>
    {pages && <Suspense fallback={<AreaPages label={area.label} pages={pages} active={activeAreaPage(pathname)} badge={badge} />}>
      <AreaPagesWithTab label={area.label} pages={pages} pathname={pathname} badge={badge} />
    </Suspense>}
    {area.href === '/admin/weekly' && <nav className="admin-subnav" aria-label="Newsletter pages"><Link href="/admin/weekly">Current edition</Link><Link href="/admin/digest-history">Sent editions</Link></nav>}
    {area.href === '/admin/monthly' && <nav className="admin-subnav" aria-label="Monthly briefing pages"><Link href="/admin/monthly">Create &amp; review</Link><Link href="/admin/reports">Briefings &amp; report images</Link><Link href="/reports/">Published briefings ↗</Link></nav>}
  </>
}

type AreaPagesProps = { label: string; pages: AdminLink[]; badge: React.ReactNode }
function AreaPagesWithTab({ pathname, ...props }: AreaPagesProps & { pathname: string }) {
  return <AreaPages {...props} active={activeAreaPage(pathname, useSearchParams().get('tab'))} />
}

/** The pages of one area, in the order the work happens. */
function AreaPages({ label, pages, active, badge }: AreaPagesProps & { active: string | null }) {
  return <nav className="admin-subnav" aria-label={`${label} pages`}>{pages.map(link =>
    <Link key={link.href} href={link.href} title={link.description} aria-current={active === link.href ? 'page' : undefined}>{link.label}
      {link.href === '/admin/claims' && badge}
    </Link>)}</nav>
}
