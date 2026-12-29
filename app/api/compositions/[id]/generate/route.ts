import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin, unauthorized, requireResearchSchema } from '@/lib/adminAuth'
import { createServiceClient } from '@/lib/supabase/server'
import { checked } from '@/lib/research'
import { DEFAULT_SYNTHESIS_PROMPT, synthesisInput } from '@/lib/synthesis'
import { validateSourceCitations } from '@/lib/eventMatching'
import { getOpenAI } from '@/lib/openai'
import { slugify, uniqueSlug } from '@/lib/slugify'
import type { Composition } from '@/lib/researchTypes'
import { randomUUID } from 'node:crypto'
import { EDITORIAL_STYLE_GUIDANCE } from '@/lib/prompts'
import { writeWithNaturalLinks } from '@/lib/citationStyle'
import { ANALYSIS_PROTOCOL } from '@/lib/editorialProtocol'
import { briefGaps } from '@/lib/compositionBrief'
import { readOwnLinks } from '@/lib/ownEvidence'

export const maxDuration = 300
// gpt-4o's output ceiling. A long analysis can take several minutes to write, so the
// cosmetic citation-wording retry (a second full write) is skipped once the first pass
// has used this much of the function's time, rather than risk losing the draft.
const MAX_OUTPUT_TOKENS = 16384
const REPAIR_CUTOFF_MS = 100_000
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await requireAdmin())) return unauthorized() // CRON_SECRET deliberately confers no generation permission.
  const { id } = await params
  const service = createServiceClient()
  const schemaResponse = await requireResearchSchema(service)
  if (schemaResponse) return schemaResponse
  const body = await req.json().catch(() => ({}))
  const requestId = typeof body.request_id === 'string' ? body.request_id : randomUUID()
  let claimed = false
  try {
    const existing = checked(
      await service
        .from('compositions')
        .select('status,draft_id,generation_request_id')
        .eq('id', id)
        .single()
    )
    if (
      existing &&
      existing.generation_request_id === requestId &&
      existing.draft_id &&
      existing.status === 'ready'
    )
      return NextResponse.json({ draft_id: existing.draft_id })
    claimed = checked(
      await service.rpc('claim_composition_generation', { p_id: id, p_request: requestId })
    )
    if (!claimed)
      return NextResponse.json(
        { error: 'Generation already running, or composition unavailable' },
        { status: 409 }
      )
    const composition = checked(
      await service.from('compositions').select('*,composition_sources(*)').eq('id', id).single()
    ) as Composition
    composition.composition_sources?.sort((a, b) => a.position - b.position)
    // The claim, the observation and the counterargument come from the editor; nothing fills them in.
    const gaps = briefGaps(composition, composition.composition_sources?.length ?? 0)
    if (gaps.length) throw new Error(`Before generating, add ${gaps.join(', ')}`)
    const { read } = await readOwnLinks(composition.own_evidence || '')
    const input = synthesisInput(composition, read)
    const selected = (composition.composition_sources || []).map(source => source.snapshot.source_url)
    if (selected.length > 8 || JSON.stringify(input).length > 220000)
      throw new Error('Select at most 8 sources with a total evidence size below 220,000 characters')
    const custom = checked(
      await service.from('settings').select('value').eq('key', 'prompt_synthesis').maybeSingle()
    )
    const started = Date.now()
    const output = await writeWithNaturalLinks<{ title: string; content: string }>(async repair => {
      if (repair && Date.now() - started > REPAIR_CUTOFF_MS) throw new Error('No time left for the wording retry')
      const completion = await getOpenAI().chat.completions.create({
        model: 'gpt-4o',
        response_format: { type: 'json_object' },
        max_tokens: MAX_OUTPUT_TOKENS,
        messages: [
          {
            role: 'system',
            content:
              DEFAULT_SYNTHESIS_PROMPT +
              (custom?.value ? `\nAdditional house style:\n${custom.value}` : '') + `\n\n${EDITORIAL_STYLE_GUIDANCE}\n\n${ANALYSIS_PROTOCOL}`
          },
          { role: 'user', content: JSON.stringify(input) },
          ...(repair ? [{ role: 'assistant' as const, content: JSON.stringify(repair.previous) }, { role: 'user' as const, content: repair.instruction }] : [])
        ]
      })
      if (completion.choices[0]?.finish_reason === 'length')
        throw new Error('Article hit the model output limit (about 10,000 words) and was cut off; lower the target length and try again')
      const generated = JSON.parse(completion.choices[0]?.message.content || '{}')
      if (
        typeof generated.content !== 'string' ||
        typeof generated.title !== 'string' ||
        generated.content.length < 500
      )
        throw new Error('Generation did not return a complete article')
      return generated as { title: string; content: string }
    }, result => result.content)
    // The editor's title is authoritative; the model supplies one only for an empty brief.
    const title = composition.title.trim() || output.title.trim()
    const content = /^#\s+.+$/m.test(output.content)
      ? output.content.replace(/^#\s+.+$/m, () => `# ${title}`)
      : `# ${title}\n\n${output.content}`
    if (selected.length) validateSourceCitations(content, selected)
    const slug = await uniqueSlug(slugify(title), 'drafts', service)
    // Evidence provenance is retained even when the article has no inline links.
    const draftId = checked(
      await service.rpc('finish_composition_generation', {
        p_id: id,
        p_request: requestId,
        p_title: title,
        p_content: content,
        p_slug: slug,
        p_urls: selected
      })
    )
    return NextResponse.json({ draft_id: draftId })
  } catch (e) {
    if (claimed)
      await service
        .from('compositions')
        .update({ status: 'failed', last_error: String(e).slice(0, 2000) })
        .eq('id', id)
        .eq('status', 'generating')
        .eq('generation_request_id', requestId)
    return NextResponse.json({ error: String(e) }, { status: 500 })
  }
}
