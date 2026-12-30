import { useInfiniteQuery } from '@tanstack/react-query'
import { ChevronDown, ChevronUp, Download, ScrollText, Search } from 'lucide-react'
import { useDeferredValue, useState } from 'react'
import { BASE, type Schemas, request, toError } from '../../api/client'
import { Q } from '../../api/queries'
import { moment } from '../../model/format'
import { act, words } from '../../model/store'
import { Failed, Loading } from '../../shell/Boot'
import { Button, Drawer, Empty, Facts, IconButton, SearchBox, Select, Table } from '../../ui'

type Row = Schemas['AuditEntry']
type Type = Schemas['AuditType']
const TYPES: Record<Type, [name: string, means: string]> = { run: ['Run', __LATER__ ? 'An agent ran, or tried to.' : 'Someone ran an agent by hand, or stopped a run.'], approval: ['Approval', __LATER__ ? 'Someone was asked, or decided.' : 'Someone decided, or a company rule stopped it.'], held_back: ['Held back', 'A rule kept data away from the AI. The values themselves are never logged.'], agent_change: ['Agent change', 'Someone changed an agent or who can use it.'], admin_change: ['Admin change', 'An admin changed a company setting.'] }
/** Nothing is logged as held back yet, and an empty list would read as if nothing ever was. */
const OFFERED = Object.entries(TYPES).filter(([v]) => __LATER__ || v !== 'held_back')
export const LogTable = ({ rows, onOpen }: { rows: Row[]; onOpen: (i: number) => void }) => (
  <Table label="Audit log" head={['When', 'Who', 'Type', 'What happened']}>
    {rows.map((r, i) => <tr key={r.id} className="transition-colors duration-120 hover:bg-layer"><td className="text-xs whitespace-nowrap text-muted">{moment(r.at)}</td><td className="whitespace-nowrap">{r.who}</td><td className="whitespace-nowrap text-muted">{TYPES[r.type]?.[0] ?? r.type}</td><td className="min-w-60"><button type="button" onClick={() => onOpen(i)} className="w-full rounded-in text-left hover:underline hover:decoration-control hover:underline-offset-3">{r.text}</button></td></tr>)}
  </Table>
)
export function LogDrawer({ rows, at, onAt, onClose }: { rows: Row[]; at: number | null; onAt: (i: number) => void; onClose: () => void }) {
  const r = at === null ? null : rows[at], type = r && TYPES[r.type]
  return (
    <Drawer open={!!r} onClose={onClose} title={type?.[0] ?? 'Entry'} hint={type?.[1]} aside={at !== null && <><IconButton label="Newer entry" icon={ChevronUp} disabled={at === 0} onClick={() => onAt(at - 1)} /><IconButton label="Older entry" icon={ChevronDown} disabled={at === rows.length - 1} onClick={() => onAt(at + 1)} /></>}>
      {r && <div className="grid gap-4 pt-1"><p className="text-read">{r.text}</p><Facts rows={[['Who', r.who], ['When', new Date(r.at).toLocaleString('en-GB', { dateStyle: 'full', timeStyle: 'long' })]]} /></div>}
    </Drawer>
  )
}
/** The whole log as a file, not only the rows on this page. */
async function download(type: Type | 'all', q: string) {
  const query = new URLSearchParams({ ...(type === 'all' ? {} : { type }), ...(q ? { q } : {}) })
  try {
    const res = await request(new Request(`${BASE}/audit?${query}`, { headers: { Accept: 'text/csv' }, credentials: 'same-origin' }))
    if (!res.ok) throw await toError(res)
    const url = URL.createObjectURL(await res.blob()), a = Object.assign(document.createElement('a'), { href: url, download: `lumenar-audit-${new Date().toISOString().slice(0, 10)}.csv` })
    a.click()
    URL.revokeObjectURL(url)
  } catch (e) { act.say(words(e)) }
}
export function Audit() {
  const [type, setType] = useState<Type | 'all'>('all'), [q, setQ] = useState(''), [at, setAt] = useState<number | null>(null), slow = useDeferredValue(q.trim())
  const log = useInfiniteQuery({ ...Q.audit(type === 'all' ? undefined : type, slow), placeholderData: (old) => old }), rows = log.data?.pages.flatMap((p) => p.data) ?? []
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap gap-2">
        <SearchBox label="Search the log" value={q} onChange={setQ} />
        <Select label="Type" value={type} onChange={setType} options={[{ v: 'all', l: 'Every type' }, ...OFFERED.map(([v, [l]]) => ({ v: v as Type, l }))]} /><Button icon={Download} onClick={() => download(type, slow)}>Download</Button>
      </div>
      {log.isPending ? <Loading /> : log.error ? <Failed error={log.error} retry={() => void log.refetch()} /> : rows.length ? <LogTable rows={rows} onOpen={setAt} /> : slow || type !== 'all' ? <Empty icon={Search} title="Nothing matches">Try another word or type.</Empty> : <Empty icon={ScrollText} title="Nothing yet">What people do shows up here.</Empty>}
      {log.hasNextPage && <Button className="justify-self-center" onClick={() => log.fetchNextPage()}>Show older entries</Button>}
      <LogDrawer rows={rows} at={at} onAt={setAt} onClose={() => setAt(null)} />
    </div>
  )
}
