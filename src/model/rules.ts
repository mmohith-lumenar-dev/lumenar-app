/* Who may reach what, and what may leave. The mock server decides with these. The app only uses them to explain. */
import type { Schemas } from '../api/client'

export type App = Schemas['App']
export type Tool = Schemas['Tool']
export type Connection = Schemas['Connection']
export type Plan = Schemas['Plan']
export type Use = Schemas['Use']
export type Check = Schemas['Check']
export type Recipients = Schemas['Recipients']
export type World = {
  me: Pick<Schemas['Me'], 'id' | 'role' | 'company'>; workspace: Schemas['Workspace']
  sources: Schemas['Source'][]; teams: Schemas['Team'][]; apps: App[]; connections: Connection[]
}
const by = <T extends { id: string }>(list: T[], id: string | null | undefined) => list.find((x) => x.id === id)
export const sourceOf = (w: Pick<World, 'sources'>, id: string | null) => by(w.sources, id)
export const teamOf = (w: Pick<World, 'teams'>, id: string | null) => by(w.teams, id)
export const appOf = (w: Pick<World, 'apps'>, id: string) => by(w.apps, id)
export const connOf = (w: Pick<World, 'connections'>, id: string | undefined) => by(w.connections, id)
export const isAdmin = (w: Pick<World, 'me'>) => w.me.role === 'admin'

/* ---------- who gets it ---------- */
/** How many people one message reaches. Null when each customer gets their own. */
export function headcount(w: Pick<World, 'teams'>, to: Recipients): number | null {
  const t = teamOf(w, to.team_id)
  return t?.kind === 'customers' ? null : (t?.members.length ?? 0) + to.extra.length
}
const teamText = (t: Schemas['Team']) => (t.kind === 'team' ? `${t.name} (${t.members.length})` : t.name)
export const toText = (w: Pick<World, 'teams'>, to: Recipients) => { const t = teamOf(w, to.team_id); return [...(t ? [teamText(t)] : []), ...to.extra].join(' + ') }
export function audience(w: Pick<World, 'teams'>, to: Recipients) {
  const n = headcount(w, to), t = teamOf(w, to.team_id)
  return n === null ? 'each customer' : !n ? 'nobody yet' : n === 1 && t?.kind === 'me' ? 'only me' : `${n} ${n === 1 ? 'person' : 'people'}`
}
/** Some approvals are not messages, such as answering a meeting or moving a file. Those have nobody to send to. */
export const isMessage = (to: Recipients) => !!to.team_id || to.extra.length > 0
/** Some messages can only be sent or refused as they are, such as a suggested meeting time. The server says which. */
export const canEdit = (p: { recipients: Recipients; editable?: boolean }) => isMessage(p.recipients) && p.editable !== false
const SEND = { did: 'Sent', not: 'Not sent', sent: 'sent', soon: 'Sending', failed: 'Sending failed, and nobody got it.', no: "Don't send", now: 'Send now' }
const DO: typeof SEND = { did: 'Done', not: 'Not done', sent: 'done', soon: 'Happening', failed: "It didn't work.", no: "Don't do it", now: 'Do it now' }
/** A message is sent. Anything else is done, and must never read as sent. */
export const verbs = (to: Recipients) => (isMessage(to) ? SEND : DO)
type Known = { people?: { name: string; email: string }[] }
/** The one person a message goes to: the first name of someone we know, the whole name when two share it, or else the address. Never a name guessed from an address. */
export function onlyOne(w: Pick<World, 'teams'> & Known, to: Recipients): string | null {
  if (headcount(w, to) !== 1) return null
  const m = teamOf(w, to.team_id)?.members[0], email = (m?.email ?? to.extra[0]).toLowerCase(), people = w.people ?? []
  const name = (m?.name ?? people.find((p) => p.email.toLowerCase() === email)?.name)?.trim()
  if (!name || name.includes('@')) return m?.email ?? to.extra[0]
  const first = name.split(/\s+/)[0]
  return people.some((p) => p.email.toLowerCase() !== email && p.name.trim().split(/\s+/)[0].toLowerCase() === first.toLowerCase()) ? name : first
}
export const sendLabel = (w: Pick<World, 'teams'> & Known, to: Recipients) => (!isMessage(to) ? 'Approve' : audience(w, to) === 'only me' ? 'Send to me' : `Send to ${onlyOne(w, to) ?? audience(w, to)}`)

const inside = (w: Pick<World, 'me'>, x: string) => x.toLowerCase().endsWith('@' + w.me.company.domain)
const andList = (x: string[]) => x.join(' and ')
/** Whether these people may be written to. `addresses` are the real ones of a message to customers. Says nothing about the words; the server checks those too. */
export function checkPeople(w: World, to: Recipients, addresses: string[] = [], standing = false): Check {
  const { policies: P, block_unknown_addresses, allowed_addresses, max_people_per_message: max } = w.workspace
  const no = (reason: string, bad: string[] = []): Check => ({ result: 'block', reason, addresses: bad })
  if (P.send === 'block') return no('Your company blocks agents from sending anything.')
  const customers = teamOf(w, to.team_id)?.kind === 'customers'
  // Customers come from the company's own records, so only people typed in by hand have to be on the list.
  const strangers = block_unknown_addresses ? to.extra.filter((x) => !inside(w, x) && !allowed_addresses.includes(x.toLowerCase())) : []
  if (strangers.length) return no(`${andList(strangers)} ${strangers.length > 1 ? 'are' : 'is'} outside your company, and nobody has added ${strangers.length > 1 ? 'them' : 'it'} to the allowed list.`, strangers)
  const broken = addresses.filter((x) => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x))
  if (broken.length) return no(`${andList(broken)} isn't a working email address.`, broken)
  const leaves = customers || to.extra.some((x) => !inside(w, x)) || addresses.some((x) => !inside(w, x))
  if (P.share_outside === 'block' && leaves) return no('Your company blocks agents from sending outside the company.')
  const n = headcount(w, to) ?? 0
  if (n > max) return no(`${n} people is over your company's limit of ${max} per message.`)
  if (standing && P.standing_yes) return { result: 'allow', reason: null, addresses: [] }
  return { result: P.send === 'allow' && !(P.share_outside === 'ask' && leaves) ? 'allow' : 'ask', reason: null, addresses: [] }
}

