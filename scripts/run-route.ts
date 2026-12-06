/**
 * Runs one scheduled-job API route on the GitHub Actions runner instead of
 * calling it on Vercel, so the job's CPU time and memory are not billed to the
 * Vercel Hobby allowance (4 CPU-hrs, 360 GB-hrs a month). The route handler is
 * the exact code Vercel would run: it is imported and called with a request
 * that carries CRON_SECRET, and its JSON body is printed for the workflow.
 *
 * Usage: npx tsx scripts/run-route.ts <path[?query]> [json body]
 * Needs the same env vars the route needs on Vercel (Supabase service key,
 * OpenAI/Gemini keys, CRON_SECRET, ADMIN_EMAIL...). Cached pages the job would
 * have invalidated are sent to https://locreport.com/api/revalidate afterwards.
 */
import { NextRequest } from 'next/server'

// Route handlers log with console.log; the workflow reads the JSON answer from
// stdout, so send every log line to stderr.
console.log = console.error
console.info = console.error
console.debug = console.error

process.env.LOCREPORT_OFFSITE_JOB = '1'

type Handler = { POST: (req: NextRequest) => Promise<Response> }
const ROUTES: Record<string, () => Promise<Handler>> = {
  '/api/scraped-sources/run': () => import('../app/api/scraped-sources/run/route'),
  '/api/ingest': () => import('../app/api/ingest/route'),
  '/api/podcasts/auto': () => import('../app/api/podcasts/auto/route'),
  '/api/research/process': () => import('../app/api/research/process/route'),
}

const SITE = process.env.SITE_ORIGIN || 'https://locreport.com'

async function flushRevalidations(): Promise<boolean> {
  const { offsiteRevalidations } = await import('../lib/revalidate')
  const paths = [...offsiteRevalidations]
  if (!paths.length) return true
  try {
    const res = await fetch(`${SITE}/api/revalidate`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.CRON_SECRET}`,
        'x-automation-secret': process.env.VERCEL_AUTOMATION_SECRET ?? '',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ paths }),
      signal: AbortSignal.timeout(60_000),
    })
    const text = await res.text()
    console.error(`[run-route] revalidated ${paths.length} path(s): ${res.status} ${text.slice(0, 300)}`)
    return res.ok
  } catch (err) {
    console.error('[run-route] revalidation request failed:', err)
    return false
  }
}

async function main() {
  const [target, body = ''] = process.argv.slice(2)
  if (!target) throw new Error('usage: run-route.ts <path[?query]> [json body]')
  if (!process.env.CRON_SECRET) throw new Error('CRON_SECRET is not set')
  const pathname = target.split('?')[0]
  const load = ROUTES[pathname]
  if (!load) throw new Error(`not a runner job: ${pathname}`)

  const { POST } = await load()
  const res = await POST(new NextRequest(`${SITE}${target}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.CRON_SECRET}`, 'Content-Type': 'application/json' },
    body: body || undefined,
  }))
  const text = await res.text()
  const flushed = await flushRevalidations()
  if (!flushed) console.error('::warning::Published pages will refresh on their own cache window instead of at once.')
  if (!res.ok) console.error(`[run-route] ${pathname} answered HTTP ${res.status}`)
  // curl --fail-with-body's exit code on an HTTP error, so the workflow treats both paths alike.
  // Exit only once stdout has flushed: process.exit() can cut a large JSON answer short in a pipe,
  // and exiting at all (rather than waiting for idle keep-alive sockets) keeps the step quick.
  const code = res.ok ? 0 : 22
  process.stdout.write(text + '\n', () => process.exit(code))
}

main().catch((err) => { console.error(err); process.exit(1) })
