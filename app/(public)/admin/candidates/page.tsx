'use client'
import { AdminOperations } from '@/components/AdminOperations'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { SourceCandidate, StoryGroup, Composition } from '@/lib/researchTypes'
import { filterCandidates, matchesAllTerms, publisherName, searchTerms } from '@/lib/candidateFilters'
import { ResearchProcessButton } from '@/components/ResearchProcessButton'
import { pitchEditorialDirection } from '@/lib/compositionBrief'
import { TopicsPanel } from './TopicsPanel'

type SuggestionSource = Pick<SourceCandidate, 'id' | 'title' | 'source_url' | 'source_name' | 'status'>
type Event = { id: string; headline: string; stage: string; review_required: boolean }
export default function CandidatesPage() {
  const router = useRouter()
  const [data, setData] = useState<{
    candidates: SourceCandidate[]
    groups: StoryGroup[]
    suggestionSources?: SuggestionSource[]
    grouped?: boolean
    events: Event[]
    compositions: Composition[]
  }>({ candidates: [], groups: [], events: [], compositions: [] })
  const [tab, setTab] = useState('candidates'),
    [query, setQuery] = useState(''),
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
  const [readyTopics, setReadyTopics] = useState(0)
  const [suggestionQuery, setSuggestionQuery] = useState(''),
    [checkedSuggestions, setCheckedSuggestions] = useState<string[]>([]),
    [confirmDismiss, setConfirmDismiss] = useState(false),
    [regroupStatus, setRegroupStatus] = useState('')
  // The topic-ready email links to ?tab=topics. Read it after mount rather than with
  // useSearchParams, which would need a Suspense boundary around this client page.
  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get('tab')
    if (requested && ['candidates', 'topics', 'groups', 'compositions', 'events'].includes(requested)) setTab(requested)
    fetch('/api/topics?summary=1').then(r => r.ok ? r.json() : null).then(d => d && setReadyTopics(d.ready)).catch(() => {})
  }, [])
  const load = useCallback(async () => {
    const r = await fetch('/api/candidates')
    const d = await r.json()
    if (!r.ok) throw new Error(d.error || 'Could not load candidates')
    setData(d)
  }, [])
  useEffect(() => {
    load().catch((e) => setError(String(e)))
  }, [load])
  const publishers = useMemo(
    () => [...new Set(data.candidates.map(publisherName))].sort((a, b) => a.localeCompare(b)),
    [data.candidates]
  )
  const invalidDates = !!dateFrom && !!dateTo && dateFrom > dateTo
  const visible = useMemo(
    () => filterCandidates(data.candidates, { status, query, publisher, dateFrom, dateTo, sort }),
    [data.candidates, status, query, publisher, dateFrom, dateTo, sort]
  )
  const suggestions = useMemo(() => {
    const sources = new Map([...data.candidates, ...(data.suggestionSources ?? [])].map(source => [source.id, source]))
    return data.groups.map(group => ({
      group,
      candidates: group.candidate_ids.map(id => sources.get(id))
        .filter((source): source is SuggestionSource => source?.status === 'available')
    // Every open topic is listed, including one whose sources are all used or reserved for now.
    })).sort((a, b) => (b.group.pitch?.score ?? 0) - (a.group.pitch?.score ?? 0))
  }, [data.candidates, data.groups, data.suggestionSources])
  const shownSuggestions = useMemo(() => {
    if (!searchTerms(suggestionQuery).length) return suggestions
    return suggestions.filter(({ group: g, candidates }) => matchesAllTerms([g.title, ...(g.previous_titles ?? []),
      g.question, g.rationale, ...candidates.flatMap(c => [c.title, publisherName(c)])].join(' '), suggestionQuery))
  }, [suggestions, suggestionQuery])
  // Only checked rows the current search shows are dismissed, so a hidden selection never goes with them.
  const selectedShown = shownSuggestions.filter(({ group }) => checkedSuggestions.includes(group.id)).map(({ group }) => group.id)
  const allShownSelected = shownSuggestions.length > 0 && selectedShown.length === shownSuggestions.length
  function toggleAllShown() {
    const ids = shownSuggestions.map(({ group }) => group.id)
    setCheckedSuggestions(current => allShownSelected
      ? current.filter(id => !ids.includes(id))
      : [...new Set([...current, ...ids])])
    setConfirmDismiss(false)
  }
  /** Fold open suggestions into broad topics, one bounded server call at a time. */
  async function regroup() {
    setError('')
    setBusy(true)
    let merged = 0
    try {
      for (let call = 0; call < 30; call++) {
        setRegroupStatus(`Grouping into broad topics… ${merged} merged so far`)
        const r = await fetch('/api/research/process', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ stage: 'regroup' })
        })
        const d = await r.json()
        if (!r.ok) throw new Error(d.error || 'Grouping failed')
        merged += d.merged || 0
        if (!d.remaining) {
          setRegroupStatus(`Done: ${merged} ${merged === 1 ? 'suggestion' : 'suggestions'} merged into broader topics.`)
          break
        }
      }
      await load()
    } catch (e) {
      setRegroupStatus('')
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }
  function toggleSuggestion(id: string) {
    setCheckedSuggestions(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id])
    setConfirmDismiss(false)
  }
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
  async function combine(ids: string[], title = '', angle = '') {
    const r = await fetch('/api/compositions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ candidate_ids: ids, title, angle })
    })
    const d = await r.json()
    if (!r.ok) throw new Error(d.error)
    router.push(`/admin/candidates/compositions/${d.id}`)
  }
  return (
    <div className="w-full space-y-5">
      <h1 className="text-2xl font-bold">Articles creation</h1>
      <p className="text-sm" style={{ color: 'var(--muted)' }}>
        Keep useful evidence here until it fits an article. Related sources can contribute to suggested
        articles, including several reports about the same event. Choose 1–8 sources when you are ready.
      </p>
      <div className="flex gap-2 flex-wrap">
        {[
          ['candidates', 'Candidates'],
          ['topics', readyTopics ? `My topics · ${readyTopics} ready` : 'My topics'],
          ['groups', 'Suggested articles'],
          ['compositions', 'Compositions'],
          ['events', 'Event review']
        ].map(([key, label]) => (
          <Button
            key={key}
            variant={tab === key ? 'primary' : 'secondary'}
            onClick={() => setTab(key)}
          >
            {label}
          </Button>
        ))}
      </div>
      {error && (
        <p role="alert" className="text-red-600 text-sm">
          {error}
        </p>
      )}
      {tab === 'candidates' && (
        <>
          <ResearchProcessButton label="Find related article suggestions" disabled={busy} onDone={load} />
          <p className="text-xs" style={{ color: 'var(--muted)' }}>Available sources stay in your evidence pool. Event matching does not need to be resolved before choosing sources for an article.</p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <label className="text-xs space-y-1">
              <span>Search</span>
              <Input aria-label="Search candidates" value={query}
                onChange={(e) => setQuery(e.target.value)} placeholder="Titles, publishers or topics" />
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
            <span role="status">{visible.length} of {data.candidates.length} loaded candidates · latest 300 collected · dates use original publication date</span>
            <Button size="xs" variant="ghost" onClick={() => {
              setQuery(''); setPublisher(''); setDateFrom(''); setDateTo(''); setStatus('available'); setSort('published-desc')
            }}>Reset filters</Button>
          </div>
          {selected.length > 0 && (
            <div className="flex gap-3 items-center">
              <span>{selected.length} selected</span>
              <Button
                disabled={busy || selected.length < 1 || selected.length > 8}
                onClick={() => run(() => combine(selected))}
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
            {!visible.length && <p className="p-4 text-sm">No matching source candidates. Try changing or resetting the filters.</p>}
          </div>
        </>
      )}
      {tab === 'topics' && <TopicsPanel onReadyCount={setReadyTopics} />}
      {tab === 'groups' && (
        <>
          <div className="flex flex-wrap items-start gap-3">
            <ResearchProcessButton label="Refresh suggestions" disabled={busy} onDone={load} />
            <Button variant="secondary" disabled={busy || data.grouped === false} onClick={regroup}>Group into broad topics</Button>
          </div>
          {regroupStatus && <p role="status" className="text-sm">{regroupStatus}</p>}
          {data.grouped === false && (
            <p role="alert" className="text-sm text-red-600">Suggestions are not grouped yet: apply Supabase migration 20261203_story_group_subjects.sql, then press Group into broad topics.</p>
          )}
          <p className="text-sm" style={{ color: 'var(--muted)' }}>Suggestions are broad topics that gather evidence over time; new sources are added to an existing topic, and a refresh opens at most one new topic. You choose the angle when you start writing. Open a title to see the latest angle, earlier angles and the supporting sources. <strong style={{ color: 'var(--text)' }}>{suggestions.length} open {suggestions.length === 1 ? 'topic' : 'topics'}</strong>, all listed below.</p>
          {suggestions.length > 0 && (
            <div className="flex flex-wrap items-center gap-3">
              <Input
                type="search"
                aria-label="Search suggested articles"
                placeholder="Search, e.g. cost+AI+hidden"
                value={suggestionQuery}
                onChange={e => { setSuggestionQuery(e.target.value); setConfirmDismiss(false) }}
                className="min-w-0 flex-1 basis-60"
              />
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={allShownSelected}
                  ref={el => { if (el) el.indeterminate = selectedShown.length > 0 && !allShownSelected }}
                  disabled={!shownSuggestions.length}
                  onChange={toggleAllShown}
                />
                Select all {suggestionQuery.trim() ? 'results' : ''} ({shownSuggestions.length})
              </label>
              {!confirmDismiss ? (
                <Button variant="ghost" disabled={busy || !selectedShown.length} onClick={() => setConfirmDismiss(true)}>
                  Dismiss selected{selectedShown.length ? ` (${selectedShown.length})` : ''}
                </Button>
              ) : (
                <span className="flex flex-wrap items-center gap-2 text-sm">
                  Dismiss {selectedShown.length} {selectedShown.length === 1 ? 'suggestion' : 'suggestions'}?
                  <Button
                    disabled={busy}
                    onClick={() => run(async () => {
                      await patch({ group_ids: selectedShown })
                      setCheckedSuggestions(current => current.filter(id => !selectedShown.includes(id)))
                      setConfirmDismiss(false)
                    })}
                  >
                    Yes, dismiss
                  </Button>
                  <Button variant="ghost" disabled={busy} onClick={() => setConfirmDismiss(false)}>Cancel</Button>
                </span>
              )}
            </div>
          )}
          {suggestions.length > 0 && !shownSuggestions.length && (
            <p className="text-sm">No suggestions match this search.</p>
          )}
          {shownSuggestions.length > 0 && <div className="border rounded-lg divide-y" style={{ borderColor: 'var(--border)' }}>
          {shownSuggestions.map(({ group: g, candidates }) => {
            const chosen = candidates.slice(0, 8)
            return (
            <div key={g.id} className="flex items-start gap-1 pl-3" style={{ borderColor: 'var(--border)' }}>
            <input
              type="checkbox"
              className="mt-4 shrink-0"
              aria-label={`Select ${g.title}`}
              checked={checkedSuggestions.includes(g.id)}
              onChange={() => toggleSuggestion(g.id)}
            />
            <details className="group/suggestion min-w-0 flex-1" style={{ borderColor: 'var(--border)' }}>
              <summary className="flex cursor-pointer list-none items-baseline gap-3 px-3 py-3 [&::-webkit-details-marker]:hidden">
                <span aria-hidden="true" className="shrink-0 text-xs transition-transform group-open/suggestion:rotate-90" style={{ color: 'var(--muted)' }}>▸</span>
                <span className="min-w-0 flex-1 sm:flex sm:items-baseline sm:justify-between sm:gap-3">
                <span className="block font-semibold">{g.title}</span>
                <span className="mt-1 block shrink-0 text-xs sm:mt-0" style={{ color: 'var(--muted)' }}>
                  {g.pitch?.stage === 'ready' ? 'Ready' : g.pitch ? 'Investigate' : 'Unassessed'}
                  {g.pitch && <> · {g.pitch.score}/100</>} · {candidates.length} {candidates.length === 1 ? 'source' : 'sources'}
                </span>
                </span>
              </summary>
              <div className="space-y-3 px-4 pb-4 sm:pl-10">
              {!!g.previous_titles?.length && (
                <p className="text-xs" style={{ color: 'var(--muted)' }}>
                  Angles suggested so far: {g.previous_titles.map(title => `“${title}”`).join(' · ')}
                </p>
              )}
              <p>{g.question}</p>
              <p className="text-sm" style={{ color: 'var(--muted)' }}>
                {g.rationale}
              </p>
              {g.pitch ? (
                <dl className="grid gap-3 text-sm sm:grid-cols-2">
                  {[
                    ['Why now', g.pitch.why_now], ['Who it helps', g.pitch.audience],
                    ['What makes it different', g.pitch.originality], ['What could challenge it', g.pitch.counterargument]
                  ].map(([label, value]) => <div key={label}><dt className="font-medium">{label}</dt><dd style={{ color: 'var(--muted)' }}>{value}</dd></div>)}
                  {g.pitch.missing_evidence.length > 0 && <div className="sm:col-span-2">
                    <dt className="font-medium">Reporting needed</dt>
                    <dd><ul className="list-disc pl-5">{g.pitch.missing_evidence.map((item, i) => <li key={i}>{item}</li>)}</ul></dd>
                  </div>}
                  <div className="sm:col-span-2 text-xs" style={{ color: 'var(--muted)' }}>
                    <dt className="inline">Model assessments (0–5): </dt>
                    <dd className="inline">reader value {g.pitch.scores.reader_value} · originality {g.pitch.scores.originality} · evidence {g.pitch.scores.evidence}. These are editorial judgments, not verified facts.</dd>
                  </div>
                </dl>
              ) : <p className="text-xs" style={{ color: 'var(--muted)' }}>Earlier source-group suggestion; no editorial assessment yet. Refresh to discover new pitches.</p>}
              <h3 className="text-sm font-medium">Supporting evidence</h3>
              <ul className="text-sm space-y-1">
                {candidates.map((c) => (
                  <li key={c.id}>
                    <a href={c.source_url} target="_blank" rel="noopener noreferrer" className="underline">{c.title}</a> · {publisherName(c)}
                    {g.pitch?.source_contributions.find(item => item.candidate_id === c.id)?.contribution && <p style={{ color: 'var(--muted)' }}>{g.pitch.source_contributions.find(item => item.candidate_id === c.id)?.contribution}</p>}
                  </li>
                ))}
              </ul>
              {!candidates.length && <p className="text-xs" style={{ color: 'var(--muted)' }}>All of this topic’s sources are used or reserved right now. New evidence will be added here as it arrives.</p>}
              {candidates.length !== g.candidate_ids.length && <p className="text-xs" style={{ color: 'var(--muted)' }}>Some supporting sources are no longer available and are left out. Refresh suggestions to reassess this pitch.</p>}
              {candidates.length > chosen.length && <p className="text-xs" style={{ color: 'var(--muted)' }}>An article takes up to 8 sources; the first 8 are preselected and you can change them on the next screen.</p>}
              <div className="flex flex-wrap gap-3">
                <Button
                  disabled={busy || !chosen.length}
                  onClick={() =>
                    run(() =>
                      combine(
                        chosen.map((c) => c.id),
                        // The topic name is broad; start from the latest article angle, editable next.
                        g.previous_titles?.[0] || g.title,
                        pitchEditorialDirection(g, chosen)
                      )
                    )
                  }
                >
                  Choose sources & direction
                </Button>
                <Button
                  variant="ghost"
                  disabled={busy}
                  onClick={() => run(() => patch({ group_id: g.id }))}
                >
                  Dismiss suggestion
                </Button>
              </div>
              </div>
            </details>
            </div>
            )
          })}
          </div>}
          {!suggestions.length && (
            <p className="text-sm">No available suggestions. Refresh suggestions to assess the collected evidence.</p>
          )}
        </>
      )}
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
      <details className="admin-maintenance"><summary>Article maintenance</summary><AdminOperations area="articles" /></details>
    </div>
  )
}
