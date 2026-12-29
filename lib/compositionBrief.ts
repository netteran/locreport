import type { Composition } from '@/lib/researchTypes'

/** Notes carried over from My topics can be long; creation and editing share this limit. */
export const EDITORIAL_DIRECTION_LIMIT = 40000

/** Length limits for the editor's own fields on Create article. */
export const BRIEF_FIELD_LIMITS = {
  title: 250,
  claim: 600,
  counterargument: 4000,
  personal_experience: 12000,
  own_evidence: 40000,
  angle: EDITORIAL_DIRECTION_LIMIT,
} as const
export type BriefField = keyof typeof BRIEF_FIELD_LIMITS

type Brief = Pick<Composition, 'claim' | 'counterargument' | 'personal_experience' | 'own_evidence'>

/**
 * What still has to be written before an analysis can be generated, in the editor's words.
 * Used by the page (to explain a disabled button) and by the generation route (to enforce it).
 */
export function briefGaps(brief: Partial<Brief>, sourceCount: number): string[] {
  const gaps: string[] = []
  if (!brief.claim?.trim()) gaps.push('your claim')
  if (!brief.personal_experience?.trim()) gaps.push('something you have seen first-hand')
  if (!brief.counterargument?.trim()) gaps.push('the best argument against you')
  if (sourceCount < 1 && !brief.own_evidence?.trim()) gaps.push('at least one source or your own evidence')
  return gaps
}

/** Distinct http(s) links in pasted text, without the punctuation that follows them in a sentence. */
export function evidenceLinks(text: string, limit = 5): string[] {
  const found = (text.match(/https?:\/\/[^\s<>"'\]]+/g) || []).map(raw => {
    let url = raw.replace(/[.,;:!?]+$/, '')
    // "(see https://example.com/a)" ends in a bracket that is not part of the address.
    while (url.endsWith(')') && url.split(')').length > url.split('(').length) url = url.slice(0, -1).replace(/[.,;:!?]+$/, '')
    return url
  }).filter(url => { try { return !!new URL(url).hostname } catch { return false } })
  return [...new Set(found)].slice(0, limit)
}
