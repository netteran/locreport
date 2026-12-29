import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin, unauthorized, requireResearchSchema } from '@/lib/adminAuth'
import { createServiceClient } from '@/lib/supabase/server'
import { checked } from '@/lib/research'
import { checkClaim } from '@/lib/claimCheck'
import { readOwnLinks } from '@/lib/ownEvidence'
import type { Composition } from '@/lib/researchTypes'

export const maxDuration = 120

/** Argue with the saved claim before an article is written. Advice only: nothing is stored or changed. */
export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await requireAdmin())) return unauthorized()
  try {
    const { id } = await params
    const service = createServiceClient()
    const schemaResponse = await requireResearchSchema(service)
    if (schemaResponse) return schemaResponse
    const composition = checked(
      await service.from('compositions').select('*,composition_sources(*)').eq('id', id).single()
    ) as Composition
    if (!composition.claim?.trim()) return NextResponse.json({ error: 'Write your claim first' }, { status: 400 })
    composition.composition_sources?.sort((a, b) => a.position - b.position)
    const { read, unread } = await readOwnLinks(composition.own_evidence || '')
    return NextResponse.json({ ...(await checkClaim(composition, read)), unread_links: unread })
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 })
  }
}
