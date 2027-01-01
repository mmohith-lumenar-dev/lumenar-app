import { useQuery } from '@tanstack/react-query'
import { ChevronDown, ChevronUp, CircleAlert, RotateCw, Search } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { type Call, agentIn } from '../../../api/inferstack'
import { Q } from '../../../api/queries'
import { count, moment, percent, seconds, usd } from '../../../model/format'
import { routeWords } from '../../../model/route'
import { agentOf, useStore } from '../../../model/store'
import { Failed, Loading } from '../../../shell/Boot'
import { Badge, Drawer, Empty, Facts, IconButton, Segmented, Select, Table } from '../../../ui'

const POLICY: Record<string, string> = { balanced: 'Automatic', cost: 'Lowest cost', quality: 'Best quality' }
/** Newest first. `from` is the agent's name, or what we know about the caller. */
export const CallTable = ({ rows, from, onOpen }: { rows: Call[]; from: (c: Call) => string; onOpen: (i: number) => void }) => (
  <Table label="Requests" head={['When', 'From', 'Read', 'Time', 'Cost']}>
    {rows.map((c, i) => (
      <tr key={c.at + i} className="transition-colors duration-120 hover:bg-layer">
        <td className="whitespace-nowrap"><button type="button" onClick={() => onOpen(i)} aria-label={`Open the request from ${moment(c.at)}`} className="rounded-in hover:underline hover:decoration-control hover:underline-offset-3">{moment(c.at)}</button></td>
        <td className="max-w-56"><span className="block truncate">{from(c)}</span><span className="block text-sm text-muted">{c.engine} engine</span>{!c.ok && <span className="mt-1 block"><Badge tone="stop" icon={CircleAlert}>Failed</Badge></span>}</td>
        <td className="whitespace-nowrap text-muted tabular-nums">{count(c.read)}<span className="block text-sm">{percent(c.hit)} from memory</span></td>
        <td className="whitespace-nowrap text-muted tabular-nums">{seconds(c.ms)}</td>
        <td className="whitespace-nowrap tabular-nums">{usd(c.cost)}</td>
      </tr>
    ))}
  </Table>
)
export function CallFacts({ c, from }: { c: Call; from: string }) {
  const why = c.route && routeWords(c.route)
  const rows: [string, ReactNode][] = [
    ['From', from], ['Session', <code key="s" className="font-mono text-sm break-all">{c.session || 'None'}</code>], ['Engine', c.engine], ['Model choice', (c.policy && POLICY[c.policy]) || c.policy || 'Not recorded'], ...(c.task ? [['Kind of job', c.task] as [string, ReactNode]] : []),
    ...(c.route ? [['Why this engine', <>{why && `${why}. `}<code className="font-mono text-sm text-muted">{c.route}</code></>] as [string, ReactNode]] : []), ...(c.failover ? [['Moved over', c.failover] as [string, ReactNode]] : []), ...(c.ok ? [] : [['Went wrong', c.status] as [string, ReactNode]]),
    ['Read', `${count(c.read)} tokens, ${count(c.cached)} of them from memory`], ['Wrote', `${count(c.wrote)} tokens`], ['First word after', seconds(c.first_ms)], ['Took', seconds(c.ms)], ['Cost', usd(c.cost)], ['At list price', usd(c.reference)],
  ]
  return <Facts rows={rows} />
}
export function Requests() {
  const s = useStore(), [limit, setLimit] = useState('50'), [show, setShow] = useState<'all' | 'failed'>('all'), [engine, setEngine] = useState('all'), [at, setAt] = useState<number | null>(null)
  const log = useQuery({ ...Q.ledger(+limit), placeholderData: (old) => old }), all = log.data ?? [], rows = all.filter((c) => (show === 'all' || !c.ok) && (engine === 'all' || c.engine === engine))
  const from = (c: Call) => { const id = agentIn(c.session); return id ? (agentOf(s, id)?.plan.name ?? 'An agent you can\'t see, or a deleted one') : c.session.startsWith('test:') ? 'A test' : c.session.startsWith('person:') ? "Someone's own assistant" : 'An API key' }
  const open = at === null ? null : rows[at]
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented label="Show" value={show} onChange={setShow} options={[{ v: 'all', l: 'All' }, { v: 'failed', l: 'Failed' }]} />
        <Select label="Engine" value={engine} onChange={setEngine} options={[{ v: 'all', l: 'Every engine' }, ...[...new Set(all.map((c) => c.engine))].map((v) => ({ v, l: v }))]} />
        <Select label="How many" value={limit} onChange={setLimit} options={['50', '100', '500'].map((v) => ({ v, l: `Last ${v}` }))} />
        <span className="flex-1" /><IconButton label="Refresh" icon={RotateCw} onClick={() => log.refetch()} />
      </div>
      {log.isPending ? <Loading /> : log.error ? <Failed error={log.error} retry={() => void log.refetch()} /> : rows.length ? <CallTable rows={rows} from={from} onOpen={setAt} /> : <Empty icon={Search} title={all.length ? 'Nothing matches' : 'No requests yet'}>{all.length ? `None of the last ${all.length} requests fit.` : 'They appear here when an agent runs or a key is used.'}</Empty>}
      <Drawer open={!!open} onClose={() => setAt(null)} title={open ? moment(open.at) : 'Request'} hint={open && (open.ok ? 'It worked.' : 'It failed.')} aside={at !== null && <><IconButton label="Newer request" icon={ChevronUp} disabled={at === 0} onClick={() => setAt(at - 1)} /><IconButton label="Older request" icon={ChevronDown} disabled={at === rows.length - 1} onClick={() => setAt(at + 1)} /></>}>
        {open && <CallFacts c={open} from={from(open)} />}
      </Drawer>
    </div>
  )
}
