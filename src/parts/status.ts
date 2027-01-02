import type { Schemas } from '../api/client'
import { date, moment, since } from '../model/format'
import { type Plan, appOf, isAdmin, needs, verbs } from '../model/rules'
import { type State, notSentWords } from '../model/store'

type Agent = Schemas['Agent']
type Approval = Schemas['Approval']
export type Status = 'live' | 'working' | 'waiting' | 'paused' | 'stopped'
export const statusWord: Record<Status, string> = { live: 'On', working: 'Working', waiting: 'Waiting for a yes', paused: 'Paused', stopped: 'Stopped' }
export function statusOf(s: Pick<State, 'workspace' | 'live'>, a: Agent): Status {
  if (a.status === 'stopped') return 'stopped'
  if (s.workspace.paused || a.status === 'paused') return 'paused'
  return Object.values(s.live).some((l) => l.agent === a.id) ? 'working' : a.waiting_approval_id ? 'waiting' : 'live'
}
/** Only the server knows when it runs next. The schedule alone is no promise. */
export const nextRun = (s: Pick<State, 'workspace'>, a: Agent) =>
  s.workspace.paused ? 'Paused by an admin' : a.status === 'paused' ? 'No runs until you resume it' : a.next_run_at ? `Next run ${moment(a.next_run_at)}` : 'No run is planned'

/** Everything that needs a person, most urgent first. */
export type InboxItem = { key: string; kind: 'yes' | 'stopped' | 'request'; title: string; agent: string; why?: string; wait?: string }
export function inboxItems(s: State): InboxItem[] {
  const yes = s.approvals.filter((p) => p.status === 'waiting').map((p): InboxItem => {
    const odd = p.items?.filter((x) => x.notice && x.status === 'waiting').length
    return { key: 'a:' + p.id, kind: 'yes', title: p.question, agent: p.agent_name, wait: since(p.asked_at), why: p.check.result === 'block' ? `This can't be ${verbs(p.recipients).sent} as it is` : odd ? `${odd} need${odd === 1 ? 's' : ''} a closer look` : p.notices[0] }
  })
  const stopped = s.agents.filter((a) => a.status === 'stopped').map((a): InboxItem => ({ key: 'f:' + a.id, kind: 'stopped', title: 'It stopped. Nothing was sent.', agent: a.plan.name, why: a.stopped?.message }))
  const asked = !isAdmin(s) ? [] : s.requests.filter((q) => q.status === 'waiting').map((q): InboxItem => q.kind === 'app'
    ? { key: 'q:' + q.id, kind: 'request', title: `${q.by.name} asks for ${q.title}`, agent: 'Connections', why: `For ${q.reason}`, wait: since(q.asked_at) }
    : { key: 'q:' + q.id, kind: 'request', title: `${q.by.name} asks to use held-back data`, agent: s.agents.find((a) => a.id === q.agent_id)?.plan.name ?? 'Held-back data', why: q.title, wait: since(q.asked_at) })
  return [...yes, ...stopped, ...asked]
}
/** True when a yes is needed before anything leaves. */
export const asksFirst = (a: Pick<Agent, 'check' | 'plan'>) => a.plan.sends && a.check.result === 'ask'

/** What became of a question, in one sentence. */
export function outcome(p: Approval): string {
  const by = `${p.decided_by?.name ?? 'Someone'}${p.decided_at ? `, ${moment(p.decided_at)}` : ''}`, sent = p.items?.filter((i) => i.status === 'sent').length, v = verbs(p.recipients)
  if (p.send_at) return `${v.soon} in a moment. You can still undo it.`
  if (p.status === 'sending') return `${v.soon} now. This page says when it's ${v.sent}.`
  if (p.status === 'expired') return `Nobody answered in time. Nothing was ${v.sent}.`
  if (p.status === 'not_sent') return notSentWords(p)
  if (p.items) return `${sent} sent, ${p.items.length - sent!} not sent. ${by}.`
  return p.status === 'rejected' ? `${v.not}. ${by}.${p.reason ? ` Reason: ${p.reason}` : ''}` : `${p.edited ? 'Edited and sent' : v.did} by ${by}.`
}

