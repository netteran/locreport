import Link from 'next/link'
import { AdminOperations } from '@/components/AdminOperations'
import { ARTICLE_LINKS } from '@/lib/adminNav'
import { createServiceClient } from '@/lib/supabase/server'
import { FreshToShare } from './FreshToShare'
import { WaitingForYou } from './WaitingForYou'

export const dynamic = 'force-dynamic'

export default function AdminDashboard() {
  const db = createServiceClient()
  return <div className="admin-dashboard">
    <header className="admin-dashboard__header"><h1>Dashboard</h1></header>
    <WaitingForYou db={db} />
    <section aria-labelledby="new-article-title" className="mb-7"><h2 id="new-article-title">New article</h2>
      <div className="admin-new-article">{ARTICLE_LINKS.slice(0, 3).map(link =>
        <Link key={link.href} href={link.href} title={link.description}>{link.label}</Link>)}</div>
    </section>
    <section aria-labelledby="daily-title"><h2 id="daily-title">Daily updates</h2><AdminOperations area="daily" /></section>
    <FreshToShare db={db} />
  </div>
}
