'use client'

import { useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { COFFEE_URL, COFFEE_WIDGET_URL } from '@/lib/support'

/** Pages where it would be noise: the admin desk and its sign-in. */
const HIDDEN = /^\/(admin|login)(\/|$)/

// The Buy Me a Coffee widget, minus its script. BMC's embed waits for
// DOMContentLoaded (already gone by the time Next.js loads a script), paints a
// 64px bubble over BackToTop and can't be reached by keyboard. This is our own
// button opening the same page that script puts in its iframe, and nothing is
// requested from buymeacoffee.com until a reader presses it.
export function CoffeeWidget() {
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  // Once opened, the iframe stays mounted so reopening keeps what was typed.
  const [loaded, setLoaded] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const launcherRef = useRef<HTMLButtonElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)

  useEffect(() => { setOpen(false) }, [pathname])

  useEffect(() => {
    if (!open) return
    closeRef.current?.focus()
    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== 'Escape') return
      setOpen(false)
      launcherRef.current?.focus()
    }
    function onPointerDown(e: PointerEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('keydown', onKeyDown)
    document.addEventListener('pointerdown', onPointerDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('pointerdown', onPointerDown)
    }
  }, [open])

  if (HIDDEN.test(pathname ?? '')) return null

  return (
    <div ref={rootRef} className={`coffee${open ? ' is-open' : ''}`}>
      {loaded && (
        <div className="coffee__panel" id="coffee-panel" role="dialog" aria-label="Buy me a coffee" hidden={!open}>
          <div className="coffee__bar">
            <a href={COFFEE_URL} target="_blank" rel="noopener">Open in a new tab ↗</a>
            <button
              ref={closeRef}
              type="button"
              aria-label="Close"
              onClick={() => { setOpen(false); launcherRef.current?.focus() }}
            >
              ×
            </button>
          </div>
          <iframe src={COFFEE_WIDGET_URL} title="Buy Me a Coffee" allow="publickey-credentials-get *; payment *" />
        </div>
      )}
      <button
        ref={launcherRef}
        type="button"
        className="coffee__launcher"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={loaded ? 'coffee-panel' : undefined}
        onClick={() => { setLoaded(true); setOpen(value => !value) }}
      >
        <span className="coffee__label">Buy me a coffee</span>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M4 9h13v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V9Z" />
          <path d="M17 10.5h1.5a2.75 2.75 0 0 1 0 5.5H17" />
          <path d="M8 3v2.5M12.5 3v2.5" />
        </svg>
      </button>
    </div>
  )
}
