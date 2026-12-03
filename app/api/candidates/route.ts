import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin, unauthorized, requireResearchSchema } from '@/lib/adminAuth'
import { createServiceClient } from '@/lib/supabase/server'
import { checked, descriptorForReview, type ResearchService } from '@/lib/research'
import { eventIdentity, mayAutoPublish } from '@/lib/eventMatching'
import { revalidateFactSurfaces } from '@/lib/revalidate'

const SUGGESTION_COLUMNS = 'id,title,question,rationale,candidate_ids,dismissed,pitch,created_at'

/**
 * Every open suggestion (one per broad topic), paged past PostgREST's row cap so none is hidden.
 * Topics folded into another are left out. `grouped` is false until 20261203_story_group_subjects.sql
 * is applied, when suggestions are listed the old way and nothing is grouped.
 */
async function openSuggestions(service: ResearchService) {
  const pageSize = 500
  const rows: Record<string, unknown>[] = []
  for (let offset = 0; ; offset += pageSize) {
    const page = await service.from('story_groups')
      .select(`${SUGGESTION_COLUMNS},previous_titles,updated_at`)
      .eq('dismissed', false).is('merged_into', null)
      .order('updated_at', { ascending: false }).order('id').range(offset, offset + pageSize - 1)
    if (page.error) {
      if (offset === 0 && ['42703', 'PGRST204'].includes(page.error.code || '')) break
      throw new Error(page.error.message)
    }
    rows.push(...(page.data || []))
    if ((page.data || []).length < pageSize) return { data: rows, grouped: true }
  }
  rows.length = 0
  for (let offset = 0; ; offset += pageSize) {
    const page = checked(await service.from('story_groups').select(SUGGESTION_COLUMNS)
      .eq('dismissed', false).order('created_at', { ascending: false }).order('id')
      .range(offset, offset + pageSize - 1)) || []
    rows.push(...page)
    if (page.length < pageSize) return { data: rows, grouped: false }
  }
}

export async function GET() {
  if (!(await requireAdmin())) return unauthorized()
  try {
    const service = createServiceClient()
    const schemaResponse = await requireResearchSchema(service)
    if (schemaResponse) return schemaResponse
    const [candidates, groups, events, compositions] = await Promise.all([
      service
        .from('source_candidates')
        .select(
          'id,title,source_url,source_name,source_feed_id,source_published_at,extracted_facts,quality,topics,entities,status,processing_status,review_reason,event_id,suggested_event_id,suggested_fact_id,reserved_by,created_at'
        )
        .order('created_at', { ascending: false })
        .limit(300),
      openSuggestions(service),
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
    const candidateRows = checked(candidates) || []
    const groupRows = groups.data as { candidate_ids: string[] }[]
    const listedIds = new Set(candidateRows.map(candidate => candidate.id))
    const olderIds = [...new Set(groupRows.flatMap(group => group.candidate_ids as string[]))]
      .filter(id => !listedIds.has(id))
    const suggestionSources = []
    for (let offset = 0; offset < olderIds.length; offset += 100) {
      const sources = checked(await service.from('source_candidates')
        .select('id,title,source_url,source_name,status')
        .in('id', olderIds.slice(offset, offset + 100))) || []
      suggestionSources.push(...sources)
    }
    return NextResponse.json({
      candidates: candidateRows,
      groups: groupRows,
      grouped: groups.grouped,
      suggestionSources,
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
    if (Array.isArray(b.group_ids)) {
      // Bulk dismiss from the Suggested articles list (checked rows, usually of a search).
      const ids = [...new Set(b.group_ids)]
      if (!ids.length || ids.length > 500 || ids.some(id => typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id)))
        return NextResponse.json({ error: 'Select 1–500 suggestions to dismiss' }, { status: 400 })
      checked(await service.from('story_groups').update({ dismissed: true }).in('id', ids as string[]))
    } else if (b.group_id) {
      checked(await service.from('story_groups').update({ dismissed: true }).eq('id', b.group_id))
    } else if (b.merge_from && b.merge_into) {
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
