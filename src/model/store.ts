/* What the screens read (`useStore`) and what a person can do (`act`). The server owns the data. This page only owns how it looks. */
import { useQueries, useQuery } from '@tanstack/react-query'
import { createContext, useContext, useMemo, useRef, useSyncExternalStore } from 'react'
import { ApiError, BASE, PREFIX, type Schemas, api, notBuilt, ok, onSignedOut, request, toError } from '../api/client'
import { demo } from '../api/demo'
import type { Engines } from '../api/inferstack'
import { Q, type Topic, client, drop, put, refresh } from '../api/queries'
import { chatEvents, runEvents } from '../api/stream'
import { type Building, type No, type Started, limitsOf } from './assistant'
import { type Chat, type Message, isWorking, putMessages, titleOf } from './chat'
import { moving, runWords } from './format'
import { GUIDE, type Place, TOUR } from './guide'
import { go, open, pathOf, route, search } from './nav'
import { PRACTICE, practiceDraft, practiceWorld } from './practice'
import { type SettingsPage } from './settings'
import { type Use, accountsFor, appOf, connOf, isAdmin, isMessage, mayConnect, mayManage, needs, toText, verbs } from './rules'
import { ZONE } from './schedule'

export { go, isAdmin }
type S = Schemas
export type Theme = 'Light' | 'Dark' | 'System'
export type Provider = 'microsoft' | 'google' | 'mock'
export type Question = 'schedule' | 'source_id' | 'recipients' | 'write'
type Bench = { stage: 'connect' | 'plan' | 'test'; open: Question | null; advanced: boolean; app?: string; /** Why the server said no to the last thing asked of it. Gone with the next change. */ problem?: string | null }
export type Ui = {
  theme: Theme; side: boolean; agentTab: Record<string, string>
  sel: string | null; decided: boolean; justOn: string | null; bench: Record<string, Bench>
  tour: { at: number | null; tip: string | null; done: string[] }; practice: { kind: NonNullable<Place['practice']>; draft: S['Draft'] } | null
  /** What came back from a sign-in with another service, when it didn't work. */
  connected: { app: string; how: 'cancelled' | 'failed' } | null
  /** Runs being followed right now, with the words so far. */
  live: Record<string, { agent: string; status: S['RunStatus']; text: string }>
  /** A message someone is rewriting before they send it, by approval. Kept while the page is open, so looking at another row loses nothing. */
  edits: Record<string, string>
  /** Chats, as far as the server doesn't know about it yet. Kept here only while the page is open. */
  talk: {
    /** What was said and isn't with the server yet, by chat. A chat that doesn't exist yet is `new`. */ sending: Record<string, { text: string; client_id: string; /** Why it didn't go. */ no: No | null }>
    /** The chat someone last said something in. */ asked: string | null; /** The live connection is away. It is being tried again. */ lost: boolean
  }
  /** The job someone is describing on the New agent page. Reading it can take a minute, so it is kept here while they look at other pages, and when it fails. */
  job: { text: string; busy: boolean; problem: { text: string; /** What the button beside it says. None when asking again changes nothing. */ again: string | null } | null }
  /** What the assistant was asked to do from this browser, newest first, until the person clears it away. */
  tasks: Started[]
  /** The brief someone asked for. */
  building: Building | null
  /** Meetings being prepared, and whether it is learning how the person writes. Both take minutes, so they go on while other pages are open. */
  preparing: string[]; learning: boolean
  /** Rules in the person's own words, and what Lumenar understood. Nothing changes before they say yes to that. */
  say: { text: string; busy: boolean; no: No | null; found: S['UnderstoodRules'] | null }
  /** The privacy notice is open, because something needs a yes to it first. */
  consent: boolean
  /** The two questions were answered, but the server couldn't keep the answers. Without this they would be asked for ever. */
  welcomed: boolean
  /** Said on the sign-in page to someone who deleted everything, because by then the session is over. */
  gone: string | null
}
export type Data = {
  me: S['Me']; workspace: S['Workspace']; agents: S['Agent'][]; chats: S['Chat'][]; drafts: S['Draft'][]; approvals: S['Approval'][]; decided_list: S['Approval'][]; people: S['Person'][]; teams: S['Team'][]
  templates: S['Template'][]; sources: S['Source'][]; apps: S['App'][]; connections: S['Connection'][]; requests: S['AdminRequest'][]; engines: Engines
  /** Parts the server doesn't have yet. Their lists are empty here, which is not the same as having nothing in them. */
  off: Name[]
}
export type State = Data & Ui

/* ---------- how this page looks: kept on this device ---------- */
const KEY = 'lumenar-ui-1', LASTS = ['theme', 'side', 'agentTab', 'tour', 'welcomed', 'tasks'] as const
const blank: Ui = { theme: 'System', side: true, agentTab: {}, sel: null, decided: false, justOn: null, bench: {}, tour: { at: null, tip: null, done: [] }, practice: null, connected: null, live: {}, edits: {}, talk: { sending: {}, asked: null, lost: false }, job: { text: '', busy: false, problem: null }, tasks: [], building: null, preparing: [], learning: false, say: { text: '', busy: false, no: null, found: null }, consent: false, welcomed: false, gone: null }
let ui: Ui = (() => { try { const t = localStorage.getItem(KEY); return t ? { ...blank, ...JSON.parse(t) } : blank } catch { return blank } })()
const subs = new Set<() => void>()
function setUi(fn: (u: Ui) => void) {
  const n = structuredClone(ui)
  fn(n)
  ui = n
  try { localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(LASTS.map((k) => [k, k === 'tour' ? { ...ui.tour, at: null, tip: null } : ui[k]])))) } catch { /* works without saving */ }
  subs.forEach((f) => f())
}
export const useUi = () => useSyncExternalStore((f) => (subs.add(f), () => void subs.delete(f)), () => ui)

