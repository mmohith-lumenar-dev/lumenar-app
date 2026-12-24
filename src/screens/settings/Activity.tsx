import { Check, ChevronDown, ChevronUp, Copy, Minus, Search } from 'lucide-react'
import { useState } from 'react'
import { appOf, ownerWords } from '../../model/access'
import { act, useStore } from '../../model/store'
import type { AuditRow } from '../../model/types'
import { nextRun } from '../../parts/status'
import { Badge, Button, Drawer, Empty, Facts, IconButton, List, Notice, SearchBox, Section, Select, Table } from '../../ui'
import { SettingRow } from './rows'

const MEANS: Record<string, string> = { Run: 'An agent ran, or tried to.', Approval: 'Someone was asked, or decided.', 'Held back': 'A rule kept data away from the AI. The values themselves are never logged.', 'Agent change': 'Someone changed an agent or who can use it.', 'Admin change': 'An admin changed a company setting.' }
export const LogTable = ({ rows, onOpen }: { rows: AuditRow[]; onOpen: (i: number) => void }) => (
  <Table label="Audit log" head={['When', 'Who', 'Type', 'What happened']}>
    {rows.map((r, i) => <tr key={i} className="transition-colors duration-120 hover:bg-layer"><td className="text-xs whitespace-nowrap text-muted">{r.t}</td><td className="whitespace-nowrap">{r.who}</td><td className="whitespace-nowrap text-muted">{r.type}</td><td className="min-w-60"><button type="button" onClick={() => onOpen(i)} className="w-full rounded-in decoration-control underline-offset-3 hover:underline">{r.text}</button></td></tr>)}
  </Table>
)
export function LogDrawer({ rows, at, onAt, onClose }: { rows: AuditRow[]; at: number | null; onAt: (i: number) => void; onClose: () => void }) {
  const r = at === null ? null : rows[at]
  return (
    <Drawer open={!!r} onClose={onClose} title={r?.type ?? 'Entry'} hint={r && MEANS[r.type]} aside={at !== null && <><IconButton label="Newer entry" icon={ChevronUp} disabled={at === 0} onClick={() => onAt(at - 1)} /><IconButton label="Older entry" icon={ChevronDown} disabled={at === rows.length - 1} onClick={() => onAt(at + 1)} /></>}>
      {r && <div className="grid gap-4 pt-1"><p className="text-read">{r.text}</p><Facts rows={[['Who', r.who], ['When', r.t]]} /></div>}
    </Drawer>
  )
}
/** What the agents did this month, and what they protected. */
export const MonthSummary = ({ rows }: { rows: { n: string; l: string }[] }) => (
  <dl className="grid gap-x-8 gap-y-4 md:grid-cols-3">{rows.map((r) => <div key={r.l} className="flex flex-col-reverse justify-end border-t border-line2 pt-3"><dt className="text-sm text-muted">{r.l}</dt><dd className="text-title">{r.n}</dd></div>)}</dl>
)
export function Audit() {
  const s = useStore(), [type, setType] = useState('All'), [q, setQ] = useState(''), [at, setAt] = useState<number | null>(null)
  const rows = s.audit.filter((r) => (type === 'All' || r.type === type) && `${r.t} ${r.who} ${r.type} ${r.text}`.toLowerCase().includes(q.trim().toLowerCase()))
  const csv = () => {
    const text = [['When', 'Who', 'Type', 'What happened'], ...rows.map((r) => [r.t, r.who, r.type, r.text])].map((r) => r.map((x) => `"${x.replace(/"/g, '""')}"`).join(',')).join('\n')
    const no = () => act.say("Couldn't copy here. The product downloads a file instead.")
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => act.say(`Copied ${rows.length} rows as CSV.`), no)
    else no()
  }
  return (
    <>
    <Section title="This month"><MonthSummary rows={[{ n: '0', l: 'Sent without a yes from someone' }, { n: '41', l: 'Rows held back from the AI' }, { n: '~6 h', l: 'Saved, our estimate from 24 runs' }]} /></Section>
    <div className="grid gap-4">
      <div className="flex flex-wrap gap-2">
        <SearchBox label="Search the log" value={q} onChange={setQ} />
        <Select label="Type" value={type} onChange={setType} options={[{ v: 'All', l: 'Every type' }, ...Object.keys(MEANS).map((v) => ({ v, l: v }))]} /><Button icon={Copy} onClick={csv}>Copy as CSV</Button>
      </div>
      <p role="status" className="sr-only">{rows.length} entries</p>
      {rows.length ? <LogTable rows={rows} onOpen={setAt} /> : <Empty icon={Search} title="Nothing matches">Try another word or type.</Empty>}
      <LogDrawer rows={rows} at={at} onAt={setAt} onClose={() => setAt(null)} />
    </div>
    </>
  )
}

export const Meter = ({ label, value }: { label: string; value: number }) => (
  <div className="grid gap-2 px-4 py-4"><div className="flex items-baseline justify-between"><span className="text-sm text-muted">{label}</span><span className="text-read">{value}%</span></div><div role="meter" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} className="h-1.5 overflow-hidden rounded-full bg-layer2"><div className="h-full rounded-full bg-ink" style={{ width: value + '%' }} /></div></div>
)
export const HealthRow = ({ name, ok, good, bad }: { name: string; ok: boolean; good: string; bad: string }) => <SettingRow title={name}><Badge icon={ok ? Check : Minus}>{ok ? good : bad}</Badge></SettingRow>
export function Health() {
  const s = useStore(), live = s.agents.find((a) => a.status === 'live'), top = [...s.gpu].sort((a, b) => b.v - a.v)[0]
  return <>
    <Notice icon={Check} title="Everything is healthy">{top.n} is the busiest part at {top.v}%. There's room for more agents.</Notice>
    <Section title="Servers"><div className="grid divide-line rounded-card border border-line bg-canvas md:grid-cols-2 md:[&>*:nth-child(n+3)]:border-t md:[&>*:nth-child(odd)]:border-r max-md:divide-y">{s.gpu.map((g) => <Meter key={g.n} label={g.n} value={g.v} />)}</div></Section>
    <Section title="Scheduler"><p>{s.pausedAll ? 'All agents are paused.' : live ? `Next job: ${live.name}. ${nextRun(s, live)}.` : 'No agent is on.'}</p></Section>
    <Section title="Models"><List>{s.models.map((m) => <HealthRow key={m.n} name={m.n} ok={m.on} good="Loaded" bad="Not allowed" />)}</List></Section>
    <Section title="Connections"><List>{s.conns.map((c) => <HealthRow key={c.id} name={`${appOf(s, c.app)?.n} · ${ownerWords(s, c.owner).toLowerCase()}`} ok={c.st === 'on'} good="Healthy" bad="Signed out" />)}</List></Section>
  </>
}
