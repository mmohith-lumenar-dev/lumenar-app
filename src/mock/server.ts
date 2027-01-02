/* A stand-in for the backend. It takes a Request and gives a Response, so the app, the tests and the one-file demo all
   talk to it the way they will talk to the real one. Its rules are the reference for the real one too. */
import type { operations } from '../api/schema'
import { PREFIX, type Schemas } from '../api/client'
import { readHints } from '../model/hints'
import { badVars, heldColumns, ifNow, ifText, openQuestions, planChanges } from '../model/plan'
import {
  type Check, type Plan, type Recipients, type World, accessState, appOf, canEdit, checkPeople, clampTools, connOf, headcount, isMessage, mayConnect, mayManage, missing, needs,
  offered, settleUses, sourceOf, teamOf, toText,
} from '../model/rules'
import { PAST } from '../model/samples'
import { nextRunAt, readDays, readTime, runDays } from '../model/schedule'
import { assistant } from './assistant'
import { chats } from './chat'
import { type Db, ENGINES, SOURCES, type StoredAgent, type StoredApproval, type StoredDraft, TEAMS, call, seed } from './seed'

export const HOLD = 20_000
const MONTH = 30 * 864e5, KEY = 'lumenar-mock-3'
let clock = () => Date.now()
let db: Db = load()

/* ---------- storage and small helpers ---------- */
function load(): Db {
  try { const t = localStorage.getItem(KEY); if (t) return JSON.parse(t) } catch { /* no storage, or damaged: start fresh */ }
  return seed()
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(db)) } catch { /* works without it */ } }
const iso = (t = clock()) => new Date(t).toISOString()
const uid = (p: string) => `${p}-${clock().toString(36)}${db.nextId++}`
const me = () => ({ id: db.me.id, name: db.me.name })
const lower = (s: string) => s[0].toLowerCase() + s.slice(1)
const log = (type: Schemas['AuditType'], text: string, who = db.me.name) => void db.audit.unshift({ id: uid('l'), at: iso(), who, type, text })

class Refusal extends Error { constructor(readonly status: number, readonly code: string, message: string, readonly fields: Record<string, string> = {}) { super(message) } }
const refuse = (status: number, code: string, message: string, fields?: Record<string, string>): never => { throw new Refusal(status, code, message, fields) }
const found = <T>(x: T | undefined | null): T => x ?? refuse(404, 'not_found', "This isn't here any more, or you can't see it.")
const adminOnly = () => { if (db.me.role !== 'admin') refuse(403, 'forbidden', 'Only an admin can do this.') }

/* ---------- what each person sees ---------- */
const appView = (a: Db['apps'][number]): Schemas['App'] => {
  const { approved, tools, ...rest } = a, P = db.workspace.policies
  return { ...rest, approved_tools: a.kind === 'app' ? null : approved, tools: tools.map((t) => ({ name: t.name, does: t.does, rule: t.does === 'look' ? 'free' : t.policy && P[t.policy] === 'block' ? 'block' : 'ask' })) }
}
/** Protected columns are taken out here, so nothing past this line can leak them. */
function sources(): Schemas['Source'][] {
  return SOURCES.map((s) => {
    const free = s.columns.filter((c) => !c.held), hide = (n: string) => db.workspace.protected_columns.some((p) => p.column.toLowerCase() === n.toLowerCase() && (!p.source_id || p.source_id === s.id))
    const keep = free.map((c, i) => (hide(c.name) ? -1 : i)).filter((i) => i >= 0)
    return { ...s, columns: s.columns.map((c) => ({ ...c, held: c.held || hide(c.name) })), rule: s.rule ?? (keep.length < free.length ? 'Protected columns' : null), sample: s.sample.map((r) => keep.map((i) => r[i])) }
  })
}
const teams = () => TEAMS.map((t) => (t.kind === 'me' ? { ...t, members: [{ name: db.me.name, email: db.me.email }] } : t))
const world = (): World => ({ me: db.me, workspace: db.workspace, sources: sources(), teams: teams(), apps: db.apps.map(appView), connections: db.connections.filter((c) => !c.owner || c.owner.id === db.me.id || db.me.role === 'admin') })
const agentById = (id: string) => found(db.agents.find((a) => a.id === id && (a.owner.id === db.me.id || db.me.role === 'admin' || a.shares.some((s) => s.person.id === db.me.id))))
const roleOn = (a: StoredAgent) => (a.owner.id === db.me.id ? 'owner' : (a.shares.find((s) => s.person.id === db.me.id)?.role ?? 'viewer'))
const mayEdit = (a: StoredAgent) => { if (!['owner', 'editor'].includes(roleOn(a)) && db.me.role !== 'admin') refuse(403, 'forbidden', `Only people who can edit ${a.plan.name} can do this.`); return a }
const spent = (id: string) => db.ledger.filter((l) => l.session_id === 'agent:' + id).reduce((n, l) => [n[0] + (l.cost_usd ?? 0), n[1] + (l.reference_cost_usd ?? 0)], [0, 0])

/* ---------- the gate ---------- */
const PATTERNS: [rule: string, re: RegExp][] = [
  ['financial', /\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){3,7}(?: ?[A-Z0-9]{1,3})?\b/g], ['financial', /\b(?:\d[ -]?){13,19}\b/g],
  ['personal', /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g], ['personal', /\+?\d[\d\s()-]{8,}\d/g],
]
/** Splits text into what may pass and what a rule holds back. Held-back parts carry the rule's name, never the value. */
export function mask(text: string): Schemas['MaskedPart'][] {
  let parts: Schemas['MaskedPart'][] = [{ text, rule: null }]
  for (const [id, re] of PATTERNS) {
    const rule = db.workspace.rules.find((r) => r.id === id)
    if (!rule?.on) continue
    parts = parts.flatMap((p) => {
      if (p.rule) return [p]
      const out: typeof parts = []
      let at = 0
      for (const m of p.text.matchAll(re)) {
        if (id === 'personal' && m[0].toLowerCase().endsWith('@' + db.me.company.domain)) continue
        out.push({ text: p.text.slice(at, m.index), rule: null }, { text: '', rule: rule.name })
        at = m.index + m[0].length
      }
      return [...out, { text: p.text.slice(at), rule: null }]
    })
  }
  return parts.filter((p) => p.text || p.rule)
}
/** The only way out. Every send asks this, with the exact words and the real addresses, when it is decided and again when it goes. */
function mayLeave(a: StoredAgent, to: Recipients, texts: string[], addresses: string[] = []): Check {
  const no = (reason: string): Check => ({ result: 'block', reason, addresses: [] }), w = world(), p = db.workspace.paused
  if (p) return no(`All agents are paused by ${p.by.name}.`)
  if (a.status === 'paused') return no(`${a.plan.name} is paused.`)
  const down = missing(w, a.plan)[0]
  if (down) return no(`${a.plan.name} can't open ${appOf(w, down)?.name} any more. Reconnect it first.`)
  if (a.status === 'stopped') return no(`${a.plan.name} has stopped. Fix it first.`)
  const held = texts.flatMap(mask).find((x) => x.rule)
  if (held) return no(`The message contains something the "${held.rule}" rule holds back. Take it out first.`)
  return checkPeople(w, to, addresses, !!a.standing && a.standing.to === toText(w, to) && Date.parse(a.standing.until) > clock())
}
const stillWaiting = (p: StoredApproval, ids?: string[] | null) => (p.items ?? []).filter((i) => i.status === 'waiting' && (!ids || ids.includes(i.id)))
/** What is really about to go: the words after editing, and where to. */
function going(p: StoredApproval, ids: string[] | null, body?: string) {
  if (!p.items) return { texts: [body ?? p.body], addresses: [] }
  const its = p.items.filter((i) => (ids ? ids.includes(i.id) : i.status === 'waiting' || i.status === 'sending'))
  return { texts: its.map((i) => body ?? i.body), addresses: its.map((i) => i.address ?? '') }
}
/** A person's own assistant asks too, without an agent behind it. */
const askedBy = (p: StoredApproval) => (p.agent_id ? (db.agents.find((x) => x.id === p.agent_id)?.plan.name ?? 'Deleted agent') : 'Your assistant')
const ASK: Check = { result: 'ask', reason: null, addresses: [] }
const approvalView = (p: StoredApproval): Schemas['Approval'] => {
  const { pending: _, ...rest } = p, a = db.agents.find((x) => x.id === p.agent_id), g = going(p, null)
  return { ...rest, agent_name: askedBy(p), check: !p.agent_id ? ASK : a ? mayLeave(a, p.recipients, g.texts, g.addresses) : { result: 'block', reason: 'This agent was deleted.', addresses: [] } }
}
const approvalById = (id: string) => { const p = found(db.approvals.find((x) => x.id === id)); if (p.agent_id) agentById(p.agent_id); return p }
/** Puts a yes back exactly as it was. Nothing has left yet. */
function takeBack(p: StoredApproval) {
  if (!p.pending) return
  p.recipients = { ...p.recipients, extra: [...p.recipients.extra, ...p.pending.dropped] }
  p.items?.forEach((i) => { if (i.status === 'sending') i.status = 'waiting' })
  Object.assign(p, { status: 'waiting', send_at: null, decided_by: null, decided_at: null, revision: p.revision + 1 })
  delete p.pending
}
const runOf = (p: StoredApproval) => db.runs.find((r) => r.id === p.run_id)
function closeGroup(p: StoredApproval) {
  if (!p.items || p.items.some((i) => i.status === 'waiting' || i.status === 'sending')) return
  const sent = p.items.filter((i) => i.status === 'sent').length, r = runOf(p)
  Object.assign(p, { status: sent ? 'sent' : 'rejected', decided_by: me(), decided_at: iso() })
  if (r) { r.approval = { state: sent ? 'approved' : 'rejected', by: me(), at: iso() }; r.delivery = { state: sent ? 'sent' : 'not_sent', people: sent } }
}
/** The undo time is over: ask everything once more, and only then send. */
function flush(p: StoredApproval) {
  const h = p.pending!, a = db.agents.find((x) => x.id === p.agent_id), g = going(p, h.ids, h.body)
  const c: Check = !p.agent_id ? ASK : a ? mayLeave(a, p.recipients, g.texts, g.addresses) : { result: 'block', reason: 'deleted', addresses: [] }
  const what = p.items ? `${g.texts.length} message${g.texts.length > 1 ? 's' : ''}` : toText(world(), p.recipients) || p.question
  if (c.result === 'block') { takeBack(p); return log('approval', `Blocked just before sending: ${a?.plan.name ?? 'a deleted agent'} to ${what}. ${c.reason}`) }
  p.send_at = null; p.revision++
  delete p.pending
  if (trouble === 'send_fails') {
    const reason = isMessage(p.recipients) ? "The email service didn't accept the message, so nobody got it." : "The calendar didn't accept the answer, so nothing changed.", r = runOf(p)
    p.items?.forEach((i) => { if (i.status === 'sending') i.status = 'not_sent' })
    if (!p.items?.some((i) => i.status === 'waiting')) Object.assign(p, { status: 'not_sent', reason })
    if (r) { r.approval = { state: 'approved', by: p.decided_by, at: p.decided_at }; r.delivery = { state: 'not_sent', people: null } }
    return log('approval', `Said yes, but it didn't work: ${askedBy(p)}, ${what}. ${reason}`)
  }
  if (h.body !== undefined) { if (p.items) p.items.forEach((i) => { if (h.ids!.includes(i.id)) i.body = h.body! }); else p.body = h.body; if (a && ++a.edits >= 3 && a.style === 'none') a.style = 'offered' }
  if (h.standing) { a!.standing = { to: toText(world(), p.recipients), until: iso(clock() + MONTH) }; log('agent_change', `${a!.plan.name} may send to ${a!.standing.to} without asking for 30 days`) }
  if (p.items) { p.items.forEach((i) => { if (i.status === 'sending') i.status = 'sent' }); closeGroup(p) } else {
    p.status = 'sent'
    const r = runOf(p)
    if (r) { r.approval = { state: h.body === undefined ? 'approved' : 'edited', by: p.decided_by, at: p.decided_at }; r.delivery = { state: 'sent', people: headcount(world(), p.recipients) }; r.output = p.body }
  }
  log('approval', `${h.body === undefined ? 'Approved' : 'Approved with edits'}: ${askedBy(p)}${isMessage(p.recipients) ? ' to' : ','} ${what}`, p.decided_by?.name)
}
/** Nothing may go for this agent any more, not even what was about to. */
const recall = (agent?: string) => db.approvals.forEach((p) => { if (p.pending && (!agent || p.agent_id === agent)) { takeBack(p); log('approval', `Took back before it happened: ${askedBy(p)}`) } })

