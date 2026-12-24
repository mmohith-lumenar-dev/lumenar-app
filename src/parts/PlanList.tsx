import { CircleHelp, X } from 'lucide-react'
import type { ReactNode } from 'react'
import { heldText, ifText } from '../model/plan'
import { type Plan, type World, appOf, audience, sourceOf, teamOf, toText } from '../model/rules'
import { dayWords } from '../model/schedule'
import type { Question } from '../model/store'
import { cx } from '../ui'
import { DarkBar, GateRow } from './Gate'
import type { Gate } from './status'

export const ASK: Record<Question, string> = { schedule: 'Which day?', source_id: 'Which data?', recipients: 'Who gets it?', write: 'What should it write?' }

/** One changeable word in the plan. Three states: you said it, we guessed it, or you need to choose. */
export function PlanChip({ k, text, state, open, onOpen }: { k: Question; text: string | null; state: 'said' | 'guess' | 'choose'; open?: boolean; onOpen: (k: Question) => void }) {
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

type P = { w: Pick<World, 'sources' | 'teams' | 'apps'>; plan: Plan; guessed?: string[]; open?: Question | null; gate: Gate; onOpen?: (k: Question) => void; onDrop?: (x: string) => void; sourceNote?: ReactNode; gateAside?: ReactNode; play?: boolean }
/** The job as short sentences along the agent's line, with the gate before anything goes out. With onOpen the chips can be changed; without it, it is plain text. */
export function PlanList({ w, plan: p, guessed = [], open, gate, onOpen, onDrop, sourceNote, gateAside, play }: P) {
  const s = sourceOf(w, p.source_id), extras = p.uses.filter((u) => u.extra), days = dayWords(p.schedule.days)
  const chip = (k: Question, text: string | null, guess: string = k) =>
    onOpen ? <PlanChip k={k} text={text} state={!text ? 'choose' : guessed.includes(guess) ? 'guess' : 'said'} open={open === k} onOpen={onOpen} />
      : <strong className="font-medium">{text ?? 'You choose'}</strong>
  const steps: (() => ReactNode)[] = [
    () => <Step key="when" label="When it runs">{days && <span>Every</span>}{chip('schedule', days, 'days')}<span>at</span>{chip('schedule', p.schedule.time, 'time')}</Step>,
    () => (
      <Step key="read" label="What it reads" note={<>{s && heldText(s) && <p><DarkBar /> {heldText(s)}{s.rule && ` by the ${s.rule.toLowerCase()} rule`}. The AI never gets it.</p>}{sourceNote}</>}>
        <span>Read</span>{chip('source_id', s?.name ?? null)}
      </Step>
    ),
    () => p.only_if && <Step key="if" label="Only if" note={<By name={p.customised_by?.only_if} />}><span>{ifText(p.only_if)}</span></Step>,
    () => extras.length > 0 && <Step key="extra" label="What else it can use"><ul>{extras.map((u) => <li key={u.app_id}><strong className="font-medium">{appOf(w, u.app_id)?.name ?? u.app_id}</strong> <span className="text-muted">{u.tools.length ? u.tools.join(', ').toLowerCase() : 'nothing switched on'}</span></li>)}</ul></Step>,
    () => (
      <Step key="write" label="What it writes" note={p.instructions ? <By name={p.customised_by?.instructions} /> : undefined}>
        {p.instructions ? <span>{p.write}, with its own instructions</span> : chip('write', p.write)}
      </Step>
    ),
    () => p.sends && <GateRow key="gate" gate={gate} play={play}>{gateAside}</GateRow>,
    () => p.sends
      ? (
        <Step key="send" end out={gate.kind !== 'sent'} label="Who gets it">
          <span>Email it to</span>{chip('recipients', teamOf(w, p.recipients.team_id) ? toText(w, { ...p.recipients, extra: [] }) : null)}
          {p.recipients.extra.map((x) => (
            <span key={x} className="inline-flex min-h-7 items-center gap-1 rounded-ctl border border-line bg-layer pl-2 font-medium [&:not(:has(button))]:pr-2">
              {x}
              {onDrop && <button type="button" aria-label={`Remove ${x}`} onClick={() => onDrop(x)} className="tap-sq inline-flex size-7 items-center justify-center rounded-ctl text-muted hover:text-ink"><X size={14} aria-hidden /></button>}
            </span>
          ))}
        </Step>
      )
      : <Step key="show" end label="Who gets it"><span>Show it to you, in Lumenar</span></Step>,
  ]
  return <ol data-tour="plan" aria-label={`Steps, for ${audience(w, p.recipients)}`}>{steps.map((f) => f())}</ol>
}
