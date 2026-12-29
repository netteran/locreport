import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin, unauthorized, requireResearchSchema } from '@/lib/adminAuth'
import { createServiceClient } from '@/lib/supabase/server'
import { checked } from '@/lib/research'
import { claimMigrationProblem, singleSourceMigrationProblem } from '@/lib/researchSchema'
import { BRIEF_FIELD_LIMITS, type BriefField } from '@/lib/compositionBrief'
type Params = { params: Promise<{ id: string }> }

export async function GET(_req: NextRequest, { params }: Params) {
  if (!(await requireAdmin())) return unauthorized()
  try {
    const { id } = await params
    const client = createServiceClient()
    const schemaResponse = await requireResearchSchema(client)
    if (schemaResponse) return schemaResponse
    const row = checked(
      await client.from('compositions').select('*,composition_sources(*)').eq('id', id).single()
    )
    row.composition_sources.sort(
      (a: { position: number }, b: { position: number }) => a.position - b.position
    )
    return NextResponse.json(row)
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 404 })
  }
}
export async function PATCH(req: NextRequest, { params }: Params) {
  if (!(await requireAdmin())) return unauthorized()
  try {
    const { id } = await params
    const b = await req.json()
    const service = createServiceClient()
    const schemaResponse = await requireResearchSchema(service)
    if (schemaResponse) return schemaResponse
    if (b.status === 'abandoned') {
      checked(await service.rpc('abandon_composition', { p_id: id }))
      return NextResponse.json({ ok: true })
    }
    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() }
    if ('candidate_ids' in b) {
      if (!Array.isArray(b.candidate_ids)) throw new Error('candidate_ids must be an array')
      if (b.candidate_ids.length > 8) throw new Error('Select at most 8 source candidates')
      const replacement = await service.rpc('replace_composition_sources', {
        p_id: id,
        p_candidates: b.candidate_ids
      })
      const migrationProblem = singleSourceMigrationProblem(replacement.error, b.candidate_ids.length) ||
        claimMigrationProblem(replacement.error, b.candidate_ids.length)
      if (migrationProblem) return NextResponse.json({ error: migrationProblem }, { status: 503 })
      checked(replacement)
    }
    for (const key of Object.keys(BRIEF_FIELD_LIMITS) as BriefField[]) {
      if (key in b) {
        if (typeof b[key] !== 'string' || b[key].length > BRIEF_FIELD_LIMITS[key])
          throw new Error(`Invalid ${key}`)
        patch[key] = b[key]
      }
    }
    if ('target_words' in b) {
      // No upper limit (owner's call, 2026-12-09): long, complex analyses are allowed.
      if (!Number.isInteger(b.target_words) || b.target_words < 600)
        throw new Error('Length must be at least 600 words')
      patch.target_words = b.target_words
    }
    const saved = await service
      .from('compositions')
      .update(patch)
      .eq('id', id)
      .in('status', ['editing', 'ready', 'failed'])
      .select('*')
      .maybeSingle()
    const problem = claimMigrationProblem(saved.error)
    if (problem) return NextResponse.json({ error: problem }, { status: 503 })
    const row = checked(saved)
    if (!row)
      return NextResponse.json(
        { error: 'Composition cannot be edited in its current state' },
        { status: 409 }
      )
    return NextResponse.json(row)
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 400 })
  }
}
