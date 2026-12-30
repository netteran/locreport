'use client'
import { useEffect, useRef, useState } from 'react'

interface Props {
  name: string
  logoUrl?: string
  website: string
}

export function DirectoryLogo({ name, logoUrl, website }: Props) {
  const ref = useRef<HTMLImageElement>(null)
  const [failed, setFailed] = useState(false)

  // The image can fail before React attaches onError to the server-rendered markup.
  useEffect(() => {
    if (ref.current?.complete && ref.current.naturalWidth === 0) setFailed(true)
  }, [])

  return (
    <a href={website} target="_blank" rel="noopener" className="dir-entry-logo-link" aria-label={`Visit ${name} website`}>
      {!logoUrl || failed
        ? <div className="dir-entry-logo-fallback">{name.charAt(0).toUpperCase()}</div>
        // eslint-disable-next-line @next/next/no-img-element
        : <img ref={ref} src={logoUrl} alt={`${name} logo`} className="dir-entry-logo" onError={() => setFailed(true)} />}
    </a>
  )
}
