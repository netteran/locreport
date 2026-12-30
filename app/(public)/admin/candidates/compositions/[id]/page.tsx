'use client'
import { useCallback, useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { Composition, SourceCandidate } from '@/lib/researchTypes'
import type { ClaimCheck } from '@/lib/claimCheck'
import { briefGaps } from '@/lib/compositionBrief'
import { BriefTextField, ClaimCheckResult, EvidencePicker } from './BriefFields'

export default function CompositionPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const [composition, setComposition] = useState<Composition | null>(null),
    [added, setAdded] = useState<SourceCandidate[]>([])
  const [ids, setIds] = useState<string[]>([]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [saved, setSaved] = useState(false),
    // Decided on load, so emptying a field never folds the section while typing.
    [optionsOpen, setOptionsOpen] = useState(false),
    // The last claim check, and the exact brief it was made for.
    [check, setCheck] = useState<{ key: string; result: ClaimCheck } | null>(null)
  const load = useCallback(async () => {
    const r = await fetch(`/api/compositions/${id}`)
    const d = await r.json()
    if (!r.ok) throw new Error(d.error)
    setComposition(d)
    if (d.angle?.trim() || d.title?.trim()) setOptionsOpen(true)
    setIds(d.composition_sources.map((s: { candidate_id: string }) => s.candidate_id))
  }, [id])
  useEffect(() => {
    load().catch((e) => setError(String(e)))
  }, [load])
  function field<K extends keyof Composition>(key: K, value: Composition[K]) {
    setComposition((c) => (c ? { ...c, [key]: value } : c))
    setSaved(false)
  }
  async function save() {
    if (!composition) return
    const r = await fetch(`/api/compositions/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: composition.title,
        claim: composition.claim ?? '',
        counterargument: composition.counterargument ?? '',
        personal_experience: composition.personal_experience,
        own_evidence: composition.own_evidence ?? '',
        angle: composition.angle,
        target_words: composition.target_words,
        candidate_ids: ids
      })
    })
    if (!r.ok) throw new Error((await r.json()).error)
    setSaved(true)
  }
  async function action(fn: () => Promise<void>) {
    setBusy(true)
    setError('')
    try {
      await fn()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }
  const briefKey = composition ? JSON.stringify([composition.claim, composition.counterargument,
    composition.personal_experience, composition.own_evidence, ids]) : ''
  const currentCheck = check?.key === briefKey ? check.result : null
  const gaps = composition ? briefGaps(composition, ids.length) : []
  async function post(step: 'check' | 'generate', body: unknown = {}) {
    const r = await fetch(`/api/compositions/${id}/${step}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    })
    const d = await r.json()
    if (!r.ok) throw new Error(d.error)
    return d
  }
  async function runCheck(): Promise<ClaimCheck> {
    await save()
    const result = await post('check')
    setCheck({ key: briefKey, result })
    return result
  }
  /** The first press checks the claim; a weak one stops here once, and pressing again goes ahead. */
  async function generate() {
    if (!currentCheck) {
      const result = await runCheck()
      if (result.verdict !== 'arguable' || result.unread_links.length) return
    } else await save()
    try {
      const d = await post('generate', { request_id: crypto.randomUUID() })
      router.push(`/admin/drafts/${d.draft_id}`)
    } catch (e) {
      await load()
      throw e
    }
  }
  const locked =
    busy || (!!composition && ['generating', 'published', 'abandoned'].includes(composition.status))
  return (
    <div>
      <Link href="/admin/claims" className="text-sm underline">
        ← Compose from claim
      </Link>
      <h1 className="mt-3">Create article</h1>
      {error && (
        <p role="alert" className="text-red-600">
          {error}
        </p>
      )}
      {composition && (
        <>
          <p className="admin-page__subtitle">
            You make the claim, AI builds the case for it. The result is a draft for you to review.
          </p>
          <div className="admin-form">
          <BriefTextField name="claim" label="Your claim" required rows={2} disabled={locked}
            hint="One sentence a smart person in the industry could call wrong. “AI needs human oversight” is not one."
            value={composition.claim ?? ''} onChange={value => field('claim', value)} />
          <BriefTextField name="personal_experience" label="Seen first-hand" required rows={4} disabled={locked}
            hint="One specific thing you have seen: a client request, an invoice, a tool that broke, something said on a call."
            value={composition.personal_experience} onChange={value => field('personal_experience', value)} />
          <BriefTextField name="counterargument" label="Best argument against you" required rows={3} disabled={locked}
            hint="What would the smartest person who disagrees say, and what would change your mind?"
            value={composition.counterargument ?? ''} onChange={value => field('counterargument', value)} />
          <section className="admin-form__section" aria-labelledby="evidence-title">
          <h2 id="evidence-title">Evidence</h2>
          <p className="text-sm" style={{ color: 'var(--muted)' }}>At least one source from the pool, or your own evidence.</p>
          <h3 className="text-sm font-semibold">Selected sources ({ids.length}/8)</h3>
          {ids.map((sourceId, index) => {
            const s =
              composition.composition_sources?.find((s) => s.candidate_id === sourceId)?.snapshot ||
              added.find((c) => c.id === sourceId)
            return (
              s && (
                <section
                  className="border rounded-lg p-3 space-y-2"
                  key={sourceId}
                  style={{ borderColor: 'var(--border)' }}
                >
                  <a
                    href={s.source_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium"
                  >
                    {s.title} ↗
                  </a>
                  <p className="text-xs">
                    {s.source_name} · {s.source_published_at?.slice(0, 10) || 'Undated'} ·{' '}
                    {s.quality}
                  </p>
                  <details>
                    <summary className="cursor-pointer text-sm">Evidence snapshot</summary>
                    <pre className="whitespace-pre-wrap text-xs mt-2">{s.extracted_facts}</pre>
                  </details>
                  <div className="flex gap-2">
                    <Button
                      size="xs"
                      variant="ghost"
                      disabled={locked}
                      onClick={() => {
                        setIds((v) => v.filter((x) => x !== sourceId))
                        setSaved(false)
                      }}
                    >
                      Remove
                    </Button>
                    <Button
                      size="xs"
                      variant="ghost"
                      disabled={locked || index === 0}
                      onClick={() =>
                        setIds((v) => {
                          const n = [...v]
                          ;[n[index - 1], n[index]] = [n[index], n[index - 1]]
                          return n
                        })
                      }
                    >
                      Move up
                    </Button>
                  </div>
                </section>
              )
            )
          })}
          <EvidencePicker chosen={ids} disabled={locked || ids.length >= 8} onAdd={source => {
            setAdded(current => [...current, source])
            setIds(current => [...current, source.id])
            setSaved(false)
          }} />
          <BriefTextField name="own_evidence" label="Your own evidence" rows={6} disabled={locked}
            hint="Paste notes, quotes, figures or links. It counts the same as a source from the pool. Links are opened and read (up to 5). It is sent to OpenAI to write the article, so leave out anything confidential. The writer is told to keep private names out unless you say they may be used; check the draft for them."
            value={composition.own_evidence ?? ''} onChange={value => field('own_evidence', value)} />
          </section>
          <details className="admin-form__section admin-form__options" open={optionsOpen}>
            <summary>Title, notes and length <span>(optional)</span></summary>
            <div>
              <label className="block text-sm">
                Article title
                <Input value={composition.title} maxLength={250} disabled={locked} placeholder="AI suggests one if empty"
                  onChange={(e) => field('title', e.target.value)} />
              </label>
              <BriefTextField name="angle" label="Background notes" rows={6} disabled={locked}
                hint="Who it is for, what to compare, how to structure it. Notes from My topics arrive here."
                value={composition.angle} onChange={value => field('angle', value)} />
              <label className="block text-sm">
                Target words
                <Input type="number" min={600} step={100} value={composition.target_words} disabled={locked}
                  onChange={(e) => field('target_words', Number(e.target.value))} />
              </label>
              <p className="text-xs" style={{ color: 'var(--muted)' }}>
                A soft target: the evidence decides the useful length. One pass tops out at roughly 8,000–10,000 words.
              </p>
            </div>
          </details>
          {currentCheck && <ClaimCheckResult check={currentCheck} />}
          {gaps.length > 0 && <p className="text-sm" style={{ color: 'var(--muted)' }}>Still needed before generating: {gaps.join(', ')}.</p>}
          {composition.last_error && (
            <p className="text-red-600 text-sm">Last generation: {composition.last_error}</p>
          )}
          <div className="flex gap-3 flex-wrap items-center">
            <Button
              variant="secondary"
              disabled={locked || ids.length > 8}
              onClick={() => action(save)}
            >
              Save brief
            </Button>
            <Button variant="secondary" disabled={locked || ids.length > 8 || !composition.claim?.trim()}
              onClick={() => action(async () => { await runCheck() })}>
              Check my claim
            </Button>
            <Button disabled={locked || ids.length > 8 || gaps.length > 0} onClick={() => action(generate)}>
              {busy ? 'Working…'
                : currentCheck && (currentCheck.verdict !== 'arguable' || currentCheck.unread_links.length) ? 'Generate anyway'
                : composition.draft_id ? 'Regenerate draft' : 'Generate draft'}
            </Button>
            {composition.status === 'generating' && (
              <>
                <p className="text-sm">
                  Generation is still running or was interrupted. You can check the saved request;
                  an interrupted request can retry after ten minutes.
                </p>
                <Button
                  disabled={busy}
                  variant="secondary"
                  onClick={() =>
                    action(async () => {
                      const r = await fetch(`/api/compositions/${id}/generate`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          request_id: composition.generation_request_id || crypto.randomUUID()
                        })
                      })
                      const d = await r.json()
                      if (!r.ok) {
                        await load()
                        throw new Error(d.error)
                      }
                      router.push(`/admin/drafts/${d.draft_id}`)
                    })
                  }
                >
                  Check or retry saved generation
                </Button>
              </>
            )}
            {composition.draft_id && (
              <Link href={`/admin/drafts/${composition.draft_id}`} className="underline text-sm">
                Review saved draft
              </Link>
            )}
            {saved && <span className="text-sm">Brief saved</span>}
            <Button
              variant="ghost"
              className="sm:ml-auto"
              disabled={locked}
              onClick={() =>
                action(async () => {
                  const r = await fetch(`/api/compositions/${id}`, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ status: 'abandoned' })
                  })
                  if (!r.ok) throw new Error((await r.json()).error)
                  router.push('/admin/claims')
                })
              }
            >
              Abandon & release sources
            </Button>
          </div>
          </div>
        </>
      )}
    </div>
  )
}