/* ---------- the gate ---------- */
/** Where the agent is on its way out. `none` means the result never leaves Lumenar, so there is no gate to draw. */
export type GateKind = 'none' | 'asks' | 'waiting' | 'opening' | 'sent' | 'unsent' | 'allowed' | 'blocked' | 'paused' | 'stopped' | 'test'
export type Gate = { kind: GateKind; note: string }
export const TEST_GATE: Gate = { kind: 'test', note: 'Shut during a test' }
const OPENING: Gate = { kind: 'opening', note: 'Sending soon. You can undo' }, BLOCKED: Gate = { kind: 'blocked', note: 'Blocked by a company rule' }, NONE: Gate = { kind: 'none', note: 'Shown to you, in Lumenar' }

/** A plan that isn't running yet, from the server's own answer. */
export const gateOfPlan = (p: Pick<Plan, 'sends'>, check: Schemas['Check']): Gate =>
  !p.sends ? NONE : check.result === 'block' ? BLOCKED : check.result === 'ask' ? { kind: 'asks', note: 'Stops here for a yes' } : { kind: 'allowed', note: 'Already allowed by your company' }
export function gateOf(s: State, a: Agent): Gate {
  const st = statusOf(s, a)
  if (!a.plan.sends) return NONE
  if (st === 'stopped') return { kind: 'stopped', note: 'Stopped. Nothing goes out' }
  if (st === 'paused') return { kind: 'paused', note: 'Paused. Nothing goes out' }
  if (s.approvals.some((p) => p.agent_id === a.id && p.send_at)) return OPENING
  if (a.check.result === 'block') return BLOCKED
  if (a.waiting_approval_id) return { kind: 'waiting', note: 'Waiting for a yes' }
  return a.check.result === 'allow' && a.standing_yes ? { kind: 'allowed', note: `Already allowed until ${date(a.standing_yes.until)}` } : gateOfPlan(a.plan, a.check)
}
export function gateOfApproval(s: Pick<State, 'workspace'>, p: Approval): Gate {
  const v = verbs(p.recipients)
  if (p.send_at) return { ...OPENING, note: `${v.soon} soon. You can undo` }
  // The time to undo is over and the server is at work. It isn't sent until the server says so.
  if (p.status === 'sending') return { ...OPENING, note: `${v.soon} now` }
  if (p.status === 'rejected') return { kind: 'unsent', note: v.not }
  if (p.status === 'not_sent') return { kind: 'unsent', note: `${v.not}. ${v.did === 'Sent' ? 'Sending failed' : "It didn't work"}` }
  if (p.status === 'expired') return { kind: 'unsent', note: `Nobody answered. Nothing was ${v.sent}` }
  if (p.status === 'sent') return { kind: 'sent', note: p.decided_by ? `Yes from ${p.decided_by.name}` : `${v.did} after a yes` }
  if (s.workspace.paused) return { kind: 'paused', note: 'All agents are paused' }
  return p.check.result === 'block' ? BLOCKED : { kind: 'waiting', note: 'Waiting for a yes' }
}
/** One past run, read from its own record. */
export function gateOfRun(r: Schemas['Run']): Gate {
  const { state, by, at } = r.approval
  if (r.status === 'failed') return { kind: 'stopped', note: 'Stopped before the gate' }
  if (r.status === 'canceled') return { kind: 'unsent', note: 'Stopped by hand' }
  if (r.trigger === 'test') return { kind: 'test', note: 'Shut, because this was a test' }
  if (r.delivery.state === 'shown') return NONE
  if (state === 'blocked') return BLOCKED
  if (state === 'waiting') return { kind: 'waiting', note: 'Waiting for a yes' }
  if (r.delivery.state === 'sent') return { kind: 'sent', note: by ? `${state === 'standing' ? 'Allowed ahead by' : 'Yes from'} ${by.name}${at ? `, ${moment(at)}` : ''}${state === 'edited' ? ', with edits' : ''}` : 'Already allowed' }
  return { kind: 'unsent', note: state === 'rejected' ? `No from ${by?.name ?? 'someone'}` : state === 'expired' ? 'Nobody answered' : r.delivery.state === 'not_sent' ? 'Not sent. Sending failed' : 'Nothing to send' }
}
/** The apps a plan is waiting for, by name. */
export const waitsFor = (s: Pick<State, 'sources' | 'apps'>, p: Plan, ids: string[]) => ids.map((id) => appOf(s, id)?.name ?? needs(s, p).find((n) => n.app === id)?.app ?? id)
