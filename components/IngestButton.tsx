'use client'
import { useState } from 'react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { ResearchRunStatus } from '@/components/ResearchProcessButton'
import { postResearchJson, runResearchPipeline, type ResearchRunResult } from '@/lib/manualResearch'
import { IngestDetails } from '@/components/IngestDetails'
import type { IngestSourceResult } from '@/lib/ingestReport'
import { describeRun, type IngestRunStatus } from '@/lib/githubIngest'

type IngestState = 'idle' | 'confirm' | 'running' | 'github' | 'done' | 'error'
export type IngestResult = { processed: number; skipped: number; errors: string[]; research: ResearchRunResult; source_results?: IngestSourceResult[] }
/** Set when the run went to GitHub Actions instead of the browser. */
export type GithubIngestResult = { github: IngestRunStatus }

const POLL_MS = 10_000
const POLL_LIMIT_MS = 80 * 60_000

async function getJson(url: string) {
  const response = await fetch(url, { cache: 'no-store' })
  const data = await response.json().catch(() => null)
  if (!response.ok || !data) throw new Error(data?.error || `HTTP ${response.status}`)
  return data
}

/** Starts ingest.yml on GitHub. Returns null when no token is configured, so
 * the caller falls back to running ingest from this tab. */
async function startOnGithub(sourceIds?: string[]): Promise<string | null> {
  const response = await fetch('/api/ingest/github', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(sourceIds?.length ? { source_ids: sourceIds } : {})
  })
  const data = await response.json().catch(() => null)
  if (response.status === 501 && data?.fallback) return null
  if (!response.ok || !data?.request_id) throw new Error(data?.error || `HTTP ${response.status}`)
  return data.request_id as string
}

interface Props {
  label: string
  sourceIds?: string[]   // empty/omitted = all active sources
  requireConfirm?: boolean
  confirmMessage?: string
  onDone?: (result: IngestResult | GithubIngestResult) => void
  compact?: boolean
}

