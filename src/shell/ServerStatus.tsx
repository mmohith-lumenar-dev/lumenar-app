import { Server } from 'lucide-react'
import type { Engine } from '../api/inferstack'
import { Button, Popover, PopoverClose } from '../ui'

/** Where everything runs, and the emergency stop. */
export function ServerStatus({ paused, engines, next, admin, onEngines, onPause }: { paused: boolean; engines: Engine[]; next: string; admin: boolean; onEngines: () => void; onPause: () => void }) {
  return (
    <Popover
      side="top" title="Runs on your company's servers"
      trigger={
        <button type="button" className="tap press flex h-9 w-full items-center gap-3 rounded-ctl px-3 text-muted hover:text-ink">
          <Server size={16} aria-hidden /><span className="truncate">{paused ? 'All agents paused' : 'Runs on your servers'}</span>
        </button>
      }
    >
      <dl className="grid gap-2 text-sm">
        {engines.map((e) => <div key={e.name} className="flex justify-between gap-4"><dt className="text-muted">{e.model}</dt><dd>{e.up ? 'Ready' : 'Not answering'}</dd></div>)}
        <div className="mt-1 border-t border-line pt-2"><dt className="text-muted">Next up</dt><dd>{next}</dd></div>
      </dl>
      {admin && (
        <div className="mt-3 flex gap-2">
          <PopoverClose render={<Button size="sm" onClick={onEngines} />}>Engines</PopoverClose>
          <PopoverClose render={<Button size="sm" onClick={onPause} />}>{paused ? 'Resume all' : 'Pause all'}</PopoverClose>
        </div>
      )}
    </Popover>
  )
}