/* ---------- everything the shell needs, loaded once and kept fresh ---------- */
const ALL = ['workspace', 'agents', 'chats', 'drafts', 'approvals', 'decided', 'people', 'teams', 'templates', 'sources', 'apps', 'connections', 'requests', 'engines'] as const
type Name = (typeof ALL)[number]
/** The first version has no templates, so it doesn't ask for them. */
const NAMES = ALL.filter((n) => __LATER__ || n !== 'templates')
/** Nothing is known: the list didn't load. Not the same as a list without engines. */
const NO_ENGINES: Engines = { status: 'unknown', version: '', uptime_s: 0, policy: null, data: [] }
/** Holds the frame together until the server has company rules. Asks before everything, and no page shows it as the company's own (`isOff`). */
const NO_RULES: S['Workspace'] = {
  policies: { send: 'ask', share_outside: 'ask', delete: 'ask', spend: 'ask', standing_yes: false, members_advanced: false, personal_accounts: false, remind_after_hours: 1, cancel_after_hours: 1, backup_approver_id: null },
  max_people_per_message: 1, block_unknown_addresses: true, allowed_addresses: [], join_by_domain: false, rules: [], protected_columns: [], routing: ['balanced'], setup: [], paused: null,
}
/** A server from before workspaces leaves these out. Everyone is then in the one company, and its admins run the server. */
const lately = (me: S['Me']) => me as Partial<Pick<S['Me'], 'operator' | 'workspace' | 'may_join'>> & S['Me']
const operates = (me: S['Me']) => lately(me).operator ?? me.role === 'admin'
/** Whether the models answer explains a wait to everyone. Where only whoever runs the server may know, a no is the normal answer and not a fault. */
const notMine = (n: Name, e: unknown) => { const me = client.getQueryData(Q.me.queryKey); return n === 'engines' && e instanceof ApiError && e.status === 403 && !!me && lately(me).operator === false }
type Boots = { queryKey: readonly unknown[]; queryFn: (c: unknown) => Promise<unknown>; refetchInterval?: number | ((q: unknown) => number | false) }
/** Here a missing route answers null instead of failing, so the rest of the app opens. It isn't asked again on a timer, only when the page is opened or looked at again. */
const BOOT = NAMES.map((n) => {
  const { queryFn, refetchInterval: every, ...q } = Q[n] as unknown as Boots
  return {
    ...q, queryFn: (c: unknown) => queryFn(c).catch((e) => { if (notBuilt(e) || notMine(n, e)) return null; throw e }),
    refetchInterval: (x: { state: { data?: unknown } }) => (x.state.data === null ? false : typeof every === 'function' ? every(x) : (every ?? false)),
  } as unknown as typeof Q.me
})
/** What a page can't do without. Pages that ask for their own data say it themselves. */
const NEEDS: Record<string, Name[]> = {
  'new-agent': ['drafts'], approvals: ['approvals'], agents: ['agents'], agent: ['agents', 'workspace', 'apps', 'connections'], draft: ['drafts', 'workspace', 'sources', 'apps', 'connections'], templates: ['templates', 'drafts'],
  connections: ['apps', 'connections', 'workspace'], 'my-connections': ['apps', 'connections', 'workspace'], people: ['people'], setup: ['workspace'], policies: ['workspace'], rules: ['workspace'], engines: ['engines'],
}
export const isOff = (s: Pick<State, 'off'>, r: string) => r !== 'draft-' + PRACTICE && (NEEDS[/^(agent|draft)-/.exec(r)?.[1] ?? r] ?? []).some((n) => s.off.includes(n))
/** Nobody else works here, so there is no company to speak of. */
export const isAlone = (s: Pick<State, 'me'>) => lately(s.me).workspace?.kind === 'personal'
/** Runs the server, and not only a workspace on it. */
export const isOperator = (s: Pick<State, 'me'>) => operates(s.me)
export const workspaceOf = (me: S['Me']) => lately(me).workspace
/** The name of a company that formed by its domain. Only there can people leave, or be removed. Elsewhere the company's own sign-in decides who is in. */
export const formedOf = (me: S['Me']) => { const w = workspaceOf(me); return w?.kind === 'company' && w.domain ? w.name : null }
/** A company that nobody looks after yet. Joining never makes an admin, so this can last. Said only when the list of people shows it. */
export const noAdmin = (s: Pick<State, 'me' | 'people' | 'off'>) => {
  const name = formedOf(s.me)
  return name && !s.off.includes('people') && s.people.length && !s.people.some((p) => p.role === 'admin' && p.status === 'active') ? `${name} has no admin yet. Lumenar's team sets up the first one.` : null
}
/** The company someone could still join. */
export const mayJoin = (me: S['Me']) => lately(me).may_join?.domain
/** Whether this person may open a page under Settings. */
export const mayOpen = (s: Pick<State, 'me'>, p: SettingsPage) => (!p.admin || isAdmin(s)) && (!p.operator || isOperator(s)) && !(p.company && isAlone(s))
/** Chats are the front of the app. Until a server has them, Home is the page that describes a job. */
export const hasChats = (s: Pick<State, 'off'>) => !s.off.includes('chats')
/** The tour builds an agent and then gives a yes, so it waits until both are there. */
export const hasTour = (s: Pick<State, 'off'>) => !isOff(s, 'draft') && !isOff(s, 'approvals')
/** A company rule stopped it, not a lost sign-in. Said here once, so no page asks anyone to reconnect an account that isn't allowed. */
const byRule = (d: Data): Data => d.off.includes('workspace') || d.workspace.policies.personal_accounts || !d.agents.some((a) => a.stopped?.connection_id) ? d : {
  ...d, agents: d.agents.map((a) => (a.stopped && d.connections.some((c) => c.id === a.stopped!.connection_id && c.owner)
    ? { ...a, stopped: { ...a.stopped, code: 'personal_accounts_off', message: 'Your company has turned personal accounts off.', connection_id: null } } : a)),
}
const shape = (me: S['Me'], got: Record<Name, unknown>): Data => {
  const { decided, engines, ...rest } = got
  const lists = Object.fromEntries(Object.entries(rest).map(([k, v]) => [k, v ?? []]))
  return byRule({ me, templates: [], ...lists, workspace: got.workspace ?? NO_RULES, decided_list: decided ?? [], engines: engines ?? NO_ENGINES, off: NAMES.filter((n) => got[n] === null) } as unknown as Data)
}
/** The practice agent of the tour sits next to the real drafts, but only in this page. */
const withPractice = (d: Data, u: Ui): State => ({ ...d, ...u, drafts: u.practice ? [...d.drafts, u.practice.draft] : d.drafts })
export type Boot = { is: 'loading' } | { is: 'signed-out' } | { is: 'failed'; error: unknown; retry: () => void } | { is: 'ready'; state: State; partly: string[]; retry: () => void }
export function useBoot(): Boot {
  const u = useUi(), me = useQuery(Q.me), out = useRef(false)
  const rest = useQueries({ queries: BOOT.map((q) => ({ ...q, enabled: !!me.data })) })
  const bits = rest.map((r) => r.data)
  const data = useMemo(() => (me.data ? shape(me.data, Object.fromEntries(NAMES.map((n, i) => [n, bits[i]])) as Record<Name, unknown>) : null), [me.data, ...bits])
  const state = useMemo(() => data && withPractice(data, u), [data, u])
  const retry = () => { if (me.error) void me.refetch(); rest.forEach((r) => { if (r.error) void r.refetch() }) }
  if (me.error instanceof ApiError && me.error.status === 401) { out.current = true; return { is: 'signed-out' } }
  // Without these nothing can be drawn. The others leave a gap that the page explains, and so does a route that isn't there yet.
  const broken = me.data ? rest.slice(0, 2).find((r) => r.error && r.data === undefined)?.error : me.error
  if (broken) { out.current = false; return { is: 'failed', error: broken, retry } }
  // Asking again who is here clears the 401. Sign-in stays on screen until there is an answer, so it never blinks.
  // Only the first answer is waited for. A list that never loaded is asked for again, and that may not take away what someone is typing.
  if (!state || rest.slice(0, 2).some((r) => r.data === undefined) || rest.some((r) => r.isPending && !r.isFetched)) return { is: out.current ? 'signed-out' : 'loading' }
  out.current = false
  return { is: 'ready', state, retry, partly: NAMES.filter((_, i) => rest[i].data === undefined) }
}
export const Store = createContext<State | null>(null)
export function useStore(): State {
  const s = useContext(Store)
  if (!s) throw new Error('useStore needs the Store around it')
  return s
}
/** For the builder: the real workspace, or the small sample one for the practice agent. */
export function useWorld(id: string): State {
  const s = useStore(), kind = id === PRACTICE ? s.practice?.kind : undefined
  return useMemo(() => (kind ? { ...s, ...practiceWorld(kind) } : s), [s, kind])
}
/** The same picture for `act`, straight from the cache. */
export const get = (): State => {
  const read = (n: 'me' | Name) => client.getQueryData((Q[n] as { queryKey: readonly unknown[] }).queryKey)
  return withPractice(shape(read('me') as S['Me'], Object.fromEntries(NAMES.map((n) => [n, read(n)])) as Record<Name, unknown>), ui)
}

