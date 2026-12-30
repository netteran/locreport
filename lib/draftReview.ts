/** Review page of a new draft, with AI's classification prefilled (the draft row has no columns for it). */
export function draftReviewHref(id: string, classification?: { impact_score?: number | null; time_horizon?: string | null } | null): string {
  const params = new URLSearchParams()
  if (classification?.impact_score) params.set('impact_score', String(classification.impact_score))
  if (classification?.time_horizon) params.set('time_horizon', classification.time_horizon)
  const query = params.toString()
  return `/admin/drafts/${id}${query ? `?${query}` : ''}`
}
