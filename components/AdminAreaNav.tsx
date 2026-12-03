'use client'
import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import { Suspense, useEffect, useState } from 'react'
import { ADMIN_LINKS, ARTICLE_STAGES, activeAdminLink, activeArticleLink, candidateTabHref } from '@/lib/adminNav'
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
  return <>
    <nav className="admin-area-nav" aria-label="Admin areas">{ADMIN_LINKS.map(link =>
      <Link key={link.href} href={link.href} aria-current={area.href === link.href ? 'page' : undefined}>{link.label}
        {link.href === '/admin/candidates' && readyTopics > 0 &&
          <span className="admin-badge" title={`${readyTopics} topic${readyTopics === 1 ? '' : 's'} ready to write`}>{readyTopics}</span>}
      </Link>
    )}</nav>
    {area.href === '/admin/candidates' && <Suspense fallback={<ArticleMenu pathname={pathname} tab={null} readyTopics={readyTopics} />}>
      <ArticleMenuWithTab pathname={pathname} readyTopics={readyTopics} />
    </Suspense>}
    {area.href === '/admin/weekly' && <nav className="admin-subnav" aria-label="Newsletter pages"><Link href="/admin/weekly">Current edition</Link><Link href="/admin/digest-history">Sent editions</Link></nav>}
    {area.href === '/admin/monthly' && <nav className="admin-subnav" aria-label="Monthly briefing pages"><Link href="/admin/monthly">Create &amp; review</Link><Link href="/admin/reports">Briefings &amp; report images</Link><Link href="/reports/">Published briefings ↗</Link></nav>}
  </>
}

function ArticleMenuWithTab({ pathname, readyTopics }: { pathname: string; readyTopics: number }) {
  return <ArticleMenu pathname={pathname} tab={useSearchParams().get('tab')} readyTopics={readyTopics} />
}

/** The Articles creation menu: one row per workflow stage, in the order the work happens. */
function ArticleMenu({ pathname, tab, readyTopics }: { pathname: string; tab: string | null; readyTopics: number }) {
  const active = activeArticleLink(pathname, tab)
  return <nav className="admin-workflow" aria-label="Article workflow">
    {ARTICLE_STAGES.map((stage, i) => <div key={stage.label} className="admin-workflow__stage">
      <span className="admin-workflow__label"><span aria-hidden="true">{i + 1}</span>{stage.label}</span>
      <div className="admin-workflow__links">{stage.links.map(link =>
        <Link key={link.href} href={link.href} title={link.description} aria-current={active === link.href ? 'page' : undefined}>{link.label}
          {link.href === candidateTabHref('topics') && readyTopics > 0 &&
            <span className="admin-badge" title={`${readyTopics} topic${readyTopics === 1 ? '' : 's'} ready to write`}>{readyTopics}</span>}
        </Link>)}</div>
    </div>)}
  </nav>
}
