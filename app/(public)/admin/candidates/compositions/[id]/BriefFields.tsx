'use client'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { BRIEF_FIELD_LIMITS, type BriefField } from '@/lib/compositionBrief'
import { publisherName, searchEvidence } from '@/lib/candidateFilters'
import type { ClaimCheck } from '@/lib/claimCheck'
import type { SourceCandidate } from '@/lib/researchTypes'

const muted = { color: 'var(--muted)' }

/** One of the editor's own fields: label, what belongs in it, and the box. */
export function BriefTextField({ name, label, hint, value, rows, required, disabled, onChange }: {
  name: BriefField; label: string; hint: string; value: string; rows: number
  required?: boolean; disabled: boolean; onChange: (value: string) => void
}) {
  return (
    <div className="space-y-1">
      <label htmlFor={`brief-${name}`} className="block font-semibold">
        {label}{!required && <span className="font-normal" style={muted}> (optional)</span>}
      </label>
      <p id={`brief-${name}-hint`} className="text-sm" style={muted}>{hint}</p>
      <Textarea id={`brief-${name}`} aria-describedby={`brief-${name}-hint`} required={required} value={value}
        rows={rows} maxLength={BRIEF_FIELD_LIMITS[name]} disabled={disabled} onChange={e => onChange(e.target.value)} />
    </div>
  )
}

const VERDICT_TITLE: Record<ClaimCheck['verdict'], string> = {
  arguable: 'Worth arguing',
  too_safe: 'Too safe: hardly anyone would disagree',
  unsupported: 'Your material does not back this up yet',
}

export function ClaimCheckResult({ check }: { check: ClaimCheck }) {
  return (
    <section role="status" aria-label="Claim check" className="rounded-lg border p-4 space-y-2 text-sm"
      style={{ borderColor: check.verdict === 'arguable' ? 'var(--accent)' : 'var(--gold)', background: 'var(--surface)' }}>
      <h2 className="font-semibold text-base" style={{ margin: 0 }}>{VERDICT_TITLE[check.verdict]}</h2>
      <p>{check.reason}</p>
      <p><strong>Best case against you:</strong> {check.objection}</p>
      {check.question && <p><strong>To make it sharper:</strong> {check.question}</p>}
      {check.unread_links.length > 0 && (
        <div>
          <p><strong>Could not open:</strong> paste the part you need from {check.unread_links.length === 1 ? 'this page' : 'these pages'} into your own evidence.</p>
          <ul className="list-disc pl-5">{check.unread_links.map(url => <li key={url} className="break-all">{url}</li>)}</ul>
        </div>
      )}
    </section>
  )
}

/** Search the whole evidence pool and add sources one by one. */
export function EvidencePicker({ chosen, disabled, onAdd }: {
  chosen: string[]; disabled: boolean; onAdd: (source: SourceCandidate) => void
}) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<SourceCandidate[] | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    setError('')
    if (query.trim().length < 2) { setResults(null); return }
    let current = true
    const timer = setTimeout(() => {
      searchEvidence(query)
        .then(rows => { if (current) setResults(rows) })
        .catch(e => { if (current) setError(e instanceof Error ? e.message : String(e)) })
    }, 300)
    return () => { current = false; clearTimeout(timer) }
  }, [query])
  const usable = (results ?? []).filter(c => ['available', 'used'].includes(c.status) && !chosen.includes(c.id))
  return (
    <div className="space-y-2">
      <label htmlFor="evidence-search" className="block font-semibold">Search the evidence pool</label>
      <p className="text-sm" style={muted}>Look for one source that backs you up, one that contradicts you and one with hard numbers.</p>
      <Input id="evidence-search" type="search" value={query} disabled={disabled}
        placeholder="e.g. translation cost savings" onChange={e => setQuery(e.target.value)} />
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {results && !usable.length && !error && <p className="text-sm" style={muted}>{results.length ? 'Everything that matches is already selected, set aside or used by an unfinished article.' : 'Nothing in the pool matches. Try fewer or broader words.'}</p>}
      {usable.length > 0 && (
        <ul className="max-h-80 overflow-y-auto divide-y rounded-lg border" style={{ borderColor: 'var(--border)' }}>
          {usable.slice(0, 30).map(c => (
            <li key={c.id} className="flex items-start justify-between gap-3 px-3 py-2" style={{ borderColor: 'var(--border)' }}>
              <span className="min-w-0 text-sm">
                <a href={c.source_url} target="_blank" rel="noopener noreferrer" className="font-medium break-words">{c.title} ↗</a>
                <span className="block text-xs" style={muted}>{publisherName(c)} · {c.source_published_at?.slice(0, 10) || 'Undated'}{c.status === 'used' && ' · used before'}</span>
              </span>
              <Button size="xs" variant="secondary" disabled={disabled} aria-label={`Add ${c.title}`} onClick={() => onAdd(c)}>Add</Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
