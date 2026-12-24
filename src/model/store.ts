import { useSyncExternalStore } from 'react'
import {
  accessState, accountsFor, appOf, clampTools, connOf, isAdmin, mayConnect, mayManage, missing, needs, offered, readLink, ruleOf, settle, useOf,
} from './access'
import { MEMBERS, SETTINGS, SUG, seed } from './data'
import { GUIDE, type Place, TOUR } from './guide'
import {
  type Check, applyChange, badVars, changesIn, coreOf, groupCount, headcount, heldText, ifNow, ifText, makeDraft, mask, needsOdd, runDates, sendCheck, src,
  stamp, tested, toText, triesFor, unanswered, when, writeOut,
} from './logic'
import type { Agent, App, Approval, Auth, Case, Conn, Core, Draft, Key, State } from './types'

export { isAdmin }

/* ---------- the store ---------- */
const KEY = 'lumenar-app-2'
export const HOLD = 20_000
const slow = typeof matchMedia === 'undefined' || !matchMedia('(prefers-reduced-motion: reduce)').matches

/** Only agents and drafts open tabs. Pages live in the sidebar. */
const isTab = (r: string) => /^(agent|draft)-/.test(r)
/** Starting an agent happens on Home, so old links to its own page land there. */
export const pageOf = (hash: string) => (!hash || hash === 'create' ? 'home' : hash)
/** Sample agents plus what each earlier version looked like, so going back really changes something. */
function fresh(): State {
  const s = seed()
  const earlier: Record<string, Partial<Core>> = {
    'sales-2': { write: 'Write one line' }, 'sales-1': { write: 'Write one line', time: '08:00' }, 'sup-1': { write: 'Write bullet points' },
  }
  s.agents.forEach((a) => settle(s, a))
  // The stock check may also look things up in the order system.
  s.agents.find((a) => a.id === 'stock')!.uses!.push(useOf(s, connOf(s, 'c-orders')!, ['Check deliveries'], true))
  for (const a of s.agents) for (const v of a.versions) v.core = { ...coreOf(a), ...earlier[`${a.id}-${v.v}`] }
  // Newest first. Sample dates move with today, so their order can't be typed in by hand.
  const at = (t: string) => { const y = new Date().getFullYear(), d = Date.parse(t.replace(',', ` ${y}`)); return d > Date.now() + 2 * 864e5 ? Date.parse(t.replace(',', ` ${y - 1}`)) : d }
  s.audit.sort((a, b) => at(b.t) - at(a.t))
  return s
}
/** Pages used to open tabs of their own. Older saved data still has them. */
export const tidy = (s: State): State => ({ ...s, tabs: s.tabs.filter(isTab) })
function load(): State {
  try {
    const t = localStorage.getItem(KEY)
    if (t) return tidy(JSON.parse(t))
  } catch { /* storage is off or damaged: start with the sample data */ }
  return fresh()
}

let S = load()
const subs = new Set<() => void>()
export const get = () => S
export function set(fn: (s: State) => void) {
  const n = structuredClone(S)
  fn(n)
  S = n
  try { localStorage.setItem(KEY, JSON.stringify(S)) } catch { /* works without saving */ }
  subs.forEach((f) => f())
}
const subscribe = (f: () => void) => (subs.add(f), () => void subs.delete(f))
export const useStore = () => useSyncExternalStore(subscribe, get)

/* ---------- small messages and moving around ---------- */
type Notice = (text: string, undo?: () => void) => void
let notice: Notice = () => {}
export const onNotice = (f: Notice) => void (notice = f)

const hasPage = typeof location !== 'undefined'
export const route = () => pageOf(hasPage ? location.hash.slice(1) : '')
export const go = (to: string) => { if (hasPage) location.hash = to }
export const useRoute = () =>
  useSyncExternalStore((f) => (addEventListener('hashchange', f), () => removeEventListener('hashchange', f)), route)

const settingsIds = SETTINGS.flatMap((g) => g.pages.map((p) => p.id))
export const isSettings = (r: string) => settingsIds.includes(r)
/** The place in the sidebar or the tab that is lit up for a page. */
export const tabOf = (r: string) => (isSettings(r) ? 'settings' : /^(agent|draft)-|^(approvals|templates|guide)$/.test(r) ? r : null)
export function openTab(r: string) {
  const t = isTab(r)
  if ((t && !S.tabs.includes(r)) || (isSettings(r) && S.settings !== r))
    set((s) => {
      if (t && !s.tabs.includes(r)) s.tabs.push(r)
      if (isSettings(r)) s.settings = r
    })
}
const closeIn = (s: State, t: string) => { s.tabs = s.tabs.filter((x) => x !== t) }

/* ---------- helpers that change a draft of the state ---------- */
export const agentOf = (s: State, id: string) => s.agents.find((a) => a.id === id)
export const apprOf = (s: State, id: string) => s.approvals.find((a) => a.id === id)
export const draftOf = (s: State, id: string) => s.drafts.find((d) => d.id === id)
export const canAdvance = (s: State) => isAdmin(s) || s.policies.advanced
const log = (s: State, type: string, text: string, who = s.me) => void s.audit.unshift({ t: stamp(), who, type, text })
const uid = (p: string) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 5)

