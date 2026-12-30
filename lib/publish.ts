import type { createServiceClient } from '@/lib/supabase/server'
import { slugify, uniqueSlug } from '@/lib/slugify'
import { extractTeaser } from '@/lib/utils'
import { classifyArticle } from '@/lib/classify'
import { getOpenAI } from '@/lib/openai'
import { embedAndStoreArticle } from '@/lib/embeddings'
import { ensureArticleFact } from '@/lib/factFlow'
import { getDirectoryEntries, linkifyCompanyMentions } from '@/lib/companyLinks'
import { revalidateArticleSurfaces } from '@/lib/revalidate'
import { draftSourceName } from '@/lib/sourceName'
import { validateBriefing } from '@/lib/monthlyBriefing'
import { validateSourceCitations } from '@/lib/eventMatching'
import { getContentType, validSlugSegment, type ContentType } from '@/lib/contentTaxonomy'
import { tidyBriefSources, validateEditorialProtocol } from '@/lib/editorialProtocol'

type Service = ReturnType<typeof createServiceClient>

export interface ApproveDraftOverrides {
  contentType?: ContentType
  title?: string
  content?: string
  slug?: string
  excerpt?: string
  publisher?: string
  source_url?: string | null
  image_url?: string | null
  image_alt?: string | null
}

export type ApproveDraftResult =
  | { status: 'ok'; articleId: string; slug: string }
  | { status: 'error'; message: string }

/**
 * Turn a draft into a published article — classify, link directory mentions,
 * insert the article row, promote/distil its Fact Flow fact, embed it, and
 * turn over the caches. This is the one place that logic lives, so a human
 * approval (/api/drafts/[id]) uses a single transactional publication boundary. Never throws — a bad draft
 * should fail this one item, not the caller's loop.
 */
export async function approveDraft(
  supabase: Service,
  draftId: string,
  overrides: ApproveDraftOverrides = {}
): Promise<ApproveDraftResult> {
  try {
    const { data: draft, error: draftError } = await supabase
      .from('drafts')
      .select('*')
      .eq('id', draftId)
      .single()
    if (draftError || !draft) return { status: 'error', message: draftError?.message ?? 'Draft not found' }

    if (draft.research_only) return { status: 'error', message: 'Create an article from this source in the evidence pool' }
    const { data: already } = await supabase.from('articles').select('id,slug').eq('draft_id',draftId).limit(1).maybeSingle()
    if (already) return { status: 'ok', articleId: already.id, slug: already.slug }
    const storedType = getContentType(draft)
    const contentType = overrides.contentType ?? storedType
    const monthlyReport = contentType === 'report'
    if (monthlyReport !== (storedType === 'report')) {
      return { status: 'error', message: 'Use the monthly reporting workflow to publish reports.' }
    }
    const written = overrides.content ?? draft.content
    // A brief's closing Sources line is tidied (stray <br> lines, a split link) before it is checked.
    const content = contentType === 'brief' ? tidyBriefSources(written) : written
    let coveredUrls:string[]=[]
    if(draft.composition_id){
      const {data:sources,error}=await supabase.from('composition_sources').select('snapshot').eq('composition_id',draft.composition_id)
      if(error)throw new Error(error.message)
      const urls=(sources||[]).map(s=>s.snapshot.source_url as string)
      // An article can rest on the editor's own evidence alone, with no source from the pool.
      if(urls.length)validateSourceCitations(content,urls)
      // Selected evidence remains attached independently of optional body citations.
      coveredUrls=urls
    }
    const sources = [...new Set(coveredUrls)]
    let source_url = overrides.source_url !== undefined ? overrides.source_url : draft.source_url
    if (contentType === 'brief' && draft.composition_id) {
      if (sources.length !== 1 || (source_url && source_url !== sources[0])) {
        throw new Error('An industry brief needs one original source. Use analysis for a multi-source composition.')
      }
      source_url = sources[0]
    }
    validateEditorialProtocol(contentType, content, source_url)
    const titleMatch = content.match(/^#\s+(.+)$/m)
    const title = overrides.title?.trim() || titleMatch?.[1]?.trim() || draft.title || 'Untitled'
    const baseSlug = overrides.slug?.trim() || (monthlyReport ? draft.slug : slugify(title) || 'untitled')
    if (!baseSlug || !validSlugSegment(baseSlug)) throw new Error('Use a slug made of letters, numbers, hyphens, underscores, or dots.')
    const slug = await uniqueSlug(baseSlug, 'articles', supabase)
    const excerpt = overrides.excerpt?.trim() || draft.excerpt?.trim() || (monthlyReport
      ? extractTeaser(content.replace(/^#\s+.+$/m, '').trim(), 1)
      : extractTeaser(content))
    const publisher = overrides.publisher?.trim() || 'LocReport'
    const image_url = (overrides.image_url !== undefined ? overrides.image_url : draft.image_url) || null
    const image_alt = (overrides.image_alt !== undefined ? overrides.image_alt : draft.image_alt) || null

    const author = draft.source_feed_id
      ? 'LocReport Industry Desk'
      : 'LocReport Editorial Desk'

    if (monthlyReport) {
      const evidence = JSON.parse(draft.extracted_facts || '{}')
      if (!Array.isArray(evidence.allowed_urls) || !draft.monthly_period) throw new Error('Monthly report evidence snapshot is missing; regenerate the draft before publishing.')
      validateBriefing(`# ${title}\n\n${content}`, new Set(evidence.allowed_urls))
    }
    const classification = monthlyReport
      ? { impact_score: null, time_horizon: null, signal_ids: [], business_implications: [], affected_segments: [] }
      : await classifyArticle(getOpenAI(), content)
    const linkedContent = monthlyReport ? content : linkifyCompanyMentions(content, await getDirectoryEntries(supabase))

    const { data: publishedId, error: articleError } = await supabase.rpc('publish_editorial_draft', { p_draft: draftId, p_article: {
      title,
      slug,
      content: linkedContent,
      excerpt,
      source_url,
      publisher,
      image_url,
      image_alt,
      draft_id: draft.id,
      article_type: monthlyReport ? 'monthly-summary' : 'industry',
      content_type: contentType,
      author,
      impact_score: classification.impact_score,
      time_horizon: classification.time_horizon,
      signal_ids: classification.signal_ids,
      business_implications: classification.business_implications,
      affected_segments: classification.affected_segments,
      covered_urls:coveredUrls,
    } })
    if (articleError) return { status: 'error', message: articleError.message }
    const articleRow = { id: publishedId as string }

    if (articleRow?.id) {
      const sourceName = monthlyReport ? null : await draftSourceName(supabase, draft)

      const factResult = monthlyReport || draft.composition_id ? null : await ensureArticleFact(supabase, {
        articleId: articleRow.id,
        title,
        content: linkedContent,
        sourceUrl: source_url,
        sourceName,
        draftId: draft.id,
        factSheet: draft.extracted_facts,
      })
      if (factResult?.status === 'skipped') {
        console.warn(`[publish] no Fact Flow fact for article ${articleRow.id}: ${factResult.reason}`)
      }

      await embedAndStoreArticle(supabase, articleRow.id)
    }

    revalidateArticleSurfaces({ slug, content_type: contentType })

    return { status: 'ok', articleId: articleRow?.id ?? '', slug }
  } catch (err) {
    console.error(`[publish] approveDraft failed for draft ${draftId}:`, err)
    return { status: 'error', message: err instanceof Error ? err.message : String(err) }
  }
}
