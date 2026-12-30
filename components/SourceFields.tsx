import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

export interface SourceInput { url: string; name: string }
export const EMPTY_SOURCE: SourceInput = { url: '', name: '' }

/** Source link + outlet name, one row at a time up to `max`. */
export function SourceFields({ sources, onChange, max = 1 }: {
  sources: SourceInput[]; onChange: (sources: SourceInput[]) => void; max?: number
}) {
  const rows = sources.slice(0, max)
  const set = (index: number, patch: Partial<SourceInput>) =>
    onChange(sources.map((source, i) => i === index ? { ...source, ...patch } : source))
  return (
    <div className="grid gap-3">
      {rows.map((source, i) => {
        const suffix = max > 1 && i > 0 ? ` ${i + 1}` : ''
        return (
          <div key={i} className="admin-source-row">
            <div>
              <Label htmlFor={`source-url-${i}`}>Source link{suffix}</Label>
              <Input id={`source-url-${i}`} type="url" value={source.url} placeholder="https://…" onChange={e => set(i, { url: e.target.value })} />
            </div>
            <div>
              <Label htmlFor={`source-name-${i}`}>Source name{suffix}</Label>
              <Input id={`source-name-${i}`} value={source.name} placeholder="e.g. Slator" onChange={e => set(i, { name: e.target.value })} />
            </div>
            {i > 0 && <Button type="button" size="sm" variant="ghost" aria-label={`Remove source ${i + 1}`}
              onClick={() => onChange(sources.filter((_, index) => index !== i))}>Remove</Button>}
          </div>
        )
      })}
      {rows.length < max && (
        <div><Button type="button" size="sm" variant="secondary" onClick={() => onChange([...rows, EMPTY_SOURCE])}>+ Add another source</Button></div>
      )}
    </div>
  )
}
