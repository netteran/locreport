'use client'
import { useEffect, useState } from 'react'

/**
 * "2h ago" computed in the browser, not on the server.
 *
 * A relative time rendered on the server made every regeneration of a cached
 * page differ from the last one, so Vercel billed an ISR write even when no
 * story or fact had changed (unchanged output is free). It also went stale while
 * the page sat in the cache. The server renders `fallback`, a fixed label such
 * as the UTC clock time; the browser swaps in the relative time after mount.
 */
export function RelativeTime({ iso, fallback, withinMs }: {
  iso: string
  fallback: string
  /** Show the relative time only when the timestamp is newer than this; older ones keep `fallback`. */
  withinMs?: number
}) {
  const [label, setLabel] = useState(fallback)
  useEffect(() => {
    const diff = Date.now() - new Date(iso).getTime()
    if (Number.isNaN(diff) || (withinMs !== undefined && diff >= withinMs)) return
    setLabel(timeAgo(diff))
  }, [iso, withinMs])
  return <>{label}</>
}

function timeAgo(diff: number): string {
  const m = Math.floor(diff / 60000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m}m ago`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h ago`
  return `${Math.floor(h / 24)}d ago`
}
