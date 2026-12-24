import { Dialog as D } from '@base-ui/react/dialog'
import { Search } from 'lucide-react'
import { type ReactNode, useId, useState } from 'react'
import { Kbd, cx } from '../ui'

export type Command = { group: string; label: string; hint?: string; mark?: ReactNode; run: () => void }
/** One search for agents, pages and actions. */
export function CommandPalette({ open, onClose, commands }: { open: boolean; onClose: () => void; commands: Command[] }) {
  const [q, setQ] = useState(''), [at, setAt] = useState(0), id = useId()
  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  const hits = commands.filter((c) => words.every((w) => `${c.label} ${c.group} ${c.hint ?? ''}`.toLowerCase().includes(w)))
  const cur = Math.min(at, hits.length - 1)
  const close = () => { onClose(); setQ(''); setAt(0) }
  const run = (c?: Command) => { if (c) { close(); c.run() } }
  return (
    <D.Root open={open} onOpenChange={(o) => !o && close()}>
      <D.Portal>
        <D.Backdrop className="fade fixed inset-0 z-40 bg-shade" />
        <D.Popup className="pop fixed top-[12vh] left-1/2 z-40 flex max-h-[70vh] w-[min(94vw,560px)] -translate-x-1/2 flex-col overflow-hidden rounded-panel border border-line bg-float shadow-overlay outline-none">
          <D.Title className="sr-only">Search Lumenar</D.Title>
          <label className="flex h-12 shrink-0 items-center gap-3 border-b border-line px-4">
            <Search size={16} className="text-faint" aria-hidden />
            <input
              autoFocus value={q} onChange={(e) => { setQ(e.target.value); setAt(0) }} placeholder="Search agents, pages and actions" aria-label="Search agents, pages and actions"
              role="combobox" aria-expanded aria-controls={id} aria-activedescendant={hits[cur] ? `${id}-${cur}` : undefined}
              className="h-full flex-1 bg-transparent text-read outline-none"
              onKeyDown={(e) => {
                const d = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
                if (d && hits.length) { e.preventDefault(); const n = (cur + d + hits.length) % hits.length; setAt(n); document.getElementById(`${id}-${n}`)?.scrollIntoView({ block: 'nearest' }) }
                if (e.key === 'Enter') { e.preventDefault(); run(hits[cur]) }
              }}
            />
            <Kbd>Esc</Kbd>
          </label>
          <div id={id} role="listbox" aria-label="Results" className="min-h-0 overflow-y-auto p-2">
            {hits.map((c, i) => (
              <div key={c.group + c.label}>
                {c.group !== hits[i - 1]?.group && <p aria-hidden className="px-3 pt-2 pb-1 text-xs text-faint">{c.group}</p>}
                <div id={`${id}-${i}`} role="option" aria-selected={i === cur} onMouseMove={() => setAt(i)} onClick={() => run(c)} className={cx('flex min-h-9 items-center gap-3 rounded-ctl px-3', i === cur && 'bg-layer')}>
                  {c.mark && <span className="flex w-4 justify-center text-muted">{c.mark}</span>}
                  <span className="flex-1 truncate">{c.label}</span>
                  {c.hint && <span className="truncate text-sm text-muted">{c.hint}</span>}
                </div>
              </div>
            ))}
            {!hits.length && <p role="status" className="px-3 py-8 text-center text-muted">Nothing matches "{q}".</p>}
          </div>
        </D.Popup>
      </D.Portal>
    </D.Root>
  )
}
