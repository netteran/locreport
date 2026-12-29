'use client'
import { Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { SourceCandidate, Composition } from '@/lib/researchTypes'
import { filterCandidates, publisherName, searchEvidence } from '@/lib/candidateFilters'
import { ResearchProcessButton } from '@/components/ResearchProcessButton'
import { TopicsPanel } from './TopicsPanel'
import { CANDIDATE_TABS, type CandidateTab } from '@/lib/adminNav'

type Event = { id: string; headline: string; stage: string; review_required: boolean }
// Each tab is its own entry in the Articles creation menu (lib/adminNav.ts), addressed by ?tab=.
const TAB_TITLES: Record<CandidateTab, string> = {
  candidates: 'Evidence pool',
  topics: 'My topics',
  compositions: 'In progress',
  events: 'Duplicate events',
}
export default function CandidatesPage() {
  return <Suspense fallback={null}><CandidatesView /></Suspense>
}
function CandidatesView() {
  const router = useRouter()
  const requestedTab = useSearchParams().get('tab')
  const tab: CandidateTab = CANDIDATE_TABS.find(t => t === requestedTab) ?? 'candidates'
  const [data, setData] = useState<{
    candidates: SourceCandidate[]
    events: Event[]
    compositions: Composition[]
  }>({ candidates: [], events: [], compositions: [] })
  const [query, setQuery] = useState(''),
    [status, setStatus] = useState('available'),
    [publisher, setPublisher] = useState(''),
    [dateFrom, setDateFrom] = useState(''),
    [dateTo, setDateTo] = useState(''),
    [sort, setSort] = useState('published-desc')
  const [selected, setSelected] = useState<string[]>([]),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  const [mergeFrom, setMergeFrom] = useState(''),
    [mergeInto, setMergeInto] = useState('')
  const [found, setFound] = useState<SourceCandidate[]>([]),
    [searching, setSearching] = useState(false)
  const load = useCallback(async () => {
    const r = await fetch('/api/candidates')
    const d = await r.json()
    if (!r.ok) throw new Error(d.error || 'Could not load candidates')
    setData(d)
  }, [])
  useEffect(() => {
    load().catch((e) => setError(String(e)))
  }, [load])
  // The page loads the latest 300 sources; a search also asks the server for older matches.
  useEffect(() => {
    if (query.trim().length < 2) { setFound([]); setSearching(false); return }
    let current = true
    setSearching(true)
    const timer = setTimeout(async () => {
      try {
        const rows = await searchEvidence(query)
        if (current) setFound(rows)
      } catch (e) {
        if (current) setError(e instanceof Error ? e.message : String(e))
      } finally {
        if (current) setSearching(false)
      }
    }, 300)
    return () => { current = false; clearTimeout(timer) }
  }, [query])
  const pool = useMemo(() => {
    const loaded = new Set(data.candidates.map(c => c.id))
    return [...data.candidates, ...found.filter(c => !loaded.has(c.id))]
  }, [data.candidates, found])
  const publishers = useMemo(
    () => [...new Set(pool.map(publisherName))].sort((a, b) => a.localeCompare(b)),
    [pool]
  )
  const invalidDates = !!dateFrom && !!dateTo && dateFrom > dateTo
  const visible = useMemo(
    () => filterCandidates(pool, { status, query, publisher, dateFrom, dateTo, sort }),
    [pool, status, query, publisher, dateFrom, dateTo, sort]
  )
  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError('')
    try {
      await action()
    } catch (e) {
      setError(String(e))
    } finally {
      setBusy(false)
    }
  }
  async function patch(body: unknown) {
    const r = await fetch('/api/candidates', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    })
    if (!r.ok) throw new Error((await r.json()).error)
    await load()
  }
  async function startArticle(ids: string[]) {
    const r = await fetch('/api/compositions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ candidate_ids: ids })
    })
    const d = await r.json()
    if (!r.ok) throw new Error(d.error)
    router.push(`/admin/candidates/compositions/${d.id}`)
  }
  return (
    <div className="w-full space-y-5">
      <h1 className="text-2xl font-bold">{TAB_TITLES[tab]}</h1>
      {tab === 'candidates' && <p className="text-sm" style={{ color: 'var(--muted)' }}>
        A library to search once you have a claim: look for the source that backs you up, the one that
        contradicts you and the hard numbers. Select up to 8, or start from your claim and add them later.
      </p>}
      {(tab === 'candidates' || tab === 'compositions') && (
        <Button disabled={busy} onClick={() => run(() => startArticle([]))}>Start from your claim</Button>
      )}
      {error && (
        <p role="alert" className="text-red-600 text-sm">
          {error}
        </p>
      )}
      {tab === 'candidates' && (
        <>
          <p className="text-xs" style={{ color: 'var(--muted)' }}>Available sources stay in your evidence pool. Event matching does not need to be resolved before choosing sources for an article.</p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <label className="text-xs space-y-1">
              <span>Search</span>
              <Input aria-label="Search candidates" value={query}
                onChange={(e) => setQuery(e.target.value)} placeholder="Search the whole pool, e.g. MTPE rates" />
            </label>
            <label className="text-xs space-y-1">
              <span>Original publisher</span>
              <select className="w-full rounded-lg border px-3 py-2 text-sm" style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
                value={publisher} onChange={(e) => setPublisher(e.target.value)}>
                <option value="">All publishers</option>
                {publishers.map((name) => <option key={name} value={name}>{name}</option>)}
              </select>
            </label>
            <label className="text-xs space-y-1">
              <span>Status</span>
              <select className="w-full rounded-lg border px-3 py-2 text-sm" style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
                value={status} onChange={(e) => setStatus(e.target.value)}>
                {['available', 'reserved', 'used', 'dismissed', 'all'].map((s) => <option key={s} value={s}>{s === 'dismissed' ? 'set aside' : s}</option>)}
              </select>
            </label>
            <label className="text-xs space-y-1">
              <span>Published from</span>
              <Input type="date" value={dateFrom} max={dateTo || undefined}
                aria-invalid={invalidDates} onChange={(e) => setDateFrom(e.target.value)} />
            </label>
            <label className="text-xs space-y-1">
              <span>Published through</span>
              <Input type="date" value={dateTo} min={dateFrom || undefined}
                aria-invalid={invalidDates} onChange={(e) => setDateTo(e.target.value)} />
            </label>
            <label className="text-xs space-y-1">
              <span>Sort by</span>
              <select className="w-full rounded-lg border px-3 py-2 text-sm" style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
                value={sort} onChange={(e) => setSort(e.target.value)}>
                <option value="published-desc">Published: newest first</option>
                <option value="published-asc">Published: oldest first</option>
                <option value="collected-desc">Recently collected</option>
              </select>
            </label>
          </div>
          {invalidDates && <p role="alert" className="text-sm text-red-600">The start date must be on or before the end date.</p>}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs" style={{ color: 'var(--muted)' }}>
            <span role="status">{searching ? 'Searching the whole pool… ' : ''}{visible.length} {visible.length === 1 ? 'source' : 'sources'} shown · {query.trim().length >= 2 ? 'searching every collected source' : 'latest 300 collected; search to reach older ones'} · dates use original publication date</span>
            <Button size="xs" variant="ghost" onClick={() => {
              setQuery(''); setPublisher(''); setDateFrom(''); setDateTo(''); setStatus('available'); setSort('published-desc')
            }}>Reset filters</Button>
          </div>
          {selected.length > 0 && (
            <div className="flex gap-3 items-center">
              <span>{selected.length} selected</span>
              <Button
                disabled={busy || selected.length < 1 || selected.length > 8}
                onClick={() => run(() => startArticle(selected))}
              >
                {selected.length === 1 ? 'Create article' : 'Combine selected'}
              </Button>
              <Button variant="ghost" onClick={() => setSelected([])}>
                Clear
              </Button>
            </div>
          )}
          <div className="overflow-hidden rounded-lg border" style={{ borderColor: 'var(--border)' }}>
            {visible.map((c) => (
              <section
                key={c.id}
                className="border-b last:border-b-0 px-3 py-2"
                style={{ borderColor: 'var(--border)' }}
              >
                <div className="flex items-start gap-3">
                  <input
                    type="checkbox"
                    aria-label={`Select ${c.title}`}
                    checked={selected.includes(c.id)}
                    disabled={c.status !== 'available' && c.status !== 'used'}
                    onChange={(e) =>
                      setSelected((s) =>
                        e.target.checked ? [...s, c.id] : s.filter((id) => id !== c.id)
                      )
                    }
                  />
                  <div className="min-w-0 flex-1">
                    <a
                      href={c.source_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sm font-semibold break-words"
                    >
                      {c.title} ↗
                    </a>
                    <p className="text-xs mt-1" style={{ color: 'var(--muted)' }}>
                      <span className="font-medium">{publisherName(c)}</span> ·{' '}
                      {c.source_published_at ? <time dateTime={c.source_published_at}>{c.source_published_at.slice(0, 10)}</time> : 'Undated source'}
                      {c.status !== 'available' && ` · ${c.status}`}
                      {c.processing_status !== 'ready' && ` · ${c.processing_status}`}
                    </p>
                  </div>
                </div>

                {c.review_reason?.startsWith('Uncertain') && (
                  <p className="ml-7 mt-1 text-xs" style={{ color: 'var(--muted)' }}>
                    Available for articles · fact publication awaits event matching
                  </p>
                )}
                <details className="ml-7 mt-1">
                  <summary className="text-xs cursor-pointer" style={{ color: 'var(--muted)' }}>Source evidence</summary>
                  <p className="text-xs mt-2">{c.quality} · {c.status} · {c.processing_status}</p>
                  <p className="text-xs mt-1">{c.topics.join(' · ')}</p>
                  <pre className="whitespace-pre-wrap text-xs mt-2">{c.extracted_facts}</pre>
                  <div className="flex gap-2 flex-wrap mt-2">
                    {c.status === 'available' && (
                      <Button
                        size="xs"
                        variant="ghost"
                        disabled={busy}
                        onClick={() => run(() => patch({ id: c.id, status: 'dismissed' }))}
                      >
                        Set aside
                      </Button>
                    )}
                    {c.status === 'dismissed' && (
                      <Button
                        size="xs"
                        variant="secondary"
                        disabled={busy}
                        onClick={() => run(() => patch({ id: c.id, status: 'available' }))}
                      >
                        Restore
                      </Button>
                    )}
                    {c.reserved_by && (
                      <Link
                        href={`/admin/candidates/compositions/${c.reserved_by}`}
                        className="text-sm underline"
                      >
                        Open composition
                      </Link>
                    )}
                  </div>
                  {c.status === 'used' && <p className="text-xs mt-2" style={{ color: 'var(--muted)' }}>Already used in a published article. It stays selectable as evidence for further articles.</p>}
                  {c.status === 'available' && <p className="text-xs mt-2" style={{ color: 'var(--muted)' }}>Set aside only irrelevant or unusable evidence. It is kept and can be restored from the set-aside filter.</p>}
                </details>
                {(c.review_reason || c.suggested_event_id || c.suggested_fact_id) && (
                  <details className="ml-7 mt-1">
                    <summary className="text-xs cursor-pointer" style={{ color: 'var(--muted)' }}>Fact publication & event matching</summary>
                    <p className="text-xs mt-2">Confirming a match keeps the source as supporting evidence. Marking a separate event allows automatic publication when the source and fact meet the usual eligibility rules. Sources remain available for articles.</p>
                    {c.review_reason && <p className="text-xs mt-2">{c.review_reason.startsWith('Uncertain') ? 'This source was held under the previous matching policy. Reprocess it or mark it as a separate event to evaluate publication under the current rules.' : c.review_reason}</p>}
                    <div className="flex flex-wrap gap-x-4 gap-y-2 mt-3">
                      {c.suggested_event_id && (
                        <Button
                          size="xs"
                          disabled={busy}
                          onClick={() => run(() => patch({ id: c.id, event_id: c.suggested_event_id }))}
                        >
                          Confirm same event
                        </Button>
                      )}
                      {c.suggested_fact_id && (
                        <Button
                          size="xs"
                          disabled={busy}
                          onClick={() =>
                            run(() => patch({ id: c.id, legacy_fact_id: c.suggested_fact_id }))
                          }
                        >
                          Confirm same published fact
                        </Button>
                      )}
                      {c.review_reason?.startsWith('Conflicting') && c.event_id && (
                        <Button
                          size="xs"
                          disabled={busy}
                          onClick={() => run(() => patch({ id: c.id, event_id: c.event_id }))}
                        >
                          Confirm evidence after review
                        </Button>
                      )}
                      {c.review_reason?.startsWith('Uncertain') && (
                        <Button
                          size="xs"
                          variant="secondary"
                          disabled={busy}
                          onClick={() => run(() => patch({ id: c.id, new_event: true }))}
                        >
                          Mark as separate event
                        </Button>
                      )}
                    </div>
                  </details>
                )}
              </section>
            ))}
            {!visible.length && !searching && <p className="p-4 text-sm">No matching source candidates. Try changing or resetting the filters.</p>}
          </div>
          <details className="text-sm">
            <summary className="cursor-pointer" style={{ color: 'var(--muted)' }}>Maintenance</summary>
            <p className="my-2 text-xs" style={{ color: 'var(--muted)' }}>Finish matching sources that are still pending and publish eligible Fact Flow items, without collecting anything new. Scheduled ingest does this on its own.</p>
            <ResearchProcessButton disabled={busy} onDone={load} />
          </details>
        </>
      )}
      {tab === 'topics' && <TopicsPanel />}
      {tab === 'compositions' &&
        data.compositions.map((c) => (
          <div key={c.id} className="border-b py-3">
            <Link
              className="font-semibold underline"
              href={`/admin/candidates/compositions/${c.id}`}
            >
              {c.title || 'Untitled composition'}
            </Link>
            <span className="ml-3 text-sm">{c.status}</span>
            {c.draft_id && (
              <Link className="ml-3 text-sm underline" href={`/admin/drafts/${c.draft_id}`}>
                Review draft
              </Link>
            )}
            {c.last_error && (
              <p role="alert" className="text-sm text-red-600">
                {c.last_error}
              </p>
            )}
          </div>
        ))}
      {tab === 'events' && (
        <>
          <p className="text-sm">
            Merge duplicate events after checking their evidence. Different transaction stages
            should remain separate.
          </p>
          <div className="flex gap-2 flex-wrap">
            <select
              aria-label="Duplicate event"
              value={mergeFrom}
              onChange={(e) => setMergeFrom(e.target.value)}
            >
              <option value="">Duplicate event…</option>
              {data.events.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.headline}
                </option>
              ))}
            </select>
            <select
              aria-label="Retain event"
              value={mergeInto}
              onChange={(e) => setMergeInto(e.target.value)}
            >
              <option value="">Event to retain…</option>
              {data.events.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.headline}
                </option>
              ))}
            </select>
            <Button
              disabled={busy || !mergeFrom || !mergeInto || mergeFrom === mergeInto}
              onClick={() => run(() => patch({ merge_from: mergeFrom, merge_into: mergeInto }))}
            >
              Merge events
            </Button>
          </div>
          {data.events.map((e) => (
            <div className="border-b py-3" key={e.id}>
              <p>{e.headline}</p>
              <span className="text-xs">
                {e.stage}
                {e.review_required ? ' · Conflicting evidence — review required' : ''}
              </span>
            </div>
          ))}
        </>
      )}
    </div>
  )
}
