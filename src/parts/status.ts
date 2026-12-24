import { appOf, readLink } from '../model/access'
import { runDates, sendCheck, toText, when } from '../model/logic'
import { agentOf, checkFor, isAdmin } from '../model/store'
import type { Agent, Approval, Core, Run, State } from '../model/types'

export type Status = 'live' | 'working' | 'waiting' | 'paused' | 'stopped'
export const statusWord: Record<Status, string> = { live: 'On', working: 'Working', waiting: 'Waiting for a yes', paused: 'Paused', stopped: 'Stopped' }
export function statusOf(s: State, a: Agent): Status {
  if (a.status === 'failed') return 'stopped'
  if (s.pausedAll || a.status === 'paused') return 'paused'
  return s.approvals.some((p) => p.ag === a.id && p.st === 'waiting') ? 'waiting' : 'live'
}
export const nextRun = (s: State, a: Agent) =>
  s.pausedAll ? 'Paused by an admin' : a.status === 'paused' ? 'No runs until you resume it' : `Next run ${runDates(a, 1, 1)[0]} at ${a.time}`

/** Everything that needs a person, most urgent first. */
export type InboxItem = { key: string; kind: 'yes' | 'stopped' | 'request'; title: string; agent: string; why?: string; wait?: string }
export function inboxItems(s: State): InboxItem[] {
  const yes = s.approvals.filter((p) => p.st === 'waiting').map((p): InboxItem => {
    const c = checkFor(s, p), odd = p.items?.filter((x) => x.odd && !x.st).length
    return {
      key: 'a:' + p.id, kind: 'yes', title: p.q, agent: agentOf(s, p.ag)?.name ?? 'Deleted agent', wait: p.wait,
      why: c.kind === 'block' ? (/Reconnect/.test(c.why) ? 'An account is signed out' : 'Blocked by a company rule') : odd ? `${odd} need${odd === 1 ? 's' : ''} a closer look` : p.odd?.[0],
    }
  })
  const stopped = s.agents.filter((a) => a.status === 'failed').map((a): InboxItem => ({ key: 'f:' + a.id, kind: 'stopped', title: 'It stopped. Nothing was sent.', agent: a.name, why: a.fail?.msg }))
  if (!isAdmin(s)) return [...yes, ...stopped]
  return [
    ...yes, ...stopped,
    ...s.exc.filter((x) => x.st === 'waiting').map((x): InboxItem => ({ key: 'e:' + x.id, kind: 'request', title: `${x.who} asks to use held-back data`, agent: x.ag, why: x.rule })),
    ...s.asks.filter((q) => q.st === 'waiting').map((q): InboxItem => { const link = q.url ? readLink(q.url) : null, n = link && typeof link !== 'string' ? link.n : appOf(s, q.app ?? '')?.n; return { key: 'c:' + q.id, kind: 'request', title: `${q.who} asks for ${n}`, agent: 'Connections', why: `For ${q.why}` } }),
  ]
}
export const sendRule = (s: State, a?: Agent) =>
  s.policies.send === 'Block' ? 'Blocked by your company' : a?.always && s.policies.always && a.always.to === toText(a) ? `Sends without asking until ${a.always.until}` : s.policies.send === 'Ask' ? 'Asks first' : 'Allowed to send'

/* ---------- the gate ---------- */
/** Where the agent is on its way out. `none` means the result never leaves Lumenar, so there is no gate to draw. */
export type GateKind = 'none' | 'asks' | 'waiting' | 'opening' | 'sent' | 'unsent' | 'allowed' | 'blocked' | 'paused' | 'stopped' | 'test'
export type Gate = { kind: GateKind; note: string }
export const TEST_GATE: Gate = { kind: 'test', note: 'Shut during a test' }

/** An agent or a draft, as it stands now. Asks the same rules that decide every real send. */
export function gateOf(s: State, a: Core & Partial<Agent>): Gate {
  if (!a.sends) return { kind: 'none', note: 'Shown to you, in Lumenar' }
  const agent = a.runs ? (a as Agent) : undefined, st = agent && statusOf(s, agent)
  if (st === 'stopped') return { kind: 'stopped', note: 'Stopped. Nothing goes out' }
  if (st === 'paused') return { kind: 'paused', note: 'Paused. Nothing goes out' }
  if (agent && s.hold && s.approvals.some((p) => p.id === s.hold!.id && p.ag === agent.id)) return { kind: 'opening', note: 'Sending soon. You can undo' }
  const c = sendCheck(s, a, a.always)
  if (c.kind === 'block' || (agent && checkFor(s, { ...a, ag: agent.id }).kind === 'block')) return { kind: 'blocked', note: 'Blocked by a company rule' }
  if (st === 'waiting') return { kind: 'waiting', note: 'Waiting for a yes' }
  if (c.kind === 'ask') return { kind: 'asks', note: 'Stops here for a yes' }
  return { kind: 'allowed', note: s.policies.always && a.always?.to === toText(a) ? `Already allowed until ${a.always.until}` : 'Already allowed by your company' }
}
export function gateOfApproval(s: State, p: Approval): Gate {
  if (p.st === 'holding' || s.hold?.id === p.id) return { kind: 'opening', note: 'Sending soon. You can undo' }
  if (p.st === 'rejected' || p.st === 'expired' || /^0 sent/.test(p.note ?? '')) return { kind: 'unsent', note: p.st === 'expired' ? 'Nobody answered. Nothing was sent' : 'Not sent' }
  if (p.st !== 'waiting') return { kind: 'sent', note: p.by ? `Yes from ${p.by}` : 'Sent after a yes' }
  if (s.pausedAll) return { kind: 'paused', note: 'All agents are paused' }
  return checkFor(s, p).kind === 'block' ? { kind: 'blocked', note: /Reconnect/.test((checkFor(s, p) as { why: string }).why) ? 'An account is signed out' : 'Blocked by a company rule' } : { kind: 'waiting', note: 'Waiting for a yes' }
}
/** One past run, read from its own record. */
export function gateOfRun(r: Run): Gate {
  const sent = r.sent ?? '', appr = r.appr ?? ''
  if (!r.ok) return { kind: 'stopped', note: 'Stopped before the gate' }
  if (/test/i.test(sent)) return { kind: 'test', note: 'Shut, because this was a test' }
  if (/^Shown/.test(sent)) return { kind: 'none', note: 'Shown to you, in Lumenar' }
  if (/blocked/i.test(r.sum + appr)) return { kind: 'blocked', note: 'Blocked by a company rule' }
  if (appr === 'Waiting') return { kind: 'waiting', note: 'Waiting for a yes' }
  if (/^Sent to (?!0 )/.test(sent)) return { kind: 'sent', note: appr }
  return { kind: 'unsent', note: /^Rejected|^Decided/.test(appr) ? appr : 'Nothing to send' }
}
export { when }
