import { Check, ChevronDown, CircleAlert, MoreHorizontal, Plus } from 'lucide-react'
import { type ReactNode, useId, useState } from 'react'
import { type App, appOf, connOf, isApproved } from '../../model/rules'
import { type State, act, go, noAdmin, useStore } from '../../model/store'
import { AppIcon } from '../../parts/AppIcon'
import { useConnector } from '../../parts/Connector'
import { DisconnectDialog } from '../../parts/DisconnectDialog'
import { Badge, Button, Facts, IconButton, List, Menu, MenuItem, Section, Switch } from '../../ui'
import { SettingRow } from './rows'

const usedBy = (s: State, conn: string) => s.agents.filter((a) => a.plan.uses.some((u) => u.connection_id === conn)).map((a) => a.plan.name)
/** One line per app: what it is, where it runs and how many agents use it. The rest opens underneath. */
export function ConnectionRow({ app, tools, used, st, ask, off, children }: { app: App; tools: string[]; used: string[]; st: 'on' | 'off' | 'none'; ask?: string; off?: { label: string; run: () => void }[]; children?: ReactNode }) {
  const [open, setOpen] = useState(false), id = useId()
  return (
    <li className="px-4 py-3">
      <div className="flex items-center gap-x-4">
        <AppIcon app={app} />
        <div className="min-w-0 flex-1 basis-32"><p className="font-medium">{app.name}</p><p className="text-sm text-muted md:truncate" title={ask}>{ask ?? <>{app.on_your_servers ? 'On your servers' : 'Outside your servers'}{st !== 'none' && (used.length ? ` · used by ${used.length} agent${used.length > 1 ? 's' : ''}` : ' · not used yet')}</>}</p></div>
        {st === 'off' && <Badge tone="stop" icon={CircleAlert}>Signed out</Badge>}
        {st === 'on' && <span className="flex items-center gap-2 text-sm text-muted"><Check size={14} aria-hidden /><span className="max-md:sr-only">Connected</span></span>}
        <div className="flex items-center gap-1">
          {children}
          <IconButton label={`${open ? 'Hide' : 'Show'} details for ${app.name}`} icon={ChevronDown} aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)} className={open ? '[&>svg]:rotate-180' : ''} />
          {off && off.length > 0 && <Menu trigger={<IconButton label={`More for ${app.name}`} icon={MoreHorizontal} />}>{off.map((o) => <MenuItem key={o.label} onClick={o.run}>{o.label}</MenuItem>)}</Menu>}
        </div>
      </div>
      <div id={id} hidden={!open} className="rise pt-3 pl-13"><Facts rows={[['What it is', app.description], ...(st === 'none' ? [] : [['May', tools.join(', ').toLowerCase() || 'do nothing yet'], ['Used by', used.join(', ') || 'No agent yet']] as [string, string][])]} /></div>
    </li>
  )
}
type Off = { title: string; action: string; agents: string[]; hint?: string; run: () => Promise<unknown> }

