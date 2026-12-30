'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { ContentTypeField } from '@/components/ContentTypeField'
import { EMPTY_SOURCE, SourceFields, type SourceInput } from '@/components/SourceFields'
import { type ContentType } from '@/lib/contentTaxonomy'
import { draftReviewHref } from '@/lib/draftReview'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'

type Written = { content: string; title?: string; impact_score?: number; time_horizon?: string }

async function post(url: string, body: unknown) {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error ?? `Request failed (HTTP ${res.status})`)
  return data
}

/** Material in, facts checked by the editor, draft out. Title, slug, image and the rest are edited on the draft. */
export default function ComposePage() {
  const router = useRouter()
  const [contentType, setContentType] = useState<ContentType>('analysis')
  const [material, setMaterial] = useState('')
  const [sources, setSources] = useState<SourceInput[]>([EMPTY_SOURCE])
  const [title, setTitle] = useState('')
  const [instructions, setInstructions] = useState('')
  const [facts, setFacts] = useState<string | null>(null)
  const [written, setWritten] = useState<Written | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const usedSources = sources.slice(0, contentType === 'brief' ? 1 : 3)
    .map(s => ({ url: s.url.trim(), name: s.name.trim() })).filter(s => s.url)
  const needsSource = contentType === 'brief' && !usedSources.length

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError('')
    try {
      await action()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const extract = () => run(async () => {
    const data = await post('/api/compose', { stage: 'extract', articleContent: material, sourceUrl: usedSources[0]?.url })
    if (!data.facts?.trim()) throw new Error('No facts were found in this material.')
    setFacts(data.facts)
  })

  async function saveDraft(article: Written) {
    const draft = await post('/api/drafts', {
      content: article.content,
      title: article.title || title.trim() || undefined,
      contentType,
      source_url: usedSources[0]?.url ?? null,
      source_name: usedSources[0]?.name || null,
      extracted_facts: facts,
    })
    router.push(draftReviewHref(draft.id, article))
  }
  const write = () => run(async () => {
    const article: Written = await post('/api/compose', { stage: 'generate', facts, title, sources: usedSources, extraPrompt: instructions, contentType })
    // Kept until the draft is saved, so a failed save never costs a second generation.
    setWritten(article)
    await saveDraft(article)
  })

  return (
    <div>
      <h1>Compose from material</h1>
      <p className="admin-page__subtitle">
        Paste material, check the facts AI took from it, and get a draft to review. To argue your own point, use{' '}
        <Link href="/admin/claims" className="underline">Compose from claim</Link>.
      </p>

      {facts === null ? (
        <form className="admin-form" onSubmit={e => { e.preventDefault(); extract() }}>
          <ContentTypeField value={contentType} onChange={setContentType} />
          <div>
            <Label htmlFor="material">Material</Label>
            <Textarea id="material" value={material} rows={12} required placeholder="Paste the full text here…" onChange={e => setMaterial(e.target.value)} />
          </div>
          <SourceFields sources={sources} onChange={setSources} max={contentType === 'brief' ? 1 : 3} />
          <details className="admin-form__options">
            <summary>Title and instructions <span>(optional)</span></summary>
            <div>
              <div>
                <Label htmlFor="title">Suggested title</Label>
                <Input id="title" value={title} placeholder="AI writes one if empty" onChange={e => setTitle(e.target.value)} />
              </div>
              <div>
                <Label htmlFor="instructions">Instructions for the writer</Label>
                <Textarea id="instructions" value={instructions} rows={3} onChange={e => setInstructions(e.target.value)} />
              </div>
            </div>
          </details>
          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={busy || !material.trim() || needsSource}>{busy ? 'Reading the material…' : 'Next: check the facts'}</Button>
            {needsSource && <span className="text-xs" style={{ color: 'var(--muted)' }}>A brief needs a source link.</span>}
          </div>
        </form>
      ) : (
        <form className="admin-form" onSubmit={e => { e.preventDefault(); write() }}>
          <div>
            <Label htmlFor="facts">Facts the article will use</Label>
            <p className="mb-2 text-xs" style={{ color: 'var(--muted)' }}>Correct or remove anything that is wrong. The article is written from this list only.</p>
            <Textarea id="facts" value={facts} rows={20} className="font-mono text-xs" disabled={busy || !!written} onChange={e => setFacts(e.target.value)} />
          </div>
          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
          <div className="flex flex-wrap gap-3">
            {written
              ? <Button type="button" disabled={busy} onClick={() => run(() => saveDraft(written))}>{busy ? 'Saving the draft…' : 'Save the draft again'}</Button>
              : <Button type="submit" disabled={busy || !facts.trim()}>{busy ? 'Writing the draft…' : 'Write the draft'}</Button>}
            <Button type="button" variant="ghost" disabled={busy} onClick={() => { setFacts(null); setWritten(null); setError('') }}>Back</Button>
          </div>
        </form>
      )}
    </div>
  )
}
