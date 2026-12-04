import type { Metadata } from 'next'
import { createServiceClient } from '@/lib/supabase/server'
import { LocStockClient } from './LocStockClient'

// Static, not force-dynamic. The page carries ~2 years of daily closes for every
// ticker (~2 MB of HTML), and rebuilding it on every visit was the costliest route
// on the Hobby plan's Active CPU budget. Quotes only change when /api/market-quotes
// runs, which revalidates this path on demand; the week is a safety net. Every
// regeneration is an ISR write — see "ISR write budget" in CLAUDE.md.
export const revalidate = 604800

export const metadata: Metadata = {
  title: 'LocStock — Localization Market Index',
  description: 'Live equity overview of 39 publicly traded companies with exposure to language services, AI translation, and localization technology.',
  alternates: { canonical: '/locstock' },
}

export default async function LocStockPage() {
  const supabase = createServiceClient()
  const { data } = await supabase
    .from('market_quotes')
    .select('ticker, data, updated_at')

  const quotes: Record<string, unknown> = {}
  let updatedAt = ''
  for (const row of data ?? []) {
    quotes[row.ticker] = row.data
    if (!updatedAt || row.updated_at > updatedAt) updatedAt = row.updated_at
  }

  const staticData = await import('@/assets/data/market_quotes.json')

  // Fallback to static JSON if Supabase table is empty
  if (!Object.keys(quotes).length) {
    return (
      <div className="container public-page">
        <LocStockClient quotes={compactQuotes(staticData.quotes as Record<string, unknown>)} updatedAt={staticData.updated_at} />
      </div>
    )
  }

  // Supplement missing history from static JSON (Supabase data pre-dates history tracking)
  const staticQuotes = staticData.quotes as Record<string, { history?: unknown[] }>
  for (const ticker of Object.keys(quotes)) {
    const q = quotes[ticker] as Record<string, unknown>
    if (!q.history && staticQuotes[ticker]?.history) {
      q.history = staticQuotes[ticker].history
    }
  }

  for (const ticker of Object.keys(quotes)) {
    const q = quotes[ticker] as Record<string, unknown>
    if (Array.isArray(q.history)) q.history = compactHistory(q.history)
  }

  return (
    <div className="container public-page">
      <LocStockClient quotes={quotes} updatedAt={updatedAt} />
    </div>
  )
}

// Yahoo closes arrive as full doubles (214.35000610351562). Six significant digits
// keep every chart and sparkline identical while cutting the serialized history
// (sent twice: in the HTML and in the RSC payload) by about a quarter.
function compactHistory(history: unknown[]) {
  return history.map(point => {
    const p = point as { date: string; close: number }
    return typeof p.close === 'number' ? { date: p.date, close: Number(p.close.toPrecision(6)) } : p
  })
}

function compactQuotes(quotes: Record<string, unknown>) {
  return Object.fromEntries(Object.entries(quotes).map(([ticker, quote]) => {
    const q = quote as Record<string, unknown>
    return [ticker, Array.isArray(q.history) ? { ...q, history: compactHistory(q.history) } : q]
  }))
}
