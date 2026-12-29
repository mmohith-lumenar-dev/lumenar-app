import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, Check, CircleSlash, FileQuestion, Inbox, Loader } from 'lucide-react'
import { useState } from 'react'
import type { Schemas } from '../../api/client'
import { demo } from '../../api/demo'
import { count, moment } from '../../model/format'
import { jobOf } from '../../model/plan'
import { appOf, blockedTools, isApproved, isMessage, sourceOf, verbs } from '../../model/rules'
import { type State, act, agentOf, approvalOf, go, isAdmin, notSentWords, useStore } from '../../model/store'
import { lookTools } from '../../parts/AddDialog'
import { useConnector } from '../../parts/Connector'
import { DataSeenDialog } from '../../parts/DataSeen'
import { DecisionBar } from '../../parts/Decide'
import { GateLine } from '../../parts/Gate'
import { MessagePreview } from '../../parts/Message'
import { gateOfApproval, inboxItems } from '../../parts/status'
import { Failed, Loading } from '../../shell/Boot'
import { Button, Empty, Notice, cx } from '../../ui'
import { attemptsWords } from '../agent/Runs'
import { ApprovalCard, CardFrame } from './ApprovalCard'
import { GroupReview } from './GroupReview'
import { InboxList } from './InboxList'
import { PhonePreview } from './PhonePreview'
import { ConnectRequest, ExceptionRequest, StoppedCard } from './RequestCard'

type Approval = Schemas['Approval']
const short = (p: Approval) => { const v = verbs(p.recipients); return { sending: `${v.soon} ${p.send_at ? 'soon' : 'now'}`, sent: p.edited ? 'Edited, sent' : v.did, not_sent: v.not, rejected: v.not, expired: 'Expired', waiting: '' }[p.status] }
function outcome(p: Approval): string {
  const by = `${p.decided_by?.name ?? 'Someone'}${p.decided_at ? `, ${moment(p.decided_at)}` : ''}`, sent = p.items?.filter((i) => i.status === 'sent').length, v = verbs(p.recipients)
  if (p.send_at) return `${v.soon} in a moment. You can still undo it.`
  if (p.status === 'sending') return `${v.soon} now. This page says when it's ${v.sent}.`
  if (p.status === 'expired') return `Nobody answered in time. Nothing was ${v.sent}.`
  if (p.status === 'not_sent') return notSentWords(p)
  if (p.items) return `${sent} sent, ${p.items.length - sent!} not sent. ${by}.`
  return p.status === 'rejected' ? `${v.not}. ${by}.${p.reason ? ` Reason: ${p.reason}` : ''}` : `${p.edited ? 'Edited and sent' : v.did} by ${by}.`
}
const hours = (n: number) => `${n} hour${n === 1 ? '' : 's'}`

