import { CirclePause } from 'lucide-react'
import { useState } from 'react'
import type { Schemas } from '../api/client'
import { moment } from '../model/format'
import { Button, Dialog, Field, Input, Notice } from '../ui'

type Paused = Schemas['Workspace']['paused']
/** For emergencies. Needs a reason, but no extra confirmation, because it is easy to undo. */
export function PauseAll({ paused, alone, onPause, onResume }: { paused: Paused; /** Nobody else would read the reason. */ alone?: boolean; onPause: (why: string) => unknown; onResume: () => unknown }) {
  const [why, setWhy] = useState(''), [err, setErr] = useState('')
  if (paused) return <Notice tone="wait" icon={CirclePause} title="All agents are paused" action={<Button look="main" onClick={onResume}>Resume all agents</Button>}>{paused.by.name}, {moment(paused.at)}: "{paused.reason}"</Notice>
  return (
    <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); if (why.trim()) onPause(why.trim()); else setErr('Add a reason first, so people know why.') }}>
      <Field label="Why are you pausing everything?" hint={alone ? 'It is kept with the pause.' : 'Everyone in your company sees your name and the reason.'} error={err}>{(p) => <Input {...p} autoFocus maxLength={500} value={why} onChange={(e) => { setWhy(e.target.value); setErr('') }} />}</Field>
      <div><Button type="submit" size="lg" icon={CirclePause}>Pause all agents</Button></div>
    </form>
  )
}
export const PauseDialog = ({ open, onClose, alone, onPause }: { open: boolean; onClose: () => void; alone?: boolean; onPause: (why: string) => unknown }) => (
  <Dialog open={open} onClose={onClose} title="Pause all agents" hint="Stops every agent and every answer at the next step. Scheduled runs are skipped until you resume.">
    <PauseAll paused={null} alone={alone} onPause={async (why) => { await onPause(why); onClose() }} onResume={() => {}} />
  </Dialog>
)
