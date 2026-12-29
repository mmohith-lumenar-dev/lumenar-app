import { CirclePause, CirclePlay, MoreHorizontal, PencilLine, Play, SlidersHorizontal, Trash2, Wrench } from 'lucide-react'
import { AgentMark } from '../../parts/AgentMark'
import { type Status, statusWord } from '../../parts/status'
import { Button, IconButton, Menu, MenuItem, MenuLine } from '../../ui'

type P = { name: string; status: Status; line: string; canAdvance: boolean; mayEdit: boolean; /** What puts a stopped agent right. Null when this person can't. */ fix?: string | null; onPause: () => void; onResume: () => void; onChange: () => void; onAdvanced: () => void; onRunNow: () => void; onFix: () => void; onDelete: () => void; allPaused: boolean }
export function AgentHeader({ name, status, line, canAdvance, mayEdit, fix = 'Fix it', allPaused, ...on }: P) {
  const stopped = status === 'stopped', paused = status === 'paused'
  return (
    <header className="flex shrink-0 flex-wrap items-center gap-x-6 gap-y-3 border-b border-line px-4 py-4 md:px-8">
      <div className="min-w-0 flex-1 basis-64">
        <h1 className="truncate text-title">{name}</h1>
        <p className="mt-1 flex items-start gap-2 text-muted"><span className="flex h-5.5 items-center"><AgentMark status={status} named={false} /></span><span><span className="text-ink">{statusWord[status]}</span> · {line}</span></p>
      </div>
      {mayEdit && <div data-tour="agent-actions" className="flex items-center gap-2">
        {stopped ? fix && <Button look="main" icon={Wrench} onClick={on.onFix}>{fix}</Button> : <Button icon={PencilLine} onClick={on.onChange}>Change</Button>}
        {!allPaused && (paused ? <Button icon={CirclePlay} onClick={on.onResume}>Resume</Button> : <Button icon={CirclePause} onClick={on.onPause}>Pause</Button>)}
        <Menu trigger={<IconButton label="More" icon={MoreHorizontal} className="size-9 border border-line2" />}>
          <MenuItem icon={Play} onClick={on.onRunNow}>Run now</MenuItem>
          {canAdvance && !stopped && <MenuItem icon={SlidersHorizontal} onClick={on.onAdvanced}>Open in Advanced</MenuItem>}
          <MenuLine />
          <MenuItem icon={Trash2} onClick={on.onDelete}>Delete</MenuItem>
        </Menu>
      </div>}
    </header>
  )
}
