import { Server } from 'lucide-react'
import { Button, Popover, PopoverClose } from '../ui'

/** Where everything runs, and the emergency stop. */
export function ServerStatus({ paused, gpu, next, admin, onHealth, onPause }: { paused: boolean; gpu: { n: string; v: number }[]; next: string; admin: boolean; onHealth: () => void; onPause: () => void }) {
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
        {gpu.map((g) => <div key={g.n} className="flex justify-between"><dt className="text-muted">{g.n}</dt><dd>{g.v}%</dd></div>)}
        <div className="mt-1 border-t border-line pt-2"><dt className="text-muted">Scheduler</dt><dd>{next}</dd></div>
      </dl>
      {admin && (
        <div className="mt-3 flex gap-2">
          <PopoverClose render={<Button size="sm" onClick={onHealth} />}>System health</PopoverClose>
          <PopoverClose render={<Button size="sm" onClick={onPause} />}>{paused ? 'Resume all' : 'Pause all'}</PopoverClose>
        </div>
      )}
    </Popover>
  )
}
