'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { FeedPost } from '@/lib/contentFeed'

/** How long each story stays up. */
const SLIDE_MS = 7000
/** When the second story's image starts loading: after the page settles, before its slide. */
const PRELOAD_MS = 3500

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

type Props = {
  posts: FeedPost[]
  /** `loadImage` stays false until the slide is about to be shown. */
  children: (post: FeedPost, index: number, loadImage: boolean) => ReactNode
}

/**
 * The homepage's rotating lead stories. The track is a native scroll-snap
 * scroller, so swiping needs no script; the timer only scrolls it. Everything
 * runs in the browser, on markup already in the cached page.
 *
 * Rotation pauses while the pointer or keyboard focus is on a story or the
 * carousel is out of view. It stops for good once the reader takes over (swipe,
 * dot, pause), and never starts under prefers-reduced-motion.
 */
export function HeroCarousel({ posts, children }: Props) {
  const track = useRef<HTMLDivElement>(null)
  /** A touch since the last scripted scroll: any track movement is then the reader's swipe. */
  const touched = useRef(false)
  const [active, setActive] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const [inView, setInView] = useState(true)
  const [ready, setReady] = useState(false)
  const [loadedTo, setLoadedTo] = useState(0)
  const count = posts.length

  useEffect(() => {
    setReady(true)
    setPlaying(!prefersReducedMotion())
    const preload = setTimeout(() => setLoadedTo(to => Math.max(to, 1)), PRELOAD_MS)
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold: 0.4 })
    if (track.current) observer.observe(track.current)
    return () => {
      clearTimeout(preload)
      observer.disconnect()
    }
  }, [])

  useEffect(() => {
    if (!playing || hovered || focused || !inView) return
    const timer = setInterval(() => {
      if (!document.hidden) scrollToSlide((active + 1) % count)
    }, SLIDE_MS)
    return () => clearInterval(timer)
  }, [playing, hovered, focused, inView, active, count])

  function scrollToSlide(index: number) {
    const el = track.current
    if (!el) return
    touched.current = false
    setLoadedTo(to => Math.max(to, index))
    el.scrollTo({ left: index * el.clientWidth, behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
  }

  function onScroll() {
    const el = track.current
    if (!el?.clientWidth) return
    if (touched.current) takeOver()
    const index = Math.min(count - 1, Math.max(0, Math.round(el.scrollLeft / el.clientWidth)))
    setActive(index)
    // Keep one story ahead, but not while still resting on the first one.
    if (index > 0) setLoadedTo(to => Math.max(to, index + 1))
  }

  function takeOver() {
    setPlaying(false)
    setLoadedTo(count - 1)
  }

  return (
    <section className="editorial-home__carousel" aria-roledescription="carousel" aria-label="Featured stories">
      <div
        ref={track}
        className="editorial-home__track"
        onScroll={onScroll}
        onTouchStart={() => { touched.current = true }}
        onWheel={event => { if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) takeOver() }}
        onPointerEnter={event => { if (event.pointerType === 'mouse') setHovered(true) }}
        onPointerLeave={() => setHovered(false)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
      >
        {posts.map((post, index) => (
          <div
            key={post.id}
            className="editorial-home__slide"
            role="group"
            aria-roledescription="slide"
            aria-label={`${index + 1} of ${count}`}
            // Off-screen stories leave the tab order, but only once script can bring them back.
            inert={ready && index !== active}
          >
            {children(post, index, index <= loadedTo)}
          </div>
        ))}
      </div>
      <div className="editorial-home__controls" role="group" aria-label="Choose a featured story">
        {posts.map((post, index) => (
          <button
            key={post.id}
            type="button"
            className="editorial-home__dot"
            aria-label={`Show story ${index + 1}: ${post.title}`}
            aria-current={index === active ? 'true' : undefined}
            onClick={() => { takeOver(); scrollToSlide(index) }}
          />
        ))}
        <button
          type="button"
          className="editorial-home__play"
          aria-label={playing ? 'Pause rotation' : 'Start rotation'}
          onClick={() => setPlaying(!playing)}
        >
          <svg viewBox="0 0 16 16" width="12" height="12" fill="currentColor" aria-hidden="true">
            {playing ? <path d="M4 3h3v10H4zM9 3h3v10H9z" /> : <path d="M5 3l8 5-8 5z" />}
          </svg>
        </button>
      </div>
    </section>
  )
}
