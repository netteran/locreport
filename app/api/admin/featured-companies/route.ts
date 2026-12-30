import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin, unauthorized } from '@/lib/adminAuth'
import { createClient } from '@/lib/supabase/server'
import { fetchDirectoryEntries } from '@/lib/directory'
import { FEATURED_LIMIT, toggleFeatured } from '@/lib/directoryFeatured'
import { readFeatured, writeFeatured } from '@/lib/directoryFeaturedStore'
import { revalidateDirectorySurfaces } from '@/lib/revalidate'

function failed(err: unknown) {
  return NextResponse.json({ error: err instanceof Error ? err.message : 'Something went wrong' }, { status: 500 })
}

export async function GET() {
  if (!(await requireAdmin())) return unauthorized()
  try {
    return NextResponse.json({ slugs: await readFeatured() })
  } catch (err) {
    return failed(err)
  }
}

// Ticks or unticks one company: { slug, featured }.
export async function POST(req: NextRequest) {
  if (!(await requireAdmin())) return unauthorized()
  const { slug, featured } = await req.json().catch(() => ({}))
  if (typeof slug !== 'string' || typeof featured !== 'boolean') {
    return NextResponse.json({ error: 'slug and featured required' }, { status: 400 })
  }
  try {
    const known = (await fetchDirectoryEntries(await createClient())).map(e => e.slug)
    if (!known.includes(slug)) return NextResponse.json({ error: 'Unknown company' }, { status: 404 })

    const slugs = toggleFeatured(await readFeatured(), slug, featured, known)
    if (!slugs) {
      return NextResponse.json({ error: `${FEATURED_LIMIT} companies are already featured. Untick one first.` }, { status: 409 })
    }
    await writeFeatured(slugs)
    revalidateDirectorySurfaces()
    return NextResponse.json({ slugs })
  } catch (err) {
    return failed(err)
  }
}
