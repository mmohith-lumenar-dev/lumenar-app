import { useState } from 'react'
import { WordDiff } from '../../parts/Message'
import { Badge, Button } from '../../ui'

export type VersionRow = { v: number; note: string; by: string; when: string; changes?: string[]; before?: string; after?: string }
/** Every version as a sentence. Compare shows what would change in the actual message, not in code. */
export function VersionList({ rows, onRestore }: { rows: VersionRow[]; onRestore?: (v: number) => void }) {
  const [open, setOpen] = useState<number | null>(null)
  return (
    <div className="grid gap-3">
      <p className="text-muted">Going back saves a new version. Nothing is ever lost from this list.</p>
      <ol className="rounded-card border border-line bg-canvas">
        {rows.map((r, i) => (
          <li key={r.v} className="grid gap-3 border-line px-4 py-3 not-first:border-t">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <div className="min-w-0 flex-1 basis-52"><p className="font-medium">{r.note}</p><p className="text-sm text-muted">Version {r.v} · {r.by}, {r.when}</p></div>
              {i === 0 ? <Badge>Running now</Badge> : r.changes && <div className="flex gap-2"><Button size="sm" look="quiet" aria-expanded={open === r.v} aria-label={`Compare version ${r.v}`} onClick={() => setOpen(open === r.v ? null : r.v)}>Compare</Button>{onRestore && <Button size="sm" aria-label={`Go back to version ${r.v}`} onClick={() => { setOpen(null); return onRestore(r.v) }}>Go back</Button>}</div>}
            </div>
            {open === r.v && r.changes && (
              <div className="rise rounded-card bg-chrome p-4">
                <p className="mb-2">{r.changes.length ? <>If you go back: {r.changes.join('. ')}.</> : 'The steps are the same as now.'}</p>
                {r.before === r.after ? <p className="text-sm text-muted">The message would read exactly the same.</p> : <><p className="text-sm text-muted">Last week's message, now and after going back:</p><WordDiff before={r.before ?? ''} after={r.after ?? ''} /></>}
              </div>
            )}
          </li>
        ))}
      </ol>
    </div>
  )
}