/** The company rules, plus whether the agent can still open the account it sends from. */
export function checkFor(s: State, p: { team: string | null; extra: string[]; ag?: string }): Check {
  const a = p.ag ? agentOf(s, p.ag) : undefined, down = a && missing(s, a)[0]
  return down ? { kind: 'block', why: `${a.name} can't open ${appOf(s, down)?.n} any more. Reconnect it first.` } : sendCheck(s, p)
}
/** Everything that must be true before a message may leave. Asked again at the moment of sending. */
export function gate(s: State, p: { team: string | null; extra: string[]; ag?: string }, body?: string): string | null {
  if (s.pausedAll) return `All agents are paused by ${s.pausedAll.by}.`
  const c = checkFor(s, p)
  if (c.kind === 'block') return c.why
  const bad = body ? mask(body, s.rules).find((x) => x.rule) : null
  return bad ? `The message contains something the "${bad.rule}" rule holds back. Take it out first.` : null
}

/* ---------- approvals ---------- */
function decide(s: State, p: Approval, how: 'sent' | 'edited' | 'rejected', extra?: string) {
  const a = agentOf(s, p.ag)
  const to = toText(p)
  p.st = how
  p.by = s.me
  p.at = stamp()
  if (how === 'edited') {
    p.body = extra || p.body
    if (a) { a.edits++; if (a.edits >= 3 && a.learn === 'none') a.learn = 'offer' }
  }
  if (how === 'rejected') p.reason = extra || ''
  if (a && p.pendAlways && how !== 'rejected') {
    const end = new Date(Date.now() + 30 * 864e5)
    a.always = { to, until: end.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }), ends: end.getTime() }
    log(s, 'Agent change', `${a.name} may send to ${to} without asking until ${a.always.until}`)
  }
  const run = a?.runs.find((r) => r.appr === 'Waiting')
  if (run) {
    run.appr = how === 'rejected' ? `Rejected by ${s.me}` : `Approved by ${s.me}${how === 'edited' ? ' with edits' : ''}`
    run.sent = how === 'rejected' ? 'Nothing was sent' : `Sent to ${to}`
    run.sum = how === 'rejected' ? 'You chose not to send it' : how === 'edited' ? 'Sent with edits' : 'Sent after approval'
    if (how === 'edited') run.wrote = p.body
  }
  if (how !== 'rejected') s.results.unshift({ ag: p.ag, when: 'Just now', text: p.body })
  log(s, 'Approval', `${how === 'rejected' ? 'Rejected' : how === 'edited' ? 'Approved with edits' : 'Approved'}: ${a?.name} to ${to}${p.reason ? ` (reason: ${p.reason})` : ''}`)
}
function groupDone(s: State, p: Approval) {
  const { odd, same } = groupCount(p)
  if (!p.bulk || odd.some((x) => !x.st) || s.hold?.id === p.id) return
  const sent = (p.bulk.startsWith('Sent') ? same.length : 0) + odd.filter((x) => x.st !== 'Not sent').length
  p.st = 'sent'
  p.by = s.me
  p.at = stamp()
  p.note = `${sent} sent, ${p.items!.length - sent} not sent. ${s.me}, ${p.at}.`
  const run = agentOf(s, p.ag)?.runs.find((x) => x.appr === 'Waiting')
  if (run) { run.appr = `Decided by ${s.me}`; run.sent = `Sent to ${sent} customers`; run.sum = 'Sent after approval' }
  if (sent) s.results.unshift({ ag: p.ag, when: 'Just now', text: `${sent} reminders sent after your approval.` })
}
/** Puts a held message back exactly as it was. Nothing has left yet. */
function release(s: State) {
  const h = s.hold
  s.hold = null
  const p = h && apprOf(s, h.id)
  if (!h || !p) return
  if (h.part === null) p.st = 'waiting'
  delete p.pendAlways
  if (p.dropped) { p.extra = [...p.extra, ...p.dropped]; delete p.dropped }
}
/** The undo time is over: check the rules once more, then it counts as sent. */
function finish(s: State): string {
  const h = s.hold!
  const p = apprOf(s, h.id)
  if (!p) { s.hold = null; return '' }
  const why = gate(s, p, h.extra)
  if (why) {
    release(s)
    log(s, 'Approval', `Blocked just before sending: ${h.label}`)
    return `Not sent. ${why}`
  }
  s.hold = null
  if (h.part === null) decide(s, p, h.how, h.extra)
  else {
    const a = agentOf(s, p.ag), { odd, same } = groupCount(p)
    if (h.part === 'bulk') { p.bulk = `Sent to ${same.length} customers`; log(s, 'Approval', `Approved ${same.length} reminders as a group: ${a?.name}`) }
    else {
      const x = odd[h.part]
      if (h.extra) x.body = h.extra
      x.st = h.how === 'edited' ? 'Edited, sent' : 'Sent'
      log(s, 'Approval', `Approved${h.how === 'edited' ? ' with edits' : ''}: ${a?.name} to ${x.n}`)
    }
    groupDone(s, p)
  }
  return `Sent: ${h.label}.`
}
type Part = number | 'bulk' | null
function hold(id: string, part: Part, how: 'sent' | 'edited', label: string, extra?: string, before?: (p: Approval) => void) {
  const now = apprOf(S, id)
  if (!now || now.st !== 'waiting') return
  if (S.hold) act.sendNow()
  const probe = structuredClone(now)
  before?.(probe)
  const why = gate(S, probe, extra)
  if (why) return notice(`Not sent. ${why}`)
  set((s) => {
    const p = apprOf(s, id)!
    before?.(p)
    s.hold = { id, part, how, extra, label, until: Date.now() + HOLD }
    s.sel = 'a:' + id
    if (part === null) p.st = 'holding'
  })
}
/** Called often. Sends the held message once its undo time is over. */
export function tick(now = Date.now()) { if (S.hold && now >= S.hold.until) act.sendNow() }

