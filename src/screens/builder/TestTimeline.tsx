import { Check, CircleAlert, EyeOff, FlaskConical, Hourglass, LoaderCircle } from 'lucide-react'
import { type ReactNode, useEffect, useRef } from 'react'
import type { Schemas } from '../../api/client'
import { count } from '../../model/format'
import { heldColumns } from '../../model/plan'
import { WordDiff } from '../../parts/Message'
import { ChoiceList, Empty, Fold, cx } from '../../ui'

const Line = ({ icon, title, note, children, dim }: { icon: ReactNode; title: ReactNode; note?: ReactNode; children?: ReactNode; dim?: boolean }) => (
  <li className={cx('rise grid grid-cols-[16px_1fr] gap-x-3 px-4 py-4', dim && 'text-muted')}>
    <span className="flex h-5.5 items-center">{icon}</span>
    <div className="min-w-0"><p className="flex flex-wrap items-baseline justify-between gap-x-3"><span className="font-medium">{title}</span>{note && <span className="text-sm text-muted">{note}</span>}</p>{children}</div>
  </li>
)
const Ok = () => <Check size={16} aria-label="Done" className="text-ink" />
export const periodWords = (r: Schemas['Run']) => (r.period ? new Date(r.period + 'T00:00:00Z').toLocaleDateString('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' }) : 'Now')

type P = {
  source: Schemas['Source']; test: NonNullable<Schemas['Draft']['test']>; cases: Schemas['TestCase'][]; fixing?: boolean
  odd: string | null; onOdd: (v: string) => void; askOdd: boolean; opened?: { n: string; tools: string[] }[]; compare?: { changes: string[]; before: string; after: string }
}
/** Past days run one after another on real data. Nothing leaves. The odd case has to be answered by a person. */
export function TestTimeline({ source: s, test, cases, odd, onOdd, askOdd, opened, compare, fixing }: P) {
  const { runs, empty_case: empty } = test, over = test.status === 'passed', broke = test.status === 'failed', done = runs.filter((r) => r.status === 'done').length, at = runs.find((r) => r.status !== 'done'), held = heldColumns(s), ask = useRef<HTMLElement>(null), asking = over && askOdd && !odd
  // "Turn it on" waits for this answer, so the question must not sit below the fold. Once, not on every refresh.
  useEffect(() => { if (asking) ask.current?.scrollIntoView({ block: 'nearest' }) }, [asking])
  return (
    <div data-tour="tests" className="grid gap-6">
      <div>
        <h2 className="text-title">{over ? (fixing ? 'It works again' : "Here's what it would have sent") : broke ? "The test didn't finish" : 'Trying it on your real data'}</h2>
        <p role="status" className="text-muted">{over || broke || !at ? 'Nothing was sent.' : at.status === 'queued' && !done ? 'Waiting for a model. The first run of the day can take a few minutes.' : `Trying ${periodWords(at)}, ${done + 1} of ${runs.length}. Nothing will be sent.`}</p>
      </div>
      <ol className="divide-y divide-line rounded-card border border-line bg-canvas shadow-raised">
        <Line icon={<Ok />} title={`Read ${s.name}`} />
        {(held.length > 0 || s.held_rows > 0) && <Line icon={<EyeOff size={16} aria-label="Held back data" className="text-muted" />} title="Held back data" note={[held.join(', '), s.held_rows && `${s.held_rows} confidential rows`].filter(Boolean).join(' and ')} />}
        {opened?.map((o) => <Line key={o.n} icon={<Ok />} title={`Opened ${o.n}`} note={o.tools.join(', ')} />)}
        {runs.map((r, i) => {
          const name = periodWords(r), text = r.output ?? ''
          if (r.status === 'done') return (
            <Line key={r.id} icon={<Ok />} title={name} note={[i === 0 && 'Most recent', r.read && `${count(r.read.rows)} row${r.read.rows === 1 ? '' : 's'}`].filter(Boolean).join(' · ')}>
              {i === 0 ? <p className="mt-1.5 text-read whitespace-pre-wrap">{text}</p> : <Fold title={text.split('\n')[0].slice(0, 64) + (text.length > 64 ? '…' : '')}><p className="text-read whitespace-pre-wrap">{text}</p></Fold>}
            </Line>
          )
          if (r.status === 'failed' || r.status === 'canceled') return <Line key={r.id} icon={<CircleAlert size={16} className="text-stop" aria-label="Failed" />} title={name} note="Failed"><p className="mt-1 text-muted">{r.error?.message ?? 'It stopped before it finished.'}</p></Line>
          return r.status === 'running' ? <Line key={r.id} icon={<LoaderCircle size={16} className="animate-spin text-muted" aria-hidden />} title={name} note="Trying now" />
            : <Line key={r.id} dim icon={r === at ? <Hourglass size={14} aria-hidden /> : <span className="mx-auto size-1.5 rounded-full bg-control" />} title={name} note={r === at ? 'In line' : 'Next'} />
        })}
        {over && cases.map((c) => <Line key={c.name} icon={<Ok />} title={c.name} note={c.expect} />)}
      </ol>
      {over && compare && (
        <section className="grid gap-2">
          <h3>What changes</h3>
          <p className="text-muted">{compare.changes.length ? compare.changes.join('. ') + '.' : 'Nothing has changed yet.'}</p>
          <div className="rounded-panel border border-line bg-canvas p-4 shadow-raised">
            {compare.before === compare.after ? <p className="text-muted">The message itself reads exactly the same.</p> : <><p className="mb-1.5 text-sm text-muted">Last week's message. Removed words are struck through, new ones underlined.</p><WordDiff before={compare.before} after={compare.after} /></>}
          </div>
        </section>
      )}
      {over && askOdd && (
        <section ref={ask} className="rise grid scroll-mb-6 gap-2 rounded-card border border-waitline bg-waitbg p-4">
          <h3 className="text-wait">One more: {empty.name.toLowerCase()}</h3>
          <p>{empty.question}</p>
          <ChoiceList label={empty.question} value={odd} onChange={onOdd} options={empty.options.map((v) => ({ v, l: v }))} />
        </section>
      )}
    </div>
  )
}
export const TestIntro = ({ why, action }: { why: string | null; action: ReactNode }) => (
  <Empty icon={FlaskConical} title="Not tested yet" action={action}>{why ? `${why}.` : 'It runs as if on the last three days it was due, with your real data. Nothing is sent.'}</Empty>
)
