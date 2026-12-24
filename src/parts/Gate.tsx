import type { ReactNode } from 'react'
import { src, toText, when } from '../model/logic'
import type { Core } from '../model/types'
import { cx } from '../ui'
import { StarShape } from './Brand'
import type { Gate, GateKind } from './status'

type Look = { at: 'start' | 'bay' | 'door' | 'out'; door: 'shut' | 'lit' | 'open' | 'locked'; word: string; tone?: string; off?: boolean; say?: boolean }
/** `word` sits at the gate. `say` adds the full reason underneath, when the word alone isn't enough. */
const LOOK: Record<GateKind, Look> = {
  none: { at: 'start', door: 'open', word: '' },
  asks: { at: 'start', door: 'shut', word: 'Your yes' },
  waiting: { at: 'bay', door: 'lit', word: 'Your yes', tone: 'text-wait' },
  opening: { at: 'door', door: 'open', word: 'Sending soon' },
  sent: { at: 'out', door: 'open', word: 'Said yes', say: true },
  unsent: { at: 'bay', door: 'shut', word: 'Not sent', off: true },
  allowed: { at: 'start', door: 'open', word: 'Open', say: true },
  blocked: { at: 'bay', door: 'locked', word: 'Blocked', tone: 'text-stop', off: true },
  paused: { at: 'start', door: 'shut', word: 'Paused', off: true },
  stopped: { at: 'start', door: 'shut', word: 'Stopped', tone: 'text-stop', off: true },
  test: { at: 'bay', door: 'shut', word: 'Shut' },
}

/** A solid bar where the AI gets nothing. Always the same size, so it gives nothing away. */
export const DarkBar = () => <span aria-hidden className="inline-block mr-1.5 h-2.5 w-5 rounded-[2px] bg-dark align-[-1px] ring-1 ring-line2" />

/** Two posts. They stand together when shut and apart when open, and they are lit only while someone is needed. */
const Posts = ({ door, down }: { door: Look['door']; down?: boolean }) => (
  <span className={cx('relative block rounded-full transition-shadow duration-300', down ? 'h-[3px] w-6' : 'h-6 w-[3px]', door === 'lit' && 'shadow-[0_0_0_4px_color-mix(in_srgb,var(--light)_22%,transparent)]')}>
    {[0, 1].map((i) => (
      <span key={i} className={cx('absolute rounded-full transition-[translate,background-color] duration-300', down ? 'inset-y-0 w-[13px]' : 'inset-x-0 h-[13px]', down ? (i ? 'right-0' : 'left-0') : i ? 'bottom-0' : 'top-0',
        door === 'lit' ? 'bg-light' : door === 'locked' ? 'bg-stop' : 'bg-ink', door === 'open' && (down ? (i ? 'translate-x-[7px]' : '-translate-x-[7px]') : i ? 'translate-y-[7px]' : '-translate-y-[7px]'))} />
    ))}
  </span>
)

const short = (write: string) => { const x = write.replace(/^(Write|Make) (an? )?/, '').replace(/ for each$/, ''); return x[0].toUpperCase() + x.slice(1) }
const Stop = ({ children, sub, wide, tone }: { children: ReactNode; sub?: ReactNode; wide?: boolean; tone?: string }) => (
  <div className={cx('min-w-0 pr-3 text-sm', wide && 'gate-wide')}><span className={cx('line-clamp-2 font-medium', tone)}>{children}</span>{sub && <span className="block text-muted">{sub}</span>}</div>
)
const Choose = () => <span className="text-wait">You choose</span>

