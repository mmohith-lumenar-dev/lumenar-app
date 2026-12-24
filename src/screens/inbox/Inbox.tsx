import { ArrowLeft, Check, CircleSlash, Inbox } from 'lucide-react'
import { useState } from 'react'
import { appOf, isApproved, readLink, ruleOf } from '../../model/access'
import { src } from '../../model/logic'
import { act, agentOf, apprOf, checkFor, gate, go, isAdmin, useStore } from '../../model/store'
import type { Approval, AppAsk, State } from '../../model/types'
import { lookTools } from '../../parts/AddDialog'
import { useConnector } from '../../parts/Connector'
import { DataSeenDialog } from '../../parts/DataSeen'
import { GateLine } from '../../parts/Gate'
import { MessagePreview } from '../../parts/Message'
import { gateOfApproval, inboxItems } from '../../parts/status'
import { Button, Empty, Notice, cx } from '../../ui'
import { ApprovalCard, CardFrame } from './ApprovalCard'
import { GroupReview } from './GroupReview'
import { InboxList } from './InboxList'
import { PhonePreview } from './PhonePreview'
import { ConnectRequest, ExceptionRequest, StoppedCard } from './RequestCard'

const short = { holding: 'Sending soon', sent: 'Sent', edited: 'Edited, sent', rejected: 'Not sent', expired: 'Expired', waiting: '' }
const outcome = (p: Approval) =>
  p.st === 'holding' ? 'Sending in a moment. You can still undo it.' : p.note ?? (p.st === 'rejected' ? `Not sent. ${p.by}, ${p.at}.${p.reason ? ` Reason: ${p.reason}` : ''}` : `${p.st === 'edited' ? 'Edited and sent' : 'Sent'} by ${p.by}, ${p.at}.`)

function Ask({ s, q }: { s: State; q: AppAsk }) {
  const link = useConnector(s), found = q.url ? readLink(q.url) : appOf(s, q.app ?? ''), app = found && typeof found !== 'string' ? found : null
  const [on, setOn] = useState<string[]>(app ? lookTools(app) : [])
  if (!app) return null
  const approve = !isApproved(s, app), blocked = app.tools.filter((t) => ruleOf(s, t) === 'block').map((t) => t.n)
  return <><ConnectRequest who={q.who} why={q.why} app={app} approve={approve} blocked={blocked} on={on} onChange={setOn} onNo={() => act.declineAsk(q.id)} onYes={() => { if (approve) act.approveApp(app, on); else link.connect(app.id, [], true) }} />{link.ui}</>
}
function Detail({ s, k, onSaw }: { s: State; k: string; onSaw: (source: string) => void }) {
  const [phone, setPhone] = useState(false)
  const id = k.slice(2)
  if (k[0] === 'f') { const a = agentOf(s, id); return a?.fail ? <StoppedCard agent={a.name} {...a.fail} onFix={() => act.fix(id)} onOpen={() => go('agent-' + id)} /> : null }
  if (k[0] === 'e') { const x = s.exc.find((e) => e.id === id); return x ? <ExceptionRequest who={x.who} agent={x.ag} rule={x.rule} why={x.why} onDecide={(v) => act.exception(id, v)} /> : null }
  if (k[0] === 'c') { const q = s.asks.find((x) => x.id === id); return q ? <Ask s={s} q={q} /> : null }
  const p = apprOf(s, id), a = p && agentOf(s, p.ag)
  if (!p) return null
  const agent = a?.name ?? 'Deleted agent', source = a?.source ?? '', way = gateOfApproval(s, p)
  const line = a && <GateLine gate={way} d={{ ...a, team: p.team, extra: p.extra }} play={/opening|sent/.test(way.kind) && way.kind !== 'unsent' ? 'pass' : undefined} />
  const card = p.st !== 'waiting' ? (
    <CardFrame agent={agent} title={p.q} line={line}>
      {p.st !== 'holding' && <Notice icon={/rejected|expired/.test(p.st) ? CircleSlash : Check} title={outcome(p)} />}
      {p.body && <MessagePreview to={p} subject={agent} body={p.st === 'holding' && s.hold?.extra ? s.hold.extra : p.body} />}
    </CardFrame>
  ) : p.items ? (
    <GroupReview line={line} p={p} agent={agent} held={s.hold?.id === p.id ? s.hold.part : null} onItem={(i, how, b) => act.item(p.id, i, how, b)} onBulk={(send) => act.bulk(p.id, send)} onSaw={() => onSaw(source)} />
  ) : (
    <ApprovalCard
      line={line} p={p} agent={agent} subject={agent} source={source} rows={src(source).rows} check={checkFor(s, p)} admin={isAdmin(s)} canAlways={s.policies.always} timeout={s.policies}
      onSend={(always) => act.approve(p.id, always)} onSendEdited={(b) => act.approveEdited(p.id, b)} onReject={(r) => act.reject(p.id, r)} onSendRest={(d) => act.approveRest(p.id, d)}
      onSaw={() => onSaw(source)} onPhone={() => setPhone(true)} onRule={() => go(checkFor(s, p).kind === 'block' && a?.fail ? 'agent-' + a.id : 'policies')}
    />
  )
  return <>{card}{!p.items && <PhonePreview p={p} agent={agent} blocked={gate(s, p)} out={p.st === 'waiting' ? null : outcome(p)} open={phone} onClose={() => setPhone(false)} onSend={() => act.approve(p.id)} onSendEdited={(b) => act.approveEdited(p.id, b)} onReject={() => act.reject(p.id)} />}</>
}

export function InboxScreen() {
  const s = useStore(), items = inboxItems(s), [saw, setSaw] = useState<string | null>(null)
  const done = s.approvals.filter((p) => p.st !== 'waiting').map((p) => ({ key: 'a:' + p.id, title: p.q, agent: agentOf(s, p.ag)?.name ?? 'Deleted agent', out: short[p.st] }))
  const first = s.decided ? done[0]?.key : items[0]?.key
  // Something just decided stays open, so you can see what happened to it.
  const known = s.sel && (items.some((i) => i.key === s.sel) || done.some((d) => d.key === s.sel)) ? s.sel : null
  const at = known ?? first
  return (
    <div className="flex min-h-0 flex-1">
      <div className={cx('w-full shrink-0 border-line md:w-92 md:border-r', known && 'max-md:hidden')}>
        <InboxList items={items} done={done} view={s.decided ? 'done' : 'waiting'} onView={(v) => act.decided(v === 'done')} sel={at ?? null} onSel={act.select} />
      </div>
      <section aria-label="Details" data-tour="detail" className={cx('min-w-0 flex-1 flex-col md:flex', known ? 'flex' : 'max-md:hidden')}>
        {known && <div className="border-b border-line px-2 py-2 md:hidden"><Button look="quiet" icon={ArrowLeft} onClick={() => act.select(null)}>Inbox</Button></div>}
        {at ? <Detail key={at} s={s} k={at} onSaw={setSaw} /> : <div className="m-auto p-6"><Empty icon={Inbox} title="All clear">You have nothing to decide.</Empty></div>}
      </section>
      <DataSeenDialog source={saw} onClose={() => setSaw(null)} />
    </div>
  )
}
