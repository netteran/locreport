/** Manual ingest on GitHub Actions: the dashboard starts ingest.yml through
 * workflow_dispatch, so collection and Fact Flow matching finish even if the
 * admin closes the tab. Pure helpers live here; the route does the HTTP. */

export const INGEST_WORKFLOW = 'ingest.yml'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export interface GithubIngestConfig {
  token: string
  repo: string
  ref: string
}

/** Null when no token is set: callers fall back to the in-browser ingest. */
export function githubIngestConfig(env: Record<string, string | undefined> = process.env): GithubIngestConfig | null {
  const token = env.GITHUB_WORKFLOW_TOKEN?.trim()
  if (!token) return null
  return {
    token,
    repo: env.GITHUB_WORKFLOW_REPO?.trim() || 'netteran/locreport',
    ref: env.GITHUB_WORKFLOW_REF?.trim() || 'main'
  }
}

/** The workflow input is a comma-separated list; only source UUIDs may reach it. */
export function sourcesInput(sourceIds: unknown): string {
  if (sourceIds == null) return ''
  if (!Array.isArray(sourceIds) || sourceIds.length > 200 || sourceIds.some((id) => typeof id !== 'string' || !UUID.test(id))) {
    throw new Error('source_ids must be an array of source UUIDs')
  }
  return sourceIds.join(',')
}

export interface WorkflowRun {
  id: number
  status: string
  conclusion: string | null
  html_url: string
  created_at: string
  event: string
}

export interface IngestRunStatus {
  id: number
  status: string
  conclusion: string | null
  url: string
  done: boolean
}

/** The dispatch API returns no run id, so the run is found by time: the
 * earliest manual run created after the dispatch (with a little clock slack). */
export function findDispatchedRun(runs: WorkflowRun[], since: string): IngestRunStatus | null {
  const after = Date.parse(since) - 15_000
  if (!Number.isFinite(after)) return null
  const match = runs
    .filter((r) => r.event === 'workflow_dispatch' && Date.parse(r.created_at) >= after)
    .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at))[0]
  return match ? runStatus(match) : null
}

export function runStatus(run: WorkflowRun): IngestRunStatus {
  return {
    id: run.id,
    status: run.status,
    conclusion: run.conclusion,
    url: run.html_url,
    done: run.status === 'completed'
  }
}

export function describeRun(run: IngestRunStatus | null): string {
  if (!run) return 'Starting on GitHub…'
  if (run.status === 'queued' || run.status === 'pending' || run.status === 'waiting') {
    return 'Queued on GitHub (waits for any run already in progress)…'
  }
  if (!run.done) return 'Running on GitHub. You can close this page…'
  if (run.conclusion === 'success') return 'GitHub run finished'
  if (run.conclusion === 'failure') return 'GitHub run finished with errors'
  return `GitHub run ${run.conclusion ?? 'ended'}`
}
