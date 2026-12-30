import { randomUUID } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin, unauthorized, requireResearchSchema } from '@/lib/adminAuth'
import { createServiceClient } from '@/lib/supabase/server'
import { checked } from '@/lib/research'
import { claimMigrationProblem, singleSourceMigrationProblem } from '@/lib/researchSchema'
import { BRIEF_FIELD_LIMITS, EDITORIAL_DIRECTION_LIMIT } from '@/lib/compositionBrief'

/** The editor's articles, newest first. `claim` is left out until its migration is applied. */
export async function GET() {
  if (!(await requireAdmin())) return unauthorized()
  try {
    const service = createServiceClient()
    const schemaResponse = await requireResearchSchema(service)
    if (schemaResponse) return schemaResponse
    const list = (columns: string) => service.from('compositions').select(columns)
      .neq('status', 'abandoned').order('created_at', { ascending: false }).limit(100)
    const columns = 'id,title,status,draft_id,last_error'
    let result = await list(`${columns},claim`)
    if (claimMigrationProblem(result.error)) result = await list(columns)
    return NextResponse.json({ compositions: checked(result) || [] })
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  const user = await requireAdmin()
  if (!user) return unauthorized()
  try {
    const body = await req.json()
    if ('angle' in body && (typeof body.angle !== 'string' || body.angle.length > EDITORIAL_DIRECTION_LIMIT))
      return NextResponse.json({ error: `Editorial direction must be text within ${EDITORIAL_DIRECTION_LIMIT} characters` }, { status: 400 })
    if ('claim' in body && (typeof body.claim !== 'string' || body.claim.length > BRIEF_FIELD_LIMITS.claim))
      return NextResponse.json({ error: `Your claim must be text within ${BRIEF_FIELD_LIMITS.claim} characters` }, { status: 400 })
    // No sources is fine: an article can start from the editor's claim and gather evidence later.
    const ids = [...new Set<string>(Array.isArray(body.candidate_ids) ? body.candidate_ids : [])]
    if (ids.length > 8)
      return NextResponse.json({ error: 'Select at most 8 source candidates' }, { status: 400 })
    const id = randomUUID()
    const service = createServiceClient()
    const schemaResponse = await requireResearchSchema(service)
    if (schemaResponse) return schemaResponse
    const reservation = await service.rpc('reserve_composition', { p_id: id, p_candidates: ids, p_user: user.id })
    const migrationProblem = singleSourceMigrationProblem(reservation.error, ids.length) || claimMigrationProblem(reservation.error, ids.length)
    if (migrationProblem) return NextResponse.json({ error: migrationProblem }, { status: 503 })
    checked(reservation)
    if (['title', 'angle', 'claim'].some(key => typeof body[key] === 'string')) {
      const saved = await service
        .from('compositions')
        .update({
          title: String(body.title || '').slice(0, 250),
          angle: body.angle || '',
          // Sent only when given, so creation keeps working until the claim migration is applied.
          ...(body.claim ? { claim: body.claim } : {})
        })
        .eq('id', id)
      const problem = claimMigrationProblem(saved.error)
      if (problem) {
        await service.rpc('abandon_composition', { p_id: id })
        return NextResponse.json({ error: problem }, { status: 503 })
      }
      checked(saved)
    }
    return NextResponse.json({ id }, { status: 201 })
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 409 })
  }
}
