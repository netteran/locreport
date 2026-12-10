import { xIntentUrl } from '@/lib/xShare'

/** Opens X's post composer with `text` prefilled. The editor reviews it there and presses Post. */
export function ShareToXButton({ text }: { text: string }) {
  return (
    <a
      href={xIntentUrl(text)}
      target="_blank"
      rel="noopener noreferrer"
      className="share-pill"
      aria-label="Share to X"
      title={`Share to X:\n\n${text}`}
    >
      <svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true" fill="currentColor">
        <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
      </svg>
      <span>Post</span>
    </a>
  )
}
