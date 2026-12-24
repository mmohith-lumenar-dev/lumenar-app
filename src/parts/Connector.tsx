import { type ReactNode, useState } from 'react'
import { accountsFor, appOf, connOf, granted, isAdmin, isApproved, mayConnect, mayManage, offered, ownerWords, ruleOf } from '../model/access'
import { type AccessState, type Need, accessState } from '../model/access'
import { APPS } from '../model/data'
import { act } from '../model/store'
import type { App, State, Use } from '../model/types'
import { AddDialog, type Offer } from './AddDialog'
import { ConnectDialog } from './ConnectDialog'
import type { ConnectionCardProps } from './ConnectionCard'

type For = { draft?: string; uses?: Use[]; why?: string }
export const askedFor = (s: State, app: string) => s.asks.some((q) => q.app === app && q.who === s.me && q.st === 'waiting')
/** Your own account comes first, because a company account opens it to everyone. */
const ownersOf = (s: State, app: App) => [s.me, 'company'].filter((o) => mayConnect(s, app, o))
const blockedIn = (s: State) => (app: App) => app.tools.filter((t) => ruleOf(s, t) === 'block').map((t) => t.n)

/** The connect and add windows, wired to the store once and shared by the builder, the agent page, Settings and the Inbox. */
export function useConnector(s: State, on: For = {}): { ui: ReactNode; connect: (app: string, need?: string[], company?: boolean) => void; add: (kind?: App['kind'], review?: App) => void } {
  const [ask, setAsk] = useState<{ app: App; need: string[]; company?: boolean } | null>(null), [add, setAdd] = useState<{ kind?: App['kind']; review?: App } | null>(null)
  const why = on.why ?? 'my agents'
  const connect = (id: string, need: string[] = [], company?: boolean) => { const app = appOf(s, id); if (app) setAsk({ app, need, company }) }
  const state = (app: App): Offer['state'] => {
    if (on.uses?.some((u) => u.app === app.id)) return 'added'
    if (!on.draft && s.conns.some((c) => c.app === app.id && c.st === 'on' && (c.owner === s.me || (app.kind !== 'app' && c.owner === 'company')))) return 'added'
    if (askedFor(s, app.id)) return 'asked'
    if (!isApproved(s, app)) return isAdmin(s) ? 'approve' : 'ask'
    if (on.draft && accountsFor(s, app.id).some((c) => c.st === 'on')) return 'ready'
    return ownersOf(s, app).length ? 'connect' : 'ask'
  }
  const ui = <>
    {add && (
      <AddDialog
        offers={[...APPS, ...s.mcp].map((app) => ({ app, state: state(app) }))} admin={isAdmin(s)} blocked={blockedIn(s)} start={add.kind} review={add.review} onClose={() => setAdd(null)}
        onPick={(app) => { setAdd(null); const c = accountsFor(s, app.id).find((x) => x.st === 'on'); if (on.draft && c) act.useAccount(on.draft, c.id); else connect(app.id) }}
        onAsk={(a) => { act.askFor(a, why); setAdd(null) }}
        onApprove={(app, tools) => { act.approveApp(app, tools); setAdd(null); if (app.auth !== 'none') setAsk({ app, need: [] }) }}
      />
    )}
    {ask && (
      <ConnectDialog
        key={ask.app.id} app={ask.app} me={s.me} owners={ownersOf(s, ask.app).filter((o) => !ask.company || o === 'company')} need={ask.need} max={offered(s, ask.app).filter((t) => !blockedIn(s)(ask.app).includes(t))} canAsk={!isAdmin(s) && !askedFor(s, ask.app.id)}
        onClose={() => setAsk(null)} onAsk={() => { act.askFor({ app: ask.app.id }, why); setAsk(null) }}
        onGo={(owner, tools) => { setAsk(null); act.signInTo({ app: ask.app.id, owner, tools, draft: on.draft }) }}
      />
    )}
  </>
  return { ui, connect, add: (kind, review) => setAdd({ kind, review }) }
}

/** Everything a card needs to know about one app of one agent. */
export function cardFor(s: State, app: App, use: Use | undefined, need: Need | undefined, connect: (app: string, need?: string[]) => void, forWhat: string, draft?: string): ConnectionCardProps {
  const c = use && connOf(s, use.conn), state: AccessState = accessState(s, use, need), all = accountsFor(s, app.id)
  return {
    app, state, why: need?.why ?? 'Extra. It can use this if it helps.', owner: c && ownerWords(s, c.owner), asked: state !== 'ok' && askedFor(s, app.id),
    tools: use ? granted(s, use) : [], allowed: c ? c.tools.filter((t) => offered(s, app).includes(t)) : [], need: need?.tools ?? [], rule: (t) => ruleOf(s, t),
    accounts: all.filter((x) => x.st === 'on').map((x) => ({ v: x.id, l: ownerWords(s, x.owner), d: x.tools.join(', ') })), account: use?.conn,
    mayConnect: ownersOf(s, app).length > 0, mayManage: !!c && mayManage(s, c),
    onConnect: () => connect(app.id, need?.tools), onAsk: () => act.askFor({ app: app.id }, forWhat),
    onReconnect: () => c && act.signInTo({ app: app.id, owner: c.owner, tools: [...c.tools, ...(need?.tools ?? [])], conn: c.id, draft }),
    ...(draft ? {
      onAccount: (id: string) => act.useAccount(draft, id), onTools: (t: string[]) => act.setTools(draft, app.id, t),
      onAllow: (t: string) => c && act.signInTo({ app: app.id, owner: c.owner, tools: [...c.tools, t], conn: c.id, draft }), onRemove: need ? undefined : () => act.dropApp(draft, app.id),
    } : {}),
  }
}
