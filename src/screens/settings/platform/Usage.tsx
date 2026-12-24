import { useQuery } from '@tanstack/react-query'
import type { Totals } from '../../../api/inferstack'
import { Q } from '../../../api/queries'
import { count, percent, seconds, usd } from '../../../model/format'
import { type State, go, useStore } from '../../../model/store'
import { Failed, Loading } from '../../../shell/Boot'
import { Section, Table, cx } from '../../../ui'

/** A few numbers that answer a question by themselves. */
export const Figures = ({ rows }: { rows: { n: string; l: string; d?: string }[] }) => (
  <dl className="grid gap-x-8 gap-y-6 md:grid-cols-3">{rows.map((r) => <div key={r.l} className="flex flex-col-reverse justify-end border-t border-line2 pt-3"><dt className="text-sm text-muted">{r.l}{r.d && <span className="block text-faint">{r.d}</span>}</dt><dd className="text-title">{r.n}</dd></div>)}</dl>
)
export const TotalFigures = ({ t }: { t: Totals }) => (
  <Figures rows={[
    { n: usd(t.cost), l: 'Cost so far', d: 'Engine time at your hourly price' }, { n: usd(t.saved), l: 'Saved', d: `The same work at list price: ${usd(t.reference)}` }, { n: percent(t.hit), l: 'Read from memory', d: 'Instructions the engine did not have to read again' },
    { n: count(t.requests), l: 'Requests', d: `In ${count(t.sessions)} sessions` }, { n: seconds(t.ms), l: 'Average time' }, { n: count(t.errors), l: 'Failed requests' },
  ]} />
)
/** One amount per agent. The bar only helps to compare; every number is written out next to it. */
export function CostByAgent({ agents, onOpen }: { agents: State['agents']; onOpen: (id: string) => void }) {
  const rows = [...agents].sort((a, b) => b.spent_usd - a.spent_usd), top = rows[0]?.spent_usd || 1
  return (
    <Table label="Cost by agent" head={['Agent', 'Cost', 'At list price', 'Limit']}>
      {rows.map((a) => {
        const limit = a.plan.budget_usd, used = limit ? a.spent_usd / limit : 0
        return (
          <tr key={a.id}>
            <td className="min-w-44"><button type="button" onClick={() => onOpen(a.id)} className="rounded-in text-left font-medium hover:underline hover:decoration-control hover:underline-offset-3">{a.plan.name}</button><span aria-hidden className="mt-2 block h-1.5 rounded-r-[4px] bg-ink" style={{ width: `max(2px, ${(a.spent_usd / top) * 100}%)` }} /></td>
            <td className="align-top whitespace-nowrap tabular-nums">{usd(a.spent_usd)}</td>
            <td className="align-top whitespace-nowrap text-muted tabular-nums">{usd(a.reference_spent_usd)}</td>
            <td className={cx('align-top whitespace-nowrap', used >= 1 ? 'text-stop' : 'text-muted')}>{limit ? (used >= 1 ? `Reached ${usd(limit)}, so it stopped` : `${percent(used)} of ${usd(limit)}`) : 'None'}</td>
          </tr>
        )
      })}
    </Table>
  )
}
export function Usage() {
  const s = useStore(), t = useQuery(Q.stats)
  return <>
    {t.isPending ? <Loading /> : t.error ? <Failed error={t.error} retry={() => void t.refetch()} /> : <TotalFigures t={t.data} />}
    <Section title="By agent">{s.agents.length ? <CostByAgent agents={s.agents} onOpen={(id) => go('agent-' + id)} /> : <p className="text-muted">No agent has run yet.</p>}<p className="text-sm text-muted">Set a limit in the agent's own settings. It stops there and tells its owner.</p></Section>
  </>
}
