'use client'

import { useState } from 'react'
import { LINKEDIN_COMPANY_SHARE_URL } from '@/lib/xShare'

/**
 * Copies `text` to the clipboard and opens the LocReport company page's post composer on LinkedIn.
 * LinkedIn can't prefill a company post from a URL, so the editor pastes the copied text there.
 */
export function ShareToLinkedInButton({ text }: { text: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle')

  function copy() {
    // Start the copy inside the click, while this page still has focus; the link then opens LinkedIn.
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => setState('copied'), () => setState('failed'))
    else setState('failed')
    setTimeout(() => setState('idle'), 4000)
  }

  return (
    <a
      href={LINKEDIN_COMPANY_SHARE_URL}
      target="_blank"
      rel="noopener noreferrer"
      onClick={copy}
      className="share-pill"
      data-state={state}
      aria-label="Share to LinkedIn as LocReport (copies the post, then paste it on LinkedIn)"
      title={`Copies the post and opens LocReport's LinkedIn page. Paste it there:\n\n${text}`}
    >
      <svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true" fill="currentColor">
        <path d="M20.45 20.45h-3.56v-5.57c0-1.33-.02-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.34V9h3.42v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28zM5.34 7.43a2.06 2.06 0 1 1 0-4.13 2.06 2.06 0 0 1 0 4.13zM7.12 20.45H3.56V9h3.56v11.45zM22.22 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0z" />
      </svg>
      <span aria-live="polite">{state === 'copied' ? 'Copied, paste' : state === 'failed' ? 'Copy failed' : 'Post'}</span>
    </a>
  )
}
