import { CircleHelp, X } from 'lucide-react'
import type { ReactNode } from 'react'
import { audience, heldText, ifText, src } from '../model/logic'
import type { Core, Draft, Key } from '../model/types'
import { cx } from '../ui'
import { DarkBar, GateRow } from './Gate'
import type { Gate } from './status'

export const ASK: Record<Key, string> = { day: 'Which day?', time: 'What time?', source: 'Which data?', team: 'Who gets it?', write: 'What should it write?' }

/** One changeable word in the plan. Three states: you said it, we guessed it, or you need to choose. */
export function PlanChip({ k, text, state, open, onOpen }: { k: Key; text: string | null; state: 'said' | 'guess' | 'choose'; open?: boolean; onOpen: (k: Key) => void }) {
  return (
    <button
      type="button" ref={open ? (e) => e?.scrollIntoView({ block: 'nearest' }) : undefined} aria-expanded={!!open} onClick={() => onOpen(k)}
      aria-label={state === 'choose' ? `${ASK[k]} Not chosen yet` : state === 'guess' ? `${text} our guess. Change it` : `${text}. Change it`}
      className={cx(
        'tap inline-flex min-h-7 scroll-my-8 items-center gap-2 rounded-ctl border px-2 text-left font-medium transition-colors duration-120',
        state === 'choose' ? 'border-wait bg-waitbg text-wait' : state === 'guess' ? 'border-dashed border-control bg-canvas hover:bg-layer' : 'border-line bg-layer hover:bg-layer2',
        open && 'outline-2 outline-offset-1 outline-ink',
      )}
    >
      {state === 'choose' && <CircleHelp size={14} aria-hidden />}
      {text ?? ASK[k]}
      {state === 'guess' && <>{' '}<span className="text-xs font-normal text-muted">our guess</span></>}
    </button>
  )
}

const By = ({ name }: { name?: string }) => (name ? <span className="text-sm text-muted">Customised by {name}</span> : null)
function Step({ label, children, note, out, end }: { label: string; children: ReactNode; note?: ReactNode; out?: boolean; end?: boolean }) {
  return (
    <li className={cx('relative grid grid-cols-[24px_1fr] gap-x-3', end ? '' : 'pb-6')}>
      {!end && <span aria-hidden className="absolute top-2.5 -bottom-2.5 left-[11px] w-[1.5px] bg-agent" />}
      <span aria-hidden className="relative flex h-5 items-center justify-center"><span className={cx('size-[7px] rounded-full', out ? 'border-[1.5px] border-control bg-canvas' : 'bg-agent')} /></span>
      <div className="min-w-0">
        <p className="text-sm text-muted">{label}</p>
        <div className="mt-1 flex min-h-7 flex-wrap items-center gap-x-2 gap-y-2 text-read">{children}</div>
        {note && <div className="mt-1 text-sm text-muted">{note}</div>}
      </div>
    </li>
  )
}

type P = { d: Core & Partial<Pick<Draft, 'from' | 'open'>>; gate: Gate; onOpen?: (k: Key) => void; onDrop?: (x: string) => void; sourceNote?: ReactNode; gateAside?: ReactNode; play?: boolean }
/** The job as short sentences along the agent's line, with the gate before anything goes out. With onOpen the chips can be changed; without it, it is plain text. */
export function PlanList({ d, gate, onOpen, onDrop, sourceNote, gateAside, play }: P) {
  const s = src(d.source), extras = d.uses?.filter((u) => u.extra) ?? []
  const chip = (k: Key, text = d[k]) =>
    onOpen ? <PlanChip k={k} text={d[k] && text} state={!d[k] ? 'choose' : d.from?.[k] === 'guess' ? 'guess' : 'said'} open={d.open === k} onOpen={onOpen} />
      : <strong className="font-medium">{d[k] ? text : 'You choose'}</strong>
  const steps: (() => ReactNode)[] = [
    () => <Step key="when" label="When it runs">{d.day && <span>Every</span>}{chip('day', d.day === 'Every weekday' ? 'weekday' : d.day)}<span>at</span>{chip('time')}</Step>,
    () => (
      <Step key="read" label="What it reads" note={<>{d.source && s.held.length > 0 && <p><DarkBar /> {heldText(s)} by the {s.rule.toLowerCase()} rule. The AI never gets it.</p>}{sourceNote}</>}>
        <span>Read</span>{chip('source')}
      </Step>
    ),
    () => d.onlyIf && <Step key="if" label="Only if" note={<By name={d.custom?.onlyIf} />}><span>{ifText(d.onlyIf)}</span></Step>,
    () => extras.length > 0 && <Step key="extra" label="What else it can use"><ul>{extras.map((u) => <li key={u.app}><strong className="font-medium">{u.n}</strong> <span className="text-muted">{u.tools.length ? u.tools.join(', ').toLowerCase() : 'nothing switched on'}</span></li>)}</ul></Step>,
    () => (
      <Step key="write" label="What it writes" note={d.instr ? <By name={d.custom?.instr} /> : undefined}>
        {d.instr ? <span>{d.write}, with its own instructions</span> : chip('write')}
      </Step>
    ),
    () => d.sends && <GateRow key="gate" gate={gate} play={play}>{gateAside}</GateRow>,
    () => d.sends
      ? (
        <Step key="send" end out={gate.kind !== 'sent'} label="Who gets it">
          <span>Email it to</span>{chip('team')}
          {d.extra.map((x) => (
            <span key={x} className="inline-flex min-h-7 items-center gap-1 rounded-ctl border border-line bg-layer pl-2 font-medium [&:not(:has(button))]:pr-2">
              {x}
              {onDrop && <button type="button" aria-label={`Remove ${x}`} onClick={() => onDrop(x)} className="tap-sq inline-flex size-7 items-center justify-center rounded-ctl text-muted hover:text-ink"><X size={14} aria-hidden /></button>}
            </span>
          ))}
        </Step>
      )
      : <Step key="show" end label="Who gets it"><span>Show it to you, in Lumenar</span></Step>,
  ]
  return <ol data-tour="plan" aria-label={`Steps, for ${audience(d)}`}>{steps.map((f) => f())}</ol>
}