type P = { gate: Gate; d: Pick<Core, 'day' | 'time' | 'source' | 'write' | 'team' | 'extra' | 'sends'>; play?: 'arrive' | 'pass'; quiet?: boolean }
/** One job as a line, from left to right. The star is the agent. It gets past the gate only when someone says yes. `quiet` leaves out the line underneath. */
export function GateLine({ gate, d, play, quiet }: P) {
  const k = gate.kind, look = LOOK[k], at = play !== 'arrive' ? look.at : look.door === 'open' ? 'out' : 'bay', held = src(d.source).held.length, out = k !== 'none', gone = k === 'sent'
  const to = !out ? 'You, in Lumenar' : d.team ? toText(d) : null, near = out && d.team && d.extra.length ? `${d.team} + ${d.extra.length} more` : to
  const heldSay = held > 0 && `${held} column${held > 1 ? 's' : ''} held back`
  const words = `${when(d)}. Reads ${d.source ?? 'data you choose'}${heldSay ? `, with ${heldSay}` : ''}. ${d.write}. ${out ? `Gate: ${gate.note}. Then ${to ?? 'people you choose'}.` : 'Shown to you, in Lumenar. Nothing goes out.'}`
  const ink = look.off ? 'bg-control' : 'bg-agent'
  return (
    <figure role="img" aria-label={words} className="gate">
      <div aria-hidden className="gate-in" data-inside={out ? undefined : true}>
        <span className={cx('absolute top-[11px] left-0 h-[1.5px]', ink)} style={{ width: out ? 'var(--door)' : 'var(--out)' }} />
        {out && k !== 'unsent' && <span className={cx('absolute top-[11px]', gone ? 'h-[1.5px] bg-agent' : 'border-t-[1.5px] border-dashed border-control/70')} style={{ left: 'calc(var(--door) + 8px)', right: 'calc(100% - var(--out) + 4px)' }} />}
        {Array.from({ length: out ? 3 : 4 }, (_, i) => !(i === 0 && at === 'start') && <span key={i} className={cx('absolute top-[8.5px] size-1.5 rounded-full', ink, i === 2 && 'gate-wide')} style={{ left: i === 3 ? 'var(--out)' : `calc(100% * ${i} / var(--c))` }} />)}
        {out && <span className={cx('absolute top-[8px] size-[7px] rounded-full', gone ? 'bg-agent' : 'border-[1.5px] border-control')} style={{ left: 'var(--out)' }} />}
        {out && <span className="absolute top-0" style={{ left: 'var(--door)' }}><Posts door={look.door} /></span>}
        <span className={cx('gate-star absolute top-[2px] z-1 flex', look.off ? 'text-control' : 'text-agent')} data-at={at} data-play={play}><StarShape size={20} /></span>
        <Stop sub={d.day && d.time}>{d.day ? (d.day === 'Every weekday' ? 'Weekdays' : d.day) : <Choose />}</Stop>
        <Stop>{d.source ?? <Choose />}</Stop>
        <Stop wide>{short(d.write)}</Stop>
        {out && <Stop tone={look.tone}>{look.word}</Stop>}
        <Stop tone={out && !gone ? 'text-muted' : undefined}>{near ?? <Choose />}</Stop>
      </div>
      {!quiet && <p aria-hidden className="mt-3 text-sm text-muted">{look.say && `${gate.note}. `}Runs on your servers{heldSay && <>. <span className="ml-1.5"><DarkBar />{heldSay}</span></>}.</p>}
    </figure>
  )
}

/** The same gate across a vertical list. Everything above it stays on the company's servers. */
export function GateRow({ gate, children, play }: { gate: Gate; children?: ReactNode; play?: boolean }) {
  const look = LOOK[gate.kind], at = play && look.at === 'start' ? 'bay' : look.at, gone = gate.kind === 'sent'
  return (
    <li className="relative grid grid-cols-[24px_1fr] gap-x-3 pb-8">
      <span aria-hidden className={cx('absolute top-0 left-[11px] h-12 w-[1.5px]', look.off ? 'bg-control' : 'bg-agent')} />
      {gate.kind !== 'unsent' && <span aria-hidden className={cx('absolute top-[60px] -bottom-2 left-[11px]', gone ? 'w-[1.5px] bg-agent' : 'border-l-[1.5px] border-dashed border-control/70')} />}
      <span aria-hidden className={cx('relative z-1 flex h-8 items-center justify-center transition-transform duration-500', look.off ? 'text-control' : 'text-agent', at === 'door' && 'translate-y-8', play && 'gate-drop')}>{(at === 'bay' || at === 'door') && <StarShape size={22} />}</span>
      <div className="flex min-h-8 flex-wrap items-center justify-between gap-x-4 gap-y-2"><p className={cx('font-medium', look.tone)}><span className="sr-only">Gate: </span>{gate.note}</p>{children}</div>
      <div aria-hidden className="col-span-full mt-4 flex h-[3px] items-center"><Posts door={look.door} down /><span className="ml-4 h-px flex-1 bg-line" /></div>
    </li>
  )
}
