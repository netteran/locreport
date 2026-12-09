import type { ContentType } from './contentTaxonomy'

export interface RssSource {
  id: string
  url: string
  name: string
  active: boolean
  keywords: string[]
  // Trusted source: publish eligible deduplicated Fact Flow items automatically.
  // Full article generation and publication always require the editor.
  auto_publish: boolean
  auto_collect?: boolean
  // 'podcast' rows are manual-only: skipped by /api/ingest, drafted one episode
  // at a time from /admin/sources. See lib/podcast.ts.
  kind?: 'feed' | 'podcast'
  podcast_config?: import('./podcastConfig').PodcastConfig | null
  // Written by /api/ingest on each run; null until the first run after the
  // 20260928 migration. last_fetch_error null + last_fetch_at set = fetched OK.
  last_fetch_at?: string | null
  last_fetch_error?: string | null
  last_fetch_items?: number | null
  last_fetch_newest_at?: string | null
  created_at: string
}

export interface ContentFilter {
  keywords: string[]
  minMatches?: number
  checkFullContent?: boolean
  maxScan?: number
}

// A scrape target for the feed generator (lib/feedGenerator.ts) — an HTML
// listing page (CSS selectors) or an existing feed re-filtered by keyword.
// Served publicly at /api/feeds/[name]; an rss_sources row can point at that
// URL like any other feed. Replaces the standalone rss-generator repo.
export interface ScrapedSource {
  id: string
  name: string
  type: 'html' | 'rss'
  url: string
  active: boolean
  article_selector: string | null
  title_selector: string | null
  link_selector: string | null
  description_selector: string | null
  date_selector: string | null
  link_pattern: string | null
  feed_title: string | null
  feed_description: string | null
  content_filter: ContentFilter | null
  // Ingest-level keyword filter, copied onto rss_sources.keywords when this feed is
  // added to Sources. Distinct from content_filter, which gates generation itself.
  keywords: string[]
  classified_links: Record<string, { relevant: boolean; checkedAt: string }>
  generated_xml: string | null
  last_run_at: string | null
  last_status: 'success' | 'error' | null
  last_error: string | null
  last_item_count: number | null
  created_at: string
  updated_at: string
}

export interface Draft {
  content_type?: ContentType | null
  article_type?: 'industry' | 'monthly-summary'
  monthly_period?: string | null
  report_start_date?: string | null
  report_end_date?: string | null
  id: string
  title: string
  slug: string
  content: string
  source_url: string | null
  source_feed_id: string | null
  source_published_at: string | null
  image_url: string | null
  image_alt: string | null
  // Optional summary set before approval (drafts.excerpt, 20261209_draft_excerpt.sql).
  excerpt?: string | null
  status: 'pending' | 'approved' | 'rejected' | 'rerunning' | 'rerun'
  composition_id?: string | null
  research_only?: boolean
  // Raw Stage 1 fact sheet the draft was written from. Re-runs reuse it verbatim so only
  // the Stage 2 prose is regenerated. Null on pre-existing or hand-made drafts.
  extracted_facts: string | null
  created_at: string
  updated_at: string
}

// A generated feed plus whether an rss_sources row actually points at it. Generating
// a feed does nothing on its own, so /api/scraped-sources reports this per row.
export interface ScrapedFeedLinkStatus {
  in_sources: boolean
  source_id: string | null
  source_active: boolean | null
}

export type ScrapedFeedWithStatus = ScrapedSource & ScrapedFeedLinkStatus

export interface Article {
  id: string
  title: string
  slug: string
  excerpt: string | null
  content: string
  article_type: 'industry' | 'monthly-summary'
  content_type: ContentType
  content_slug: string
  author: string | null
  publisher: string | null
  source_url: string | null
  // Optional lead image — hero on the article page, thumbnail in listings.
  image_url: string | null
  image_alt: string | null
  signal_ids: string[]
  signal_stance: string | null
  signal_confidence: string | null
  impact_score: number | null
  time_horizon: string | null
  affected_segments: string[]
  business_implications: string[]
  tags: string[]
  published_at: string
  updated_at: string
  draft_id: string | null
  // Pruned from search (migration 20261202). Absent before that migration is applied.
  noindex?: boolean
  // pgvector column; PostgREST returns it serialized as a string
  embedding?: string | null
}

// Every Article column except the two heavy search columns: `embedding` (a
// 1536-dim pgvector that PostgREST serializes as tens of kilobytes of text per
// row) and the generated `fts` tsvector, which is roughly content-sized and is
// only ever read by Postgres itself. `select('*')` shipped both across the
// wire on every render that touched an article.
//
// `embedding` is still needed by whoever feeds it to the match_articles RPC —
// append it explicitly there rather than widening this list for everyone.
export const ARTICLE_COLUMNS = [
  'id', 'title', 'slug', 'excerpt', 'content', 'article_type', 'content_type', 'content_slug', 'author',
  'publisher', 'source_url', 'image_url', 'image_alt', 'signal_ids',
  'signal_stance', 'signal_confidence', 'impact_score', 'time_horizon',
  'affected_segments', 'business_implications', 'tags', 'published_at',
  'updated_at', 'draft_id',
].join(', ')
