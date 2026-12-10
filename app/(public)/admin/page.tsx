import { AdminOperations } from '@/components/AdminOperations'
import { createServiceClient } from '@/lib/supabase/server'
import { FreshToShare } from './FreshToShare'

export const dynamic = 'force-dynamic'

export default function AdminDashboard() {
  return <div className="admin-dashboard">
    <header className="admin-dashboard__header"><div><h1>Dashboard</h1>
      <p className="admin-page__subtitle">Daily collection and data updates.</p></div></header>
    <section aria-labelledby="daily-title"><h2 id="daily-title">Daily operations</h2><AdminOperations area="daily" /></section>
    <FreshToShare db={createServiceClient()} />
  </div>
}