export function IngestButton({ label, sourceIds, requireConfirm, confirmMessage, onDone, compact }: Props) {
  const size = compact ? 'xs' : 'sm'
  const text = compact ? 'text-xs' : 'text-sm'
  const [state, setState] = useState<IngestState>('idle')
  const [result, setResult] = useState<IngestResult | null>(null)
  const [progress, setProgress] = useState('')
  const [error, setError] = useState('')
  const [githubRun, setGithubRun] = useState<IngestRunStatus | null>(null)

  /** Follows the GitHub run until it completes. Closing the page is safe:
   * the run carries on and its result shows on Source candidates. */
  async function followGithub(requestId: string) {
    const until = Date.now() + POLL_LIMIT_MS
    let run: IngestRunStatus | null = null
    while (Date.now() < until) {
      await new Promise(resolve => setTimeout(resolve, POLL_MS))
      try {
        const data = await getJson(run ? `/api/ingest/github?run_id=${run.id}` : `/api/ingest/github?request_id=${encodeURIComponent(requestId)}`)
        run = data.run ?? run
      } catch {
        // A failed status check is not a failed run; keep following it.
        continue
      }
      setGithubRun(run)
      setProgress(describeRun(run))
      if (run?.done) {
        setState('done')
        onDone?.({ github: run })
        return
      }
    }
    setState('done')
  }

  async function run() {
    setState('running')
    setResult(null)
    setGithubRun(null)
    setError('')
    setProgress('Starting on GitHub…')
    try {
      const requestId = await startOnGithub(sourceIds)
      if (requestId) {
        setState('github')
        setProgress(describeRun(null))
        await followGithub(requestId)
        return
      }
      setState('running')
      setProgress('Collecting source evidence…')
      const params = sourceIds?.length ? `?sources=${sourceIds.join(',')}` : ''
      const data = await postResearchJson(`/api/ingest${params}`)
      const research = await runResearchPipeline({ sourceIds, onProgress: setProgress })
      const result: IngestResult = {
        processed: data.processed ?? 0,
        skipped: data.skipped ?? 0,
        errors: data.errors ?? [],
        source_results: data.source_results,
        research
      }
      setResult(result)
      setState('done')
      onDone?.(result)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Collection failed')
      setState('error')
    }
  }

  function reset() {
    setState('idle')
    setResult(null)
    setGithubRun(null)
  }

  const runLink = githubRun && (
    <a href={githubRun.url} target="_blank" rel="noopener noreferrer" className={`${text} underline underline-offset-2`} style={{ color: 'var(--accent)' }}>
      View run on GitHub ↗
    </a>
  )

  if (state === 'github' || (state === 'done' && !result && githubRun)) {
    const failed = githubRun?.done && githubRun.conclusion !== 'success'
    return (
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-3 flex-wrap">
          <span
            className={`${text} ${state === 'github' ? 'animate-pulse' : 'font-medium'}`}
            role={failed ? 'alert' : 'status'}
            style={{ color: failed ? 'var(--destructive, #e53e3e)' : state === 'github' ? 'var(--muted)' : 'var(--accent)' }}
          >
            {githubRun?.done ? describeRun(githubRun) : progress}
          </span>
          {runLink}
          {state === 'done' && (
            <>
              <Link href="/admin/candidates" className={`${text} underline underline-offset-2`} style={{ color: 'var(--accent)' }}>
                Review source candidates →
              </Link>
              <Button size={size} variant="ghost" onClick={reset}>↺</Button>
            </>
          )}
        </div>
        {state === 'github' && (
          <span className="text-xs" style={{ color: 'var(--muted)' }}>
            Collection and Fact Flow matching run on GitHub, so they finish even if you close this page.
          </span>
        )}
      </div>
    )
  }

  if (state === 'confirm') {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <span className={text} style={{ color: 'var(--muted)' }}>
          {confirmMessage ?? 'Collect source evidence, process Fact Flow and refresh article suggestions? Eligible facts from Auto sources will publish.'}
        </span>
        <Button size={size} onClick={run}>Confirm</Button>
        <Button size={size} variant="ghost" onClick={reset}>Cancel</Button>
      </div>
    )
  }

  if (state === 'running') {
    return (
      <Button size={size} variant="secondary" disabled>
        <span className="animate-pulse">{progress}</span>
      </Button>
    )
  }

  if (state === 'done' && result) {
    return (
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-3 flex-wrap">
          <span className={`${text} font-medium`} style={{ color: result.processed > 0 ? 'var(--accent)' : 'var(--muted)' }}>
            {result.processed > 0
              ? `+${result.processed} source candidate${result.processed !== 1 ? 's' : ''} collected`
              : result.errors.length ? '0 collected; collection had errors' : '0 new candidates collected'}
          </span>
          <Link
            href="/admin/candidates"
            className={`${text} underline underline-offset-2`}
            style={{ color: 'var(--accent)' }}
          >
            Review source candidates →
          </Link>
          <Button size={size} variant="ghost" onClick={reset}>↺</Button>
        </div>
        <ResearchRunStatus result={result.research} />
        {result.source_results && <IngestDetails sources={result.source_results} />}
        {result.errors.length > 0 && (
          <details className="text-xs" style={{ color: 'var(--destructive, #e53e3e)' }}>
            <summary style={{ cursor: 'pointer' }}>{result.errors.length} error{result.errors.length !== 1 ? 's' : ''}</summary>
            <ul className="mt-1 space-y-0.5 pl-3">
              {result.errors.map((e, i) => <li key={i}>{e}</li>)}
            </ul>
          </details>
        )}
      </div>
    )
  }

  if (state === 'error') {
    return (
      <div className="flex items-center gap-2">
        <span className={text} role="alert" style={{ color: 'var(--destructive, #e53e3e)' }}>{error}</span>
        <Button size={size} variant="ghost" onClick={reset}>↺</Button>
      </div>
    )
  }

  return (
    <Button size={size} variant="secondary" onClick={requireConfirm ? () => setState('confirm') : run}>
      {label}
    </Button>
  )
}