/* ---------- small helpers ---------- */
type Notice = (text: string, undo?: () => void) => void
let notice: Notice = () => {}
export const onNotice = (f: Notice) => void (notice = f)
export const words = (e: unknown) => (e instanceof ApiError ? e.message : 'Something went wrong. Try again.')
export const agentOf = (s: Pick<State, 'agents'>, id: string | null) => s.agents.find((a) => a.id === id)
export const draftOf = (s: Pick<State, 'drafts'>, id: string) => s.drafts.find((d) => d.id === id)
export const approvalOf = (s: Pick<State, 'approvals' | 'decided_list'>, id: string) => s.approvals.find((p) => p.id === id) ?? s.decided_list.find((p) => p.id === id)
export const canAdvance = (s: State) => isAdmin(s) || s.workspace.policies.members_advanced
export const benchOf = (s: Pick<Ui, 'bench'>, d: S['Draft']): Bench => s.bench[d.id] ?? { stage: d.test ? 'test' : 'plan', open: d.questions[0] ?? null, advanced: false }
/** Whoever waits for the person to answer the privacy notice. */
const waiting: ((yes: boolean) => void)[] = []
const answered = (yes: boolean) => { if (ui.consent) setUi((u) => { u.consent = false }); waiting.splice(0).forEach((f) => f(yes)) }
/** Opens the notice when the server has one that isn't agreed to yet, and answers whether the person agreed. */
async function askConsent(): Promise<boolean> {
  const c = await client.fetchQuery({ ...Q.consent, staleTime: 0 }).catch(() => null)
  if (!c?.needs_agreement) return false
  setUi((u) => { u.consent = true })
  return new Promise((f) => waiting.push(f))
}
const needsConsent = (e: unknown) => e instanceof ApiError && e.code === 'consent_required'
/** Asks for consent where it turns out to be missing, and then carries on with what the person wanted. */
async function allowed<T>(work: () => Promise<T>): Promise<T> {
  try { return await work() } catch (e) {
    if (!needsConsent(e) || !(await askConsent())) throw e
    return work()
  }
}
/** Asks the server to do something and refreshes what it touches. When it fails, says why and answers null. */
async function call<T>(work: () => Promise<T>, ...touches: Topic[]): Promise<T | null> {
  try {
    const out = await allowed(work)
    void refresh(...touches, 'audit')
    return out
  } catch (e) {
    notice(words(e))
    void refresh(...touches)
    return null
  }
}
/** The same, for a page that shows the answer itself, next to what was asked. Null when it worked. */
async function attempt(work: () => Promise<unknown>, ...touches: Topic[]): Promise<No | null> {
  try { await allowed(work); return null } catch (e) { return no(e) } finally { void refresh(...touches, 'audit') }
}
const no = (e: unknown): No => ({ text: notBuilt(e) && e instanceof ApiError && e.code === 'unknown' ? "This can't be done here yet. Nothing changed." : words(e), code: e instanceof ApiError ? e.code : 'unknown', status: e instanceof ApiError ? e.status : -1, fields: e instanceof ApiError ? e.fields : {} })
/** One key per press. When the answer got lost, trying the same again sends the same key, so nothing starts twice. */
const presses = new Map<string, string>()
async function begin(what: Started['what'], about: string | null, body: unknown, send: (header: { 'Idempotency-Key': string }) => Promise<{ data?: { task_id: string } }>): Promise<No | null> {
  const press = JSON.stringify([what, about, body]), key = presses.get(press) ?? crypto.randomUUID()
  presses.set(press, key)
  const out = await attempt(async () => {
    const { task_id } = await ok(send({ 'Idempotency-Key': key }))
    setUi((u) => { u.tasks = [{ id: task_id, what, about, at: Date.now() }, ...u.tasks.filter((t) => t.id !== task_id)].slice(0, 10) })
  }, 'approvals', 'meetings', 'documents')
  if (!out || (out.status >= 400 && out.status < 500)) presses.delete(press)
  return out
}
/** Changes to a person's rules go one after another, and each answer is the whole list. */
const onRules = (work: () => Promise<S['MyRules']>) => attempt(() => inOrder('my-rules', async () => client.setQueryData(Q.myRules.queryKey, await work())), 'my-rules', 'brief')
const onPeople = (work: () => Promise<{ data: S['ImportantPerson'][] }>) => attempt(async () => client.setQueryData(Q.importantPeople.queryKey, (await work()).data))
const byId = (id: string) => ({ params: { path: { id } } })
const onAgent = async (work: () => Promise<S['Agent']>, ...touches: Topic[]) => { const a = await call(work, ...touches); if (a) put(Q.agents.queryKey, a); return a }
const onApproval = async (work: () => Promise<S['Approval']>) => { const p = await call(work, 'approvals', 'agents', 'runs'); if (p && (p.status === 'waiting' || p.status === 'sending')) put(Q.approvals.queryKey, p); return p }
/** Company rules change on screen at once, and go back if the server says no. */
async function rules(body: S['WorkspacePatch'], ...touches: Topic[]) {
  const key = Q.workspace.queryKey, was = client.getQueryData(key)
  await client.cancelQueries({ queryKey: key })
  client.setQueryData(key, (w: S['Workspace'] | undefined) => w && ({ ...w, ...body, policies: { ...w.policies, ...body.policies }, setup: w.setup.map((x) => (body.setup_done?.includes(x.id) ? { ...x, status: 'done' as const } : x)) }))
  try { client.setQueryData(key, await ok(api.PATCH('/workspace', { body }))); void refresh('agents', 'approvals', 'drafts', 'audit', ...touches) } catch (e) { client.setQueryData(key, was); notice(notBuilt(e) ? "That can't be changed here yet. Nothing changed." : words(e)) }
}

/* ---------- drafts ---------- */
/** Changes to one draft go one after another, so a slow answer can't undo a newer one. */
const queue = new Map<string, Promise<unknown>>()
function inOrder<T>(id: string, work: () => Promise<T>): Promise<T> {
  const next = (queue.get(id) ?? Promise.resolve()).then(work, work)
  queue.set(id, next.catch(() => {}))
  return next
}
const bench = (id: string, x: Partial<Bench>) => setUi((u) => { const d = draftOf(get(), id); u.bench[id] = { ...(u.bench[id] ?? (d ? benchOf(u, d) : { stage: 'plan', open: null, advanced: false })), ...x } })
async function edit(id: string, body: S['PlanPatch']): Promise<S['Draft'] | null> {
  if (id === PRACTICE) { setUi((u) => { const { guessed: _, ...plan } = body; if (u.practice) { Object.assign(u.practice.draft.plan, plan); u.practice.draft.questions = []; u.practice.draft.blockers = [] } }); return ui.practice?.draft ?? null }
  if (ui.bench[id]?.problem) bench(id, { problem: null })
  const d = await call(() => inOrder(id, () => ok(api.PATCH('/drafts/{id}', { ...byId(id), body }))))
  if (d) put(Q.drafts.queryKey, d)
  return d
}
/** Asks for something about a draft. A refusal stays on its page, because it says what to do first. */
async function onDraft<T>(id: string, work: () => Promise<T>, ...touches: Topic[]): Promise<T | null> {
  bench(id, { problem: null })
  try {
    const out = await allowed(work)
    void refresh(...touches, 'audit')
    return out
  } catch (e) {
    await refresh('drafts')
    if (draftOf(get(), id)) bench(id, { problem: words(e) })
    if (route() !== 'draft-' + id) notice(words(e))
    return null
  }
}
const began = (d: S['Draft'], x: Partial<Bench>) => { put(Q.drafts.queryKey, d); setUi((u) => { u.bench[d.id] = { stage: 'plan', open: d.questions[0] ?? null, advanced: false, ...x } }) }
async function openDraft(body: S['DraftCreate'], x: Partial<Bench>) {
  const d = await call(() => ok(api.POST('/drafts', { body })))
  if (d) { began(d, x); go('draft-' + d.id) }
}
const newUses = (d: S['Draft'], u: Use) => [...d.plan.uses.filter((x) => x.app_id !== u.app_id), u]

/** Every run followed since the page was loaded, once each. When the connection stays away, the list of runs keeps asking instead. */
const followed = new Map<string, AbortController>()
const howItWent = (r: S['Run'], agent: string) => notice(`${agentOf(get(), agent)?.plan.name ?? 'The agent'} finished. ${runWords(r)}.`)
/** Follows a run to its end, word by word, and then says how it went. */
async function follow(run: S['Run'], agent: string) {
  if (followed.has(run.id)) return
  const stop = new AbortController()
  followed.set(run.id, stop)
  setUi((u) => { u.live[run.id] = { agent, status: run.status, text: '' } })
  try {
    for await (const e of runEvents(run.id, stop.signal)) {
      if (e.type === 'done') { stop.abort(); howItWent(e.run, agent); break }
      setUi((u) => { const l = u.live[run.id]; if (!l) return; if (e.type === 'snapshot') { l.text = e.output; l.status = e.status } else if (e.type === 'status') l.status = e.status; else { l.text += e.text; l.status = 'running' } })
    }
  } catch (e) { notice(words(e)) }
  await refresh('runs', 'agents', 'approvals', 'stats', 'ledger')
  setUi((u) => { delete u.live[run.id] })
}

