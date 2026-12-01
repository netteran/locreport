import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin, unauthorized } from '@/lib/adminAuth'
import {
  INGEST_WORKFLOW,
  findDispatchedRun,
  githubIngestConfig,
  newRequestId,
  runStatus,
  sourcesInput,
  type GithubIngestConfig,
  type WorkflowRun
} from '@/lib/githubIngest'

export const dynamic = 'force-dynamic'

function github(config: GithubIngestConfig, path: string, init: RequestInit = {}) {
  return fetch(`https://api.github.com/repos/${config.repo}/actions${path}`, {
    ...init,
    cache: 'no-store',
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${config.token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      'Content-Type': 'application/json'
    }
  })
}

async function githubError(res: Response) {
  const body = await res.json().catch(() => null)
  const reason = body?.message ? `: ${body.message}` : ''
  if (res.status === 401) return `GitHub rejected GITHUB_WORKFLOW_TOKEN${reason}. Check that it has not expired.`
  if (res.status === 403 || res.status === 404) {
    return `GitHub refused the request (HTTP ${res.status})${reason}. The token needs Actions read and write access to the repository.`
  }
  return `GitHub HTTP ${res.status}${reason}`
}

/** Start ingest.yml on GitHub. 501 means no token is configured: the button
 * then falls back to running ingest from the browser, as before. */
export async function POST(req: NextRequest) {
  if (!(await requireAdmin())) return unauthorized()
  const config = githubIngestConfig()
  if (!config) return NextResponse.json({ error: 'GITHUB_WORKFLOW_TOKEN is not set', fallback: true }, { status: 501 })
  let sources: string
  try {
    sources = sourcesInput((await req.json().catch(() => ({}))).source_ids)
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 400 })
  }
  const requestId = newRequestId()
  const res = await github(config, `/workflows/${INGEST_WORKFLOW}/dispatches`, {
    method: 'POST',
    body: JSON.stringify({ ref: config.ref, inputs: { sources, request_id: requestId } })
  })
  if (!res.ok) return NextResponse.json({ error: await githubError(res) }, { status: 502 })
  return NextResponse.json({ started: true, request_id: requestId })
}

/** Status of the run started with `request_id` (or a known `run_id`). */
export async function GET(req: NextRequest) {
  if (!(await requireAdmin())) return unauthorized()
  const config = githubIngestConfig()
  if (!config) return NextResponse.json({ error: 'GITHUB_WORKFLOW_TOKEN is not set', fallback: true }, { status: 501 })
  const params = new URL(req.url).searchParams
  const runId = params.get('run_id')
  if (runId) {
    if (!/^\d+$/.test(runId)) return NextResponse.json({ error: 'Invalid run_id' }, { status: 400 })
    const res = await github(config, `/runs/${runId}`)
    if (!res.ok) return NextResponse.json({ error: await githubError(res) }, { status: 502 })
    return NextResponse.json({ run: runStatus((await res.json()) as WorkflowRun) })
  }
  const requestId = params.get('request_id') || ''
  if (!/^[a-z0-9]{8,40}$/.test(requestId)) return NextResponse.json({ error: 'Invalid request_id' }, { status: 400 })
  const res = await github(config, `/workflows/${INGEST_WORKFLOW}/runs?event=workflow_dispatch&per_page=20`)
  if (!res.ok) return NextResponse.json({ error: await githubError(res) }, { status: 502 })
  const data = (await res.json()) as { workflow_runs?: WorkflowRun[] }
  return NextResponse.json({ run: findDispatchedRun(data.workflow_runs ?? [], requestId) })
}