/* ---------- accounts ---------- */
function stop(a: StoredAgent, app: string, connection_id: string | null) {
  const name = db.apps.find((x) => x.id === app)?.name ?? app
  recall(a.id)
  if (a.status === 'paused') a.was = 'stopped'; else a.status = 'stopped'
  a.stopped = { code: 'account_signed_out', message: `Lumenar can't open ${name} any more. Reconnect it.`, detail: `account_off · app=${app}`, attempts: [iso()], connection_id, suggested_source_id: null }
  log('run', `Stopped: can't open ${name}. Nothing was sent.`, a.plan.name)
}
const stopUsers = (c: Schemas['Connection']) => db.agents.filter((a) => a.status !== 'stopped' && a.plan.uses.some((u) => u.connection_id === c.id)).forEach((a) => stop(a, c.app_id, c.id))
function finishConnection(state: string, how: 'ok' | 'cancelled' | 'failed'): string {
  const s = found(db.signIns[state]), app = found(db.apps.find((a) => a.id === s.app_id)), to = (x: string) => `${s.return_to}${s.return_to.includes('?') ? '&' : '?'}connected=${x}&app=${app.id}`
  delete db.signIns[state]
  if (how !== 'ok') return to(how)
  const max = offered(appView(app)).filter((t) => !appView(app).tools.some((x) => x.name === t && x.rule === 'block')), tools = s.tools.filter((t) => max.includes(t))
  let c = db.connections.find((x) => x.id === s.connection_id)
  if (c) { c.status = 'on'; c.tools = [...new Set([...c.tools, ...tools])] } else { c = { id: uid('c'), app_id: app.id, owner: s.owner === 'company' ? null : me(), tools, status: 'on' }; db.connections.push(c) }
  for (const a of db.agents) if (a.stopped?.connection_id === c.id && accessState(world(), a.plan.uses.find((u) => u.connection_id === c!.id)) === 'ok') { a.stopped = null; if (a.status === 'stopped') a.status = 'on'; else a.was = 'on' }
  const d = db.drafts.find((x) => x.id === s.draft_id)
  if (d) attach(d, c)
  db.drafts.forEach((x) => { x.plan.uses = settleUses(world(), x.plan) })
  if (!c.owner) db.requests.forEach((q) => { if (q.app_id === app.id && q.status === 'waiting') q.status = 'allowed' })
  log(c.owner ? 'agent_change' : 'admin_change', `Connected ${c.owner ? 'their own' : "the company's"} ${app.name}: ${tools.join(', ').toLowerCase()}`)
  return to('ok')
}
function attach(d: StoredDraft, c: Schemas['Connection']) {
  const w = world(), need = needs(w, d.plan).find((n) => n.app === c.app_id), had = d.plan.uses.find((u) => u.app_id === c.app_id), app = appOf(w, c.app_id)!
  const looks = app.tools.filter((t) => t.does === 'look' && c.tools.includes(t.name)).map((t) => t.name)
  d.plan.uses = [...d.plan.uses.filter((u) => u.app_id !== c.app_id), clampTools(w, { connection_id: c.id, app_id: c.app_id, tools: had?.tools ?? need?.tools ?? looks, extra: !need }, need)]
}

