import { type ReactNode, useState } from 'react'
import { type App, type Need, type Use, accessState, accountsFor, blockedTools, connOf, granted, isAdmin, isApproved, mayConnect, mayManage, offered, ownerWords } from '../model/rules'
import { type State, act, noAdmin } from '../model/store'
import { AddDialog, type Offer } from './AddDialog'
import { ConnectDialog } from './ConnectDialog'
import type { ConnectionCardProps } from './ConnectionCard'

type For = { draft?: string; uses?: Use[]; why?: string }
export const askedFor = (s: State, app: string) => s.requests.some((q) => q.app_id === app && q.by.id === s.me.id && q.status === 'waiting')
/** Your own account comes first, because a company account opens it to everyone. In the first version people only connect their own. */
const ownersOf = (s: State, app: App, company = __LATER__) => (['me', ...(company ? ['company' as const] : [])] as const).filter((o) => mayConnect(s, app, o))

/** The connect and add windows, wired to the store once and shared by the builder, the agent page, Settings and the Inbox. */
export function useConnector(s: State, on: For = {}): { ui: ReactNode; connect: (app: string, need?: string[], company?: boolean) => void; add: (kind?: App['kind'], review?: App) => void } {
  const [ask, setAsk] = useState<{ app: App; need: string[]; company?: boolean } | null>(null), [add, setAdd] = useState<{ kind?: App['kind']; review?: App } | null>(null)
  const why = on.why ?? 'my agents'
  const connect = (id: string, need: string[] = [], company?: boolean) => { const app = s.apps.find((a) => a.id === id); if (app) setAsk({ app, need, company }) }
  const state = (app: App): Offer['state'] => {
    if (on.uses?.some((u) => u.app_id === app.id)) return 'added'
    if (!on.draft && s.connections.some((c) => c.app_id === app.id && c.status === 'on' && (c.owner?.id === s.me.id || (app.kind !== 'app' && !c.owner)))) return 'added'
    if (askedFor(s, app.id)) return 'asked'
    if (!isApproved(app)) return isAdmin(s) ? 'approve' : 'ask'
    if (on.draft && accountsFor(s, app.id).some((c) => c.status === 'on')) return 'ready'
    return ownersOf(s, app).length ? 'connect' : 'ask'
  }
  const ui = <>
    {add && (
      <AddDialog
        offers={s.apps.map((app) => ({ app, state: state(app) }))} admin={isAdmin(s)} none={noAdmin(s)} blocked={blockedTools} start={add.kind} review={add.review} onClose={() => setAdd(null)} onInspect={act.inspect}
        onPick={(app) => { setAdd(null); const c = accountsFor(s, app.id).find((x) => x.status === 'on'); if (on.draft && c) void act.useAccount(on.draft, c.id); else connect(app.id) }}
        onAsk={async (app) => { await act.askFor({ app_id: app.id }, why); setAdd(null) }}
        onApprove={async (app, tools) => { await act.approveApp(app, tools); setAdd(null); if (app.auth !== 'none') setAsk({ app: { ...app, approved_tools: tools }, need: [] }) }}
      />
    )}
    {ask && (
      <ConnectDialog
        key={ask.app.id} app={ask.app} owners={ownersOf(s, ask.app, __LATER__ || ask.company).filter((o) => !ask.company || o === 'company')} need={ask.need} max={offered(ask.app).filter((t) => !blockedTools(ask.app).includes(t))} none={noAdmin(s)} canAsk={__LATER__ && !noAdmin(s) && !isAdmin(s) && !askedFor(s, ask.app.id)}
        onClose={() => setAsk(null)} onAsk={async () => { await act.askFor({ app_id: ask.app.id }, why); setAsk(null) }}
        onGo={async (owner, tools) => { await act.signInTo({ app: ask.app.id, owner, tools, draft: on.draft }); setAsk(null) }}
      />
    )}
  </>
  return { ui, connect, add: (kind, review) => setAdd({ kind, review }) }
}

/** Everything a card needs to know about one app of one agent. */
export function cardFor(s: State, app: App, use: Use | undefined, need: Need | undefined, connect: (app: string, need?: string[]) => void, forWhat: string, draft?: string): ConnectionCardProps {
  const c = use && connOf(s, use.connection_id), state = accessState(s, use, need), all = accountsFor(s, app.id)
  const again = (tools: string[]) => c && act.signInTo({ app: app.id, owner: c.owner ? 'me' : 'company', tools: [...new Set([...c.tools, ...tools])], conn: c.id, draft })
  return {
    app, state, why: need?.why ?? 'Extra. It can use this if it helps.', owner: c && ownerWords(s, c), asked: state !== 'ok' && askedFor(s, app.id),
    tools: use ? granted(s, use) : [], allowed: c ? c.tools.filter((t) => offered(app).includes(t)) : [], need: need?.tools ?? [],
    accounts: all.filter((x) => x.status === 'on').map((x) => ({ v: x.id, l: ownerWords(s, x), d: x.tools.join(', ') })), account: use?.connection_id,
    // Without company accounts, nothing else can take the place of a personal one.
    notAllowed: !s.workspace.policies.personal_accounts && (c ? !!c.owner : !__LATER__),
    mayConnect: ownersOf(s, app).length > 0, mayManage: !!c && mayManage(s, c),
    onConnect: () => connect(app.id, need?.tools), onAsk: () => act.askFor({ app_id: app.id }, forWhat), onReconnect: () => again(need?.tools ?? []),
    ...(draft ? {
      onAccount: (id: string) => void act.useAccount(draft, id), onTools: (t: string[]) => void act.setTools(draft, app.id, t), onAllow: (tool: string) => void again([tool]),
      ...(need ? {} : { onRemove: () => act.dropApp(draft, app.id) }),
    } : {}),
  }
}
