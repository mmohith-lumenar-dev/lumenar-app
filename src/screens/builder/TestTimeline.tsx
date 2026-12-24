import { Check, EyeOff, FlaskConical, LoaderCircle } from 'lucide-react'
import type { ReactNode } from 'react'
import type { Case, Source } from '../../model/types'
import { WordDiff } from '../../parts/Message'
import { ChoiceList, Empty, Fold, cx } from '../../ui'

export type Try = { n: string; text: string }
const Line = ({ icon, title, note, children, dim }: { icon: ReactNode; title: ReactNode; note?: ReactNode; children?: ReactNode; dim?: boolean }) => (
  <li className={cx('rise grid grid-cols-[16px_1fr] gap-x-3 px-4 py-4', dim && 'text-muted')}>
    <span className="flex h-5.5 items-center">{icon}</span>
    <div className="min-w-0"><p className="flex flex-wrap items-baseline justify-between gap-x-3"><span className="font-medium">{title}</span>{note && <span className="text-sm text-muted">{note}</span>}</p>{children}</div>
  </li>
)
const Ok = () => <Check size={16} aria-label="Done" className="text-ink" />

type P = {
  source: Source; sourceName: string; tries: Try[]; done: number; cases: Case[]; fixing?: boolean
  odd: string | null; onOdd: (v: string) => void; askOdd: boolean; opened?: { n: string; tools: string[] }[]; compare?: { changes: string[]; before: string; after: string }
}
/** Past weeks run one after another on real data. Nothing leaves. The odd case has to be answered by a person. */
export function TestTimeline({ source: s, sourceName, tries, done, cases, odd, onOdd, askOdd, opened, compare, fixing }: P) {
  const over = done >= tries.length
  return (
    <div data-tour="tests" className="grid gap-6">
      <div>
        <h2 className="text-title">{over ? (fixing ? 'It works again' : "Here's what it would have sent") : 'Trying it on your real data'}</h2>
        <p role="status" className="text-muted">{over ? 'Nothing was sent.' : `Trying ${tries[done].n}, ${done + 1} of ${tries.length}. Nothing will be sent.`}</p>
      </div>
      <ol className="divide-y divide-line rounded-card border border-line bg-canvas shadow-raised">
        <Line icon={<Ok />} title={`Read ${s.rows} rows`} note={sourceName} />
        {(s.held.length > 0 || s.skip > 0) && <Line icon={<EyeOff size={16} aria-label="Held back data" className="text-muted" />} title="Held back data" note={[s.held.join(', '), s.skip && `${s.skip} confidential rows`].filter(Boolean).join(' and ')} />}
        {opened?.map((o) => <Line key={o.n} icon={<Ok />} title={`Opened ${o.n}`} note={o.tools.join(', ')} />)}
        {tries.map((t, i) =>
          i < done ? (
            <Line key={t.n} icon={<Ok />} title={t.n} note={i === 0 ? 'Most recent' : undefined}>
              {i === 0 ? <p className="mt-1.5 text-read whitespace-pre-wrap">{t.text}</p> : <Fold title={t.text.split('\n')[0].slice(0, 64) + (t.text.length > 64 ? '…' : '')}><p className="text-read whitespace-pre-wrap">{t.text}</p></Fold>}
            </Line>
          ) : i === done ? <Line key={t.n} icon={<LoaderCircle size={16} className="animate-spin text-muted" aria-hidden />} title={t.n} note="Trying now" />
            : <Line key={t.n} dim icon={<span className="mx-auto size-1.5 rounded-full bg-control" />} title={t.n} note="Next" />)}
        {over && cases.map((c) => <Line key={c.n} icon={<Ok />} title={c.n} note={c.e} />)}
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
        <section className="rise grid gap-2 rounded-card border border-waitline bg-waitbg p-4">
          <h3 className="text-wait">One more: {s.odd.n.toLowerCase()}</h3>
          <p>{s.odd.q}</p>
          <ChoiceList label={s.odd.q} value={odd || null} onChange={onOdd} options={s.odd.o.map((v) => ({ v, l: v }))} />
        </section>
      )}
    </div>
  )
}
export const TestIntro = ({ why, action }: { why: string | null; action: ReactNode }) => (
  <Empty icon={FlaskConical} title="Not tested yet" action={action}>{why ?? 'It will run on your last three weeks of data and one odd case. Nothing is sent.'}</Empty>
)