/* ---------- runs ---------- */
function writeOut(text: string, write: string) {
  const parts = text.split(/(?<=[.!])\s+/)
  return /bullet/i.test(write) ? parts.map((x) => '• ' + x).join('\n') : /one line/i.test(write) ? parts[0] : text
}
/** A renamed sheet is still the same data: same letters and digits, other punctuation. */
const OLD: Record<string, string> = { 's-tickets-old': 's-tickets' }
const textFor = (p: Plan, i = 0) => writeOut(PAST[OLD[p.source_id ?? ''] ?? p.source_id ?? '']?.past[i] ?? 'Here is the summary.', p.write)
function newRun(p: Plan, trigger: Schemas['Run']['trigger'], agent_id: string | null, i = 0, wait = 0): Schemas['Run'] {
  const s = sourceOf(world(), p.source_id)!, now = clock(), run: Schemas['Run'] = {
    id: uid('r'), agent_id, trigger, status: 'queued', created_at: iso(), finished_at: null, period: null, read: { source_id: s.id, source_name: s.name, rows: s.rows }, held_back: { rows: s.held_rows, columns: heldColumns(s), rule: s.rule },
    output: null, approval: { state: 'not_needed', by: null, at: null }, delivery: { state: trigger === 'test' ? 'test' : 'pending', people: null }, error: null, attempts: [iso()], served: null,
  }
  db.runs.unshift(run)
  db.jobs.push({ run: run.id, starts: now + wait, ends: now + wait + 700, text: textFor(p, i) })
  return run
}
function finishRun(run: Schemas['Run'], text: string) {
  const a = db.agents.find((x) => x.id === run.agent_id), n = db.ledger.length, engine = a?.plan.engine ?? (a?.plan.routing === 'quality' ? 'strong' : 'cheap')
  run.status = 'done'; run.finished_at = iso(); run.output = text
  run.served ??= call(engine, a?.plan.routing === 'balanced' ? 'session_sticky:' + engine : 'policy:' + (a?.plan.routing ?? 'cost'), true, n, 60)
  const { route: _, failover: __, ...use } = run.served
  db.ledger.unshift({ ...use, ts: clock() / 1000, session_id: a ? 'agent:' + a.id : 'test:' + run.id, task: 'summarize', policy: a?.plan.routing ?? 'balanced', status: 'ok' })
  if (run.trigger === 'test' || !a) return
  const p = a.plan, s = sourceOf(world(), p.source_id)!, w = world()
  if (p.only_if && !ifNow(p.only_if, s).ok) { run.output = null; run.delivery = { state: 'skipped', people: null }; return log('run', `Skipped its run: "${ifText(p.only_if)}" wasn't true`, p.name) }
  log('run', 'Ran by hand', p.name)
  if (s.held_rows) log('held_back', `${s.held_rows} row${s.held_rows > 1 ? 's' : ''} held back (${s.rule})`, p.name)
  if (!p.sends) { run.delivery = { state: 'shown', people: 1 }; return }
  const c = mayLeave(a, p.recipients, [text]), to = toText(w, p.recipients), count = headcount(w, p.recipients), blocked = c.result === 'block'
  if (c.result === 'allow') { run.approval = { state: a.standing ? 'standing' : 'not_needed', by: null, at: null }; run.delivery = { state: 'sent', people: count }; return }
  run.approval.state = blocked ? 'blocked' : 'waiting'
  run.delivery = { state: blocked ? 'not_sent' : 'pending', people: null }
  log('approval', blocked ? `Blocked: tried to email ${to}. ${c.reason}` : `Asked before emailing ${to}`, p.name)
  // When only some of the people are the problem, the rest can still get it, so a person is asked.
  const some = c.addresses.length > 0 && !!count && count > c.addresses.length
  if ((blocked && !some) || (blocked && db.approvals.some((x) => x.agent_id === a.id && x.status === 'waiting' && toText(w, x.recipients) === to))) return
  const first = !db.runs.some((r) => r.agent_id === a.id && r.id !== run.id && r.delivery.state === 'sent')
  db.approvals.unshift({
    id: uid('a'), revision: 1, agent_id: a.id, run_id: run.id, question: `Email this to ${count === null ? 'each customer' : count === 1 ? 'you' : `${count} people`}?`, recipients: structuredClone(p.recipients), people: count ?? 0, subject: null, body: text, facts: PAST[s.id]?.facts ?? null,
    notices: blocked ? [] : [...(first ? [`This is the first time ${p.name} sends to ${to}.`] : []), ...(teamOf(w, p.recipients.team_id)?.kind === 'customers' ? ['These people are outside your company.'] : [])],
    status: 'waiting', asked_at: iso(), expires_at: iso(clock() + db.workspace.policies.cancel_after_hours * 36e5), send_at: null, decided_by: null, decided_at: null, edited: false, reason: null, items: null,
  })
}
/** Whatever should have happened by now, happens. Runs before every answer, so no browser has to stay open for it. */
function advance() {
  const now = clock()
  for (const p of db.approvals) {
    if (p.pending && Date.parse(p.send_at!) <= now) flush(p)
    if (p.status === 'waiting' && !p.pending && Date.parse(p.expires_at) <= now) { Object.assign(p, { status: 'expired', decided_at: iso() }); const r = runOf(p); if (r) { r.approval = { state: 'expired', by: null, at: iso() }; r.delivery = { state: 'not_sent', people: null } } }
  }
  for (const j of [...db.jobs]) {
    const r = db.runs.find((x) => x.id === j.run)
    if (r && j.starts <= now && r.status === 'queued') r.status = 'running'
    if (j.ends > now && r && r.status !== 'canceled') continue
    db.jobs = db.jobs.filter((x) => x !== j)
    if (r && r.status !== 'canceled') finishRun(r, j.text)
  }
  for (const a of db.agents) if (a.standing && Date.parse(a.standing.until) <= now) a.standing = null
  own.advance()
  talk.advance()
}

/* ---------- agents and drafts as the app sees them ---------- */
function agentView(a: StoredAgent): Schemas['Agent'] {
  const { was: _, standing, edits: __, ...rest } = a, [spent_usd, reference_spent_usd] = spent(a.id), w = world(), ok = standing && w.workspace.policies.standing_yes && standing.to === toText(w, a.plan.recipients)
  return { ...rest, my_role: roleOn(a), spent_usd, reference_spent_usd, standing_yes: ok ? { until: standing.until } : null, next_run_at: a.status === 'on' && !db.workspace.paused ? nextRunAt(a.plan.schedule, new Date(clock())) : null, check: mayLeave(a, a.plan.recipients, []), waiting_approval_id: db.approvals.find((p) => p.agent_id === a.id && p.status === 'waiting')?.id ?? null }
}
const print = (p: Plan) => JSON.stringify([p.schedule, p.source_id, p.write, p.sends, p.recipients, p.only_if, p.instructions, p.routing, p.engine, p.cases, p.uses])
function blockers(d: StoredDraft): string[] {
  const w = world(), n = openQuestions(d.plan).length, wait = missing(w, d.plan).map((x) => appOf(w, x)?.name), bad = badVars(d.plan.instructions), c = d.plan.sends && !n ? checkPeople(w, d.plan.recipients) : null
  return [
    ...(d.plan.source_id && !sourceOf(w, d.plan.source_id) ? ["The data it read isn't there any more. Choose it again."] : []), ...(n ? [`${n} question${n > 1 ? 's' : ''} left`] : []),
    ...(wait.length ? [`${wait.join(' and ')} ${wait.length > 1 ? "aren't" : "isn't"} connected yet`] : []), ...(bad.length ? [`Fix the instructions in Advanced first: {${bad[0]}} isn't something this agent knows`] : []), ...(c?.result === 'block' ? [c.reason!] : []),
  ]
}
function draftView(d: StoredDraft): Schemas['Draft'] {
  const w = world(), a = db.agents.find((x) => x.id === d.agent_id), s = sourceOf(w, d.plan.source_id), runs = d.test?.runs.map((id) => db.runs.find((r) => r.id === id)!).filter(Boolean) ?? []
  return {
    id: d.id, request: d.request, agent_id: d.agent_id, reason: d.reason, plan: d.plan, guessed: d.guessed, questions: openQuestions(d.plan), blockers: blockers(d), check: checkPeople(w, d.plan.recipients), changes: a && d.reason === 'change' ? planChanges(w, a.plan, d.plan) : [], preview: s ? textFor(d.plan) : null,
    test: d.test && s ? { status: runs.some((r) => r.status === 'failed') ? 'failed' : runs.every((r) => r.status === 'done') ? 'passed' : 'running', runs, empty_case: PAST[s.id].empty } : null,
  }
}
const draftById = (id: string) => found(db.drafts.find((d) => d.id === id && d.owner === db.me.id))
/** Any change to what the agent does makes earlier test results worthless. */
function changed(d: StoredDraft) { d.plan.uses = settleUses(world(), d.plan); if (d.test && d.test.plan !== print(d.plan)) d.test = null; return draftView(d) }
const freshName = (name: string) => { const taken = new Set([...db.agents, ...db.drafts].map((x) => x.plan.name)); let n = 1, out = name; while (taken.has(out)) out = `${name} ${++n}`; return out }
function page<T>(all: T[], q: URLSearchParams) {
  const from = Number(q.get('cursor') ?? 0) || 0, n = Math.min(100, Math.max(1, Number(q.get('limit') ?? 25) || 25))
  return { data: all.slice(from, from + n), next_cursor: from + n < all.length ? String(from + n) : null }
}

/* ---------- consent. Everyone in the sample company has agreed already ---------- */
const AGREED = { region: 'UK', on: ['run'] }
const REGIONS = [{ id: 'EU', name: 'European Union', law: 'GDPR' }, { id: 'UK', name: 'United Kingdom', law: 'UK GDPR' }, { id: 'OT', name: 'Another country', law: 'Your local law' }]
const PURPOSES = [
  { id: 'run', title: 'Run your assistant', description: 'Read your work email and calendar, and prepare drafts for you to approve.', data: 'Email messages, calendar events, names and addresses', required: true },
  { id: 'voice', title: 'Learn your writing style', description: 'Study replies you have already sent, so drafts sound like you.', data: 'Your sent emails', required: false },
]
const NOTICE = { lang: 'en', version: 1, sha256: 'sample', draft: true, sections: [{ title: 'Who we are', paragraphs: ['A sample notice. Your company shows its own text here.'], bullets: [] }, { title: 'Your rights', paragraphs: ['You can ask for these at any time:'], bullets: ['See your data', 'Correct it', 'Have it deleted'] }] }
const consentView = (): Schemas['Consent'] => { const c = db.consent ?? AGREED; return { needs_agreement: !c.region, region: c.region, lang: c.region && 'en', regions: REGIONS, purposes: PURPOSES.map((p) => ({ ...p, on: c.on.includes(p.id) })) } }

/* ---------- every operation in the contract ---------- */
type Op = keyof operations
type Json<R> = R extends { content: { 'application/json': infer B } } ? B : null
type Reply<K extends Op> = { [S in keyof operations[K]['responses']]: S extends 200 | 201 | 202 ? Json<operations[K]['responses'][S]> : S extends 204 ? null : never }[keyof operations[K]['responses']]
type Body<K extends Op> = operations[K] extends { requestBody: { content: { 'application/json': infer B } } } ? B : undefined
type Ctx<K extends Op> = { p: Record<string, string>; q: URLSearchParams; body: Body<K>; signal: AbortSignal }
const data = <T>(x: T[]) => ({ data: x })

