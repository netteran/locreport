export interface AdminLink { href: string; label: string; description: string }

/**
 * Pages that share one admin area, shown as the row under the main tabs.
 * Data collection feeds both articles and facts, so it is an area of its own.
 */
export const COLLECTION_LINKS: AdminLink[] = [
  { href: '/admin/sources', label: 'Sources', description: 'Feeds and podcasts that ingest reads' },
  { href: '/admin/scraped-feeds', label: 'Generated feeds', description: 'Feeds built from sites without RSS' },
  { href: '/admin/candidates', label: 'Evidence pool', description: 'Searchable library of collected sources' },
  { href: '/admin/candidates?tab=events', label: 'Duplicate events', description: 'Merge events reported more than once' },
]
/** Three ways to write an article, then where it is reviewed and where it ends up. */
export const ARTICLE_LINKS: AdminLink[] = [
  { href: '/admin/claims', label: 'Compose from claim', description: 'Argue your own point, backed by evidence' },
  { href: '/admin/compose', label: 'Compose from material', description: 'Turn material you paste into an article' },
  { href: '/admin/direct', label: 'Add finished article', description: 'Enter an article that is already written' },
  { href: '/admin/drafts', label: 'Drafts', description: 'Review, edit and approve drafts' },
  { href: '/admin/articles', label: 'Published articles', description: 'Manage the archive' },
]

const DASHBOARD: AdminLink = { href: '/admin', label: 'Dashboard', description: 'What needs you, daily updates and sharing' }
export const COLLECTION_AREA: AdminLink = { href: COLLECTION_LINKS[0].href, label: 'Data collection', description: 'Sources, feeds and evidence for articles and facts' }
export const ARTICLES_AREA: AdminLink = { href: ARTICLE_LINKS[0].href, label: 'Articles creation', description: 'Write, review and publish articles' }
const WEEKLY: AdminLink = { href: '/admin/weekly', label: 'Weekly newsletter', description: 'Edit the complete edition, preview and send' }
const MONTHLY: AdminLink = { href: '/admin/monthly', label: 'Monthly brief', description: 'Generate, review and publish the monthly briefing' }
export const ADMIN_LINKS: AdminLink[] = [
  DASHBOARD,
  COLLECTION_AREA,
  ARTICLES_AREA,
  { href: '/admin/fact-flow', label: 'Facts creation', description: 'Create, edit and publish Fact Flow items' },
  WEEKLY,
  MONTHLY,
  { href: '/admin/directory', label: 'Directory', description: 'Edit and maintain company entries' },
  { href: '/admin/prompts', label: 'Prompts', description: 'Manage editorial instructions' },
]

const under = (pathname: string, path: string) => pathname === path || pathname.startsWith(`${path}/`)
/** The article editor lives under the evidence pool's path but belongs to Compose from claim. */
const COMPOSITION_PATH = '/admin/candidates/compositions'

/** The page within Data collection or Articles creation. `tab` is the `?tab=` value, if any. */
export function activeAreaPage(pathname: string, tab?: string | null): string | null {
  if (under(pathname, COMPOSITION_PATH)) return '/admin/claims'
  if (under(pathname, '/admin/candidates')) return tab === 'events' ? '/admin/candidates?tab=events' : '/admin/candidates'
  return [...COLLECTION_LINKS, ...ARTICLE_LINKS].find(link => under(pathname, link.href))?.href ?? null
}

export function activeAdminLink(pathname: string): AdminLink {
  const page = activeAreaPage(pathname)
  if (COLLECTION_LINKS.some(link => link.href === page)) return COLLECTION_AREA
  if (ARTICLE_LINKS.some(link => link.href === page)) return ARTICLES_AREA
  if (under(pathname, '/admin/digest-history')) return WEEKLY
  if (under(pathname, '/admin/reports')) return MONTHLY
  return ADMIN_LINKS.find(link => link !== DASHBOARD && under(pathname, link.href)) ?? DASHBOARD
}
