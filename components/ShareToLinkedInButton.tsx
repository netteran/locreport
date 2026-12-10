'use client'

import { useState } from 'react'
import { LINKEDIN_COMPANY_SHARE_URL } from '@/lib/xShare'

/**
 * Copies `text` to the clipboard and opens the LocReport company page's post composer on LinkedIn.
 * LinkedIn can't prefill a company post from a URL, so the editor pastes the copied text there.
 */
export function ShareToLinkedInButton({ text, className, style }: { text: string; className?: string; style?: React.CSSProperties }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle')

  function copy() {
    // Start the copy inside the click, while this page still has focus; the link then opens LinkedIn.
    navigator.clipboard?.writeText(text).then(
      () => setState('copied'),
      () => setState('failed'),
    ) ?? setState('failed')
    setTimeout(() => setState('idle'), 4000)
  }

  return (
    <a
      href={LINKEDIN_COMPANY_SHARE_URL}
      target="_blank"
      rel="noopener noreferrer"
      onClick={copy}
      title={`Copies the post, then opens LocReport's LinkedIn page. Paste it there:\n\n${text}`}
      className={className}
      style={{ textDecoration: 'none', ...style }}
    >
      {state === 'copied' ? 'Copied, paste on LinkedIn' : state === 'failed' ? 'Copy failed' : 'Share to LinkedIn'}
    </a>
  )
}
