import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin, unauthorized, requireResearchSchema } from '@/lib/adminAuth'
import { createServiceClient } from '@/lib/supabase/server'
import { checked, descriptorForReview, type ResearchService } from '@/lib/research'
import { candidateMatches, searchTerms } from '@/lib/candidateFilters'
import type { SourceCandidate } from '@/lib/researchTypes'
import { eventIdentity, mayAutoPublish } from '@/lib/eventMatching'
import { revalidateFactSurfaces } from '@/lib/revalidate'

const CANDIDATE_COLUMNS =
  'id,title,source_url,source_name,source_feed_id,source_published_at,extracted_facts,quality,topics,entities,status,processing_status,review_reason,event_id,suggested_event_id,suggested_fact_id,reserved_by,created_at'

/**
 * Search the whole evidence pool, not only the latest 300 the page loads. Postgres narrows by
 * substring in the title, publisher or evidence; candidateMatches() then applies the page's own
 * word-start rule, so "AI" does not return every source containing "said".
 */
async function searchPool(service: ResearchService, query: string) {
  // Characters with a meaning in PostgREST filters or LIKE patterns never reach the query.
  const terms = searchTerms(query).map(term => term.replace(/[^\p{L}\p{N}-]/gu, '')).filter(Boolean).slice(0, 6)
  if (!terms.length) return []
  const found: SourceCandidate[] = []
  for (let offset = 0; offset < 2000 && found.length < 100; offset += 500) {
    let request = service.from('source_candidates').select(CANDIDATE_COLUMNS)
    for (const term of terms)
      request = request.or(`title.ilike.%${term}%,source_name.ilike.%${term}%,extracted_facts.ilike.%${term}%`)
    const rows = (checked(
      await request.order('created_at', { ascending: false }).order('id').range(offset, offset + 499)
    ) || []) as SourceCandidate[]
    found.push(...rows.filter(row => candidateMatches(row, terms.join(' '))))
    if (rows.length < 500) break
  }
  return found.slice(0, 100)
}

export async function GET(req: NextRequest) {
  if (!(await requireAdmin())) return unauthorized()
  try {
    const service = createServiceClient()
    const schemaResponse = await requireResearchSchema(service)
    if (schemaResponse) return schemaResponse
    const query = req.nextUrl.searchParams.get('q')?.trim().slice(0, 200)
    if (query) return NextResponse.json({ candidates: await searchPool(service, query) })
    const [candidates, events, compositions] = await Promise.all([
      service
        .from('source_candidates')
        .select(CANDIDATE_COLUMNS)
        .order('created_at', { ascending: false })
        .limit(300),
      service
        .from('industry_events')
        .select('id,headline,stage,review_required')
        .order('created_at', { ascending: false })
        .limit(300),
      service
        .from('compositions')
        .select('id,title,status,draft_id,last_error')
        .neq('status', 'abandoned')
        .order('created_at', { ascending: false })
        .limit(100)
    ])
    return NextResponse.json({
      candidates: checked(candidates) || [],
      events: checked(events),
      compositions: checked(compositions)
    })
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 })
  }
}

export async function PATCH(req: NextRequest) {
  if (!(await requireAdmin())) return unauthorized()
  try {
    const b = await req.json()
    const service = createServiceClient()
    const schemaResponse = await requireResearchSchema(service)
    if (schemaResponse) return schemaResponse
if (b.merge_from && b.merge_into) {
      checked(
        await service.rpc('merge_industry_events', { p_from: b.merge_from, p_into: b.merge_into })
      )
      revalidateFactSurfaces()
    } else if (b.id && (b.event_id || b.legacy_fact_id || b.new_event === true)) {
      const candidate = checked(
        await service.from('source_candidates').select('*').eq('id', b.id).single()
      )
      const event = await descriptorForReview(candidate)
      if (!event.newsworthy || !event.headline)
        throw new Error('This source has no qualifying current news event')
      // A separately confirmed event follows the usual source and eligibility gates.
      checked(
        await service.rpc('record_candidate_event', {
          p_candidate: b.id,
          p_event: b.new_event ? null : b.event_id || null,
          p_legacy_fact: b.new_event ? null : b.legacy_fact_id || null,
          p_identity:
            eventIdentity(event, candidate.source_published_at) +
            (b.new_event ? `:reviewed:${candidate.id}` : ''),
          p_descriptor: event,
          p_relation: b.new_event ? 'new' : 'same',
          p_auto_eligible: b.new_event === true && mayAutoPublish(event, candidate.source_published_at, candidate.quality)
        })
      )
      revalidateFactSurfaces()
    } else if (b.id && ['available', 'dismissed'].includes(b.status)) {
      const result = checked(
        await service
          .from('source_candidates')
          .update({ status: b.status })
          .eq('id', b.id)
          .in('status', ['available', 'dismissed', 'used'])
          .select('id')
      )
      if (!result?.length)
        return NextResponse.json(
          { error: 'Reserved or used sources cannot be dismissed' },
          { status: 409 }
        )
    } else return NextResponse.json({ error: 'Invalid candidate action' }, { status: 400 })
    return NextResponse.json({ ok: true })
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 400 })
  }
}
