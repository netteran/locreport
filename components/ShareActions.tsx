import { ShareToXButton } from './ShareToXButton'
import { ShareToLinkedInButton } from './ShareToLinkedInButton'

/** The compact pair of share buttons: X (prefilled) and LinkedIn (copy, then paste as LocReport). */
export function ShareActions({ xText, linkedinText = xText }: { xText: string; linkedinText?: string }) {
  return (
    <span className="share-actions">
      <ShareToXButton text={xText} />
      <ShareToLinkedInButton text={linkedinText} />
    </span>
  )
}