function AskCard({ s, q, app }: { s: State; q: Schemas['AdminRequest']; app: Schemas['App'] }) {
  const link = useConnector(s), [on, setOn] = useState<string[]>(lookTools(app)), approve = !isApproved(app)
  return <><ConnectRequest who={q.by.name} why={q.reason} app={app} approve={approve} blocked={blockedTools(app)} on={on} onChange={setOn} onNo={() => act.answerRequest(q.id, 'declined')} onYes={() => (approve ? act.approveApp(app, on) : link.connect(app.id, [], true))} />{link.ui}</>
}
/** A request can be for an app we know, or for a link the server has to read first. */
function Ask({ s, q }: { s: State; q: Schemas['AdminRequest'] }) {
  const known = appOf(s, q.app_id ?? ''), notYet = !__LATER__ && (known ? known.kind !== 'app' : !!q.url), look = useQuery({ queryKey: ['inspect', q.url], queryFn: () => act.inspect(q.url!), enabled: !known && !!q.url && !notYet, retry: false }), app = known ?? look.data
  if (notYet) return <CardFrame agent="Connections" title={`${q.by.name} asks for ${q.title}`} bar={<DecisionBar status="You can only decline this for now."><Button size="lg" onClick={() => act.answerRequest(q.id, 'declined')}>Decline</Button></DecisionBar>}><p>Plugins and MCP servers can't be added yet.</p></CardFrame>
  return app ? <AskCard s={s} q={q} app={app} /> : look.error ? <Failed error={look.error} retry={() => void look.refetch()} /> : q.url ? <Loading /> : <Empty icon={FileQuestion} title="This app isn't there any more" />
}
function Detail({ s, k, onSaw }: { s: State; k: string; onSaw: (source: Schemas['Source']) => void }) {
  const [phone, setPhone] = useState(false), id = k.slice(2)
  if (k[0] === 'f') { const a = agentOf(s, id); return a?.stopped ? <StoppedCard agent={a.plan.name} msg={a.stopped.message} tries={attemptsWords(a.stopped.attempts)} tech={a.stopped.detail} onFix={a.stopped.code === 'personal_accounts_off' && !isAdmin(s) ? undefined : () => act.fix(id)} onOpen={() => go('agent-' + id)} /> : null }
  if (k[0] === 'q') {
    const q = s.requests.find((x) => x.id === id)
    return !q ? null : q.kind === 'app' ? <Ask s={s} q={q} /> : <ExceptionRequest who={q.by.name} agent={agentOf(s, q.agent_id ?? '')?.plan.name ?? 'An agent'} rule={q.title} why={q.reason} onDecide={(v) => act.answerRequest(id, v)} />
  }
  const p = approvalOf(s, id), a = p && agentOf(s, p.agent_id)
  if (!p) return null
  const source = a && sourceOf(s, a.plan.source_id), way = gateOfApproval(s, p), P = s.workspace.policies, saw = source && (() => onSaw(source))
  const line = a && <GateLine gate={way} job={jobOf(s, { ...a.plan, recipients: p.recipients })} play={way.kind === 'opening' || way.kind === 'sent' ? 'pass' : undefined} />
  const card = p.items && p.status === 'waiting' ? (
    <GroupReview line={line} p={p} onSaw={saw} onDecide={(item_ids, action, body) => act.decide(p.id, { action, item_ids, body })} />
  ) : p.status !== 'waiting' ? (
    <CardFrame agent={p.agent_name} title={p.question} line={line}>
      {!p.send_at && <Notice icon={/not_sent|rejected|expired/.test(p.status) ? CircleSlash : p.status === 'sending' ? Loader : Check} title={outcome(p)} />}
      {p.body && <MessagePreview w={s} to={isMessage(p.recipients) ? p.recipients : null} subject={p.subject ?? p.agent_name} body={p.body} />}
    </CardFrame>
  ) : (
    <ApprovalCard
      line={line} w={s} p={p} draft={s.edits[p.id]} onDraft={(t) => act.keepEdit(p.id, t)} source={source?.name ?? ''} rows={count(source?.rows ?? 0)} agentOff={!!a?.stopped?.connection_id || a?.status === 'paused'} admin={isAdmin(s)} canAlways={__LATER__ && P.standing_yes}
      timeout={{ remind: P.remind_after_hours < P.cancel_after_hours ? hours(P.remind_after_hours) : undefined, backup: s.people.find((x) => x.id === P.backup_approver_id)?.name }}
      onSend={(standing) => act.decide(p.id, { action: 'approve', standing })} onSendEdited={(body) => act.decide(p.id, { action: 'approve', body })} onReject={(reason) => act.decide(p.id, { action: 'reject', reason: reason || undefined })} onSendRest={(without) => act.decide(p.id, { action: 'approve', without })}
      onSaw={saw} onPhone={demo ? () => setPhone(true) : undefined} onRule={() => go(a && (a.stopped?.connection_id || a.status === 'paused') ? 'agent-' + a.id : a?.stopped?.code === 'personal_accounts_off' ? 'connections' : 'policies')}
    />
  )
  return <>{card}{demo && !p.items && <PhonePreview w={s} p={p} agent={p.agent_name} blocked={p.check.result === 'block' ? p.check.reason : null} out={p.status === 'waiting' ? null : outcome(p)} open={phone} onClose={() => setPhone(false)} onSend={() => act.decide(p.id, { action: 'approve' })} onSendEdited={(body) => act.decide(p.id, { action: 'approve', body })} onReject={() => act.decide(p.id, { action: 'reject' })} />}</>
}

export function InboxScreen() {
  const s = useStore(), items = inboxItems(s), [saw, setSaw] = useState<Schemas['Source'] | null>(null)
  const done = [...s.approvals.filter((p) => p.status === 'sending'), ...s.decided_list].map((p) => ({ key: 'a:' + p.id, title: p.question, agent: p.agent_name, out: short(p) }))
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
        {known && <div className="border-b border-line px-2 py-2 md:hidden"><Button look="quiet" icon={ArrowLeft} onClick={() => act.select(null)}>Approvals</Button></div>}
        {at ? <Detail key={at} s={s} k={at} onSaw={setSaw} /> : <div className="m-auto p-6"><Empty icon={Inbox} title="All clear">You have nothing to decide.</Empty></div>}
      </section>
      <DataSeenDialog source={saw} onClose={() => setSaw(null)} />
    </div>
  )
}
