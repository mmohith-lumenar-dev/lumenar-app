import { Check, ChevronDown, ChevronUp, CircleAlert, Clock, Minus } from 'lucide-react'
import type { ReactNode } from 'react'
import type { Run } from '../../model/types'
import { DataSeen } from '../../parts/DataSeen'
import { DarkBar, GateRow } from '../../parts/Gate'
import { gateOfRun } from '../../parts/status'
import { Badge, Drawer, Empty, Fold, IconButton, List } from '../../ui'

export function RunBadge({ r }: { r: Run }) {
  if (!r.ok) return <Badge tone="stop" icon={CircleAlert}>Stopped</Badge>
  if (r.appr === 'Waiting') return <Badge tone="wait" icon={Clock}>Waiting for a yes</Badge>
  return /Sent to/.test(r.sent ?? '') ? <Badge icon={Check}>Sent</Badge> : <Badge icon={Minus}>{/Shown/.test(r.sent ?? '') ? 'Shown to you' : 'Nothing sent'}</Badge>
}
export const RunList = ({ runs, onOpen, first }: { runs: Run[]; onOpen: (i: number) => void; first: string }) =>
  runs.length ? (
    <List>
      {runs.map((r, i) => (
        <li key={i}>
          <button type="button" onClick={() => onOpen(i)} className="flex w-full items-center gap-3 px-4 py-3 -outline-offset-2 press">
            <span className="min-w-0 flex-1"><span className="block font-medium">{r.when}</span><span className="block truncate text-sm text-muted">{r.sum}</span></span><RunBadge r={r} />
          </button>
        </li>
      ))}
    </List>
  ) : <Empty icon={Clock} title="No runs yet">First run: {first}.</Empty>

const Row = ({ k, children, out, end }: { k: string; children: ReactNode; out?: boolean; end?: boolean }) => (
  <li className={`relative grid grid-cols-[24px_1fr] gap-x-3 ${end ? '' : 'pb-6'}`}>
    {!end && <span aria-hidden className="absolute top-2.5 -bottom-2.5 left-[11px] w-[1.5px] bg-agent" />}
    <span aria-hidden className="relative flex h-5 items-center justify-center"><span className={`size-[7px] rounded-full ${out ? 'border-[1.5px] border-control bg-canvas' : 'bg-agent'}`} /></span>
    <div><p className="text-sm text-muted">{k}</p><div className="mt-1 text-read">{children}</div></div>
  </li>
)
/** One run from start to finish: what it read, what was held back, what it wrote, who said yes. */
export function RunDetail({ runs, at, source, onAt, onClose }: { runs: Run[]; at: number | null; source: string; onAt: (i: number) => void; onClose: () => void }) {
  const r = at === null ? null : runs[at], gate = r && gateOfRun(r)
  return (
    <Drawer
      open={!!r} onClose={onClose} title={r?.when ?? 'Run'} hint={r?.sum}
      aside={at !== null && <><IconButton label="Newer run" icon={ChevronUp} disabled={at === 0} onClick={() => onAt(at - 1)} /><IconButton label="Older run" icon={ChevronDown} disabled={at === runs.length - 1} onClick={() => onAt(at + 1)} /></>}
    >
      {r && gate && (
        <div className="grid gap-6 pt-1">
          <div><RunBadge r={r} /></div>
          <ol aria-label="What happened">
            {r.ok ? <>
              <Row k="Read">{r.read}</Row>
              <Row k="Held back from the AI">{r.skip ? <><DarkBar /> {`${r.skip} row${r.skip === 1 ? '' : 's'} and the protected columns (${r.rule} rule)`}</> : 'Nothing'}</Row>
              <Row k="Wrote"><p className="whitespace-pre-wrap">{r.wrote}</p></Row>
              {gate.kind !== 'none' && <GateRow gate={gate} />}
              <Row end out={gate.kind !== 'sent' && gate.kind !== 'none'} k={gate.kind === 'none' ? 'Result' : 'Sent'}>{r.sent}</Row>
            </> : <>
              <Row k="What happened">{r.err}</Row>
              <Row k="Tried at">{r.tries}</Row>
              <GateRow gate={gate} />
              <Row end out k="Sent">Nothing was sent.</Row>
            </>}
          </ol>
          {r.ok && <Fold title="What the AI saw"><DataSeen source={source} rows={Number(/\d+/.exec(r.read ?? '')?.[0]) || undefined} skip={r.skip} /></Fold>}
        </div>
      )}
    </Drawer>
  )
}
