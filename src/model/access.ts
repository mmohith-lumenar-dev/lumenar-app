/* Who may connect what, and what each agent may do with it. Every rule about access lives here. */
import { APPS, READS, SOURCE_APP } from './data'
import { similarSource } from './logic'
import type { App, Conn, Core, Draft, State, Tool, Use } from './types'

export const isAdmin = (s: Pick<State, 'viewAs'>) => s.viewAs === 'admin'
export const appOf = (s: Pick<State, 'mcp'>, id: string): App | undefined => APPS.find((a) => a.id === id) ?? s.mcp.find((a) => a.id === id)
export const connOf = (s: Pick<State, 'conns'>, id: string) => s.conns.find((c) => c.id === id)
export const ownerWords = (s: Pick<State, 'me'>, owner: string) => (owner === 'company' ? 'Company account' : owner === s.me ? 'Your account' : `${owner}'s account`)

/** The most anyone may use from this app. Plugins and MCP servers offer nothing until an admin approves them. */
export const offered = (s: State, app: App) => (app.kind === 'app' ? app.tools.map((t) => t.n) : (s.approved[app.id] ?? []))
export const isApproved = (s: State, app: App) => app.kind === 'app' || app.id in s.approved
/** Looking is free. Changing always asks first, unless the company blocks it. */
export const ruleOf = (s: State, t: Tool): 'free' | 'ask' | 'block' => (t.does === 'look' ? 'free' : t.rule && s.policies[t.rule] === 'Block' ? 'block' : 'ask')

export const mayConnect = (s: State, app: App, owner: string) =>
  isApproved(s, app) && (owner === 'company' ? isAdmin(s) : owner === s.me && s.policies.personal && app.auth !== 'none')
export const mayManage = (s: State, c: Conn) => (c.owner === 'company' ? isAdmin(s) : c.owner === s.me)
/** Accounts this person may give to an agent. */
export const accountsFor = (s: State, app: string) => s.conns.filter((c) => c.app === app && (c.owner === 'company' || (c.owner === s.me && s.policies.personal)))

/* ---------- what an agent needs ---------- */
export type Need = { app: string; tools: string[]; why: string }
export const sourceApp = (source: string | null) => (source ? (SOURCE_APP[source] ?? SOURCE_APP[similarSource(source, Object.keys(SOURCE_APP)) ?? '']) : undefined)
export function needs(d: Core & Pick<Draft, 'app'>): Need[] {
  const from = sourceApp(d.source) ?? d.app, out: Need[] = []
  if (from) out.push({ app: from, tools: [READS[from]], why: d.source ? (d.source === 'HubSpot' ? 'To read your leads' : `To read the ${d.source}`) : 'To read your data' })
  if (d.sends) out.push({ app: 'mail', tools: ['Send email'], why: 'To send it' })
  return out
}
/** Tools the agent can really use right now. The account, the approval and the company rules can only take away. */
export function granted(s: State, u: Use): string[] {
  const c = connOf(s, u.conn), app = appOf(s, u.app)
  if (!c || !app || c.st === 'off' || (c.owner !== 'company' && !s.policies.personal)) return []
  const max = offered(s, app)
  return u.tools.filter((n) => { const t = app.tools.find((x) => x.n === n); return t && c.tools.includes(n) && max.includes(n) && ruleOf(s, t) !== 'block' })
}
export type AccessState = 'ok' | 'none' | 'off' | 'less'
export function accessState(s: State, u: Use | undefined, need?: Need): AccessState {
  const c = u && connOf(s, u.conn), app = u && appOf(s, u.app)
  if (!u || !c || !app) return 'none'
  if (c.st === 'off' || !isApproved(s, app) || (c.owner !== 'company' && !s.policies.personal)) return 'off'
  return need?.tools.some((t) => !c.tools.includes(t)) ? 'less' : 'ok'
}
/** Names of the apps this agent still waits for. */
export const missing = (s: State, d: Core & Pick<Draft, 'app'>) => {
  const want = needs(d)
  return [
    ...want.filter((n) => accessState(s, d.uses?.find((u) => u.app === n.app), n) !== 'ok').map((n) => n.app),
    ...(d.uses ?? []).filter((u) => !want.some((n) => n.app === u.app) && accessState(s, u) !== 'ok').map((u) => u.app),
  ]
}
export const useOf = (s: State, c: Conn, tools: string[], extra?: boolean): Use => ({ conn: c.id, app: c.app, n: appOf(s, c.app)?.n ?? c.app, owner: c.owner, tools, ...(extra ? { extra } : {}) })
/** Gives the agent an account for everything it needs when one is there, and takes away what it no longer needs. */
export function settle(s: State, d: Core & Pick<Draft, 'app'>) {
  const old = d.uses ?? [], want = needs(d)
  const own = want.flatMap((n) => {
    const had = old.find((u) => u.app === n.app)
    if (had && connOf(s, had.conn)) return [{ ...had, tools: [...new Set([...had.tools, ...n.tools])] }]
    const all = accountsFor(s, n.app), c = all.find((x) => x.st === 'on' && n.tools.every((t) => x.tools.includes(t))) ?? all[0]
    return c ? [useOf(s, c, n.tools)] : []
  })
  d.uses = [...own, ...old.filter((u) => u.extra && !want.some((n) => n.app === u.app))]
}
/** Keeps a permission change inside every limit, and never drops what the job needs. */
export function clampTools(s: State, u: Use, tools: string[], need?: Need): string[] {
  const ok = granted(s, { ...u, tools })
  return [...new Set([...(need?.tools ?? []), ...ok])]
}

/* ---------- MCP servers by link ---------- */
/** Reads a pasted link. The tools are a sample, because nothing is contacted from this app. */
export function readLink(url: string): App | string {
  let u: URL
  try { u = new URL(url.trim()) } catch { return 'Paste the whole link, starting with https://' }
  if (u.protocol !== 'https:') return 'The link has to start with https://, so nobody can read what is sent.'
  if (u.username || u.password) return 'Take the name and password out of the link. You sign in on the next page.'
  if (!u.hostname.includes('.')) return 'That link has no full address in it. Check it and paste it again.'
  const name = u.hostname.replace(/^(www|mcp|api)\./, '').split('.')[0]
  return {
    id: 'mcp-' + u.host.replace(/[^\w]+/g, '-'), n: name[0].toUpperCase() + name.slice(1), kind: 'mcp', what: 'Added by link', host: u.host, auth: 'sign-in',
    here: /\.(internal|local)$|(^|\.)company\.com$/.test(u.hostname),
    tools: [{ n: 'Search', does: 'look' }, { n: 'Read items', does: 'look' }, { n: 'Create items', does: 'change' }, { n: 'Delete items', does: 'change', rule: 'del' }],
  }
}
