import Link from 'next/link'
import type { SupabaseClient } from '@supabase/supabase-js'

/** Dashboard line: only what needs the editor right now, each linking to where it is handled. */
export async function WaitingForYou({ db }: { db: SupabaseClient }) {
  const count = { count: 'exact', head: true } as const
  const [drafts, articles, topics, facts, sources] = await Promise.all([
    db.from('drafts').select('id', count).in('status', ['pending', 'rerun']).eq('research_only', false),
    db.from('compositions').select('id', count).in('status', ['editing', 'failed']),
    db.from('editorial_topics').select('id', count).eq('status', 'ready'),
    db.from('facts').select('id', count).eq('status', 'pending'),
    db.from('rss_sources').select('id', count).eq('active', true).neq('kind', 'podcast').not('last_fetch_error', 'is', null),
  ])
  const items = [
    { result: drafts, one: 'draft to review', many: 'drafts to review', href: '/admin/drafts' },
    { result: articles, one: 'article in progress', many: 'articles in progress', href: '/admin/claims' },
    { result: topics, one: 'topic ready to write', many: 'topics ready to write', href: '/admin/claims#topics' },
    { result: facts, one: 'fact to check', many: 'facts to check', href: '/admin/fact-flow' },
    { result: sources, one: 'source failing', many: 'sources failing', href: '/admin/sources' },
  ]
  const waiting = items.filter(item => item.result.count)
  const failed = items.filter(item => item.result.error)
  return <section aria-labelledby="waiting-title">
    <h2 id="waiting-title">Waiting for you</h2>
    {waiting.length > 0 && <div className="admin-waiting">{waiting.map(({ result, one, many, href }) =>
      <Link key={many} href={href}><strong>{result.count}</strong> {result.count === 1 ? one : many}</Link>)}</div>}
    {!waiting.length && !failed.length && <p className="admin-waiting__none">Nothing right now.</p>}
    {failed.length > 0 && <p className="admin-waiting__none" role="alert">Could not check: {failed.map(item => item.many).join(', ')}.</p>}
  </section>
}
