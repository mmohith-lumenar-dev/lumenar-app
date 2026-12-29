import { CirclePause } from 'lucide-react'
import { useState } from 'react'
import type { Schemas } from '../api/client'
import { type Engine, partlyUp } from '../api/inferstack'
import { moment } from '../model/format'
import { Button, Dialog, Field, Input, Notice, Popover, PopoverClose, cx } from '../ui'

type Paused = Schemas['Workspace']['paused']
/** For emergencies. Needs a reason, but no extra confirmation, because it is easy to undo. */
export function PauseAll({ paused, onPause, onResume }: { paused: Paused; onPause: (why: string) => unknown; onResume: () => unknown }) {
  const [why, setWhy] = useState(''), [err, setErr] = useState('')
  if (paused) return <Notice tone="wait" icon={CirclePause} title="All agents are paused" action={<Button look="main" onClick={onResume}>Resume all agents</Button>}>{paused.by.name}, {moment(paused.at)}: "{paused.reason}"</Notice>
  return (
    <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); if (why.trim()) onPause(why.trim()); else setErr('Add a reason first, so people know why.') }}>
      <Field label="Why are you pausing everything?" hint="Everyone in your company sees your name and the reason." error={err}>{(p) => <Input {...p} autoFocus maxLength={500} value={why} onChange={(e) => { setWhy(e.target.value); setErr('') }} />}</Field>
      <div><Button type="submit" size="lg" icon={CirclePause}>Pause all agents</Button></div>
    </form>
  )
}

/** Where everything runs, and the emergency stop. `engines` and `next` are null when the server can't say yet, so nothing is claimed about them. An empty list means no answer. */
export function ServerStatus({ paused, engines, next, admin, mayPause = true, onEngines, onPause, onResume }: { paused: Paused; engines: Engine[] | null; next: string | null; admin: boolean; mayPause?: boolean; onEngines: () => void; onPause: (why: string) => unknown; onResume: () => unknown }) {
  const [ask, setAsk] = useState(false), up = engines?.filter((e) => e.up).length
  return (
    <>
      <Popover
        side="top" title="Runs on your company's servers"
        trigger={
          <button type="button" data-tour="status" className="tap press flex h-8 w-full items-center gap-3 rounded-ctl px-3 text-muted hover:text-ink">
            <span className="flex w-4 justify-center"><span aria-hidden className={cx('size-2 rounded-full', paused ? 'bg-light ring-1 ring-wait/70' : up ? 'bg-agent' : engines ? 'bg-stop' : 'bg-line2')} /></span>
            <span className="truncate">{paused ? 'All agents paused' : !engines ? 'Engines not connected yet' : !engines.length ? 'No answer from the engines' : <><span className="font-mono text-sm">{up}/{engines.length}</span> engines · your servers</>}</span>
          </button>
        }
      >
        <dl className="grid gap-2 text-sm">
          {engines?.map((e) => <div key={e.name} className="flex justify-between gap-4"><dt className="text-muted">{e.model}</dt><dd>{partlyUp(e) ? `${e.copies!.up} of ${e.copies!.of} copies ready` : e.up ? 'Ready' : 'Not answering'}</dd></div>)}
          {!engines?.length && <div><dt className="text-muted">Engines</dt><dd>{engines ? 'No answer' : 'Not connected yet'}</dd></div>}
          {next && <div className="mt-1 border-t border-line pt-2"><dt className="text-muted">Next up</dt><dd>{next}</dd></div>}
        </dl>
        {admin && (
          <div className="mt-3 flex gap-2">
            <PopoverClose render={<Button size="sm" onClick={onEngines} />}>Engines</PopoverClose>
            {mayPause && <PopoverClose render={<Button size="sm" onClick={() => (paused ? onResume() : setAsk(true))} />}>{paused ? 'Resume all' : 'Pause all'}</PopoverClose>}
          </div>
        )}
      </Popover>
      <Dialog open={ask} onClose={() => setAsk(false)} title="Pause all agents" hint="Stops every agent at once. Scheduled runs are skipped until you resume.">
        <PauseAll paused={null} onPause={async (why) => { await onPause(why); setAsk(false) }} onResume={onResume} />
      </Dialog>
    </>
  )
}