/* ---------- tests run one past week at a time ---------- */
const timers = new Map<string, ReturnType<typeof setTimeout>>()
function step(id: string) {
  clearTimeout(timers.get(id))
  timers.set(id, setTimeout(() => {
    const d = draftOf(S, id)
    if (!d || d.stage !== 'test' || tested(d)) return
    set((s) => { draftOf(s, id)!.prog++ })
    step(id)
  }, slow ? 700 : 40))
}
/** Any change to the plan makes earlier test results worthless, so it goes back to "needs a test". */
const edit = (id: string, fn: (d: Draft, s: State) => void) =>
  set((s) => {
    const d = draftOf(s, id)
    if (!d) return
    fn(d, s)
    settle(s, d)
    if (d.stage === 'test') d.stage = 'plan'
    d.prog = 0
  })
/** Why this draft can't be tested yet, in words. Null when it can. */
export function notReady(s: State, d: Draft): string | null {
  const n = unanswered(d).length
  if (n) return `${n} question${n > 1 ? 's' : ''} left`
  const wait = missing(s, d).map((x) => appOf(s, x)?.n)
  if (wait.length) return `${wait.join(' and ')} ${wait.length > 1 ? "aren't" : "isn't"} connected yet`
  if (badVars(d).length) return 'Fix the instructions in Advanced first'
  if (d.sends) { const c = sendCheck(s, d); if (c.kind === 'block') return c.why }
  return null
}

/* ---------- accounts ---------- */
const ownerOf = (s: State, c: Conn) => (c.owner === 'company' ? "the company's" : c.owner === s.me ? 'your' : `${c.owner}'s`)
const idOf = (url: string) => { const a = readLink(url); return typeof a === 'string' ? '' : a.id }
function stop(s: State, a: Agent, app: string, conn?: Conn) {
  const n = appOf(s, app)?.n
  if (s.hold && apprOf(s, s.hold.id)?.ag === a.id) release(s)
  if (a.status === 'paused') { a.prev = 'failed' } else a.status = 'failed'
  a.fail = { msg: `Lumenar can't open ${conn ? ownerOf(s, conn) : ''} ${n} any more. Reconnect it.`.replace('  ', ' '), tries: `Stopped ${stamp()}, when the account was disconnected`, tech: `account_off · app=${app}`, conn: conn?.id }
  log(s, 'Run', `Stopped: can't open ${n}. Nothing was sent.`, a.name)
}
const stopUsers = (s: State, c: Conn) => s.agents.filter((a) => a.status !== 'failed' && a.uses?.some((u) => u.conn === c.id)).forEach((a) => stop(s, a, c.app, c))
function stopIfMissing(s: State, a: Agent) {
  const app = a.status === 'failed' ? undefined : missing(s, a)[0]
  if (app) stop(s, a, app, connOf(s, a.uses?.find((u) => u.app === app)?.conn ?? ''))
}
/** Points a draft at an account. An app the job doesn't need is an extra, with only its look-up tools switched on. */
function attach(s: State, d: Draft, c: Conn) {
  const app = appOf(s, c.app)!, need = needs(d).find((n) => n.app === c.app), had = d.uses?.find((u) => u.app === c.app)
  const looks = app.tools.filter((t) => t.does === 'look' && c.tools.includes(t.n)).map((t) => t.n)
  const u = useOf(s, c, had?.tools ?? need?.tools ?? looks, !need)
  u.tools = clampTools(s, u, u.tools, need)
  d.uses = [...(d.uses ?? []).filter((x) => x.app !== c.app), u]
}
/** A finished sign-in: the account is there, agents waiting for it carry on, and the draft that asked uses it. */
function join(s: State, a: Auth): number {
  const app = appOf(s, a.app)!, blocked = app.tools.filter((t) => ruleOf(s, t) === 'block').map((t) => t.n)
  const tools = a.tools.filter((t) => !blocked.includes(t))
  let c = connOf(s, a.conn ?? ''), back = 0
  if (c) { c.st = 'on'; c.tools = [...new Set([...c.tools, ...tools])] }
  else { c = { id: uid('c'), app: a.app, owner: a.owner, tools, st: 'on' }; s.conns.push(c) }
  for (const g of s.agents) if (g.fail?.conn === c.id && accessState(s, g.uses?.find((u) => u.conn === c!.id)) === 'ok') { delete g.fail; if (g.status === 'failed') g.status = 'live'; else g.prev = 'live'; back++ }
  const d = a.draft ? draftOf(s, a.draft) : undefined
  if (d) { attach(s, d, c); settle(s, d); if (d.stage === 'test') d.stage = 'plan' }
  s.drafts.forEach((x) => settle(s, x))
  if (a.owner === 'company') s.asks.forEach((q) => { if (q.app === a.app) q.st = 'done' })
  log(s, a.owner === 'company' ? 'Admin change' : 'Agent change', `Connected ${ownerOf(s, c)} ${app.n}: ${tools.join(', ').toLowerCase()}`)
  return back
}