const NOT_SLACK = 'Enter your Slack member ID. It starts with U.', NOT_TEAMS = 'Paste the link from a Teams workflow. It starts with https.', TOLD = ['approval', 'stopped', 'result'] as const
const reach = () => (db.channels ??= { slack: 'U04SAMPLE1', teams: false })
const untick = (p: 'slack' | 'teams') => { for (const k of TOLD) db.me.notifications[k] = db.me.notifications[k].filter((x) => x !== p) }
const channelsView = (): Schemas['NotificationChannels'] => ({ data: [{ kind: 'email', offered: true, connected: true, detail: db.me.email }, { kind: 'slack', offered: true, connected: !!reach().slack, detail: reach().slack }, { kind: 'teams', offered: true, connected: reach().teams, detail: null }], time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone })

export type Handlers = { [K in Op]: (c: Ctx<K>) => Reply<K> | Response }
const own = assistant({ db: () => db, clock: () => clock(), iso, uid, world, refuse, found, page })
const talk = chats({ db: () => db, clock: () => clock(), iso, uid, save, wake: () => advance(), refuse, found, needConsent: own.needConsent, draft: (request) => (on.createDraft({ p: {}, q: new URLSearchParams(), body: { request }, signal: new AbortController().signal }) as Schemas['Draft']).id })
const on: Handlers = {
  ...own.on,
  ...talk.on,
  startSignIn: () => { db.signedIn = true; return new Response(null, { status: 302, headers: { Location: '/' } }) },
  // The demo shows no email field: nothing can be mailed from it.
  getSignInWays: () => ({ google: true, microsoft: false, email_code: false }),
  askEmailCode: () => error(404, 'not_found', "Signing in with a code isn't turned on here."),
  checkEmailCode: () => error(404, 'not_found', "Signing in with a code isn't turned on here."),
  signOut: () => { db.signedIn = false; return null },
  reportClientError: () => null,
  getMe: () => db.me,
  getChannels: () => channelsView(),
  connectSlack({ body }) { const x = body.member_id.trim().toUpperCase(); if (!/^[UW][A-Z0-9]{5,}$/.test(x)) refuse(422, 'invalid', NOT_SLACK, { member_id: NOT_SLACK }); reach().slack = x; return channelsView() },
  connectTeams({ body }) { if (!/^https:\/\/\S+$/.test(body.webhook_url.trim())) refuse(422, 'invalid', NOT_TEAMS, { webhook_url: NOT_TEAMS }); reach().teams = true; return channelsView() },
  disconnectSlack() { reach().slack = null; untick('slack'); return null },
  disconnectTeams() { reach().teams = false; untick('teams'); return null },
  updateMe({ body: { timezone, ...body } }) {
    if (timezone) try { new Intl.DateTimeFormat('en', { timeZone: timezone }) } catch { refuse(422, 'invalid', "Lumenar doesn't know that time zone.", { timezone: "Lumenar doesn't know that time zone." }) }
    const now = body.notifications, c = reach()
    // Only what is newly ticked is checked.
    for (const [p, name, ready] of [['slack', 'Slack', !!c.slack], ['teams', 'Teams', c.teams]] as const) if (now && !ready && TOLD.some((k) => now[k].includes(p) && !db.me.notifications[k].includes(p))) refuse(422, 'invalid', `Lumenar can't reach you on ${name} yet. Connect it first.`)
    const was = db.me.name; Object.assign(db.me, body); if (body.name) for (const p of db.people) if (p.id === db.me.id && was !== body.name) p.name = body.name
    return db.me
  },

  exportMe: () => ({ person: { name: db.me.name, email: db.me.email }, agents: db.agents.filter((a) => a.owner.id === db.me.id).map((a) => a.plan.name) }),
  startDeletion: () => ({ id: 'del-1', confirm_token: 'sample', expires_at: iso(clock() + 3e5) }),
  confirmDeletion({ body }) {
    if (body.confirm_token !== 'sample') refuse(409, 'changed', 'Nothing was deleted. Start again.')
    db.signedIn = false
    return { status: 'done', delete_by: null, message: 'Everything was deleted, and you were signed out.' }
  },
  getConsent: consentView,
  getNotice: ({ q }) => { const region = found(REGIONS.find((r) => r.id === q.get('region'))); return { ...NOTICE, region: region.id } },
  giveConsent({ body }) {
    if (!body.age_confirmed) refuse(422, 'invalid', 'Confirm that you are 18 or older.')
    if (body.notice_sha256 !== NOTICE.sha256) refuse(409, 'notice_changed', 'The privacy notice changed. Read the new version first.')
    if (!body.purposes.includes('run')) refuse(422, 'invalid', '"Run your assistant" is needed to use Lumenar.')
    db.consent = { region: body.region, on: body.purposes }; return consentView()
  },
  changeConsent({ p, body }) {
    const c = db.consent ?? AGREED, x = found(PURPOSES.find((y) => y.id === p.purpose))
    if (x.required && !body.on) refuse(422, 'invalid', `Turning off "${x.title}" means closing your account.`)
    // Turning it off deletes what was learned.
    if (x.id === 'voice' && !body.on) db.assistant.notes = []
    db.consent = { ...c, on: [...c.on.filter((y) => y !== x.id), ...(body.on ? [x.id] : [])] }; return consentView()
  },

  joinWorkspace({ body }) {
    const may = db.me.may_join
    if (!may || may.domain !== body.domain) return refuse(403, 'forbidden', "You can't join this company with your address.")
    if (db.chats.length || db.drafts.length || db.consent?.region) refuse(409, 'not_empty', 'You have already made something here, and moving would leave it behind.')
    db.me.workspace = { id: 'w-1', name: db.me.company.name, kind: 'company', domain: may.domain }; db.me.may_join = null; db.me.role = 'member'
    const own = db.people.find((p) => p.id === db.me.id)
    if (own) own.role = 'member'
    return db.me
  },
  leaveWorkspace() {
    const w = db.me.workspace, others = db.people.filter((p) => p.id !== db.me.id && p.status === 'active')
    if (w.kind === 'personal') refuse(409, 'personal_workspace', 'You work on your own, so there is nothing to leave.')
    if (!w.domain) refuse(409, 'not_supported', "You can't leave here. Your company decides who is in it.")
    if (db.me.role === 'admin' && others.length && !others.some((p) => p.role === 'admin')) refuse(409, 'last_admin', 'Someone has to stay an admin. Make another person an admin before you leave.')
    db.me.may_join = db.chats.length || db.drafts.length || db.consent?.region ? null : { domain: w.domain! }
    db.me.workspace = { id: 'w-2', name: db.me.name, kind: 'personal', domain: null }; db.me.role = 'admin'; db.me.operator = false
    db.people = db.people.filter((p) => p.id === db.me.id).map((p) => ({ ...p, role: 'admin' as const })); db.workspace.paused = null
    return db.me
  },
  getWorkspace: () => db.workspace,
  updateWorkspace({ body }) {
    adminOnly()
    const { policies, setup_done, ...rest } = body, W = db.workspace
    if (rest.routing && !rest.routing.length) refuse(422, 'invalid', 'At least one model choice has to stay on.')
    Object.assign(W, rest)
    if (policies) Object.assign(W.policies, Object.fromEntries(Object.entries(policies).filter(([k]) => k in W.policies)))
    if (setup_done) W.setup.forEach((s) => { if (setup_done.includes(s.id)) s.status = 'done' })
    if (policies?.personal_accounts === false) db.connections.filter((c) => c.owner).forEach(stopUsers)
    log('admin_change', `Changed company rules: ${[...Object.keys(rest), ...Object.keys(policies ?? {})].map((k) => k.replaceAll('_', ' ')).join(', ') || 'setup checklist'}`)
    return W
  },
  pauseAll({ body }) { adminOnly(); recall(); db.workspace.paused = { by: me(), at: iso(), reason: body.reason }; log('admin_change', 'Paused all agents'); return db.workspace },
  resumeAll() { adminOnly(); db.workspace.paused = null; log('admin_change', 'Resumed all agents'); return db.workspace },
  listPeople: () => data(db.people),
  invitePerson({ body }) {
    adminOnly()
    if (db.people.some((p) => p.email === body.email.toLowerCase())) refuse(409, 'already_there', 'This person is already here.', { email: 'This person is already here.' })
    const p: Schemas['Person'] = { id: uid('p'), name: body.email, email: body.email.toLowerCase(), role: body.role, joined_through: 'invite', status: 'invited' }
    db.people.push(p); log('admin_change', `Invited ${p.email} as ${p.role}`); return p
  },
  setRole({ p, body }) {
    adminOnly()
    const x = found(db.people.find((y) => y.id === p.id))
    if (x.role === 'admin' && body.role === 'member' && db.people.filter((y) => y.role === 'admin').length === 1) refuse(409, 'last_admin', 'Someone has to stay an admin. Make another person an admin first.')
    x.role = body.role; log('admin_change', `${x.name} is now ${body.role}`); return x
  },
  removeInvite({ p }) {
    adminOnly()
    const x = found(db.people.find((y) => y.id === p.id))
    if (x.id === db.me.id) refuse(409, 'yourself', "You can't remove yourself. Leave the workspace instead.")
    if (x.status !== 'invited') {
      if (!db.me.workspace.domain) refuse(409, 'not_supported', "Only an invite can be removed here. Your company's own sign-in decides who can come in.")
      db.people = db.people.filter((y) => y !== x); log('admin_change', `Removed ${x.name}`); return null
    }
    db.people = db.people.filter((y) => y !== x); log('admin_change', `Took back the invite for ${x.email}`); return null
  },
  listTeams: () => data(teams()),
  listTemplates: () => data(db.templates),
  saveTemplate({ body }) {
    const a = agentById(body.agent_id), s = sourceOf(world(), a.plan.source_id)
    const t: Schemas['Template'] = { id: uid('tpl'), name: a.plan.name, job: null, by: me(), request: `Every ${readDays('weekday')!.join() === a.plan.schedule.days.join() ? 'weekday' : a.plan.schedule.days.map((d) => runDays({ ...a.plan.schedule, days: [d] }, 1, 1)[0].toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' })).join(' and ')} at ${a.plan.schedule.time}, read the ${s?.name ?? 'data'}, ${lower(a.plan.write)}${a.plan.sends ? ' and email it to my team' : ' and show it to me'}.` }
    db.templates.unshift(t); return t
  },

  listAgents: () => data(db.agents.filter((a) => a.owner.id === db.me.id || db.me.role === 'admin' || a.shares.some((s) => s.person.id === db.me.id)).map(agentView)),
  getAgent: ({ p }) => agentView(agentById(p.id)),
  deleteAgent({ p }) { const a = mayEdit(agentById(p.id)); recall(a.id); db.agents = db.agents.filter((x) => x !== a); db.runs = db.runs.filter((r) => r.agent_id !== a.id); db.approvals = db.approvals.filter((x) => x.agent_id !== a.id); log('agent_change', `Deleted ${a.plan.name}`); return null },
  agentAction({ p }) {
    const a = mayEdit(agentById(p.id)), name = a.plan.name
    if (p.action === 'pause' && a.status !== 'paused') { recall(a.id); a.was = a.status; a.status = 'paused'; log('agent_change', `Paused ${name}`) }
    if (p.action === 'resume' && a.status === 'paused') { a.status = a.was ?? 'on'; const down = missing(world(), a.plan)[0]; if (down && a.status !== 'stopped') stop(a, down, a.plan.uses.find((u) => u.app_id === down)?.connection_id ?? null); log('agent_change', `Resumed ${name}`) }
    if (p.action === 'ask-again') { a.standing = null; log('agent_change', `${name} asks before sending again`) }
    if (p.action === 'learn-style') { a.style = 'on'; a.edits = 0; log('agent_change', `${name} learned the team's style`) }
    if (p.action === 'forget-style') { a.style = 'none'; a.edits = 0 }
    return agentView(a)
  },
  setBudget({ p, body }) { const a = mayEdit(agentById(p.id)); a.plan.budget_usd = body.budget_usd; log('agent_change', body.budget_usd ? `${a.plan.name} stops after $${body.budget_usd}` : `${a.plan.name} has no cost limit`); return agentView(a) },
  listRuns: ({ p, q }) => { agentById(p.id); return page(db.runs.filter((r) => r.agent_id === p.id), q) },
  startRun({ p }) {
    const a = mayEdit(agentById(p.id))
    if (db.workspace.paused || a.status === 'paused') refuse(409, 'paused', 'This agent is paused, so it did not run.')
    if (a.plan.budget_usd && spent(a.id)[0] >= a.plan.budget_usd) refuse(409, 'budget_reached', 'This agent has used its budget. Raise it to run again.')
    const down = missing(world(), a.plan)[0]
    if (down) { stop(a, down, a.plan.uses.find((u) => u.app_id === down)?.connection_id ?? null); refuse(409, 'account_signed_out', `${a.plan.name} stopped. Nothing was sent.`) }
    if (a.status === 'stopped') refuse(409, 'stopped', 'This agent has stopped. Fix it first.')
    return newRun(a.plan, 'manual', a.id, 0, 400)
  },
  listVersions: ({ p }) => { agentById(p.id); return data((db.versions[p.id] ?? []).map((v) => ({ ...v, sample: v.plan.source_id ? textFor(v.plan) : null }))) },
  restoreVersion({ p }) {
    const a = mayEdit(agentById(p.id)), old = found(db.versions[a.id].find((v) => v.version === +p.version))
    recall(a.id)
    a.plan = structuredClone(old.plan); a.plan.uses = settleUses(world(), a.plan); a.standing = null; a.version++
    db.versions[a.id].unshift({ version: a.version, created_at: iso(), by: me(), note: `Went back to version ${old.version}`, plan: structuredClone(a.plan) })
    const down = missing(world(), a.plan)[0]
    if (down && a.status === 'on') stop(a, down, null)
    log('agent_change', `Restored ${a.plan.name} to version ${old.version}`); return agentView(a)
  },
  shareAgent({ p, body }) { const a = mayEdit(agentById(p.id)), x = found(db.people.find((y) => y.id === p.person_id)), had = a.shares.find((s) => s.person.id === x.id); if (had) had.role = body.role; else a.shares.push({ person: { id: x.id, name: x.name }, role: body.role }); log('agent_change', `${x.name} is ${body.role} on ${a.plan.name}`); return agentView(a) },
  unshareAgent({ p }) { const a = mayEdit(agentById(p.id)), x = a.shares.find((s) => s.person.id === p.person_id); a.shares = a.shares.filter((s) => s !== x); if (x) log('agent_change', `Removed ${x.person.name} from ${a.plan.name}`); return agentView(a) },

  listDrafts: () => data(db.drafts.filter((d) => d.owner === db.me.id).map(draftView)),
  createDraft({ body }) {
    const base = { id: uid('d'), owner: db.me.id, test: null }
    if ('request' in body) {
      const { guessed, ...h } = readHints(body.request, world()), s = sourceOf(world(), h.source_id), d = h.schedule.days
      const lead = !d.length ? 'Weekly' : d.length >= 5 ? 'Daily' : d.length > 1 ? 'Regular' : ({ mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday', sun: 'Sunday' })[d[0]]
      const plan: Plan = { ...h, name: freshName(`${lead} ${(s?.name ?? 'numbers').replace(/ (sheet|\(?\d{4}\)?)/g, '').toLowerCase()} brief`), only_if: null, instructions: null, routing: db.workspace.routing[0], engine: null, budget_usd: null, empty_case: null, cases: [], uses: [], customised_by: {} }
      db.drafts.push({ ...base, request: body.request, agent_id: null, reason: 'new', plan, guessed: ['name', ...guessed] })
    } else {
      const a = mayEdit(agentById(body.agent_id)), had = db.drafts.find((x) => x.agent_id === a.id && x.reason === body.reason && x.owner === db.me.id)
      if (had) return draftView(had)
      const plan = structuredClone(a.plan)
      if (body.reason === 'fix' && a.stopped?.code === 'source_missing') plan.source_id = null
      db.drafts.push({ ...base, request: null, agent_id: a.id, reason: body.reason, plan, guessed: [] })
    }
    return changed(db.drafts.at(-1)!)
  },
  getDraft: ({ p }) => draftView(draftById(p.id)),
  updateDraft({ p, body }) {
    const d = draftById(p.id), { guessed, ...patch } = body, w = world()
    if (patch.source_id && patch.source_id !== d.plan.source_id && d.reason !== 'fix') d.plan.empty_case = null
    for (const k of ['instructions', 'only_if', 'cases'] as const) if (k in patch) { const by = { ...d.plan.customised_by }; if (patch[k]) by[k] = db.me.name; else delete by[k]; d.plan.customised_by = by }
    Object.assign(d.plan, patch)
    if (patch.uses) d.plan.uses = patch.uses.map((u) => clampTools(w, u, needs(w, d.plan).find((n) => n.app === u.app_id)))
    const said = [...Object.keys(patch), ...(patch.schedule ? ['time'] : [])]
    d.guessed = [...new Set([...d.guessed.filter((g) => !said.includes(g)), ...(guessed ?? [])])]
    return changed(d)
  },
  deleteDraft({ p }) { const d = draftById(p.id); db.drafts = db.drafts.filter((x) => x !== d); return null },
  sayChange({ p, body }) {
    const d = draftById(p.id), t = body.text.toLowerCase(), days = readDays(t), time = readTime(t), before = print(d.plan) + d.plan.name
    if (days) d.plan.schedule.days = days
    if (time) { d.plan.schedule.time = time; d.guessed = d.guessed.filter((g) => g !== 'time') }
    const everyone = [...teams().flatMap((x) => x.members), ...db.people], names = [...body.text.matchAll(/\badd ([\w.+-]+@[\w-]+(?:\.[\w-]+)+|[A-Za-z]+)/gi)].map((x) => x[1].toLowerCase())
    if (d.plan.sends) for (const n of names) { const mail = n.includes('@') ? n : everyone.find((x) => x.name.toLowerCase().split(' ')[0] === n)?.email; if (mail && !d.plan.recipients.extra.includes(mail)) d.plan.recipients.extra.push(mail) }
    if (/\b(just|only) me\b/.test(t) && d.plan.sends) d.plan.recipients = { team_id: 't-me', extra: [] }
    const name = body.text.match(/call it (.+)/i)?.[1].replace(/["'.]+$/, '').trim()
    if (name) d.plan.name = name
    if (print(d.plan) + d.plan.name === before) refuse(422, 'not_understood', "I couldn't find a change in that. Try a day, a time or a name.")
    return changed(d)
  },
  testDraft({ p }) {
    const d = draftById(p.id), why = blockers(d)[0]
    if (why) refuse(409, 'not_ready', why + '.')
    const days = runDays(d.plan.schedule, d.reason === 'fix' ? 2 : 3, -1, new Date(clock()))
    d.test = { plan: print(d.plan), runs: days.map((day, i) => { const r = newRun(d.plan, 'test', null, i, i * 700); r.period = day.toISOString().slice(0, 10); return r.id }) }
    return draftView(d)
  },
  compareModels({ p }) {
    const d = draftById(p.id), why = blockers(d)[0]
    if (why) refuse(409, 'not_ready', why + '.')
    return data((['cheap', 'strong'] as const).map((e, i) => { const r = newRun(d.plan, 'test', null, 0, i * 300); r.served = call(e, i ? 'policy:quality' : 'policy:cost', false, 3, i ? 70 : 48); return r }))
  },
  publishDraft({ p }) {
    const d = draftById(p.id), v = draftView(d)
    if (v.test?.status !== 'passed' || d.test!.plan !== print(d.plan)) refuse(409, 'needs_test', 'Test it first. The steps changed since the last test.')
    if (!d.plan.empty_case) refuse(409, 'needs_answer', 'Answer the odd case first.')
    let a = db.agents.find((x) => x.id === d.agent_id)
    const plan = structuredClone(d.plan)
    if (a) {
      mayEdit(a)
      // A standing yes was for exactly the old steps. It only survives a sheet that was renamed.
      const renamed = d.reason === 'fix' && OLD[a.plan.source_id ?? ''] === plan.source_id && print({ ...a.plan, source_id: null, uses: [] }) === print({ ...plan, source_id: null, uses: [] })
      const note = d.reason === 'fix' ? `Fixed: now reads ${sourceOf(world(), plan.source_id)?.name}` : planChanges(world(), a.plan, plan).join('. ') || 'No changes'
      recall(a.id)
      if (!renamed) a.standing = null
      a.plan = plan; a.version++
      if (d.reason === 'fix') { a.status = 'on'; a.stopped = null }
      db.versions[a.id].unshift({ version: a.version, created_at: iso(), by: me(), note, plan: structuredClone(plan) })
      log('agent_change', `${plan.name} version ${a.version}: ${note}`)
    } else {
      a = { id: uid('ag'), owner: me(), status: 'on', version: 1, plan, style: 'none', edits: 0, standing: null, stopped: null, shares: [] }
      db.agents.push(a); db.versions[a.id] = [{ version: 1, created_at: iso(), by: me(), note: 'First version', plan: structuredClone(plan) }]
      log('agent_change', `Turned on ${plan.name}`)
    }
    db.drafts = db.drafts.filter((x) => x !== d)
    return agentView(a)
  },

  getRun: ({ p }) => runById(p.id),
  streamRun: ({ p, signal }) => { runById(p.id); return follow(p.id, signal) },
  cancelRun({ p }) { const r = runById(p.id); if (r.status !== 'queued' && r.status !== 'running') refuse(409, 'finished', 'This run has already finished.'); Object.assign(r, { status: 'canceled', finished_at: iso(), delivery: { state: 'not_sent', people: null } }); return r },

  listApprovals({ q }) { const open = q.get('state') !== 'decided'; return page(db.approvals.filter((p) => (p.status === 'waiting' || p.status === 'sending') === open && (!p.agent_id || db.agents.some((a) => a.id === p.agent_id && (a.owner.id === db.me.id || db.me.role === 'admin' || a.shares.some((s) => s.person.id === db.me.id))))).map(approvalView), q) },
  decide({ p, body }) {
    const x = approvalById(p.id), a = x.agent_id ? agentById(x.agent_id) : null, one = body.item_ids ?? null
    if (a && !['owner', 'approver'].includes(roleOn(a)) && db.me.role !== 'admin') refuse(403, 'forbidden', `You can't answer for ${a.plan.name}.`)
    if (x.pending && x.items) flush(x)
    if (x.status !== 'waiting') refuse(409, 'already_decided', x.status === 'expired' ? 'Too late: this question has expired. Nothing was sent.' : `${x.decided_by?.name ?? 'Someone'} already answered this.`)
    if (body.body !== undefined && !canEdit(x)) refuse(422, 'invalid', "This can't be edited.")
    if (body.revision !== x.revision && !x.items) refuse(409, 'already_decided', 'This changed while you were reading it. Check it again.')
    const items = x.items ? stillWaiting(x, one) : null
    if (items && !items.length) refuse(409, 'already_decided', 'Someone already answered this.')
    if (items && body.body !== undefined && items.length !== 1) refuse(422, 'invalid', 'Edit one message at a time.')
    if (body.action === 'reject') {
      log('approval', `${isMessage(x.recipients) ? 'Not sent' : 'Not done'}: ${askedBy(x)}${isMessage(x.recipients) ? ' to' : ','} ${items ? `${items.length} customer${items.length > 1 ? 's' : ''}` : toText(world(), x.recipients) || x.question}`)
      if (items) { items.forEach((i) => { i.status = 'not_sent' }); x.revision++; closeGroup(x) } else { Object.assign(x, { status: 'rejected', decided_by: me(), decided_at: iso(), reason: body.reason || null, revision: x.revision + 1 }); const r = runOf(x); if (r) { r.approval = { state: 'rejected', by: me(), at: iso() }; r.delivery = { state: 'not_sent', people: null } } }
      return approvalView(x)
    }
    const drop = body.without ?? [], to = { ...x.recipients, extra: x.recipients.extra.filter((e) => !drop.includes(e)) }, ids = items?.map((i) => i.id) ?? null, g = going(x, ids, body.body)
    const c = a ? mayLeave(a, to, g.texts, g.addresses) : ASK
    if (c.result === 'block') refuse(422, 'blocked_by_rule', c.reason!)
    if (body.standing && !db.workspace.policies.standing_yes) refuse(403, 'forbidden', 'Your company asks before every send.')
    items?.forEach((i) => { i.status = 'sending' })
    x.recipients = to
    x.pending = { ids, body: body.body, dropped: drop, standing: !!body.standing && !items }
    Object.assign(x, { send_at: iso(clock() + HOLD), decided_by: me(), decided_at: iso(), edited: body.body !== undefined, revision: x.revision + 1, ...(items ? {} : { status: 'sending' }) })
    return approvalView(x)
  },
  undoDecision({ p }) { const x = approvalById(p.id); if (!x.pending) refuse(409, 'too_late', 'Too late to undo: it has gone.'); takeBack(x); x.edited = false; log('approval', `Took back before it happened: ${askedBy(x)}`); return approvalView(x) },
  sendNow({ p }) { const x = approvalById(p.id); if (x.pending) flush(x); return approvalView(x) },

  listSources: () => data(sources()),
  listApps: () => data(db.apps.map(appView)),
  inspectServer({ body }) {
    const no = (m: string) => refuse(422, 'invalid', m, { url: m })
    let u: URL
    try { u = new URL(body.url.trim()) } catch { return no('Paste the whole link, starting with https://') }
    if (u.protocol !== 'https:') no('The link has to start with https://, so nobody can read what is sent.')
    if (u.username || u.password) no('Take the name and password out of the link. You sign in on the next page.')
    if (!u.hostname.includes('.') || /^[\d.]+$|^\[/.test(u.hostname)) no('That link has no full address in it. Check it and paste it again.')
    const id = 'mcp:' + u.host, had = db.apps.find((a) => a.id === id)
    if (had) return appView(had)
    const n = u.hostname.replace(/^(www|mcp|api)\./, '').split('.')[0]
    const app: Db['apps'][number] = {
      id, name: n[0].toUpperCase() + n.slice(1), kind: 'mcp', description: 'Added by link', host: u.host, auth: 'sign_in', approved: null, on_your_servers: /\.(internal|local)$/.test(u.hostname) || u.hostname.endsWith('.' + db.me.company.domain),
      tools: [{ name: 'Search', does: 'look' }, { name: 'Read items', does: 'look' }, { name: 'Create items', does: 'change' }, { name: 'Delete items', does: 'change', policy: 'delete' }],
    }
    db.apps.push(app)
    return appView(app)
  },
  approveApp({ p, body }) {
    adminOnly()
    const a = found(db.apps.find((x) => x.id === p.id && x.kind !== 'app'))
    a.approved = a.tools.map((t) => t.name).filter((t) => body.tools.includes(t))
    if (a.auth === 'none' && !db.connections.some((c) => c.app_id === a.id)) db.connections.push({ id: uid('c'), app_id: a.id, owner: null, tools: [...a.approved], status: 'on' })
    db.requests.forEach((q) => { if (q.status === 'waiting' && q.app_id === a.id) q.status = 'allowed' })
    log('admin_change', `Approved ${a.name} for the company`); return appView(a)
  },
  unapproveApp({ p }) {
    adminOnly()
    const a = found(db.apps.find((x) => x.id === p.id && x.kind !== 'app'))
    db.connections.filter((c) => c.app_id === a.id).forEach(stopUsers)
    db.connections = db.connections.filter((c) => c.app_id !== a.id); a.approved = null
    if (a.id.startsWith('mcp:')) db.apps = db.apps.filter((x) => x !== a)
    log('admin_change', `Removed ${a.name}`); return null
  },
  listConnections: () => data(world().connections),
  startConnection({ body }) {
    const a = found(db.apps.find((x) => x.id === body.app_id)), w = world(), c = body.connection_id ? found(connOf(w, body.connection_id)) : null
    if (c ? !mayManage(w, c) : !mayConnect(w, appView(a), body.owner)) refuse(403, 'forbidden', 'Only an admin can connect that. You can ask from here.')
    if (!/^\/(?![/\\])/.test(body.return_to)) refuse(422, 'invalid', 'That is not a page of this app.')
    const state = uid('s')
    db.signIns[state] = body
    if (a.auth === 'none') { finishConnection(state, 'ok'); return { redirect_url: null } }
    return { redirect_url: '/connect/' + state }
  },
  disconnect({ p }) { const c = found(db.connections.find((x) => x.id === p.id)); if (!mayManage(world(), c)) refuse(403, 'forbidden', "Only an admin can disconnect the company's account."); c.status = 'signed_out'; stopUsers(c); log(c.owner ? 'agent_change' : 'admin_change', `Disconnected ${c.owner ? 'their own' : "the company's"} ${db.apps.find((a) => a.id === c.app_id)?.name}`); return null },
  listRequests: () => data(db.requests.filter((q) => db.me.role === 'admin' || q.by.id === db.me.id)),
  askAdmin({ body }) {
    const app = db.apps.find((a) => a.id === body.app_id), a = body.agent_id ? agentById(body.agent_id) : null
    const q: Schemas['AdminRequest'] = { id: uid('q'), ...body, by: me(), title: body.kind === 'app' ? (app?.name ?? body.url ?? 'An app') : `${sourceOf(world(), a?.plan.source_id ?? null)?.rule ?? 'Protected data'}${a ? ` for ${a.plan.name}` : ''}`, status: 'waiting', asked_at: iso() }
    db.requests.unshift(q); log('agent_change', `Asked an admin for ${q.title}`); return q
  },
  answerRequest({ p, body }) { adminOnly(); const q = found(db.requests.find((x) => x.id === p.id)); if (q.status !== 'waiting') refuse(409, 'already_decided', 'Someone already answered this.'); q.status = body.status; log('admin_change', `${{ allowed_once: 'Allowed once', allowed: 'Allowed', declined: 'Declined' }[body.status]}: ${q.by.name}, ${q.title}`); return q },

  previewRules: ({ body }) => ({ parts: mask(body.text) }),
  listAudit({ q }) { adminOnly(); const t = q.get('type'), s = (q.get('q') ?? '').trim().toLowerCase(); return page(db.audit.filter((r) => (!t || r.type === t) && `${r.who} ${r.text}`.toLowerCase().includes(s)), q) },

  listKeys: () => { adminOnly(); return data(db.keys) },
  createKey({ body }) {
    adminOnly()
    if (!body.name.trim()) refuse(422, 'invalid', 'Give the key a name.', { name: 'Give the key a name, so you know later what uses it.' })
    // Marked as a sample, so nobody mistakes it for one that works.
    const secret = 'sk-lmn-sample-' + Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('')
    const key: Schemas['ApiKey'] = { id: uid('k'), name: body.name.trim(), hint: `sk-lmn-…${secret.slice(-4)}`, created_at: iso(), last_used_at: null }
    db.keys.unshift(key); log('admin_change', `Made the API key "${key.name}"`); return { key, secret }
  },
  revokeKey({ p }) { adminOnly(); const k = found(db.keys.find((x) => x.id === p.id)); db.keys = db.keys.filter((x) => x !== k); log('admin_change', `Revoked the API key "${k.name}"`); return null },
  getStats() {
    adminOnly()
    const L = db.ledger, add = (k: 'cost_usd' | 'reference_cost_usd' | 'cache_n' | 'prompt_n' | 'latency_ms') => L.reduce((n, r) => n + (r[k] ?? 0), 0), cost_usd = add('cost_usd'), reference_cost_usd = add('reference_cost_usd')
    return { totals: { requests: L.length, sessions: new Set(L.map((r) => r.session_id)).size, cost_usd, reference_cost_usd, savings_usd: reference_cost_usd - cost_usd, cache_hit_ratio: add('cache_n') / (add('cache_n') + add('prompt_n')), avg_latency_ms: add('latency_ms') / L.length, errors: L.filter((r) => r.status !== 'ok').length } }
  },
  listCalls({ q }) { adminOnly(); return data(db.ledger.slice(0, +(q.get('limit') ?? 50))) },
  getHealth: () => json({ status: trouble === 'engine_down' ? 'degraded' : 'ok', version: 'sample', uptime_s: 93_600, engines: Object.fromEntries(ENGINES.map((e) => [e.name, { up: trouble !== 'engine_down', model: e.model, tier: e.tier, replicas: 1, healthy_replicas: trouble === 'engine_down' ? 0 : 1, error: trouble === 'engine_down' ? 'connection refused' : null }])) }, trouble === 'engine_down' ? 503 : 200),
  listModels: () => data([{ id: 'auto', inferstack: { kind: 'session_aware_router', default_policy: 'balanced' } }, ...ENGINES.map((e) => ({ id: e.name, inferstack: { engine: e.name, tier: e.tier, precision: e.precision, ctx: e.ctx, hourly_cost_usd: e.hourly_cost_usd } }))]),
}
function runById(id: string) { const r = found(db.runs.find((x) => x.id === id)); if (r.agent_id) agentById(r.agent_id); return r }

/** Sends the text word by word between the start and the end of the job, like a model would. */
function follow(id: string, signal: AbortSignal) {
  const enc = new TextEncoder(), wait = (ms: number) => new Promise((f) => setTimeout(f, ms))
  return new Response(new ReadableStream<Uint8Array>({
    async start(c) {
      const say = (e: Schemas['RunEvent']) => c.enqueue(enc.encode(`data: ${JSON.stringify(e)}\n\n`)), get = () => db.runs.find((r) => r.id === id)
      const job = db.jobs.find((j) => j.run === id), r = get()!
      say({ type: 'snapshot', output: r.output ?? '', status: r.status })
      if (job) {
        while (clock() < job.starts && !signal.aborted) await wait(40)
        say({ type: 'status', status: 'running' })
        const words = job.text.split(/(?<=\s)/)
        for (let i = 0; i < words.length && !signal.aborted && get()?.status !== 'canceled'; i++) { say({ type: 'delta', text: words[i] }); if (clock() < job.ends) await wait((job.ends - job.starts) / words.length) }
        while (clock() < job.ends && !signal.aborted) await wait(40)
        advance(); save()
      }
      const end = get()
      if (end && !signal.aborted) { say({ type: 'done', run: end }); c.enqueue(enc.encode('data: [DONE]\n\n')) }
      c.close()
    },
  }), { headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' } })
}

/* ---------- from a Request to an operation ---------- */
export const ROUTES: Record<Op, string> = {
  startSignIn: 'GET /auth/:provider/start', getSignInWays: 'GET /auth/ways', askEmailCode: 'POST /auth/email 202', checkEmailCode: 'POST /auth/email/check 204', signOut: 'POST /auth/logout', reportClientError: 'POST /client-errors', getMe: 'GET /me', updateMe: 'PATCH /me', getChannels: 'GET /me/notification-channels', connectSlack: 'PUT /me/notification-channels/slack', connectTeams: 'PUT /me/notification-channels/teams', disconnectSlack: 'DELETE /me/notification-channels/slack 204', disconnectTeams: 'DELETE /me/notification-channels/teams 204',
  listChats: 'GET /chats', createChat: 'POST /chats 201', getChat: 'GET /chats/:id', renameChat: 'PATCH /chats/:id', deleteChat: 'DELETE /chats/:id', sendMessage: 'POST /chats/:id/messages 202', stopReply: 'POST /chats/:id/stop 204', followChat: 'GET /chats/:id/events',
  joinWorkspace: 'POST /workspace/join', leaveWorkspace: 'POST /workspace/leave', getWorkspace: 'GET /workspace', updateWorkspace: 'PATCH /workspace', pauseAll: 'PUT /workspace/pause', resumeAll: 'DELETE /workspace/pause', listPeople: 'GET /people', invitePerson: 'POST /people 201', setRole: 'PATCH /people/:id', removeInvite: 'DELETE /people/:id 204', listTeams: 'GET /teams', listTemplates: 'GET /templates', saveTemplate: 'POST /templates 201',
  listAgents: 'GET /agents', getAgent: 'GET /agents/:id', deleteAgent: 'DELETE /agents/:id', setBudget: 'PUT /agents/:id/budget', listRuns: 'GET /agents/:id/runs', startRun: 'POST /agents/:id/runs 202', listVersions: 'GET /agents/:id/versions', restoreVersion: 'POST /agents/:id/versions/:version/restore',
  shareAgent: 'PUT /agents/:id/shares/:person_id', unshareAgent: 'DELETE /agents/:id/shares/:person_id', agentAction: 'POST /agents/:id/:action',
  listDrafts: 'GET /drafts', createDraft: 'POST /drafts 201', getDraft: 'GET /drafts/:id', updateDraft: 'PATCH /drafts/:id', deleteDraft: 'DELETE /drafts/:id', sayChange: 'POST /drafts/:id/say', testDraft: 'POST /drafts/:id/test 202', compareModels: 'POST /drafts/:id/compare 202', publishDraft: 'POST /drafts/:id/publish',
  getRun: 'GET /runs/:id', streamRun: 'GET /runs/:id/events', cancelRun: 'POST /runs/:id/cancel', listApprovals: 'GET /approvals', decide: 'POST /approvals/:id/decision', undoDecision: 'POST /approvals/:id/undo', sendNow: 'POST /approvals/:id/send',
  exportMe: 'GET /me/export', startDeletion: 'POST /me/deletion 201', confirmDeletion: 'POST /me/deletion/confirm',
  getConsent: 'GET /consent', getNotice: 'GET /consent/notice', giveConsent: 'POST /consent', changeConsent: 'PUT /consent/:purpose',
  listSources: 'GET /sources', listApps: 'GET /apps', inspectServer: 'POST /apps', approveApp: 'PUT /apps/:id/approval', unapproveApp: 'DELETE /apps/:id/approval', listConnections: 'GET /connections', startConnection: 'POST /connections', disconnect: 'DELETE /connections/:id', listRequests: 'GET /requests', askAdmin: 'POST /requests 201', answerRequest: 'PATCH /requests/:id',
  getBrief: 'GET /brief', refreshBrief: 'POST /brief/refresh 202', listMeetings: 'GET /meetings', answerMeeting: 'POST /meetings/:id/answer 202', suggestNewTimes: 'POST /meetings/:id/new-times 202', prepareMeeting: 'POST /meetings/:id/prep', listFollowUps: 'GET /follow-ups', closeFollowUp: 'PATCH /follow-ups/:id',
  listDocuments: 'GET /documents', createDocument: 'POST /documents 202', shareDocument: 'POST /documents/:id/shares 202', getWritingStyle: 'GET /writing-style', learnWritingStyle: 'POST /writing-style/learn', forgetWritingNote: 'DELETE /writing-style/notes/:id',
  getMyRules: 'GET /my-rules', setMyHours: 'PUT /my-rules/hours', setMyRule: 'PUT /my-rules/:action', resetMyRule: 'DELETE /my-rules/:action', understandMyRules: 'POST /my-rules/prompts 201', decideMyRules: 'POST /my-rules/prompts/:id/decision',
  listImportantPeople: 'GET /important-people', addImportantPerson: 'POST /important-people 201', suggestImportantPeople: 'POST /important-people/suggestions', changeImportantPerson: 'PATCH /important-people/:id', removeImportantPerson: 'DELETE /important-people/:id', getTask: 'GET /tasks/:id',
  previewRules: 'POST /rules/preview', listAudit: 'GET /audit', listKeys: 'GET /inferstack/keys', createKey: 'POST /inferstack/keys 201', revokeKey: 'DELETE /inferstack/keys/:id', getStats: 'GET /inferstack/stats', listCalls: 'GET /inferstack/ledger', getHealth: 'GET /inferstack/health', listModels: 'GET /inferstack/models',
}
const table = (Object.entries(ROUTES) as [Op, string][]).map(([op, r]) => { const [method, path, status] = r.split(' '); return { op, method, status: +(status ?? 200), re: new RegExp('^' + PREFIX + path.replace(/:(\w+)/g, '(?<$1>[^/]+)') + '$') } })
const OPEN: Op[] = ['startSignIn', 'getSignInWays', 'askEmailCode', 'checkEmailCode']
const ONCE: Op[] = ['decide', 'startRun', 'answerMeeting', 'suggestNewTimes', 'createDocument', 'shareDocument']

/** Makes things go wrong on purpose, to see what the app does. */
export type Trouble = 'none' | 'offline' | 'server_error' | 'rate_limited' | 'forbidden' | 'slow' | 'engine_down' | 'send_fails' | 'not_built' | 'no_chats' | 'may_join' | 'on_my_own' | 'in_company' | 'no_admin' | 'no_consent' | 'no_account' | 'account_signed_out'
let trouble: Trouble = 'none'
/** What the models cost and their keys belong to whoever runs the server. */
const RUNS: Op[] = ['listCalls', 'getStats', 'listKeys', 'createKey', 'revokeKey']
const COLLEAGUES: Op[] = ['invitePerson', 'setRole', 'removeInvite']
export const mock = {
  cause: (t: Trouble) => {
    trouble = t
    // Someone new with a company address, who has made nothing yet.
    if (t === 'may_join' || t === 'on_my_own' || t === 'in_company' || t === 'no_admin') db.me.operator = false
    // A company that formed by its domain, with an admin or still without one.
    if (t === 'in_company' || t === 'no_admin') db.me.workspace = { id: 'w-1', name: db.me.company.name, kind: 'company', domain: db.me.company.domain }
    if (t === 'no_admin') { db.me.role = 'member'; db.people.forEach((p) => { p.role = 'member' }) }
    if (t === 'may_join') { db.me.workspace = { id: 'w-2', name: 'Jordan Lee', kind: 'personal', domain: null }; db.me.may_join = { domain: db.me.company.domain }; db.chats = []; db.drafts = [] }
    if (t === 'on_my_own') { db.me.workspace = { id: 'w-2', name: 'Jordan Lee', kind: 'personal', domain: null }; db.me.may_join = null }
    // These change what is stored, so they can be put right from the page.
    if (t === 'no_consent') db.consent = { region: null, on: [] }
    if (t === 'no_account') db.connections = db.connections.filter((c) => c.app_id !== 'mail')
    if (t === 'account_signed_out') db.connections.forEach((c) => { if (c.app_id === 'mail') c.status = 'signed_out' })
    save()
  },
  viewAs(role: Schemas['Role']) { db.me.role = role; db.me.operator = role === 'admin' && db.me.workspace.kind === 'company' && !db.me.workspace.domain; save() },
  signIn() { db.signedIn = true; save() },
  finishConnection(state: string, how: 'ok' | 'cancelled' | 'failed') { const to = finishConnection(state, how); save(); return to },
  waiting: (state: string) => db.signIns[state],
  reset() { const { signedIn, me: m } = db; db = seed(clock()); db.signedIn = signedIn; db.me.onboarded = m.onboarded; save() },
  /** For tests: a clean start at a chosen moment, already signed in. */
  start(now?: () => number) { clock = now ?? (() => Date.now()); trouble = 'none'; db = seed(clock()); db.signedIn = true },
  peek: () => db,
}
const json = (body: unknown, status = 200, headers: Record<string, string> = {}) => new Response(body === null ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers } })
const error = (status: number, code: string, message: string, fields: Record<string, string> = {}, headers = {}) => json({ error: { code, message, fields } }, status, headers)

export async function handle(req: Request): Promise<Response> {
  const url = new URL(req.url), hit = table.find((t) => t.method === req.method && t.re.test(url.pathname))
  if (trouble === 'offline') throw new TypeError('Failed to fetch')
  if (trouble === 'slow') await new Promise((f) => setTimeout(f, 2500))
  if (trouble === 'server_error') return new Response('<html>Bad gateway</html>', { status: 502 })
  // A server that only knows who is signed in, which is where a real one starts.
  if (!hit || (trouble === 'not_built' && !['getMe', 'startSignIn', 'signOut'].includes(hit.op))) return error(404, 'not_found', "This isn't here.")
  // One that hasn't got the newest part of the contract yet.
  if (trouble === 'no_chats' && /\/(chats|workspace\/join)\b/.test(url.pathname)) return error(404, 'not_found', "This isn't here.")
  if (!db.signedIn && !OPEN.includes(hit.op)) return error(401, 'signed_out', 'Sign in to carry on.')
  if (trouble === 'rate_limited' && req.method !== 'GET') return error(429, 'rate_limited', 'Too many requests at once. Try again in 12 seconds.', {}, { 'Retry-After': '12' })
  if (trouble === 'forbidden' && !/\/(me|workspace|agents)$/.test(url.pathname)) return error(403, 'forbidden', "You don't have access to this.")
  if (RUNS.includes(hit.op) && !db.me.operator) return error(403, 'forbidden', 'Only whoever runs this server can do this.')
  if (COLLEAGUES.includes(hit.op) && db.me.workspace.kind === 'personal') return error(409, 'personal_workspace', 'You work on your own here, so nobody can be added.')
  if (req.method !== 'GET' && req.headers.get('X-Lumenar-App') !== '1') return error(403, 'forbidden', 'This request did not come from the app.')
  const key = ONCE.includes(hit.op) ? req.headers.get('Idempotency-Key') : null
  if (ONCE.includes(hit.op) && !key) return error(400, 'invalid', 'Idempotency-Key is missing.')
  try {
    advance()
    if (key && key in db.done) return json(db.done[key], hit.status)
    const body = req.method === 'GET' ? undefined : await req.json().catch(() => undefined)
    const p = Object.fromEntries(Object.entries(url.pathname.match(hit.re)!.groups ?? {}).map(([k, v]) => [k, decodeURIComponent(v)]))
    const out = (on[hit.op] as (c: { p: Record<string, string>; q: URLSearchParams; body: unknown; signal: AbortSignal }) => unknown)({ p, q: url.searchParams, body, signal: req.signal })
    if (out instanceof Response) return out
    if (key) db.done[key] = structuredClone(out)
    return out === null ? json(null, 204) : json(out, hit.status)
  } catch (e) {
    if (e instanceof Refusal) return error(e.status, e.code, e.message, e.fields)
    throw e
  } finally { save() }
}
