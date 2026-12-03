export interface AdminLink { href: string; label: string; description: string }
export const ADMIN_LINKS: AdminLink[] = [
  { href: '/admin', label: 'Dashboard', description: 'Feed generation, ingest and market updates' },
  { href: '/admin/candidates', label: 'Articles creation', description: 'Sources, evidence, suggestions, drafts and published articles' },
  { href: '/admin/fact-flow', label: 'Facts creation', description: 'Create, edit and publish Fact Flow items' },
  { href: '/admin/weekly', label: 'Weekly newsletter', description: 'Edit the complete edition, preview and send' },
  { href: '/admin/monthly', label: 'Monthly brief', description: 'Generate, review and publish the monthly briefing' },
  { href: '/admin/directory', label: 'Directory', description: 'Edit and maintain company entries' },
  { href: '/admin/prompts', label: 'Prompts', description: 'Manage editorial instructions' },
]

/**
 * The "Articles creation" menu, grouped by workflow stage. The tabs of /admin/candidates are
 * ordinary links here (`?tab=`), so one menu covers every page and tab. URLs are unchanged.
 */
export interface ArticleStage { label: string; links: AdminLink[] }
export const CANDIDATE_TABS = ['candidates', 'topics', 'groups', 'compositions', 'events'] as const
export type CandidateTab = typeof CANDIDATE_TABS[number]
export const candidateTabHref = (tab: CandidateTab) => tab === 'candidates' ? '/admin/candidates' : `/admin/candidates?tab=${tab}`
export const ARTICLE_STAGES: ArticleStage[] = [
  { label: 'Collect', links: [
    { href: '/admin/sources', label: 'Sources', description: 'Feeds and podcasts that ingest reads' },
    { href: '/admin/scraped-feeds', label: 'Generated feeds', description: 'Feeds built from sites without RSS' },
    { href: candidateTabHref('candidates'), label: 'Evidence pool', description: 'Collected sources waiting to be used' },
    { href: candidateTabHref('events'), label: 'Duplicate events', description: 'Merge events reported more than once' },
  ] },
  { label: 'Plan', links: [
    { href: candidateTabHref('groups'), label: 'Suggested articles', description: 'Broad topics proposed from the evidence' },
    { href: candidateTabHref('topics'), label: 'My topics', description: 'Your own topics, gathering evidence' },
  ] },
  { label: 'Write', links: [
    { href: candidateTabHref('compositions'), label: 'In progress', description: 'Articles being written from chosen sources' },
    { href: '/admin/compose', label: 'Compose from material', description: 'Write from material you supply' },
    { href: '/admin/direct', label: 'Add finished article', description: 'Enter an article that is already written' },
  ] },
  { label: 'Publish', links: [
    { href: '/admin/drafts', label: 'Drafts to review', description: 'Review, edit and approve drafts' },
    { href: '/admin/articles', label: 'Published articles', description: 'Manage the archive' },
  ] },
]
const ARTICLE_LINKS = ARTICLE_STAGES.flatMap(stage => stage.links)

const pathOf = (href: string) => href.split('?')[0]
const under = (pathname: string, path: string) => pathname === path || pathname.startsWith(`${path}/`)

/** The article-menu link for this page. `tab` is the /admin/candidates `?tab=` value, if any. */
export function activeArticleLink(pathname: string, tab?: string | null): string | null {
  if (under(pathname, '/admin/candidates/compositions')) return candidateTabHref('compositions')
  if (pathname === '/admin/candidates') {
    const known = CANDIDATE_TABS.find(t => t === tab)
    return candidateTabHref(known ?? 'candidates')
  }
  return ARTICLE_LINKS.find(link => !link.href.includes('?') && under(pathname, link.href))?.href ?? null
}

export function activeAdminLink(pathname: string): AdminLink {
  if (ARTICLE_LINKS.some(link => under(pathname, pathOf(link.href)))) return ADMIN_LINKS[1]
  if (pathname.startsWith('/admin/digest-history') || pathname.startsWith('/admin/weekly')) return ADMIN_LINKS[3]
  if (pathname.startsWith('/admin/reports') || pathname.startsWith('/admin/monthly')) return ADMIN_LINKS[4]
  return ADMIN_LINKS.find(link => link.href !== '/admin' && under(pathname, link.href)) || ADMIN_LINKS[0]
}
