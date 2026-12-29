import { requireAdmin, unauthorized, requireResearchSchema } from '@/lib/adminAuth'
import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { revalidateFactSurfaces } from '@/lib/revalidate'
import { resolvePublicArticle } from '@/lib/articleLookup'
import { countAdminFacts, FACT_STATUSES, loadAdminFacts, type FactFilter } from '@/lib/adminFacts'
import { articleHref, type PostReference } from '@/lib/contentTaxonomy'

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const TIMESTAMP = /^\d{4}-\d\d-\d\dT[\d:.]+(Z|[+-]\d\d:\d\d)$/

/** One page of facts for /admin/fact-flow, plus the real totals per status. */
export async function GET(req: NextRequest) {
  if (!(await requireAdmin())) return unauthorized()
  const params = req.nextUrl.searchParams
  const status = params.get('status') ?? 'all'
  const created_at = params.get('after')
  const id = params.get('after_id')
  if (status !== 'all' && !(FACT_STATUSES as readonly string[]).includes(status))
    return NextResponse.json({ error: 'Unknown status' }, { status: 400 })
  // Both values go into a PostgREST filter string, so accept only their exact shapes.
  if ((created_at || id) && !(TIMESTAMP.test(created_at ?? '') && UUID.test(id ?? '')))
    return NextResponse.json({ error: 'Invalid page cursor' }, { status: 400 })
  try {
    const svc = createServiceClient()
    const [facts, counts] = await Promise.all([
      loadAdminFacts(svc, { status: status as FactFilter, after: created_at && id ? { created_at, id } : undefined }),
      countAdminFacts(svc),
    ])
    return NextResponse.json({ facts, counts })
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Could not load facts' }, { status: 500 })
  }
}

/**
 * Rejects every pending fact at once: `{ action: 'reject_pending', through }`. `through` is the newest
 * pending fact the editor had on screen, so one that arrives while they confirm stays pending.
 * Pending facts are never public, so no cached page needs invalidating.
 */
export async function PATCH(req: NextRequest) {
  if (!(await requireAdmin())) return unauthorized()
  const body = await req.json().catch(() => null)
  if (body?.action !== 'reject_pending') return NextResponse.json({ error: 'Unknown action' }, { status: 400 })
  if (typeof body.through !== 'string' || !TIMESTAMP.test(body.through))
    return NextResponse.json({ error: 'Invalid cutoff time' }, { status: 400 })
  const svc = createServiceClient()
  const schemaResponse = await requireResearchSchema(svc)
  if (schemaResponse) return schemaResponse
  const { error, count } = await svc.from('facts').update({ status: 'rejected' }, { count: 'exact' })
    .eq('status', 'pending').lte('created_at', body.through)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ rejected: count ?? 0 })
}

export async function POST(req: NextRequest) {
  if (!(await requireAdmin())) return unauthorized()

  const body = await req.json()
  const content = typeof body.content === 'string' ? body.content.trim() : ''
  const source_url = typeof body.source_url === 'string' ? body.source_url.trim() || null : null
  const source_name = typeof body.source_name === 'string' ? body.source_name.replace(/\s+/g, ' ').trim() || null : null
  const slug = typeof body.slug === 'string' ? body.slug.trim() || null : null

  if (!content) return NextResponse.json({ error: 'content is required' }, { status: 400 })
  if (source_name && source_name.length > 200) return NextResponse.json({ error: 'Source text must be 200 characters or fewer' }, { status: 400 })
  if (source_url) {
    try { const url = new URL(source_url); if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw new Error() }
    catch { return NextResponse.json({ error: 'Use a valid http or https source URL' }, { status: 400 }) }
  }

  const svc = createServiceClient()
  let article: (PostReference & { id: string }) | null = null

  if (slug) {
    const { data: exact } = await svc.from('articles')
      .select('id,slug,article_type,content_type,content_slug').eq('slug', slug).maybeSingle()
    article = exact ?? await resolvePublicArticle([slug]).catch(() => null)
    if (!article)
      return NextResponse.json({ error: 'Article not found for that slug' }, { status: 404 })
  }

  const schemaResponse = await requireResearchSchema(svc)
  if (schemaResponse) return schemaResponse
  const { data, error } = await svc
    .from('facts')
    .insert({ content, source_url, source_name, article_id: article?.id ?? null, category: 'news', status: 'pending' })
    .select('*')
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  // New manual facts await an explicit Publish action, independently of article links.
  revalidateFactSurfaces()

  return NextResponse.json({ ...data, articles: article ? [{ slug: article.slug, href: articleHref(article) }] : null }, { status: 201 })
}