/* ---------- apps and accounts ---------- */
export const isApproved = (a: App) => a.kind === 'app' || a.approved_tools !== null
/** The most anyone may use from this app. Plugins and MCP servers offer nothing until an admin approves them. */
export const offered = (a: App) => (a.kind === 'app' ? a.tools.map((t) => t.name) : (a.approved_tools ?? []))
export const blockedTools = (a: App) => a.tools.filter((t) => t.rule === 'block').map((t) => t.name)
export const ownerWords = (w: Pick<World, 'me'>, c: Pick<Connection, 'owner'>) => (!c.owner ? 'Company account' : c.owner.id === w.me.id ? 'Your account' : `${c.owner.name}'s account`)
export const mayConnect = (w: World, a: App, owner: 'me' | 'company') => isApproved(a) && (owner === 'company' ? isAdmin(w) : w.workspace.policies.personal_accounts && a.auth !== 'none')
export const mayManage = (w: Pick<World, 'me'>, c: Connection) => (c.owner ? c.owner.id === w.me.id : isAdmin(w))
/** Accounts this person may give to an agent. */
export const accountsFor = (w: World, app: string) => w.connections.filter((c) => c.app_id === app && (!c.owner || (c.owner.id === w.me.id && w.workspace.policies.personal_accounts)))

export type Need = { app: string; tools: string[]; why: string }
export function needs(w: Pick<World, 'sources'>, p: Pick<Plan, 'source_id' | 'sends'>): Need[] {
  const s = sourceOf(w, p.source_id)
  const read = s && { app: s.app_id, tools: [s.read_tool], why: `To read ${s.name === 'HubSpot' ? 'your leads' : `the ${s.name}`}` }, send = p.sends && { app: 'mail', tools: ['Send email'], why: 'To send it' }
  // One account can do both, and then it is asked for once.
  if (read && send && read.app === send.app) return [{ app: read.app, tools: [...new Set([...read.tools, ...send.tools])], why: `${read.why} and to send it` }]
  return [read, send].filter((x) => !!x)
}
/** Tools the agent can really use right now. The account, the approval and the company rules can only take away. */
export function granted(w: World, u: Use): string[] {
  const c = connOf(w, u.connection_id), a = appOf(w, u.app_id)
  if (!c || !a || c.status !== 'on' || (c.owner && !w.workspace.policies.personal_accounts)) return []
  const max = offered(a), no = blockedTools(a)
  return u.tools.filter((n) => c.tools.includes(n) && max.includes(n) && !no.includes(n))
}
export type AccessState = 'ok' | 'none' | 'off' | 'less'
export function accessState(w: World, u: Use | undefined, need?: Need): AccessState {
  const c = u && connOf(w, u.connection_id), a = u && appOf(w, u.app_id)
  if (!u || !c || !a) return 'none'
  if (c.status !== 'on' || !isApproved(a) || (c.owner && !w.workspace.policies.personal_accounts)) return 'off'
  return need?.tools.some((t) => !c.tools.includes(t)) ? 'less' : 'ok'
}
/** The apps this agent still waits for. */
export function missing(w: World, p: Plan): string[] {
  const want = needs(w, p)
  return [
    ...want.filter((n) => accessState(w, p.uses.find((u) => u.app_id === n.app), n) !== 'ok').map((n) => n.app),
    ...p.uses.filter((u) => !want.some((n) => n.app === u.app_id) && accessState(w, u) !== 'ok').map((u) => u.app_id),
  ]
}
/** Gives a plan an account for everything it needs when one is there, and takes away what it no longer needs. */
export function settleUses(w: World, p: Plan): Use[] {
  const want = needs(w, p)
  const own = want.flatMap((n): Use[] => {
    const had = p.uses.find((u) => u.app_id === n.app)
    if (had && connOf(w, had.connection_id)) return [{ ...had, extra: false, tools: [...new Set([...had.tools, ...n.tools])] }]
    const all = accountsFor(w, n.app), c = all.find((x) => x.status === 'on' && n.tools.every((t) => x.tools.includes(t))) ?? all[0]
    return c ? [{ connection_id: c.id, app_id: n.app, tools: n.tools, extra: false }] : []
  })
  return [...own, ...p.uses.filter((u) => u.extra && !want.some((n) => n.app === u.app_id))]
}
/** Keeps a permission inside every limit, and never drops what the job needs. */
export const clampTools = (w: World, u: Use, need?: Need): Use => ({ ...u, tools: [...new Set([...(need?.tools ?? []), ...granted(w, u)])] })
