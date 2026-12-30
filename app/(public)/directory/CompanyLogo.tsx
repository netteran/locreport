'use client'
import { useEffect, useRef, useState } from 'react'

/** A company's logo, or its initial when there is no logo or it fails to load. */
export function CompanyLogo({ name, src, eager }: { name: string; src?: string; eager?: boolean }) {
  const ref = useRef<HTMLImageElement>(null)
  const [failed, setFailed] = useState(false)

  // The image can fail before React attaches onError to the server-rendered
  // markup, which would leave the browser's broken-image icon in place.
  useEffect(() => {
    if (ref.current?.complete && ref.current.naturalWidth === 0) setFailed(true)
  }, [])

  if (!src || failed) {
    return <span className="dir-logo dir-logo--initial" aria-hidden="true">{name.charAt(0).toUpperCase()}</span>
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img ref={ref} src={src} alt="" className="dir-logo" loading={eager ? 'eager' : 'lazy'} onError={() => setFailed(true)} />
  )
}
