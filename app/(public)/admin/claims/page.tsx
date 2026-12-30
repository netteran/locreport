'use client'
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import type { Composition } from '@/lib/researchTypes'
import { TopicsPanel } from './TopicsPanel'

type Row = Pick<Composition, 'id' | 'title' | 'status' | 'draft_id' | 'last_error'> & { claim?: string | null }
const STATUS_LABEL: Record<Composition['status'], string> = {
  editing: 'Not generated yet', generating: 'Generating', ready: 'Draft written',
  failed: 'Generation failed', published: 'Published', abandoned: 'Abandoned',
}
const muted = { color: 'var(--muted)' }

function ArticleRow({ row }: { row: Row }) {
  return (
    <li className="border-b py-3 text-sm" style={{ borderColor: 'var(--border)' }}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <Link className="font-semibold hover:underline" href={`/admin/candidates/compositions/${row.id}`}>
          {row.title || row.claim || 'Untitled article'}
        </Link>
        <span className="text-xs" style={muted}>
          {STATUS_LABEL[row.status]}
          {row.draft_id && row.status !== 'published' && <> · <Link className="underline" href={`/admin/drafts/${row.draft_id}`}>Review draft</Link></>}
        </span>
      </div>
      {row.last_error && <p role="alert" className="mt-1 text-red-600">{row.last_error}</p>}
    </li>
  )
}

/** Everything that starts from the editor's own point of view: articles being argued, and topics gathering evidence. */
export default function ClaimsPage() {
  const router = useRouter()
  const [rows, setRows] = useState<Row[] | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const load = useCallback(async () => {
    const r = await fetch('/api/compositions')
    const d = await r.json()
    if (!r.ok) throw new Error(d.error || 'Could not load your articles')
    setRows(d.compositions)
  }, [])
  useEffect(() => { load().catch(e => setError(e instanceof Error ? e.message : String(e))) }, [load])

  async function start() {
    setBusy(true)
    setError('')
    try {
      const r = await fetch('/api/compositions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ candidate_ids: [] })
      })
      const d = await r.json()
      if (!r.ok) throw new Error(d.error)
      router.push(`/admin/candidates/compositions/${d.id}`)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      setBusy(false)
    }
  }

  const open = rows?.filter(row => row.status !== 'published') ?? []
  const published = rows?.filter(row => row.status === 'published') ?? []
  return (
    <div className="admin-claims">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1>Compose from claim</h1>
          <p className="admin-page__subtitle">You make the claim, AI builds the case for it from your evidence.</p>
        </div>
        <Button disabled={busy} onClick={start}>Start from your claim</Button>
      </div>
      {error && <p role="alert" className="mt-4 text-sm text-red-600">{error}</p>}
      <section className="mt-6" aria-labelledby="in-progress-title">
        <h2 id="in-progress-title">In progress</h2>
        {!rows && !error && <p className="mt-2 text-sm" style={muted}>Loading…</p>}
        {rows && !open.length && <p className="mt-2 text-sm" style={muted}>Nothing in progress.</p>}
        {open.length > 0 && <ul className="mt-1">{open.map(row => <ArticleRow key={row.id} row={row} />)}</ul>}
        {published.length > 0 && (
          <details className="mt-3">
            <summary className="text-xs" style={muted}>Already published ({published.length})</summary>
            <ul>{published.map(row => <ArticleRow key={row.id} row={row} />)}</ul>
          </details>
        )}
      </section>
      <section id="topics" className="mt-8 space-y-3" aria-labelledby="topics-title">
        <h2 id="topics-title">My topics</h2>
        <TopicsPanel />
      </section>
    </div>
  )
}
