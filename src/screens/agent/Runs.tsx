import { Check, ChevronDown, ChevronUp, CircleAlert, Clock, FlaskConical, Hourglass, LoaderCircle, Minus } from 'lucide-react'
import type { ReactNode } from 'react'
import type { Schemas } from '../../api/client'
import { count, moment, percent, runWords, seconds, sentWords, usd } from '../../model/format'
import { routeWords } from '../../model/route'
import { DataSeen } from '../../parts/DataSeen'
import { DarkBar, GateRow } from '../../parts/Gate'
import { gateOfRun } from '../../parts/status'
import { Badge, Button, Drawer, Empty, Facts, Fold, IconButton, List } from '../../ui'

type Run = Schemas['Run']
export const attemptsWords = (a: string[]) => (a.length ? `Tried ${a.length === 1 ? 'once' : `${a.length} times`}, last ${moment(a.at(-1)!).toLowerCase()}` : 'Not tried yet')
export function RunBadge({ r }: { r: Run }) {
  if (r.status === 'queued') return <Badge icon={Hourglass}>In line</Badge>
  if (r.status === 'running') return <Badge icon={LoaderCircle}>Working</Badge>
  if (r.status === 'failed') return <Badge tone="stop" icon={CircleAlert}>Stopped</Badge>
  if (r.delivery.state === 'test') return <Badge icon={FlaskConical}>Test</Badge>
  if (r.approval.state === 'waiting') return <Badge tone="wait" icon={Clock}>Waiting for a yes</Badge>
  return r.delivery.state === 'sent' ? <Badge icon={Check}>Sent</Badge> : <Badge icon={Minus}>{r.delivery.state === 'shown' ? 'Shown to you' : r.delivery.state === 'not_sent' ? 'Not sent' : 'Nothing sent'}</Badge>
}
export const RunList = ({ runs, onOpen, first, more }: { runs: Run[]; onOpen: (i: number) => void; first: string; more?: () => Promise<unknown> }) =>
  runs.length ? (
    <div className="grid gap-3">
      <List>
        {runs.map((r, i) => (
          <li key={r.id}>
            <button type="button" onClick={() => onOpen(i)} className="flex w-full items-center gap-3 px-4 py-3 -outline-offset-2 press">
              <span className="min-w-0 flex-1"><span className="block font-medium">{moment(r.created_at)}{r.trigger === 'manual' && <span className="font-normal text-muted">, run by hand</span>}</span><span className="block truncate text-sm text-muted">{runWords(r)}</span></span><RunBadge r={r} />
            </button>
          </li>
        ))}
      </List>
      {more && <Button className="justify-self-center" onClick={() => more()}>Show older runs</Button>}
    </div>
  ) : <Empty icon={Clock} title="No runs yet">{first}</Empty>

const Row = ({ k, children, out, end }: { k: string; children: ReactNode; out?: boolean; end?: boolean }) => (
  <li className={`relative grid grid-cols-[24px_1fr] gap-x-3 ${end ? '' : 'pb-6'}`}>
    {!end && <span aria-hidden className="absolute top-2.5 -bottom-2.5 left-[11px] w-[1.5px] bg-agent" />}
    <span aria-hidden className="relative flex h-5 items-center justify-center"><span className={`size-[7px] rounded-full ${out ? 'border-[1.5px] border-control bg-canvas' : 'bg-agent'}`} /></span>
    <div><p className="text-sm text-muted">{k}</p><div className="mt-1 text-read">{children}</div></div>
  </li>
)
/** Which engine wrote it, why that one, and what it cost. Shared by runs and the request list. */
export const ServedFacts = ({ x }: { x: Schemas['EngineUse'] }) => {
  const why = routeWords(x.route), prompt = x.prompt_n + x.cache_n
  return (
    <Facts rows={[
      ['Model', `${x.model} (${x.engine})`],
      ['Why this one', <span key="w">{why && <>{why}. </>}<code className="font-mono text-sm text-muted">{x.route}</code></span>],
      ...(x.failover?.length ? [['Tried first', x.failover.join(', ')] as [string, ReactNode]] : []),
      ['Read', `${count(prompt)} tokens, ${percent(x.cache_hit_ratio)} from memory`],
      ['Wrote', `${count(x.predicted_n)} tokens`],
      ['Time', `${seconds(x.latency_ms)}, first word after ${seconds(x.ttft_ms)}`],
      ['Cost', `${usd(x.cost_usd)}, list price ${usd(x.reference_cost_usd)}`],
    ]} />
  )
}
/** One run from start to finish: what it read, what was held back, what it wrote, who said yes. */
export function RunDetail({ runs, at, sources, onAt, onClose }: { runs: Run[]; at: number | null; sources: Schemas['Source'][]; onAt: (i: number) => void; onClose: () => void }) {
  const r = at === null ? null : runs[at], gate = r && gateOfRun(r), source = r?.read && sources.find((s) => s.id === r.read!.source_id), n = r?.held_back.rows ?? 0
  const over = r && r.status !== 'queued' && r.status !== 'running'
  return (
    <Drawer
      open={!!r} onClose={onClose} title={r ? moment(r.created_at) : 'Run'} hint={r && runWords(r)}
      aside={at !== null && <><IconButton label="Newer run" icon={ChevronUp} disabled={at === 0} onClick={() => onAt(at - 1)} /><IconButton label="Older run" icon={ChevronDown} disabled={at === runs.length - 1} onClick={() => onAt(at + 1)} /></>}
    >
      {r && gate && (
        <div className="grid gap-6 pt-1">
          <div><RunBadge r={r} /></div>
          <ol aria-label="What happened">
            {r.status === 'failed' ? <>
              <Row k="What happened">{r.error?.message ?? 'It stopped before it finished.'}</Row>
              <Row k="Tries">{attemptsWords(r.attempts)}</Row>
              <GateRow gate={gate} />
              <Row end out k="Sent">Nothing was sent.</Row>
            </> : <>
              <Row k="Read">{r.read ? `${count(r.read.rows)} rows from ${r.read.source_name}` : 'Nothing yet'}</Row>
              {/* An empty answer may also mean that the server doesn't say, so the page doesn't claim that nothing was held back. */}
              {(n > 0 || r.held_back.columns.length > 0) && <Row k="Held back from the AI"><DarkBar /> {[r.held_back.columns.join(', '), n && `${n} row${n === 1 ? '' : 's'}`].filter(Boolean).join(', and ')}{r.held_back.rule && ` (${r.held_back.rule} rule)`}</Row>}
              <Row k="Wrote"><p className="whitespace-pre-wrap">{r.output ?? (over ? 'Nothing' : 'Working on it')}</p></Row>
              {over && gate.kind !== 'none' && <GateRow gate={gate} />}
              <Row end out={gate.kind !== 'sent' && gate.kind !== 'none'} k={gate.kind === 'none' ? 'Result' : 'Sent'}>{sentWords(r)}</Row>
            </>}
          </ol>
          <div className="grid justify-items-start gap-2">
            {source && <Fold title="What the AI saw"><DataSeen source={source} rows={r.read!.rows} held={n} /></Fold>}
            {r.served && <Fold title="How it ran"><ServedFacts x={r.served} /></Fold>}
          </div>
        </div>
      )}
    </Drawer>
  )
}