/* ---------- the tour and the Guide ---------- */
const leave = () => setUi((u) => { u.tour.at = null; u.tour.tip = null; u.practice = null; delete u.bench[PRACTICE] })
/** Opens the real page a stop talks about, with something real on it when there is something. */
function visit(p: Place) {
  const s = get(), waiting = s.approvals.filter((x) => x.status === 'waiting')
  const pick = p.sel === 'group' ? waiting.find((x) => x.items) : p.sel ? waiting.find((x) => !x.items && x.check.result !== 'block') : undefined
  const agent = p.to === 'agent-stopped' ? s.agents.find((a) => a.status === 'stopped') : p.to === 'agent-any' ? s.agents[0] : undefined
  const to = p.to.startsWith('agent-') ? (agent ? 'agent-' + agent.id : 'home') : p.to
  setUi((u) => {
    if (p.practice) {
      u.practice = { kind: p.practice, draft: practiceDraft(p.practice) }
      u.bench[PRACTICE] = { stage: p.practice === 'connect' ? 'connect' : u.practice.draft.test ? 'test' : 'plan', open: null, advanced: p.practice === 'advanced' }
    } else u.practice = null
    if (p.tab && agent) u.agentTab[agent.id] = p.tab
    if (p.sel) { u.decided = false; u.sel = pick ? 'a:' + pick.id : null }
  })
  if ((p.sel && !pick) || (p.to.startsWith('agent-') && !agent)) notice("You don't have one of these yet. This is where it will be.")
  go(to)
}

/* ---------- chats ---------- */
/** What is typed in each chat and not said yet. Looking at another page loses nothing. */
const typed = new Map<string, string>()
export const typedIn = (chat: string) => typed.get(chat) ?? ''
const chatOf = (id: string) => client.getQueryData<Chat>(Q.chat(id).queryKey)
const keepMessages = (id: string, ...got: Message[]) => client.setQueryData<Chat>(Q.chat(id).queryKey, (c) => c && putMessages(c, ...got))
/** Chats being listened to. Leaving the page doesn't end it, so whoever left hears when the answer is there. */
const heard = new Map<string, AbortController>()
async function hear(id: string) {
  if (heard.has(id)) return
  const stop = new AbortController()
  heard.set(id, stop)
  try {
    for await (const e of chatEvents(id, stop.signal, (lost) => { if (ui.talk.lost !== lost) setUi((u) => { u.talk.lost = lost }) })) {
      if (e === 'open') await client.fetchQuery({ ...Q.chat(id), staleTime: 0 }).catch(() => {})
      else keepMessages(id, e)
      if (!chatOf(id)?.messages.some(isWorking)) break
    }
  } catch (e) { if (!notBuilt(e)) notice(words(e)) }
  stop.abort()
  // Let go of by someone who signed out or deleted the chat.
  if (heard.get(id) !== stop) return
  heard.delete(id)
  if (ui.talk.lost) setUi((u) => { u.talk.lost = false })
  await refresh('chats', 'approvals', 'drafts')
  const c = chatOf(id)
  if (c && route() !== 'chat-' + id) notice(c.messages.at(-1)?.approval_ids.length ? `Lumenar has a question for you in "${titleOf(c)}".` : `Lumenar answered in "${titleOf(c)}".`)
}
function unhear(id: string) { const x = heard.get(id); heard.delete(id); x?.abort() }
/** Hands over what was said, and makes the chat first when there is none. Trying again sends the same message, never a second one. */
async function deliver(key: string) {
  let at = key
  setUi((u) => { if (u.talk.sending[at]) u.talk.sending[at].no = null; u.talk.asked = at })
  const x = ui.talk.sending[at]
  if (!x) return
  try {
    const out = await allowed(async () => {
      if (at === 'new') {
        const c = await ok(api.POST('/chats'))
        client.setQueryData<Chat>(Q.chat(c.id).queryKey, { ...c, messages: [] })
        put(Q.chats.queryKey, c, true)
        setUi((u) => { if (u.talk.sending.new) u.talk.sending[c.id] = u.talk.sending.new; delete u.talk.sending.new; if (u.talk.asked === 'new') u.talk.asked = c.id })
        at = c.id
        if (route() === 'home') go('chat-' + c.id)
      }
      return ok(api.POST('/chats/{id}/messages', { ...byId(at), body: { text: x.text, client_id: x.client_id } }))
    })
    // Signed out in the meantime: nothing of it belongs on this page any more.
    if (!ui.talk.sending[at]) return
    keepMessages(at, out.message, out.reply)
    setUi((u) => { delete u.talk.sending[at] })
    void refresh('chats')
    // A turn that couldn't start is over already, and says why itself.
    if (isWorking(out.reply)) void hear(at)
  } catch (e) {
    if (!ui.talk.sending[at]) return
    setUi((u) => { u.talk.sending[at].no = no(e) })
    // So the page knows about the pause too, and who can end it.
    if (e instanceof ApiError && e.code === 'paused') void refresh('workspace')
    if (route() !== (at === 'new' ? 'home' : 'chat-' + at)) notice(`${words(e)} Your message is kept in the chat.`)
  }
}
/** Puts the cursor in the box of the page that just opened. */
const inBox = () => void setTimeout(() => document.querySelector<HTMLElement>('[data-tour~=composer] textarea')?.focus(), 60)