/* ---------- the tour and the Guide ---------- */
const PRACTICE = 'practice'
/** Needs an app that isn't connected at first, so the Connect stop shows what connecting looks like. */
const LEADS = 'Every weekday at 8, list new leads from HubSpot and send them to me.'
const leave = () => set((s) => { s.tour.at = null; s.tour.tip = null; s.drafts = s.drafts.filter((d) => !d.practice); closeIn(s, 'draft-' + PRACTICE) })
/** Opens the real page a stop talks about. Building stops use a practice agent that is thrown away afterwards. */
function visit(p: Place) {
  set((s) => {
    s.drafts = s.drafts.filter((d) => !d.practice)
    if (p.practice) {
      const d: Draft = { ...makeDraft(p.practice === 'connect' ? LEADS : SUG, PRACTICE), name: 'Practice agent', practice: true }
      if (p.practice !== 'plan' && p.practice !== 'connect') { d.team = 'Sales team (8)'; d.from.team = 'said'; d.open = null }
      if (p.practice === 'connect') d.stage = 'connect'
      if (p.practice === 'test' || p.practice === 'ready') { d.stage = 'test'; d.prog = 3 }
      if (p.practice === 'ready') d.odd = 'Send nothing'
      d.advanced = p.practice === 'advanced'
      settle(s, d)
      s.drafts.push(d)
    } else closeIn(s, 'draft-' + PRACTICE)
    if (p.tab) s.agentTab[p.to.slice(6)] = p.tab
    if (p.sel) { s.decided = false; s.sel = p.sel }
  })
  go(p.to)
}

