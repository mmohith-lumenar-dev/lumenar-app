import { EyeOff } from 'lucide-react'
import { useState } from 'react'
import { src } from '../model/logic'
import { Dialog, Segmented, Table } from '../ui'

/** Proof of what reached the AI. Held-back values aren't in the data given to this page, so it can't leak them. */
export function DataSeen({ source, ...run }: { source: string; rows?: number; skip?: number }) {
  const [view, setView] = useState<'table' | 'text'>('table')
  const s = src(source), rows = run.rows ?? s.rows, skip = run.skip ?? s.skip
  const line = (r: string[]) => s.cols.map((c, i) => (s.held.includes(c) ? '' : `${c}: ${r[i]}`)).filter(Boolean).join(', ')
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-muted">{rows - skip} of {rows} rows from {source}. First 3 shown.</p>
        <Segmented label="Show as" value={view} onChange={setView} options={[{ v: 'table', l: 'Table' }, { v: 'text', l: 'Exact text' }]} />
      </div>
      {view === 'text'
        ? <pre tabIndex={0} aria-label="Exact text the AI received" className="overflow-x-auto rounded-card border border-line bg-chrome p-3 font-mono text-sm">{s.data.map(line).join('\n')}</pre>
        : (
          <Table label="Data the AI received" head={s.cols}>
            {s.data.map((r, i) => (
              <tr key={i}>{s.cols.map((c, k) => <td key={c}>{s.held.includes(c) ? <span className="inline-flex h-6 w-28 items-center gap-2 rounded-[4px] bg-dark px-2 text-xs text-ondark"><EyeOff size={14} aria-hidden />Held back</span> : r[k]}</td>)}</tr>
            ))}
          </Table>
        )}
      <p className="flex gap-2 text-muted">
        <EyeOff size={16} className="mt-0.5 shrink-0" aria-hidden />
        {s.held.length || skip
          ? <span>Held back: {[s.held.join(', ').toLowerCase(), skip && `${skip} row${skip === 1 ? '' : 's'} marked confidential`].filter(Boolean).join(', and ')}. Rule: {s.rule}, set by Ravi Menon. Even this page can't show those values.</span>
          : <span>No rule applies to this data, so nothing was held back.</span>}
      </p>
    </div>
  )
}
export const DataSeenDialog = ({ source, onClose }: { source: string | null; onClose: () => void }) => (
  <Dialog open={!!source} onClose={onClose} title="What the AI saw" className="w-[min(94vw,620px)]">{source && <DataSeen source={source} />}</Dialog>
)
