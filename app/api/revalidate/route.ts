import { NextRequest, NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { isCronRequest, unauthorized } from '@/lib/adminAuth'

// Scheduled jobs (ingest, Fact Flow processing, podcasts) run on GitHub Actions
// runners, not in Vercel functions, so they cannot call revalidatePath()
// themselves. scripts/run-route.ts collects the paths a job would have
// invalidated and sends them here in one request at the end of each call.
// Only concrete paths are accepted: a dynamic segment ('/x/[y]') would
// invalidate every page under it, which is what blew the ISR write budget.
const MAX_PATHS = 300

export async function POST(req: NextRequest) {
  if (!isCronRequest(req)) return unauthorized()
  const body = await req.json().catch(() => null)
  const paths: unknown = body?.paths
  if (!Array.isArray(paths) || paths.length > MAX_PATHS || paths.some(
    (p) => typeof p !== 'string' || !p.startsWith('/') || p.startsWith('//') || p.length > 400 || /[\[\]\s]/.test(p)
  )) {
    return NextResponse.json({ error: `paths must be up to ${MAX_PATHS} concrete site paths` }, { status: 400 })
  }
  const failed: string[] = []
  for (const path of new Set(paths as string[])) {
    try {
      revalidatePath(path)
    } catch (err) {
      console.error(`[revalidate] could not revalidate ${path}:`, err)
      failed.push(path)
    }
  }
  return NextResponse.json({ revalidated: paths.length - failed.length, failed })
}
