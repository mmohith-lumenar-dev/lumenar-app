import { EyeOff } from 'lucide-react'
import { useState } from 'react'
import type { Schemas } from '../api/client'
import { count } from '../model/format'
import { heldColumns } from '../model/plan'
import { Dialog, Segmented, Table } from '../ui'

type Source = Schemas['Source']
/** Proof of what reached the AI. The server never sends held-back values to this page, so it can't leak them. */
export function DataSeen({ source: s, ...run }: { source: Source; rows?: number; held?: number }) {
  const [view, setView] = useState<'table' | 'text'>('table')
  const rows = run.rows ?? s.rows, held = run.held ?? s.held_rows, hidden = heldColumns(s), free = s.columns.filter((c) => !c.held)
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-muted">{count(rows - held)} of {count(rows)} rows from {s.name}. First {s.sample.length} shown.</p>
        <Segmented label="Show as" value={view} onChange={setView} options={[{ v: 'table', l: 'Table' }, { v: 'text', l: 'Exact text' }]} />
      </div>
      {view === 'text'
        ? <pre tabIndex={0} aria-label="Exact text the AI received" className="overflow-x-auto rounded-card border border-line bg-chrome p-3 font-mono text-sm">{s.sample.map((r) => free.map((c, i) => `${c.name}: ${r[i]}`).join(', ')).join('\n')}</pre>
        : (
          <Table label="Data the AI received" head={s.columns.map((c) => c.name)}>
            {s.sample.map((r, i) => (
              <tr key={i}>{s.columns.map((c) => <td key={c.name}>{c.held ? <span className="inline-flex h-6 w-28 items-center gap-2 rounded-[4px] bg-dark px-2 text-xs text-ondark"><EyeOff size={14} aria-hidden />Held back</span> : r[free.indexOf(c)]}</td>)}</tr>
            ))}
          </Table>
        )}
      <p className="flex gap-2 text-muted">
        <EyeOff size={16} className="mt-0.5 shrink-0" aria-hidden />
        {hidden.length || held
          ? <span>Held back: {[hidden.join(', ').toLowerCase(), held && `${held} row${held === 1 ? '' : 's'} marked confidential`].filter(Boolean).join(', and ')}.{s.rule && ` Rule: ${s.rule}.`} Even this page can't show those values.</span>
          : <span>No column or row was held back. Inside the text, numbers and secrets that your data rules cover are taken out first.</span>}
      </p>
    </div>
  )
}
export const DataSeenDialog = ({ source, onClose }: { source: Source | null; onClose: () => void }) => (
  <Dialog open={!!source} onClose={onClose} title="What the AI saw" className="w-[min(94vw,620px)]">{source && <DataSeen source={source} />}</Dialog>
)
