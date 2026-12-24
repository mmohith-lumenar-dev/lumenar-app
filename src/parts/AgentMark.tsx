import { CircleAlert, Pause } from 'lucide-react'
import { StarShape } from './Brand'
import { type Status, statusWord } from './status'

/** A small lamp, lit when a person is needed. The dark rim keeps it visible on white. */
export const Lamp = ({ label }: { label?: string }) => <span role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} className="size-2 shrink-0 rounded-full bg-light ring-1 ring-wait/70" />

/** One shape per status, so it never depends on colour. The star is an agent; its ring turns only while it works. */
export function AgentMark({ status, size = 16, named = true }: { status: Status; size?: number; named?: boolean }) {
  return (
    <span className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
      {status === 'live' && <StarShape size={size} className="text-agent" />}
      {status === 'working' && <><span aria-hidden className="absolute inset-0 animate-spin rounded-full border-[1.5px] border-line2 border-t-agent" /><StarShape size={size - 6} className="text-agent" /></>}
      {status === 'waiting' && <Lamp />}
      {status === 'paused' && <Pause size={14} className="text-muted" aria-hidden />}
      {status === 'stopped' && <CircleAlert size={14} className="text-stop" aria-hidden />}
      {named && <span className="sr-only">{statusWord[status]}</span>}
    </span>
  )
}
