'use client'

import Link from 'next/link'
import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { ContentBadge } from './ContentBadge'
import { HeroCarousel } from './HeroCarousel'
import { HomeLogoTicker } from './HomeLogoTicker'
import { CONTENT_TYPES, CONTENT_TAXONOMY, type ContentFilter, type ContentType } from '@/lib/contentTaxonomy'
import type { FeedPage, FeedPost } from '@/lib/contentFeed'
import { feedPageFromPath, feedPagePath, type FeedCursor } from '@/lib/feedPagination'
import { SITE_URL } from '@/lib/seo'
import { imageFrameBox, imageFrameStyle } from '@/lib/imageFrame'

const FILTERS: ContentFilter[] = ['all', ...CONTENT_TYPES]
const pubDate = new Intl.DateTimeFormat('en-GB', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' })

async function fetchPage(page: number, type: ContentFilter, signal: AbortSignal, before?: FeedCursor): Promise<FeedPage> {
  const params = new URLSearchParams({ page: String(page), type })
  if (before) {
    params.set('before', before.publishedAt)
    params.set('id', before.id)
  }
  const response = await fetch(`/api/content/feed?${params}`, { signal })
  if (!response.ok) throw new Error('Could not load the stories. Please try again.')
  return response.json()
}

function normalClick(event: MouseEvent<HTMLAnchorElement>) {
  return !(event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
}

function updateCanonical(page: number) {
  const link = document.querySelector<HTMLLinkElement>('link[rel="canonical"]')
  if (link) link.href = SITE_URL + feedPagePath(page)
}

/** Class + style for an image's wrapper, adding the "whole image" backdrop when chosen. */
function framedBox(className: string, post: FeedPost) {
  const box = imageFrameBox(post.imageFrame, post.imageUrl ?? '')
  return { className: box.className ? `${className} ${box.className}` : className, style: box.style }
}

function PostCard({ post }: { post: FeedPost }) {
  return (
    <article className="editorial-home__card">
      {post.imageUrl && (
        <Link href={post.href} aria-hidden="true" tabIndex={-1} {...framedBox('editorial-home__card-image', post)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={post.imageUrl} alt="" width={640} height={360} loading="lazy" decoding="async" style={imageFrameStyle(post.imageFrame)} />
        </Link>
      )}
      <div className="editorial-home__card-copy">
        <div className="content-card-meta">
          <ContentBadge contentType={post.contentType} />
          <time dateTime={post.publishedAt}>{pubDate.format(new Date(post.publishedAt))}</time>
        </div>
        <h3><Link href={post.href}>{post.title}</Link></h3>
        {post.excerpt && <p>{post.excerpt}</p>}
        {post.author && <p className="editorial-home__card-author">{post.author}</p>}
      </div>
    </article>
  )
}

type LeadProps = {
  post: FeedPost | undefined
  /** Position in the carousel; only the first story is the page's h1 and its LCP image. */
  index?: number
  loadImage?: boolean
}

function LeadPost({ post, index = 0, loadImage = true }: LeadProps) {
  if (!post) return (
    <section className="editorial-home__lead">
      <h1>LocReport</h1>
      <p>Follow <Link href="/fact-flow">Fact Flow</Link> for the latest sourced news.</p>
    </section>
  )
  const Heading = index === 0 ? 'h1' : 'h2'
  const image = loadImage ? framedBox('editorial-home__image', post) : { className: 'editorial-home__image' }
  return (
    <article className="editorial-home__lead" aria-label={index === 0 ? 'Latest story' : undefined}>
      <div className="editorial-home__lead-copy">
        <p className="editorial-home__label"><ContentBadge contentType={post.contentType} /></p>
        <Heading className="editorial-home__headline"><Link href={post.href}>{post.title}</Link></Heading>
        {post.excerpt && <p className="editorial-home__summary">{post.excerpt}</p>}
        <p className="editorial-home__byline">
          {post.author && <>{post.author} · </>}
          <time dateTime={post.publishedAt}>{pubDate.format(new Date(post.publishedAt))}</time>
        </p>
        <Link className="editorial-home__read" href={post.href}>Read the {post.contentType}</Link>
      </div>
      {post.imageUrl && (
        <Link href={post.href} aria-hidden="true" tabIndex={-1} {...image}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={loadImage ? post.imageUrl : undefined} alt="" width={1120} height={700} fetchPriority={index === 0 ? 'high' : undefined} style={imageFrameStyle(post.imageFrame)} />
        </Link>
      )}
    </article>
  )
}

type Props = {
  initial: FeedPage
  /** Homepage only: the stories rotating in the lead spot while no filter is on. */
  leads?: FeedPost[]
  archiveType?: ContentType
  companion?: ReactNode
}

export function ContentFeed({ initial, leads = [], archiveType, companion }: Props) {
  const [filter, setFilter] = useState<ContentFilter>(archiveType ?? 'all')
  const [feed, setFeed] = useState(initial)
  const [pending, setPending] = useState<ContentFilter | 'more' | null>(null)
  const [error, setError] = useState('')
  const [visit, setVisit] = useState(0)
  const activeRequest = useRef<AbortController | null>(null)
  const snapshots = useRef(new Map([[initial.page, initial]]))
  const initialPage = initial.page
  const featured = initialPage === 1 && !archiveType

  useEffect(() => {
    if (archiveType) return () => activeRequest.current?.abort()
    function restorePage() {
      const page = feedPageFromPath(window.location.pathname)
      if (page === null) return
      const snapshot = snapshots.current.get(page)
      if (!snapshot) return
      activeRequest.current?.abort()
      setPending(null)
      setError('')
      setFilter('all')
      setFeed(snapshot)
      updateCanonical(page)
    }
    window.addEventListener('popstate', restorePage)
    return () => {
      window.removeEventListener('popstate', restorePage)
      activeRequest.current?.abort()
    }
  }, [archiveType])

  // The filters and Load More live in this component's state, so a logo link to
  // "/" would leave them as they were. Start the homepage over instead.
  useEffect(() => {
    if (!featured) return
    function restartHome(event: globalThis.MouseEvent) {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      if (!(event.target instanceof Element) || !event.target.closest('.site-logo, .footer-logo')) return
      activeRequest.current?.abort()
      setPending(null)
      setError('')
      setFilter('all')
      setFeed(initial)
      setVisit(count => count + 1)
      updateCanonical(1)
      window.scrollTo({ top: 0 })
    }
    // Capture: the link's own handler cancels the native event before it bubbles here.
    document.addEventListener('click', restartHome, true)
    return () => document.removeEventListener('click', restartHome, true)
  }, [featured, initial])

  async function changeFilter(event: MouseEvent<HTMLAnchorElement>, type: ContentFilter) {
    if (!normalClick(event)) return
    event.preventDefault()
    activeRequest.current?.abort()
    if (type === filter) {
      setPending(null)
      return
    }
    setError('')
    const cached = type === 'all' && snapshots.current.get(feedPageFromPath(window.location.pathname) ?? initialPage)
    if (cached) {
      setFilter('all')
      setFeed(cached)
      setPending(null)
      return
    }
    const controller = new AbortController()
    activeRequest.current = controller
    setPending(type)
    try {
      const loaded = await fetchPage(1, type, controller.signal)
      if (controller.signal.aborted) return
      setFeed(loaded)
      setFilter(type)
    } catch {
      if (!controller.signal.aborted) setError('Could not switch the feed. Please try again.')
    } finally {
      if (activeRequest.current === controller) {
        activeRequest.current = null
        setPending(null)
      }
    }
  }

  async function loadMore() {
    if (pending || feed.nextPage === null || activeRequest.current && !activeRequest.current.signal.aborted) return
    const controller = new AbortController()
    activeRequest.current = controller
    setPending('more')
    setError('')
    try {
      const loaded = await fetchPage(feed.nextPage, filter, controller.signal, feed.posts.at(-1))
      if (controller.signal.aborted) return
      const seen = new Set(feed.posts.map(post => post.id))
      const combined = { ...loaded, posts: [...feed.posts, ...loaded.posts.filter(post => !seen.has(post.id))] }
      setFeed(combined)
      if (filter === 'all' && loaded.posts.length) {
        snapshots.current.set(loaded.page, combined)
        window.history.pushState(null, '', feedPagePath(loaded.page))
        updateCanonical(loaded.page)
      }
    } catch {
      if (!controller.signal.aborted) setError('Could not load more stories. Please try again.')
    } finally {
      if (activeRequest.current === controller) {
        activeRequest.current = null
        setPending(null)
      }
    }
  }

  const rotating = featured && filter === 'all' && leads.length > 1
  // The feed is already newest first, so without the carousel its first post leads.
  const leadIds = new Set((rotating ? leads : feed.posts.slice(0, 1)).map(post => post.id))
  const cards = featured ? feed.posts.filter(post => !leadIds.has(post.id)) : feed.posts
  const showEmpty = !feed.posts.length && (!featured || filter !== 'all')

  return (
    <>
      {!archiveType && (
        <nav aria-label="Filter stories" className="content-filters">
          {FILTERS.map(type => (
            <a key={type} href={type === 'all' ? '/' : CONTENT_TAXONOMY[type].path}
              aria-current={filter === type ? 'true' : undefined}
              onClick={event => changeFilter(event, type)}>
              {type === 'all' ? 'All' : CONTENT_TAXONOMY[type].name}
            </a>
          ))}
        </nav>
      )}
      {featured && (
        <>
          <div className="editorial-home__opening">
            {rotating ? (
              <HeroCarousel key={visit} posts={leads}>
                {(post, index, loadImage) => <LeadPost post={post} index={index} loadImage={loadImage} />}
              </HeroCarousel>
            ) : <LeadPost post={feed.posts[0]} />}
            {companion}
          </div>
          <HomeLogoTicker />
        </>
      )}
      <section className="editorial-home__below" aria-label="Stories" aria-busy={pending !== null}>
        {cards.length > 0 && (
          <>
            <div className="editorial-home__section-heading">
              <h2>{featured ? 'More stories' : 'Stories'}</h2>
            </div>
            <div className="editorial-home__analysis-grid">
              {cards.map(post => <PostCard key={post.id} post={post} />)}
            </div>
          </>
        )}
        {showEmpty && <p>No stories in this category yet.</p>}
        {error && <p role="alert" className="content-feed-status">{error}</p>}
        {(feed.nextPage !== null || (!archiveType && initialPage > 1)) && (
          <nav className="content-pagination" aria-label="Feed pages">
            {!archiveType && initialPage > 1 && <Link href={feedPagePath(initialPage - 1)}>Previous Page</Link>}
            {feed.nextPage !== null && (filter === 'all' ? (
              <a href={feedPagePath(feed.nextPage)} className="btn btn--primary" aria-label="Next Page"
                aria-disabled={pending !== null || undefined} onClick={event => {
                  if (!normalClick(event)) return
                  event.preventDefault()
                  void loadMore()
                }}>{pending === 'more' ? 'Loading…' : 'Load More'}</a>
            ) : (
              <button type="button" className="btn btn--primary" onClick={loadMore} disabled={pending !== null}>
                {pending === 'more' ? 'Loading…' : 'Load More'}
              </button>
            ))}
          </nav>
        )}
      </section>
    </>
  )
}
