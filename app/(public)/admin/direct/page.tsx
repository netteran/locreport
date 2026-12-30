'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { ContentTypeField } from '@/components/ContentTypeField'
import { EMPTY_SOURCE, SourceFields, type SourceInput } from '@/components/SourceFields'
import { type ContentType } from '@/lib/contentTaxonomy'
import { draftReviewHref } from '@/lib/draftReview'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'

/** An article that is already written. Preview, slug, publisher and image are on the draft it opens. */
export default function AddFinishedArticlePage() {
  const router = useRouter()
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [contentType, setContentType] = useState<ContentType>('analysis')
  const [sources, setSources] = useState<SourceInput[]>([EMPTY_SOURCE])
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const needsSource = contentType === 'brief' && !sources[0].url.trim()

  async function submit() {
    setSubmitting(true)
    setError('')
    try {
      const res = await fetch('/api/direct', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, content, contentType, sourceUrl: sources[0].url, sourceName: sources[0].name }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error ?? `Could not save the article (HTTP ${res.status})`)
      router.push(draftReviewHref(data.draft.id, data.classification))
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      setSubmitting(false)
    }
  }

  return (
    <div>
      <h1>Add finished article</h1>
      <p className="admin-page__subtitle">
        Your text is kept as written; only company names are linked to the directory. It opens as a draft, where you can preview it and add an image.
      </p>
      <form className="admin-form" onSubmit={e => { e.preventDefault(); submit() }}>
        <ContentTypeField value={contentType} onChange={setContentType} />
        <div>
          <Label htmlFor="title">Title</Label>
          <Input id="title" value={title} required onChange={e => setTitle(e.target.value)} />
        </div>
        <div>
          <Label htmlFor="content">Article</Label>
          <Textarea id="content" value={content} rows={18} required className="font-mono text-sm" placeholder="Paste the full text here. Markdown works." onChange={e => setContent(e.target.value)} />
        </div>
        <SourceFields sources={sources} onChange={setSources} />
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={submitting || !title.trim() || !content.trim() || needsSource}>{submitting ? 'Saving…' : 'Save and review'}</Button>
          <span className="text-xs" style={{ color: 'var(--muted)' }}>{needsSource ? 'A brief needs a source link.' : 'The source link is optional for an analysis.'}</span>
        </div>
      </form>
    </div>
  )
}