export function Connections() {
  const s = useStore(), link = useConnector(s), [off, setOff] = useState<Off | null>(null)
  const asks = (id: string) => { const q = s.requests.find((x) => x.app_id === id && x.status === 'waiting'); return q && `${q.by.name} asked for this, for ${q.reason}.` }
  const row = (app: App) => {
    const c = s.connections.find((x) => x.app_id === app.id && !x.owner), used = c ? usedBy(s, c.id) : []
    const off = [
      ...(c?.status === 'on' && app.auth !== 'none' ? [{ label: 'Disconnect', run: () => setOff({ title: `Disconnect ${app.name}?`, action: 'Disconnect', agents: used, run: () => act.disconnect(c.id) }) }] : []),
      ...(app.kind !== 'app' ? [{ label: 'Remove', run: () => setOff({ title: `Remove ${app.name}?`, action: 'Remove', agents: s.agents.filter((a) => a.plan.uses.some((u) => u.app_id === app.id)).map((a) => a.plan.name), run: () => act.unapprove(app.id) }) }] : []),
    ]
    return (
      <ConnectionRow key={app.id} app={app} tools={c?.tools ?? []} used={used} st={!c ? 'none' : c.status === 'on' ? 'on' : 'off'} ask={asks(app.id)} off={off}>
        {!c ? __LATER__ && <Button size="sm" look={asks(app.id) ? 'main' : 'plain'} aria-label={`Connect ${app.name}`} onClick={() => link.connect(app.id, [], true)}>Connect</Button>
          : c.status !== 'on' && <Button size="sm" look="main" aria-label={`Reconnect ${app.name}`} onClick={() => act.reconnect(c.id)}>Reconnect</Button>}
      </ConnectionRow>
    )
  }
  const ok = (k: App['kind']) => s.apps.filter((a) => a.kind === k && isApproved(a)), links = s.requests.filter((q) => q.kind === 'app' && q.status === 'waiting' && !ok('app').some((a) => a.id === q.app_id))
  const mine = s.connections.filter((c) => c.owner), affected = s.agents.filter((a) => a.plan.uses.some((u) => mine.some((c) => c.id === u.connection_id))).map((a) => a.plan.name)
  return <>
    <Section title="Apps" aside={!__LATER__ && <Button size="sm" onClick={() => go('my-connections')}>My connections</Button>}>{!__LATER__ && <p className="-mt-2 text-sm text-muted">For now everyone connects their own accounts, under My connections or while building an agent.</p>}<List>{ok('app').map(row)}</List></Section>
    {/* Adding these comes later. Anything already approved stays here, so it can always be taken away. */}
    {(__LATER__ || ok('plugin').length > 0) && <Section title="Plugins" aside={__LATER__ && <Button size="sm" icon={Plus} onClick={() => link.add('plugin')}>Add a plugin</Button>}><p className="-mt-2 text-sm text-muted">Small add-ons that give an agent one more skill.</p><List>{ok('plugin').map(row)}</List></Section>}
    {(__LATER__ || ok('mcp').length > 0) && <Section title="MCP servers" aside={__LATER__ && <Button size="sm" icon={Plus} onClick={() => link.add('mcp')}>Add an MCP server</Button>}>
      <p className="-mt-2 text-sm text-muted">Links to another system's tools. Nobody can use one until you approve it.</p>
      {links.length > 0 && <p>{links.length} request{links.length > 1 ? 's are' : ' is'} waiting for you in <button type="button" className="underline underline-offset-3" onClick={() => go('approvals')}>Needs you</button>.</p>}
      <List>{ok('mcp').map(row)}</List>
    </Section>}
    <Section title="Personal accounts">
      <List><SettingRow title="People can connect their own accounts" hint="Only their own agents can use them. Nobody else sees them, admins included.">
        <Switch label="People can connect their own accounts" on={s.workspace.policies.personal_accounts} onChange={(on) => (!on && (!__LATER__ || affected.length) ? setOff({ title: 'Stop personal accounts?', action: 'Stop them', agents: affected, hint: __LATER__ ? undefined : "There are no company accounts yet, so every agent that uses email stops, also your colleagues'. Nothing they were about to send will go. They carry on when you allow it again.", run: () => act.personalAccounts(false) }) : void act.personalAccounts(on))} />
      </SettingRow></List>
    </Section>
    {link.ui}
    {off && <DisconnectDialog {...off} onClose={() => setOff(null)} onGo={async () => { await off.run(); setOff(null) }} />}
  </>
}

export function MyConnections() {
  const s = useStore(), link = useConnector(s), [off, setOff] = useState<Off | null>(null), mine = s.connections.filter((c) => c.owner?.id === s.me.id)
  if (!s.workspace.policies.personal_accounts) return <Section title="Your accounts"><p className="text-muted">{__LATER__ ? "Your admin hasn't allowed personal accounts. You can still use everything the company has connected." : "Your admin has turned personal accounts off, so agents that use one don't run. They carry on when it's allowed again."}{noAdmin(s) && ` ${noAdmin(s)}`}</p></Section>
  return <>
    <Section title="Your accounts" aside={<Button size="sm" icon={Plus} onClick={() => link.add('app')}>Connect an account</Button>}>
      {mine.length ? <List>{mine.map((c) => { const app = appOf(s, c.app_id)!, used = usedBy(s, c.id); return <ConnectionRow key={c.id} app={app} tools={connOf(s, c.id)!.tools} used={used} st={c.status === 'on' ? 'on' : 'off'} off={c.status === 'on' ? [{ label: 'Disconnect', run: () => setOff({ title: `Disconnect your ${app.name}?`, action: 'Disconnect', agents: used, run: () => act.disconnect(c.id) }) }] : []}>{c.status !== 'on' && <Button look="main" aria-label={`Reconnect ${app.name}`} onClick={() => act.reconnect(c.id)}>Reconnect</Button>}</ConnectionRow> })}</List>
        : <p className="text-muted">You haven't connected any. You can also do it while building an agent, on the Connect step.</p>}
    </Section>
    {link.ui}
    {off && <DisconnectDialog {...off} onClose={() => setOff(null)} onGo={async () => { await off.run(); setOff(null) }} />}
  </>
}