/* ---------- everything a person can do ---------- */
export const act = {
  say: (text: string, undo?: () => void) => notice(text, undo),
  /** Only for how this page looks. */
  look: setUi,
  refreshAll: () => client.invalidateQueries(),

  /** Goes back to the list, if the thing that is gone was on the page. */
  leave(r: string) { const here = route() === r; if (r === 'draft-' + PRACTICE) leave(); if (here) go('agents') },
  newAgent() { go('new-agent'); inBox() },
  newChat() { go('home'); inBox() },
  toggleSide: () => setUi((u) => { u.side = !u.side }),

  /* chats */
  keepTyped: (chat: string, text: string) => void (text ? typed.set(chat, text) : typed.delete(chat)),
  /** `chat` is null for a new one. */
  async tell(chat: string | null, text: string) {
    const key = chat ?? 'new', had = ui.talk.sending[key]
    if (!text.trim() || (had && !had.no)) return
    setUi((u) => { u.talk.sending[key] = { text: text.trim(), client_id: crypto.randomUUID(), no: null } })
    await deliver(key)
  },
  tellAgain: (key: string) => deliver(key),
  /** Takes back what didn't go, to change the words. */
  takeBack(key: string) { const x = ui.talk.sending[key]; if (!x) return; typed.set(key, x.text); setUi((u) => { delete u.talk.sending[key] }); inBox() },
  /** The chat on the page: listened to while an answer is being made, and let go of when the list already has the end of it. */
  sawChat(c: Chat) { if (c.messages.some(isWorking)) void hear(c.id); else if (heard.has(c.id)) { unhear(c.id); if (ui.talk.lost) setUi((u) => { u.talk.lost = false }); void refresh('chats') } },
  async stopChat(id: string) { await call(() => ok(api.POST('/chats/{id}/stop', byId(id))).then(() => true)); await client.fetchQuery({ ...Q.chat(id), staleTime: 0 }).catch(() => {}) },
  async renameChat(id: string, title: string) { const c = await call(() => ok(api.PATCH('/chats/{id}', { ...byId(id), body: { title } })), 'chats'); if (c) { put(Q.chats.queryKey, c); client.setQueryData<Chat>(Q.chat(id).queryKey, (x) => x && { ...x, ...c }) } return !!c },
  async deleteChat(id: string) {
    if ((await call(() => ok(api.DELETE('/chats/{id}', byId(id))).then(() => true))) === null) return false
    unhear(id); typed.delete(id); drop(Q.chats.queryKey, id)
    if (route() === 'chat-' + id) go('home', true)
    client.removeQueries({ queryKey: ['chat', id] })
    notice('The chat is deleted.')
    return true
  },

  /* drafts */
  typeJob: (text: string) => setUi((u) => { u.job.text = text; u.job.problem = null }),
  /** A model reads the sentence, which takes a while. Whoever stays goes to the draft; whoever left is told where it is. */
  async describe(text: string) {
    const request = text.trim(), from = route()
    if (!request || ui.job.busy) return
    setUi((u) => { u.job = { text, busy: true, problem: null } })
    try {
      // "At 9" means 9 where this person is, and only the browser knows where that is.
      const d = await allowed(() => ok(api.POST('/drafts', { body: { request, timezone: ZONE } })))
      // Signed out in the meantime: nothing of it belongs on this page any more.
      if (!ui.job.busy) return
      began(d, { stage: 'connect' })
      void refresh('audit')
      setUi((u) => { u.job = { text: '', busy: false, problem: null } })
      if (route() === from) go('draft-' + d.id); else notice(`${d.plan.name} is ready to check. It's under Agents.`)
    } catch (e) {
      if (!ui.job.busy) return
      const again = needsConsent(e) ? (client.getQueryData(Q.consent.queryKey)?.needs_agreement ? 'Read and allow' : null) : e instanceof ApiError && (!e.status || e.status >= 500) ? 'Try again' : null
      setUi((u) => { u.job.busy = false; u.job.problem = { text: words(e), again } })
      if (route() !== from) notice(`${words(e)} Your words are still on the New agent page.`)
    }
  },
  change: (agent: string, advanced = false, stage: 'connect' | 'plan' = 'plan') => openDraft({ agent_id: agent, reason: 'change' }, { stage, advanced }),
  async fix(agent: string) {
    const lost = agentOf(get(), agent)?.stopped?.connection_id
    if (lost && connOf(get(), lost)) return act.reconnect(lost)
    // Nothing in its steps is wrong, so there is nothing to change or test.
    if (agentOf(get(), agent)?.stopped?.code === 'personal_accounts_off') return go('connections')
    if (agentOf(get(), agent)?.stopped?.code === 'budget_reached') { act.agentTab(agent, 'settings'); return go('agent-' + agent) }
    await openDraft({ agent_id: agent, reason: 'fix' }, {})
  },
  ask: (id: string, q: Question | null) => bench(id, { open: q }),
  async answer(id: string, body: S['PlanPatch'], guessed?: string) {
    const d = await edit(id, guessed ? { ...body, guessed: [guessed] } : body)
    if (d) bench(id, { open: d.questions[0] ?? null, stage: 'plan' })
  },
  async dropExtra(id: string, x: string) { const d = draftOf(get(), id); if (d) await edit(id, { recipients: { ...d.plan.recipients, extra: d.plan.recipients.extra.filter((y) => y !== x) } }) },
  /** Null when the plan was changed, or else why not. */
  async sayChange(id: string, text: string): Promise<string | null> {
    const before = draftOf(get(), id)
    if (id === PRACTICE || !before) return null
    try {
      const d = await allowed(() => inOrder(id, () => ok(api.POST('/drafts/{id}/say', { ...byId(id), body: { text } }))))
      put(Q.drafts.queryKey, d)
      bench(id, { open: d.questions[0] ?? null, stage: 'plan', problem: null })
      const { name, schedule, recipients } = before.plan
      notice('Changed the plan.', () => void edit(id, { name, schedule, recipients }))
      return null
    } catch (e) {
      if (route() !== 'draft-' + id) notice(words(e))
      return words(e)
    }
  },
  async rename(id: string, name: string) { const d = draftOf(get(), id); if (d && name.trim() && name.trim() !== d.plan.name) await edit(id, { name: name.trim() }) },
  advanced: (id: string, on: boolean) => bench(id, { advanced: on }),
  edit,
  stage: (id: string, to: 'connect' | 'plan') => { bench(id, { problem: null, stage: to, open: to === 'plan' ? (draftOf(get(), id)?.questions[0] ?? null) : null }); setUi((u) => { u.connected = null }) },
  async test(id: string) {
    if (id === PRACTICE) return visit({ to: 'draft-practice', at: 'tests', practice: 'test' })
    const d = await onDraft(id, () => inOrder(id, () => ok(api.POST('/drafts/{id}/test', byId(id)))))
    if (d) { put(Q.drafts.queryKey, d); bench(id, { stage: 'test', open: null }) }
  },
  async turnOn(id: string) {
    if (id === PRACTICE) return notice('This is a practice agent, so nothing is turned on.')
    const was = draftOf(get(), id), a = await onDraft(id, () => ok(api.POST('/drafts/{id}/publish', byId(id))), 'versions', 'runs', 'approvals')
    if (!a) return
    put(Q.agents.queryKey, a)
    setUi((u) => { u.justOn = a.id; u.agentTab[a.id] = 'runs'; delete u.bench[id] })
    go('agent-' + a.id, true)
    drop(Q.drafts.queryKey, id)
    notice(was?.reason === 'fix' ? `${a.plan.name} is back on.` : was?.reason === 'change' ? `Version ${a.version} is on.` : `${a.plan.name} is on.`)
  },
  async discard(id: string) {
    if (id === PRACTICE) return act.leave('draft-' + id)
    if ((await call(() => ok(api.DELETE('/drafts/{id}', byId(id))).then(() => true))) === null) return
    act.leave('draft-' + id)
    drop(Q.drafts.queryKey, id)
  },
  compare: (id: string) => ok(api.POST('/drafts/{id}/compare', byId(id))).then((r) => r.data),

  /* agents */
  clearJustOn: () => { if (ui.justOn) setUi((u) => { u.justOn = null }) },
  agentTab: (id: string, t: string) => setUi((u) => { u.agentTab[id] = t }),
  async does(id: string, action: 'pause' | 'resume' | 'ask-again' | 'learn-style' | 'forget-style') {
    const a = await onAgent(() => ok(api.POST('/agents/{id}/{action}', { params: { path: { id, action } } })), 'approvals')
    if (a && action === 'pause') notice(`${a.plan.name} is paused.`, () => void act.does(id, 'resume'))
  },
  async runNow(id: string) {
    const r = await call(() => ok(api.POST('/agents/{id}/runs', { params: { path: { id }, header: { 'Idempotency-Key': crypto.randomUUID() } } })), 'runs', 'agents')
    if (r) { act.agentTab(id, 'runs'); void follow(r, id) }
  },
  /** The list of runs is the other way to hear about one: picks up what was already running, and lets go of what ended while its words were held up on the way. */
  sawRuns(agent: string, runs: S['Run'][]) {
    for (const r of runs) {
      if (r.status === 'queued' || r.status === 'running') void follow(r, agent)
      else if (ui.live[r.id] && !moving(r) && !followed.get(r.id)?.signal.aborted) {
        // The page doesn't wait for the stream to let go: that can take a while when it hangs.
        followed.get(r.id)?.abort()
        setUi((u) => { delete u.live[r.id] })
        howItWent(r, agent)
        void refresh('agents', 'approvals', 'stats', 'ledger')
      }
    }
  },
  async cancelRun(id: string) { await call(() => ok(api.POST('/runs/{id}/cancel', byId(id))), 'runs') },
  async deleteAgent(id: string) {
    const name = agentOf(get(), id)?.plan.name
    if ((await call(() => ok(api.DELETE('/agents/{id}', byId(id))).then(() => true), 'approvals')) === null) return
    act.leave('agent-' + id)
    drop(Q.agents.queryKey, id)
    notice(`${name} is deleted.`)
  },
  async restore(id: string, version: number) { const a = await onAgent(() => ok(api.POST('/agents/{id}/versions/{version}/restore', { params: { path: { id, version } } })), 'versions', 'approvals'); if (a) notice(`Back to version ${version}, saved as version ${a.version}.`) },
  async budget(id: string, budget_usd: number | null) { await onAgent(() => ok(api.PUT('/agents/{id}/budget', { ...byId(id), body: { budget_usd } }))) },
  async share(id: string, person_id: string, role: S['ShareRole']) { await onAgent(() => ok(api.PUT('/agents/{id}/shares/{person_id}', { params: { path: { id, person_id } }, body: { role } }))) },
  async unshare(id: string, person_id: string) { await onAgent(() => ok(api.DELETE('/agents/{id}/shares/{person_id}', { params: { path: { id, person_id } } }))) },
  async saveTemplate(agent_id: string) { if (await call(() => ok(api.POST('/templates', { body: { agent_id } })), 'templates')) notice('Saved to Templates for your team.') },

  /* inbox */
  select: (key: string | null) => setUi((u) => { u.sel = key }),
  keepEdit: (id: string, text: string | null) => setUi((u) => { if (text === null) delete u.edits[id]; else u.edits[id] = text }),
  decided: (on: boolean) => setUi((u) => { u.decided = on; u.sel = null }),
  /** Answers whether the server took it. */
  async decide(id: string, body: Omit<S['Decision'], 'revision'>) {
    const p = approvalOf(get(), id)
    if (!p) return false
    // Kept open from the start, so if someone else answered first, their answer is what you see next.
    setUi((u) => { u.sel = 'a:' + id })
    const out = await onApproval(() => ok(api.POST('/approvals/{id}/decision', { params: { path: { id }, header: { 'Idempotency-Key': crypto.randomUUID() } }, body: { ...body, revision: p.revision } })))
    if (out && body.action === 'reject') notice(`Nothing was ${verbs(out.recipients).sent}.`)
    return !!out
  },
  async undo(id: string) { const p = await onApproval(() => ok(api.POST('/approvals/{id}/undo', byId(id)))); if (p) { setUi((u) => { u.sel = 'a:' + id }); notice(`Taken back. Nothing was ${verbs(p.recipients).sent}.`) } },
  /** The undo time is over and the question left the open list. Only the server knows what became of it, so nothing is called sent before it says so. */
  async settled(id: string, label: string) {
    await refresh('approvals', 'agents', 'runs')
    const p = approvalOf(get(), id)
    notice(p?.status === 'sent' ? `${verbs(p.recipients).did}: ${label}.` : p?.status === 'not_sent' ? notSentWords(p) : 'That question is no longer waiting. Look under Decided in Needs you to see what happened to it.')
  },
  async sendNow(id: string) { await onApproval(() => ok(api.POST('/approvals/{id}/send', byId(id)))) },

  /* company */
  rules,
  async pauseAll(reason: string) { const w = await call(() => ok(api.PUT('/workspace/pause', { body: { reason } })), 'agents', 'approvals'); if (w) client.setQueryData(Q.workspace.queryKey, w) },
  async resumeAll() { const w = await call(() => ok(api.DELETE('/workspace/pause')), 'agents', 'approvals'); if (w) client.setQueryData(Q.workspace.queryKey, w) },
  async setRole(id: string, role: S['Role']) { await call(() => ok(api.PATCH('/people/{id}', { ...byId(id), body: { role } })), 'people', 'me') },
  /** Throws, so the form can show what is wrong next to the field. An invite can be kept although its email didn't go out, so the list is asked for again either way. */
  async invite(email: string, role: S['Role']) { try { await ok(api.POST('/people', { body: { email, role } })) } finally { void refresh('people', 'audit') } notice(`Invite sent to ${email}.`) },
  async removeInvite(id: string, email: string) { if (await call(() => ok(api.DELETE('/people/{id}', byId(id))).then(() => true), 'people')) notice(`The invite for ${email} is taken back.`) },
  /** Throws, like an invite. Connecting turns nothing on by itself. */
  async connectChannel(kind: 'slack' | 'teams', to: string) {
    client.setQueryData(Q.channels.queryKey, await ok(kind === 'slack' ? api.PUT('/me/notification-channels/slack', { body: { member_id: to } }) : api.PUT('/me/notification-channels/teams', { body: { webhook_url: to } })))
    notice(`${kind === 'slack' ? 'Slack' : 'Teams'} is connected. Now tick what should go there.`)
  },
  async disconnectChannel(kind: 'slack' | 'teams') { await call(() => ok(kind === 'slack' ? api.DELETE('/me/notification-channels/slack') : api.DELETE('/me/notification-channels/teams')), 'channels', 'me') },
  /** Moves to the company's workspace. Null when it worked, or else why not. Everything else on the page belonged to the old one. */
  async join(domain: string): Promise<string | null> {
    try { client.setQueryData(Q.me.queryKey, await ok(api.POST('/workspace/join', { body: { domain } }))) } catch (e) { return notBuilt(e) ? "That isn't possible here yet. Nothing changed." : words(e) }
    await client.resetQueries({ predicate: (q) => q.queryKey[0] !== 'me' })
    return null
  },
  /** Out of the company, to a workspace of one's own. Null when it worked. */
  async leaveCompany(): Promise<No | null> {
    try { client.setQueryData(Q.me.queryKey, await ok(api.POST('/workspace/leave'))) } catch (e) {
      // It worked before and only the answer got lost, or it was done in another window.
      if (!(e instanceof ApiError) || e.code !== 'personal_workspace') return no(e)
      await client.refetchQueries({ queryKey: Q.me.queryKey })
    }
    await client.resetQueries({ predicate: (q) => q.queryKey[0] !== 'me' })
    notice('You work on your own now.')
    return null
  },
  async removeMember(id: string, name: string): Promise<No | null> {
    const out = await attempt(() => ok(api.DELETE('/people/{id}', byId(id))), 'people', 'teams', 'agents')
    if (!out) notice(`${name} is removed.`)
    return out
  },
  async updateMe(body: S['MePatch']): Promise<void> {
    const was = client.getQueryData(Q.me.queryKey)
    client.setQueryData(Q.me.queryKey, (m) => m && ({ ...m, ...body } as S['Me']))
    try { client.setQueryData(Q.me.queryKey, await ok(api.PATCH('/me', { body }))) } catch (e) {
      client.setQueryData(Q.me.queryKey, was)
      // A zone the server doesn't know must not stop the rest from being saved.
      if (body.timezone && e instanceof ApiError && e.fields.timezone) { const { timezone: _, ...rest } = body; return act.updateMe(rest) }
      if (!notBuilt(e)) return notice(words(e))
      notice("That wasn't saved. Your server can't keep it yet.")
      if (body.job || body.onboarded) setUi((u) => { u.welcomed = true })
    }
  },

  /* consent */
  openConsent: () => void askConsent(),
  closeConsent: () => answered(false),
  /** Throws, so the notice can show what is wrong. */
  async agree(body: S['Agreement']) { client.setQueryData(Q.consent.queryKey, await ok(api.POST('/consent', { body }))); void refresh('me', 'drafts', 'agents'); answered(true) },
  async allow(purpose: string, on: boolean) { const c = await call(() => ok(api.PUT('/consent/{purpose}', { params: { path: { purpose } }, body: { on } }))); if (c) client.setQueryData(Q.consent.queryKey, c) },

  /* connections */
  /** Leaves for the sign-in page. The server brings the person straight back to where they were. */
  async signInTo(x: { app: string; owner: 'me' | 'company'; tools: string[]; conn?: string; draft?: string }) {
    if (x.draft === PRACTICE) return notice('This is a practice agent, so nothing is connected.')
    const s = get(), app = appOf(s, x.app)
    if (!app || (!x.conn && !mayConnect(s, app, x.owner))) return notice('Only an admin can connect that. You can ask from here.')
    const r = await call(() => ok(api.POST('/connections', { body: { app_id: x.app, owner: x.owner, tools: x.tools, connection_id: x.conn, draft_id: x.draft, return_to: pathOf(route()) } }))
      .catch((e) => { throw notBuilt(e) ? new ApiError(e.status, `Connecting ${app.name} from this page isn't possible yet. Nothing changed.`) : e }))
    if (!r) return
    if (r.redirect_url) open(r.redirect_url)
    else await refresh('connections', 'drafts', 'agents', 'requests')
  },
  async reconnect(id: string) {
    const c = connOf(get(), id)
    if (!c || !mayManage(get(), c)) return notice('Only an admin can reconnect a company account.')
    await act.signInTo({ app: c.app_id, owner: c.owner ? 'me' : 'company', tools: c.tools, conn: c.id })
  },
  /** Reads the answer the server put in the address, once. */
  cameBack() {
    const q = search(), how = q.get('connected')
    if (how !== 'ok' && how !== 'cancelled' && how !== 'failed') return
    const app = appOf(get(), q.get('app') ?? '')?.name ?? 'The app'
    open(pathOf(route()), true)
    // The page was loaded again on the way, so the draft has to be told to show the step the person left from.
    if (route().startsWith('draft-')) bench(route().slice(6), { stage: 'connect', open: null })
    setUi((u) => { u.connected = how === 'ok' ? null : { app, how } })
    if (how === 'ok') notice(`${app} is connected.`)
    else if (!route().startsWith('draft-')) notice(how === 'cancelled' ? `You cancelled the ${app} sign-in. Nothing changed.` : `${app} didn't connect. Nothing changed. Try again.`)
    void refresh('connections', 'drafts', 'agents', 'requests')
  },
  /** Signs an account out. Every agent that used it stops, and nothing it was about to send goes. */
  async disconnect(id: string) { await call(() => ok(api.DELETE('/connections/{id}', byId(id))), 'connections', 'agents', 'approvals', 'drafts') },
  personalAccounts: (on: boolean) => rules({ policies: { personal_accounts: on } }, 'connections'),
  /** Which account this draft uses for an app. An app the job doesn't need is an extra, with only its look-up tools on. */
  async useAccount(draft: string, conn: string) {
    const s = get(), d = draftOf(s, draft), c = connOf(s, conn)
    if (!d || !c || !accountsFor(s, c.app_id).includes(c)) return
    const need = needs(s, d.plan).find((n) => n.app === c.app_id), had = d.plan.uses.find((u) => u.app_id === c.app_id)
    const looks = appOf(s, c.app_id)!.tools.filter((t) => t.does === 'look' && c.tools.includes(t.name)).map((t) => t.name)
    await edit(draft, { uses: newUses(d, { connection_id: c.id, app_id: c.app_id, tools: had?.tools ?? need?.tools ?? looks, extra: !need }) })
  },
  async setTools(draft: string, app: string, tools: string[]) { const d = draftOf(get(), draft), u = d?.plan.uses.find((x) => x.app_id === app); if (d && u) await edit(draft, { uses: newUses(d, { ...u, tools }) }) },
  async dropApp(draft: string, app: string) { const d = draftOf(get(), draft); if (d) await edit(draft, { uses: d.plan.uses.filter((u) => u.app_id !== app) }) },
  /** Where the data is, when the request didn't say. With only one thing to read there, that is chosen too. */
  async pickApp(draft: string, app: string) { bench(draft, { app }); const all = get().sources.filter((x) => x.app_id === app); if (all.length === 1) await edit(draft, { source_id: all[0].id }) },
  async askFor(x: { app_id?: string; url?: string }, reason: string) { if (await call(() => ok(api.POST('/requests', { body: { kind: 'app', reason, ...x } })), 'requests')) notice("Asked your admin. We'll tell you when it's ready.") },
  async requestException(agent_id: string, reason: string) { if (await call(() => ok(api.POST('/requests', { body: { kind: 'held_data', agent_id, reason } })), 'requests')) notice('Request sent to your admin.') },
  async answerRequest(id: string, status: 'allowed_once' | 'allowed' | 'declined') { const q = await call(() => ok(api.PATCH('/requests/{id}', { ...byId(id), body: { status } })), 'requests'); if (q) notice(`${{ allowed_once: 'Allowed once', allowed: 'Allowed', declined: 'Declined' }[status]}. ${q.by.name} was told.`) },
  /** Throws, so the form can show what is wrong with the link. */
  async inspect(url: string) { const a = await ok(api.POST('/apps', { body: { url } })); void refresh('apps'); return a },
  async approveApp(app: S['App'], tools: string[]) { if (await call(() => ok(api.PUT('/apps/{id}/approval', { ...byId(app.id), body: { tools } })), 'apps', 'connections', 'requests')) notice(`${app.name} is approved.${app.auth === 'none' ? '' : ' It still needs an account.'}`) },
  async unapprove(id: string) { await call(() => ok(api.DELETE('/apps/{id}/approval', byId(id))), 'apps', 'connections', 'agents') },

  /* keys */
  /** Throws, so the form can show it. The secret goes straight to the page and is never kept. */
  async createKey(name: string) { const r = await ok(api.POST('/inferstack/keys', { body: { name } })); void refresh('keys', 'audit'); return r },
  async revokeKey(id: string) { await call(() => ok(api.DELETE('/inferstack/keys/{id}', byId(id))), 'keys') },

  /* the person's own assistant. Each answers null when it worked, or else why not. */
  async buildBrief() {
    const was = client.getQueryData(Q.brief.queryKey)?.brief?.generated_at ?? null
    return attempt(async () => { await ok(api.POST('/brief/refresh')); setUi((u) => { u.building = { was, at: Date.now() } }) }, 'brief')
  },
  briefDone: () => { if (ui.building) setUi((u) => { u.building = null }) },
  answerMeeting: (id: string, answer: 'accept' | 'decline') => begin('answer', id, answer, (header) => api.POST('/meetings/{id}/answer', { params: { path: { id }, header }, body: { answer } })),
  newTimes: (id: string) => begin('new_times', id, null, (header) => api.POST('/meetings/{id}/new-times', { params: { path: { id }, header } })),
  async prepare(id: string, title: string) {
    if (ui.preparing.includes(id)) return null
    const from = route()
    setUi((u) => { u.preparing.push(id) })
    const out = await attempt(() => ok(api.POST('/meetings/{id}/prep', byId(id))), 'meetings')
    if (!ui.preparing.includes(id)) return null
    setUi((u) => { u.preparing = u.preparing.filter((x) => x !== id) })
    if (route() !== from) notice(out ? out.text : `You can read up on "${title}" now, under Meetings.`)
    return out
  },
  closeFollowUp: (id: string, status: 'done' | 'dismissed') => attempt(() => ok(api.PATCH('/follow-ups/{id}', { ...byId(id), body: { status } })), 'follow-ups'),
  writeDocument: (body: { kind: S['DocumentKind']; topic: string; web_research: boolean }) => begin('document', null, body, (header) => api.POST('/documents', { params: { header }, body })),
  shareDocument: (id: string, body: { emails: string[]; access: S['Access'] }) => begin('share', id, body, (header) => api.POST('/documents/{id}/shares', { params: { path: { id }, header }, body })),
  /** A task went on, so what it is about may look different now. */
  taskMoved: () => void refresh('approvals', 'meetings', 'documents'),
  clearTask: (id: string) => setUi((u) => { u.tasks = u.tasks.filter((t) => t.id !== id) }),
  /** Opens one question on its own page. It may be newer than the list this page has. */
  async openQuestion(id: string) { await refresh('approvals'); setUi((u) => { u.decided = false; u.sel = 'a:' + id }); go('approvals') },
  learnStyle: (on: boolean) => attempt(async () => client.setQueryData(Q.consent.queryKey, await ok(api.PUT('/consent/{purpose}', { params: { path: { purpose: 'voice' } }, body: { on } }))), 'writing-style'),
  async learnNow() {
    if (ui.learning) return null
    const from = route()
    setUi((u) => { u.learning = true })
    const out = await attempt(async () => client.setQueryData(Q.writingStyle.queryKey, await ok(api.POST('/writing-style/learn'))), 'writing-style')
    if (!ui.learning) return null
    setUi((u) => { u.learning = false })
    if (route() !== from) notice(out ? out.text : "Lumenar learned how you write. It's in Settings, under Writing style.")
    return out
  },
  forgetNote: (id: string) => attempt(() => ok(api.DELETE('/writing-style/notes/{id}', byId(id))), 'writing-style'),
  setHours: (h: { start: string; end: string; days: number[] }) => onRules(() => ok(api.PUT('/my-rules/hours', { body: { ...h, timezone: ZONE } }))),
  /** Changes on screen at once, and goes back if the server says no. */
  setMyRule(action: string, effect: S['PolicyChoice'], limits: S['Limits']) {
    const sent = effect === 'allow' ? limitsOf(limits) : {}
    client.setQueryData(Q.myRules.queryKey, (r) => r && { ...r, rules: r.rules.map((x) => (x.action === action ? { ...x, effect, source: 'you' as const, limits } : x)) })
    return onRules(() => ok(api.PUT('/my-rules/{action}', { params: { path: { action } }, body: { effect, ...(Object.keys(sent).length ? { limits: sent } : {}) } })))
  },
  resetMyRule: (action: string) => onRules(() => ok(api.DELETE('/my-rules/{action}', { params: { path: { action } } }))),
  typeRules: (text: string) => setUi((u) => { u.say.text = text; u.say.no = null }),
  async readRules() {
    const text = ui.say.text.trim(), from = route()
    if (!text || ui.say.busy) return
    setUi((u) => { u.say = { ...u.say, busy: true, no: null, found: null } })
    let found: S['UnderstoodRules'] | null = null
    const out = await attempt(async () => { found = await ok(api.POST('/my-rules/prompts', { body: { text } })) })
    // Signed out in the meantime: nothing of it belongs on this page any more.
    if (!ui.say.busy) return
    setUi((u) => { u.say = { ...u.say, busy: false, no: out, found } })
    if (route() !== from) notice(out ? out.text : "Lumenar read your rules. Check them in Settings, under My rules. Nothing changed yet.")
  },
  async decideRules(action: 'confirm' | 'discard') {
    const id = ui.say.found?.id
    if (!id) return
    const out = await onRules(() => ok(api.POST('/my-rules/prompts/{id}/decision', { ...byId(id), body: { action } })))
    const over = !out || out.status === 404 || out.status === 409
    setUi((u) => { u.say = { text: out || action === 'discard' ? u.say.text : '', busy: false, no: out, found: over ? null : u.say.found } })
    if (!out) notice(action === 'confirm' ? 'Your rules are set.' : 'Nothing was changed.')
  },
  addPerson: (email: string, name: string) => onPeople(() => ok(api.POST('/important-people', { body: { email, ...(name ? { name } : {}) } }))),
  answerPerson: (id: string, status: 'active' | 'dismissed') => onPeople(() => ok(api.PATCH('/important-people/{id}', { ...byId(id), body: { status } }))),
  removePerson: (id: string) => attempt(() => ok(api.DELETE('/important-people/{id}', byId(id))), 'important-people'),
  async findPeople() {
    let added = 0
    const out = await onPeople(async () => { const r = await ok(api.POST('/important-people/suggestions')); added = r.added; return r })
    if (!out) notice(added ? `${added} new ${added === 1 ? 'suggestion' : 'suggestions'}.` : 'Nobody new to suggest.')
    return out
  },

  /* tour and Guide */
  tour(at: number | null) {
    if (at === null || at >= TOUR.length) { leave(); if (!get().me.onboarded && !ui.welcomed) void act.updateMe({ onboarded: true }); return go('home') }
    setUi((u) => { u.tour.at = at; u.tour.tip = null })
    visit(TOUR[at].place)
  },
  showMe(id: string) {
    setUi((u) => { u.tour.at = null; u.tour.tip = id; if (!u.tour.done.includes(id)) u.tour.done.push(id) })
    visit(GUIDE.find((g) => g.id === id)!.place)
  },
  tipDone(back: boolean) { const practice = route() === 'draft-' + PRACTICE; leave(); if (back || practice) go('guide') },

  /* the person's own data */
  /** Saves an answer of the server as a file. */
  async download(path: string, file: string, type: string) {
    try {
      const res = await request(new Request(BASE + path, { headers: { Accept: type }, credentials: 'same-origin' }))
      if (!res.ok) throw await toError(res)
      const url = URL.createObjectURL(await res.blob())
      Object.assign(document.createElement('a'), { href: url, download: file }).click()
      URL.revokeObjectURL(url)
    } catch (e) { notice(words(e)) }
  },
  /** Deletes everything about this person. Null when it went through, or else why not. */
  async deleteMe(): Promise<string | null> {
    let sent = false
    try {
      const { id, confirm_token } = await ok(api.POST('/me/deletion'))
      // The session can end before the answer is here, so the sign-in page has to know by then.
      setUi((u) => { u.gone = 'Your data is being deleted. This can take up to 2 minutes.' })
      sent = true
      const { message } = await ok(api.POST('/me/deletion/confirm', { body: { id, confirm_token } }))
      leftThisPage()
      setUi((u) => { u.gone = message })
      return null
    } catch (e) {
      // Without an answer nobody knows here how far it got, so it says that and looks whether the session is still there.
      const unsure = sent && !(e instanceof ApiError && e.status >= 400 && e.status < 500) ? "Lumenar didn't answer, so we can't say whether everything was deleted. If you are signed out, it has started." : null
      setUi((u) => { u.gone = unsure })
      if (unsure) void refresh('me')
      return unsure ?? words(e)
    }
  },

  /* signing in */
  async signIn(provider: Provider) {
    if (!demo) return location.assign(`${PREFIX}/auth/${provider}/start?return_to=${encodeURIComponent(pathOf(route()))}`)
    setUi((u) => { u.gone = null })
    demo.signIn()
    await client.resetQueries()
  },
  /** The next two give back what went wrong, or null. */
  async askCode(email: string) {
    try { await ok(api.POST('/auth/email', { body: { email } })); return null } catch (e) { return words(e) }
  },
  async checkCode(code: string) {
    try { await ok(api.POST('/auth/email/check', { body: { code } })) } catch (e) { return words(e) }
    setUi((u) => { u.gone = null })
    if (search().has('signin')) history.replaceState(null, '', pathOf(route()))
    await client.resetQueries()
    return null
  },
  async signOut() {
    try { await ok(api.POST('/auth/logout')) } catch (e) { return notice(words(e)) }
    leftThisPage()
  },
}
/** Nothing of one person's work stays on the page for the next. */
function leftThisPage() {
  answered(false)
  presses.clear()
  typed.clear();
  [...heard.keys()].forEach(unhear)
  setUi((u) => { Object.assign(u, structuredClone({ ...blank, theme: u.theme, side: u.side, gone: u.gone })) })
  client.removeQueries({ predicate: (q) => q.queryKey[0] !== 'me' })
  void client.resetQueries({ queryKey: ['me'] })
}
onSignedOut(() => { if (client.getQueryData(Q.me.queryKey)) leftThisPage() })

/** Someone said yes, but it didn't work. */
export const notSentWords = (p: Pick<S['Approval'], 'reason' | 'recipients'>) => { const v = verbs(p.recipients); return `${v.not}. ${p.reason ?? v.failed}` }
/** What is about to go, in words, for the undo bar. */
export function goingWords(s: State, p: S['Approval']) {
  if (!isMessage(p.recipients)) return p.question.replace(/\?$/, '')
  const going = p.items?.filter((i) => i.status === 'sending')
  return !going ? `email to ${toText(s, p.recipients)}` : going.length === 1 ? `1 message to ${going[0].name}` : `${going.length} messages`
}
