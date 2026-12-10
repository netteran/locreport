import { xIntentUrl } from '@/lib/xShare'

/** Opens X's post composer with `text` prefilled. The editor reviews it there and presses Post. */
export function ShareToXButton({ text, className, style }: { text: string; className?: string; style?: React.CSSProperties }) {
  return (
    <a
      href={xIntentUrl(text)}
      target="_blank"
      rel="noopener noreferrer"
      title={text}
      className={className}
      style={{ textDecoration: 'none', ...style }}
    >
      Share to X
    </a>
  )
}