/* ---------- everything a person can do ---------- */
export const act = {
  /* tabs */
  closeTab(t: string) {
    const at = S.tabs.indexOf(t), d = t.startsWith('draft-') ? draftOf(S, t.slice(6)) : undefined
    const here = (tabOf(route()) ?? 'home') === t
    set((s) => { closeIn(s, t); if (d) s.drafts = s.drafts.filter((x) => x.id !== d.id) })
    if (here) { const next = S.tabs[Math.min(at, S.tabs.length - 1)]; go(next ?? 'home') }
    if (d) notice(`Closed the draft "${d.name}".`, () => { set((s) => { s.drafts.push(d); s.tabs.splice(at, 0, t) }); go(t) })
  },
  /** Home, with the job box ready to type in. */
  newAgent() { go('home'); setTimeout(() => document.querySelector<HTMLElement>('[data-tour=composer] textarea')?.focus(), 60) },
  toggleSide: () => set((s) => { s.side = !s.side }),

  /* drafts */
  describe(text: string) {
    const d = makeDraft(text.trim(), uid('d')), taken = new Set([...S.agents, ...S.drafts].map((x) => x.name)), name = d.name
    for (let n = 2; taken.has(d.name); n++) d.name = `${name} ${n}`
    d.stage = 'connect'
    set((s) => { settle(s, d); s.drafts.push(d) })
    go('draft-' + d.id)
  },
  change(agent: string, advanced = false, stage: 'connect' | 'plan' = 'plan') {
    const a = agentOf(S, agent)!, had = S.drafts.find((d) => d.editing === agent && !d.fixing)
    if (had) { set((s) => { const d = draftOf(s, had.id)!; if (advanced) d.advanced = true; if (stage === 'connect') { d.stage = stage; d.prog = 0 } }); return go('draft-' + had.id) }
    const id = uid('d')
    set((s) => { s.drafts.push({ ...coreOf(a), id, request: '', from: {}, editing: agent, oddKnown: !!a.odd, stage, prog: 0, open: null, asks: [], advanced }) })
    go('draft-' + id)
  },
  fix(agent: string) {
    const a = agentOf(S, agent)!, had = S.drafts.find((d) => d.editing === agent && d.fixing), lost = a.fail?.conn && connOf(S, a.fail.conn)
    if (lost) return act.reconnect(lost.id)
    if (had) return go('draft-' + had.id)
    const id = uid('d')
    set((s) => { s.drafts.push({ ...coreOf(a), id, source: null, request: '', from: {}, editing: agent, fixing: true, oddKnown: true, stage: 'plan', prog: 0, open: null, asks: ['source'] }) })
    go('draft-' + id)
  },
  ask: (id: string, key: Key | null) => set((s) => { const d = draftOf(s, id); if (d) d.open = key }),
  answer(id: string, patch: Partial<Pick<Core, Key>>, how: 'said' | 'guess' = 'said') {
    edit(id, (d) => {
      if (patch.source && patch.source !== d.source) { d.odd = ''; d.oddKnown = false }
      Object.assign(d, patch)
      for (const k of Object.keys(patch) as Key[]) d.from[k] = how
      d.open = unanswered(d)[0] ?? null
    })
  },
  dropExtra: (id: string, x: string) => edit(id, (d) => { d.extra = d.extra.filter((y) => y !== x) }),
  sayChange(id: string, text: string) {
    const before = structuredClone(draftOf(S, id)!)
    let n = 0
    const probe = structuredClone(before)
    n = applyChange(probe, text)
    if (!n) return false
    edit(id, (d) => { applyChange(d, text); d.open = unanswered(d)[0] ?? null })
    notice(`Changed ${n} thing${n > 1 ? 's' : ''} in the plan.`, () => set((s) => { s.drafts = s.drafts.map((d) => (d.id === id ? before : d)) }))
    return true
  },
  rename: (id: string, name: string) => set((s) => { const d = draftOf(s, id); if (d && name.trim()) d.name = name.trim() }),
  advanced: (id: string, on: boolean) => set((s) => { draftOf(s, id)!.advanced = on }),
  /** Advanced changes carry the name of the person who made them. */
  customise(id: string, key: 'instr' | 'onlyIf' | 'model', value: Core['instr'] | Core['onlyIf']) {
    edit(id, (d, s) => {
      Object.assign(d, { [key]: value })
      d.custom = { ...d.custom }
      if (key === 'model') return
      if (value) d.custom[key] = s.me
      else delete d.custom[key]
    })
  },
  addCase: (id: string, c: Case) => edit(id, (d, s) => { d.cases = [...(d.cases ?? []), c]; d.custom = { ...d.custom, cases: s.me } }),
  dropCase: (id: string, i: number) => edit(id, (d) => { d.cases = d.cases?.filter((_, k) => k !== i) }),
  stage: (id: string, to: 'connect' | 'plan') => set((s) => { const d = draftOf(s, id); if (d) { d.stage = to; d.prog = 0; d.open = to === 'plan' ? (unanswered(d)[0] ?? null) : null; s.authSaid = null } }),
  test(id: string) {
    const d = draftOf(S, id)
    if (!d || notReady(S, d)) return
    set((s) => { const x = draftOf(s, id)!; x.stage = 'test'; x.prog = 0; x.open = null })
    step(id)
  },
  oddAnswer: (id: string, v: string) => set((s) => { draftOf(s, id)!.odd = v }),
  turnOn(id: string) {
    const d0 = draftOf(S, id)
    if (d0?.practice) return notice('This is a practice agent, so nothing is turned on.')
    if (!d0 || !tested(d0) || needsOdd(d0) || notReady(S, d0)) return
    let msg = '', to = ''
    set((s) => {
      const d = draftOf(s, id)!, c = src(d.source), core = coreOf(d)
      const run = {
        when: stamp(), ok: true, sum: 'Test passed', read: `Read ${c.rows} rows from ${d.source}`, skip: c.skip, rule: c.rule,
        wrote: writeOut(c.past[0], d), appr: 'Test, so nothing needed your yes', sent: 'Nothing (test)',
      }
      const a = d.editing ? agentOf(s, d.editing) : undefined
      if (a) {
        const note = d.fixing ? `Fixed: now reads ${d.source}` : changesIn(a, d).join('. ') || 'No changes', had = a.always
        Object.assign(a, core)
        a.v++
        a.versions.unshift({ v: a.v, when: stamp(), note, by: s.me, core })
        a.runs.unshift(run)
        if (d.fixing) { a.status = 'live'; delete a.fail } else a.always = null
        log(s, 'Agent change', `${a.name} version ${a.v}: ${note}`)
        msg = d.fixing ? `${a.name} is back on.` : `Version ${a.v} is on.${had ? ' It will ask before sending again.' : ''}`
        to = a.id
      } else {
        to = uid('a')
        s.agents.push({
          ...core, id: to, owner: s.me, status: 'live', always: null, learn: 'none', edits: 0, v: 1, share: [], runs: [run],
          versions: [{ v: 1, when: stamp(), note: 'First version', by: s.me, core }],
        })
        log(s, 'Agent change', `Turned on ${d.name}`)
        msg = `${d.name} is on.`
      }
      s.justOn = to
      s.agentTab[to] = 'results'
      s.drafts = s.drafts.filter((x) => x.id !== id)
      s.tabs = [...new Set(s.tabs.map((t) => (t === 'draft-' + id ? 'agent-' + to : t)))]
    })
    notice(msg)
    go('agent-' + to)
  },

  /* agents */
  clearJustOn: () => { if (S.justOn) set((s) => { s.justOn = null }) },
  agentTab: (id: string, t: string) => set((s) => { s.agentTab[id] = t }),
  pause(id: string) {
    set((s) => { const a = agentOf(s, id)!; a.prev = a.status; a.status = 'paused'; log(s, 'Agent change', `Paused ${a.name}`) })
    notice(`${agentOf(S, id)!.name} is paused.`, () => act.resume(id))
  },
  resume: (id: string) => set((s) => { const a = agentOf(s, id)!; a.status = a.prev === 'failed' ? 'failed' : 'live'; stopIfMissing(s, a); log(s, 'Agent change', `Resumed ${a.name}`) }),
  runNow(id: string) {
    const a0 = agentOf(S, id)!
    if (S.pausedAll || a0.status !== 'live') return notice('This agent is paused, so it did not run.')
    let msg = ''
    if (missing(S, a0).length) { set((s) => stopIfMissing(s, agentOf(s, id)!)); return notice(`${a0.name} stopped. Nothing was sent.`) }
    set((s) => {
      const a = agentOf(s, id)!, c = src(a.source), wrote = writeOut(c.past[0], a), to = toText(a)
      const base = { when: stamp(), ok: true, read: `Read ${c.rows} rows from ${a.source}`, skip: c.skip, rule: c.rule, wrote }
      if (a.onlyIf && !ifNow(a.onlyIf, c).ok) {
        a.runs.unshift({ ...base, wrote: 'Nothing', sum: `Skipped: "${ifText(a.onlyIf)}" wasn't true`, appr: 'Not needed', sent: 'Nothing' })
        log(s, 'Run', `${a.name} skipped its run`, a.name)
        msg = 'Skipped, because its condition was not true.'
        return
      }
      log(s, 'Run', `${a.name} ran by hand`, a.name)
      if (c.skip) log(s, 'Held back', `${c.skip} rows held back (${c.rule})`, a.name)
      const check = a.sends ? sendCheck(s, a, a.always) : null
      if (check && check.kind !== 'allow') {
        const blocked = check.kind === 'block', n = headcount(a)
        // A block that only concerns some people still goes to the inbox, so the rest can be sent.
        if (!blocked || (check.drop && n && n > check.drop.length)) {
          const same = s.approvals.find((p) => blocked && p.ag === a.id && p.st === 'waiting' && toText(p) === to)
          if (!same) {
            const odd = a.runs.some((r) => /^Sent to/.test(r.sent || '')) ? [] : [`This is the first time ${a.name} sends to ${to}.`]
            if (/customer/.test(a.team || '')) odd.push('These people are outside your company.')
            s.approvals.unshift({ id: uid('p'), ag: a.id, q: `Email this to ${n === null ? a.team : n === 1 ? 'you' : n + ' people'}?`, team: a.team!, extra: [...a.extra], body: wrote, facts: c.facts, odd: blocked ? [] : odd, wait: 'just now', st: 'waiting' })
          }
        }
        a.runs.unshift({ ...base, sum: blocked ? 'Not sent: blocked by a company rule' : 'Waiting for approval', appr: blocked ? 'Blocked by a company rule' : 'Waiting', sent: blocked ? 'Nothing was sent' : 'Not yet' })
        log(s, 'Approval', blocked ? `Blocked: ${a.name} tried to email ${to}` : `Asked before emailing ${to}`, a.name)
        msg = blocked ? `Not sent. ${check.why}` : "Run finished. It's waiting for a yes in the Inbox."
        return
      }
      a.runs.unshift({ ...base, sum: a.sends ? 'Sent, already allowed' : 'Shown in Lumenar', appr: a.sends ? 'Not needed: already allowed' : 'Not needed', sent: a.sends ? `Sent to ${to}` : 'Shown in Lumenar' })
      s.results.unshift({ ag: a.id, when: 'Just now', text: wrote })
      msg = 'Run finished.'
    })
    notice(msg)
  },
  restore(id: string, v: number) {
    set((s) => {
      const a = agentOf(s, id)!, old = a.versions.find((x) => x.v === v)
      if (!old?.core) return
      Object.assign(a, structuredClone(old.core))
      settle(s, a)
      a.always = null
      stopIfMissing(s, a)
      a.v++
      a.versions.unshift({ v: a.v, when: stamp(), note: `Went back to version ${v}`, by: s.me, core: structuredClone(old.core) })
      log(s, 'Agent change', `Restored ${a.name} to version ${v}`)
    })
    notice(`Back to version ${v}, saved as version ${agentOf(S, id)!.v}.`)
  },
  share: (id: string, n: string, r: string) => set((s) => { const a = agentOf(s, id)!; a.share.push({ n, r }); log(s, 'Agent change', `Shared ${a.name} with ${n} as ${r}`) }),
  shareRole: (id: string, n: string, r: string) => set((s) => { const a = agentOf(s, id)!; a.share.find((x) => x.n === n)!.r = r; log(s, 'Agent change', `${n} is now ${r} on ${a.name}`) }),
  unshare: (id: string, n: string) => set((s) => { const a = agentOf(s, id)!; a.share = a.share.filter((x) => x.n !== n); log(s, 'Agent change', `Removed ${n} from ${a.name}`) }),
  saveTemplate(id: string) {
    set((s) => { const a = agentOf(s, id)!; s.teamT.unshift({ n: a.name, by: s.me, r: `${when(a)}, read the ${a.source}, ${a.write.toLowerCase()} and ${a.sends ? `email it to ${a.team}` : 'show it to me'}.` }) })
    notice('Saved to the Library for your team.')
  },
  learn(id: string, on: boolean) {
    set((s) => { const a = agentOf(s, id)!; a.learn = on ? 'learning' : 'none'; a.edits = 0 })
    if (on) setTimeout(() => set((s) => { const a = agentOf(s, id); if (a?.learn === 'learning') { a.learn = 'on'; log(s, 'Agent change', `${a.name} learned the team's style`) } }), slow ? 1800 : 40)
  },
  askAgain: (id: string) => set((s) => { const a = agentOf(s, id)!; a.always = null; log(s, 'Agent change', `${a.name} asks before sending again`) }),
  requestException(id: string, why: string) {
    set((s) => {
      const a = agentOf(s, id)!
      s.exc.unshift({ id: uid('e'), who: s.me, ag: a.name, rule: heldText(src(a.source)) || 'Protected data', why, st: 'waiting' })
      log(s, 'Agent change', `Requested an exception for ${a.name}`)
    })
    notice('Request sent to your admin.')
  },

  /* inbox */
  select: (key: string | null) => set((s) => { s.sel = key }),
  decided: (on: boolean) => set((s) => { s.decided = on; s.sel = null }),
  approve: (id: string, always = false) => hold(id, null, 'sent', `email to ${toText(apprOf(S, id)!)}`, undefined, always ? (p) => { p.pendAlways = true } : undefined),
  approveEdited: (id: string, body: string) => (body.trim() ? hold(id, null, 'edited', `your version to ${toText(apprOf(S, id)!)}`, body.trim()) : notice("The message is empty. Write something, or choose Don't send.")),
  approveRest(id: string, drop: string[]) {
    const p = apprOf(S, id)!
    hold(id, null, 'sent', `email to ${toText({ team: p.team, extra: p.extra.filter((x) => !drop.includes(x)) })}`, undefined, (x) => {
      x.extra = x.extra.filter((y) => !drop.includes(y))
      x.dropped = drop
    })
  },
  reject(id: string, reason = '') {
    set((s) => { const p = apprOf(s, id)!; s.sel = 'a:' + id; if (p.st === 'waiting') decide(s, p, 'rejected', reason.trim()) })
    notice('Nothing was sent.')
  },
  item(id: string, i: number, how: 'sent' | 'edited' | 'no', body?: string) {
    const x = groupCount(apprOf(S, id)!).odd[i]
    if (how !== 'no') return hold(id, i, how, `1 reminder to ${x.n}`, body?.trim())
    set((s) => { const p = apprOf(s, id)!, y = groupCount(p).odd[i]; y.st = 'Not sent'; log(s, 'Approval', `Not sent: ${agentOf(s, p.ag)?.name} to ${y.n}`); groupDone(s, p) })
  },
  bulk(id: string, send: boolean) {
    const n = groupCount(apprOf(S, id)!).same.length
    if (send) return hold(id, 'bulk', 'sent', `${n} reminders`)
    set((s) => { const p = apprOf(s, id)!; p.bulk = 'Not sent'; log(s, 'Approval', `Not sent: ${n} reminders`); groupDone(s, p) })
  },
  undo() {
    const h = S.hold
    if (!h) return
    set((s) => { release(s); s.sel = 'a:' + h.id; log(s, 'Approval', `Took back before sending: ${h.label}`) })
    notice('Taken back. Nothing was sent.')
  },
  sendNow() { if (!S.hold) return; let m = ''; set((s) => { m = finish(s) }); if (m) notice(m) },

  /* settings */
  say: (text: string, undo?: () => void) => notice(text, undo),
  patch: set,
  admin(text: string, fn: (s: State) => void) { set((s) => { fn(s); log(s, 'Admin change', text) }) },

  /* connections */
  /** Leaves for the sign-in page and remembers exactly where to come back to. */
  signInTo(a: Omit<Auth, 'back'>) {
    const app = appOf(S, a.app)
    if (!app || !mayConnect(S, app, a.owner)) return notice('Only an admin can connect that. You can ask from here.')
    const auth = { ...a, tools: a.tools.filter((t) => offered(S, app).includes(t)), back: route() }
    if (app.auth === 'none') return set((s) => { join(s, auth) })
    set((s) => { s.auth = auth; s.authSaid = null })
    go('auth')
  },
  signInDone(how: 'ok' | 'cancelled' | 'failed') {
    const a = S.auth
    if (!a) return go('home')
    let n = 0
    set((s) => { s.auth = null; if (how === 'ok') n = join(s, a); else s.authSaid = { app: a.app, how } })
    go(a.back)
    if (how === 'ok') notice(`${appOf(S, a.app)?.n} is connected.${n ? ` ${n} agent${n > 1 ? 's are' : ' is'} back on.` : ''}`)
  },
  reconnect(id: string) {
    const c = connOf(S, id)
    if (!c || !mayManage(S, c)) return notice('Only an admin can reconnect a company account.')
    act.signInTo({ app: c.app, owner: c.owner, tools: c.tools, conn: c.id })
  },
  /** Signs an account out. Every agent that used it stops, and nothing it was about to send goes. */
  disconnect(id: string) {
    const c0 = connOf(S, id)
    if (!c0 || !mayManage(S, c0)) return
    set((s) => { const c = connOf(s, id)!; c.st = 'off'; stopUsers(s, c); log(s, c.owner === 'company' ? 'Admin change' : 'Agent change', `Disconnected ${ownerOf(s, c)} ${appOf(s, c.app)?.n}`) })
  },
  personalAccounts(on: boolean) {
    if (!isAdmin(S)) return
    set((s) => { s.policies.personal = on; if (!on) s.conns.filter((c) => c.owner !== 'company').forEach((c) => stopUsers(s, c)); log(s, 'Admin change', `${on ? 'Allowed' : 'Stopped'} personal accounts`) })
  },
  /** Which account this agent uses for an app. */
  useAccount(draft: string, conn: string) {
    edit(draft, (d, s) => {
      const c = connOf(s, conn)
      if (!c || !accountsFor(s, c.app).includes(c)) return
      attach(s, d, c)
    })
  },
  setTools: (draft: string, app: string, tools: string[]) => edit(draft, (d, s) => { const u = d.uses?.find((x) => x.app === app); if (u) u.tools = clampTools(s, u, tools, needs(d).find((n) => n.app === app)) }),
  dropApp: (draft: string, app: string) => edit(draft, (d) => { d.uses = d.uses?.filter((u) => u.app !== app) }),
  pickApp: (draft: string, app: string) => edit(draft, (d) => { d.app = app; if (app === 'hubspot') { d.source = 'HubSpot'; d.from.source = 'said' } d.asks = [...new Set([...d.asks, ...unanswered(d)])] }),
  askFor(a: { app?: string; url?: string }, why: string) {
    const link = a.url ? readLink(a.url) : null
    if (typeof link === 'string') return
    set((s) => { s.asks.unshift({ id: uid('q'), ...a, who: s.me, why, st: 'waiting' }); log(s, 'Agent change', `Asked an admin for ${link?.n ?? appOf(s, a.app!)?.n}`) })
    notice("Asked your admin. We'll tell you when it's ready.")
  },
  declineAsk: (id: string) => { if (isAdmin(S)) set((s) => { const q = s.asks.find((x) => x.id === id)!; q.st = 'declined'; log(s, 'Admin change', `Declined a request from ${q.who}`) }) },
  /** Lets the company use a plugin or MCP server, with only the tools the admin ticked. */
  approveApp(app: App, tools: string[]) {
    if (!isAdmin(S) || app.kind === 'app') return
    set((s) => {
      if (!appOf(s, app.id)) s.mcp.push(app)
      s.approved[app.id] = app.tools.map((t) => t.n).filter((t) => tools.includes(t))
      if (app.auth === 'none' && !s.conns.some((c) => c.app === app.id)) s.conns.push({ id: uid('c'), app: app.id, owner: 'company', tools: [...s.approved[app.id]], st: 'on' })
      for (const q of s.asks) if (q.st === 'waiting' && (q.app === app.id || (q.url && idOf(q.url) === app.id))) q.st = 'done'
      log(s, 'Admin change', `Approved ${app.n} for the company`)
    })
    notice(`${app.n} is approved.${app.auth === 'none' ? '' : ' It still needs an account.'}`)
  },
  unapprove(id: string) {
    if (!isAdmin(S)) return
    set((s) => { const app = appOf(s, id); s.conns.filter((c) => c.app === id).forEach((c) => { c.st = 'off'; stopUsers(s, c) }); s.conns = s.conns.filter((c) => c.app !== id); delete s.approved[id]; log(s, 'Admin change', `Removed ${app?.n}`) })
  },

  /* sign-up, tour and Guide */
  signUp(name: string, role: string) {
    set((s) => {
      // The sample workspace becomes theirs, so the first thing they see isn't somebody else's name.
      if (name.trim() && name.trim() !== s.me) Object.assign(s, JSON.parse(JSON.stringify(s).replaceAll(JSON.stringify(s.me).slice(1, -1), JSON.stringify(name.trim()).slice(1, -1))))
      s.role = role
      s.tour.seen = false
    })
    act.signIn()
  },
  tour(at: number | null) {
    if (at === null || at >= TOUR.length) { leave(); return go('home') }
    set((s) => { s.tour.seen = true; s.tour.at = at; s.tour.tip = null })
    visit(TOUR[at].place)
  },
  showMe(id: string) {
    set((s) => { s.tour.at = null; s.tour.tip = id; if (!s.tour.done.includes(id)) s.tour.done.push(id) })
    visit(GUIDE.find((g) => g.id === id)!.place)
  },
  tipDone(back: boolean) { const practice = route() === 'draft-practice'; leave(); if (back || practice) go('guide') },
  exception(id: string, verdict: 'Allowed once' | 'Allowed for this agent' | 'Declined') {
    set((s) => { const x = s.exc.find((y) => y.id === id)!; x.st = verdict; log(s, 'Admin change', `${verdict}: ${x.who}, ${x.ag}`) })
    notice(`${verdict}. ${S.exc.find((y) => y.id === id)!.who} was told.`)
  },
  pauseAll(why: string) {
    set((s) => {
      if (s.hold) { log(s, 'Approval', `Took back before sending: ${s.hold.label}`); release(s) }
      s.pausedAll = { by: s.me, at: stamp(), why }
      log(s, 'Admin change', `Paused all agents: ${why}`)
    })
  },
  resumeAll: () => set((s) => { s.pausedAll = null; log(s, 'Admin change', 'Resumed all agents') }),
  signIn: () => { set((s) => { s.signedIn = true }); if (S.tour.seen) go('home'); else act.tour(0) },
  signOut: () => set((s) => { s.signedIn = false }),
  /** Back to the sample data. Used by the tests and by Preferences. */
  reset: () => { timers.forEach(clearTimeout); set((s) => { const { signedIn, tour } = s; Object.assign(s, fresh(), { signedIn, tour: { ...tour, at: null, tip: null } }) }) },
}

/** Who exactly gets a message, name by name where we know them. */
export const namesIn = (d: { team: string | null; extra: string[] }) => [...(MEMBERS[d.team ?? ''] ?? []), ...d.extra]
export const firstRun = (a: Pick<Agent, 'day' | 'time'>) => `${runDates(a, 1, 1)[0]} at ${a.time}`

// A test that was running when the page closed carries on.
S.drafts.filter((d) => d.stage === 'test' && d.prog < triesFor(d).length).forEach((d) => step(d.id))
