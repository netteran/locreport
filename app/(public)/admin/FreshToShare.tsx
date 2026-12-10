import Link from 'next/link'
import type { SupabaseClient } from '@supabase/supabase-js'
import { ShareActions } from '@/components/ShareActions'
import { articleHref } from '@/lib/contentTaxonomy'
import { articleShareText, factPermalink, factShareText } from '@/lib/xShare'

const PER_COLUMN = 6
const ARTICLE_FIELDS = 'id,title,slug,excerpt,published_at,article_type,content_type,content_slug'

type Item = { id: string; title: string; href: string; date: string | null; xText: string; linkedinText: string; editHref: string }
type Column = { key: string; label: string; allHref: string; items: Item[]; error?: string }

function dayLabel(iso: string | null): string {
  return iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'Europe/Warsaw' }) : ''
}

async function loadColumns(db: SupabaseClient): Promise<Column[]> {
  const recent = () => db.from('articles').select(ARTICLE_FIELDS)
  const [facts, briefs, analyses, reports] = await Promise.all([
    db.from('facts').select('id,content,published_at,created_at').eq('status', 'published')
      .order('published_at', { ascending: false }).limit(PER_COLUMN),
    recent().eq('content_type', 'brief').order('published_at', { ascending: false }).limit(PER_COLUMN),
    recent().eq('content_type', 'analysis').order('published_at', { ascending: false }).limit(PER_COLUMN),
    recent().or('article_type.eq.monthly-summary,content_type.eq.report').order('published_at', { ascending: false }).limit(PER_COLUMN),
  ])

  type ArticleRow = { id: string; title: string; slug: string; excerpt: string | null; published_at: string | null; article_type: string | null; content_type: 'brief' | 'analysis' | 'report' | null; content_slug: string | null }
  const articleItems = (rows: ArticleRow[] | null): Item[] => (rows ?? []).map(a => {
    const text = articleShareText(a)
    return { id: a.id, title: a.title, href: articleHref(a), date: a.published_at, xText: text, linkedinText: text,
      editHref: a.article_type === 'monthly-summary' ? `/admin/monthly/articles/${a.id}` : `/admin/articles/${a.id}` }
  })
  const factItems: Item[] = (facts.data ?? []).map((f: { id: string; content: string; published_at: string | null; created_at: string }) => ({
    id: f.id, title: f.content, href: factPermalink(f.id), date: f.published_at ?? f.created_at,
    xText: factShareText(f), linkedinText: factShareText(f, null), editHref: '/admin/fact-flow',
  }))

  return [
    { key: 'facts', label: 'Facts', allHref: '/admin/fact-flow', items: factItems, error: facts.error?.message },
    { key: 'briefs', label: 'Briefs', allHref: '/admin/articles', items: articleItems(briefs.data as ArticleRow[] | null), error: briefs.error?.message },
    { key: 'analysis', label: 'Analysis', allHref: '/admin/articles', items: articleItems(analyses.data as ArticleRow[] | null), error: analyses.error?.message },
    { key: 'reports', label: 'Reports', allHref: '/admin/monthly', items: articleItems(reports.data as ArticleRow[] | null), error: reports.error?.message },
  ]
}

/** Dashboard panel: the latest published items of each kind, each with X and LinkedIn share buttons. */
export async function FreshToShare({ db }: { db: SupabaseClient }) {
  const columns = await loadColumns(db)
  return (
    <section className="fresh-share" aria-labelledby="fresh-share-title">
      <div className="fresh-share__head">
        <h2 id="fresh-share-title">Fresh to share</h2>
        <p>X opens a ready post. LinkedIn copies the post and opens the LocReport page, where you paste it.</p>
      </div>
      <div className="fresh-share__grid">
        {columns.map(col => (
          <div key={col.key} className="fresh-share__col" data-kind={col.key}>
            <div className="fresh-share__col-head">
              <h3>{col.label}</h3>
              <Link href={col.allHref}>All</Link>
            </div>
            {col.error ? <p className="fresh-share__empty" role="alert">Could not load: {col.error}</p>
              : col.items.length === 0 ? <p className="fresh-share__empty">Nothing published yet.</p>
              : <ol>{col.items.map(item => (
                <li key={item.id}>
                  <a href={item.href} target="_blank" rel="noopener noreferrer" className="fresh-share__title">{item.title}</a>
                  <div className="fresh-share__meta">
                    <time dateTime={item.date ?? undefined}>{dayLabel(item.date)}</time>
                    <ShareActions xText={item.xText} linkedinText={item.linkedinText} />
                  </div>
                </li>
              ))}</ol>}
          </div>
        ))}
      </div>
    </section>
  )
}
