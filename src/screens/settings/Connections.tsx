import { Check, ChevronDown, CircleAlert, MoreHorizontal, Plus } from 'lucide-react'
import { type ReactNode, useId, useState } from 'react'
import { appOf, connOf, isApproved } from '../../model/access'
import { APPS } from '../../model/data'
import { act, useStore } from '../../model/store'
import type { App, State } from '../../model/types'
import { AppIcon } from '../../parts/AppIcon'
import { useConnector } from '../../parts/Connector'
import { DisconnectDialog } from '../../parts/DisconnectDialog'
import { Badge, Button, Facts, IconButton, List, Menu, MenuItem, Section, Switch } from '../../ui'
import { SettingRow } from './rows'

const usedBy = (s: State, conn: string) => s.agents.filter((a) => a.uses?.some((u) => u.conn === conn)).map((a) => a.name)
/** One line per app: what it is, where it runs and how many agents use it. The rest opens underneath. */
export function ConnectionRow({ app, tools, used, st, ask, off, children }: { app: App; tools: string[]; used: string[]; st: 'on' | 'off' | 'none'; ask?: string; off?: { label: string; run: () => void }[]; children?: ReactNode }) {
  const [open, setOpen] = useState(false), id = useId()
  return (
    <li className="px-4 py-3">
      <div className="flex items-center gap-x-4">
        <AppIcon app={app} />
        <div className="min-w-0 flex-1 basis-32"><p className="font-medium">{app.n}</p><p className="text-sm text-muted md:truncate" title={ask}>{ask ?? <>{app.here ? 'On your servers' : 'Outside your servers'}{st !== 'none' && (used.length ? ` · used by ${used.length} agent${used.length > 1 ? 's' : ''}` : ' · not used yet')}</>}</p></div>
        {st === 'off' && <Badge tone="stop" icon={CircleAlert}>Signed out</Badge>}
        {st === 'on' && <span className="flex items-center gap-2 text-sm text-muted"><Check size={14} aria-hidden /><span className="max-md:sr-only">Connected</span></span>}
        <div className="flex items-center gap-1">
          {children}
          <IconButton label={`${open ? 'Hide' : 'Show'} details for ${app.n}`} icon={ChevronDown} aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)} className={open ? '[&>svg]:rotate-180' : ''} />
          {off && off.length > 0 && <Menu trigger={<IconButton label={`More for ${app.n}`} icon={MoreHorizontal} />}>{off.map((o) => <MenuItem key={o.label} onClick={o.run}>{o.label}</MenuItem>)}</Menu>}
        </div>
      </div>
      <div id={id} hidden={!open} className="rise pt-3 pl-13"><Facts rows={[['What it is', app.what], ...(st === 'none' ? [] : [['May', tools.join(', ').toLowerCase() || 'do nothing yet'], ['Used by', used.join(', ') || 'No agent yet']] as [string, string][])]} /></div>
    </li>
  )
}
type Off = { title: string; action: string; agents: string[]; go: () => void }

export function Connections() {
  const s = useStore(), link = useConnector(s), [off, setOff] = useState<Off | null>(null)
  const asks = (id: string) => { const q = s.asks.find((x) => x.app === id && x.st === 'waiting'); return q && `${q.who} asked for this, for ${q.why}.` }
  const row = (app: App) => {
    const c = s.conns.find((x) => x.app === app.id && x.owner === 'company'), used = c ? usedBy(s, c.id) : []
    const off = [
      ...(c?.st === 'on' && app.auth !== 'none' ? [{ label: 'Disconnect', run: () => setOff({ title: `Disconnect ${app.n}?`, action: 'Disconnect', agents: used, go: () => act.disconnect(c.id) }) }] : []),
      ...(app.kind !== 'app' ? [{ label: 'Remove', run: () => setOff({ title: `Remove ${app.n}?`, action: 'Remove', agents: s.agents.filter((a) => a.uses?.some((u) => u.app === app.id)).map((a) => a.name), go: () => act.unapprove(app.id) }) }] : []),
    ]
    return (
      <ConnectionRow key={app.id} app={app} tools={c?.tools ?? []} used={used} st={c?.st ?? 'none'} ask={asks(app.id)} off={off}>
        {!c ? <Button size="sm" look={asks(app.id) ? 'main' : 'plain'} aria-label={`Connect ${app.n}`} onClick={() => link.connect(app.id, [], true)}>Connect</Button>
          : c.st === 'off' && <Button size="sm" look="main" aria-label={`Reconnect ${app.n}`} onClick={() => act.reconnect(c.id)}>Reconnect</Button>}
      </ConnectionRow>
    )
  }
  const all = [...APPS, ...s.mcp], ok = (k: App['kind']) => all.filter((a) => a.kind === k && isApproved(s, a)), links = s.asks.filter((q) => q.url && q.st === 'waiting')
  const mine = s.conns.filter((c) => c.owner !== 'company'), affected = s.agents.filter((a) => a.uses?.some((u) => u.owner !== 'company')).map((a) => a.name)
  return <>
    <Section title="Apps"><List>{ok('app').map(row)}</List></Section>
    <Section title="Plugins" aside={<Button size="sm" icon={Plus} onClick={() => link.add('plugin')}>Add a plugin</Button>}><p className="-mt-2 text-sm text-muted">Small add-ons that give an agent one more skill.</p><List>{ok('plugin').map(row)}</List></Section>
    <Section title="MCP servers" aside={<Button size="sm" icon={Plus} onClick={() => link.add('mcp')}>Add an MCP server</Button>}>
      <p className="-mt-2 text-sm text-muted">Links to another system's tools. Nobody can use one until you approve it.</p>
      {links.length > 0 && <p>{links.length} link{links.length > 1 ? 's are' : ' is'} waiting for you in the <a href="#approvals" className="underline underline-offset-3">Inbox</a>.</p>}
      <List>{ok('mcp').map(row)}</List>
    </Section>
    <Section title="Personal accounts">
      <List><SettingRow title="People can connect their own accounts" hint={`Only their own agents can use them. ${mine.length ? `${mine.length} connected now.` : 'Nobody has connected one yet.'}`}>
        <Switch label="People can connect their own accounts" on={s.policies.personal} onChange={(on) => (!on && affected.length ? setOff({ title: 'Stop personal accounts?', action: 'Stop them', agents: affected, go: () => act.personalAccounts(false) }) : act.personalAccounts(on))} />
      </SettingRow></List>
    </Section>
    {link.ui}
    {off && <DisconnectDialog {...off} onClose={() => setOff(null)} onGo={() => { off.go(); setOff(null) }} />}
  </>
}

export function MyConnections() {
  const s = useStore(), link = useConnector(s), [off, setOff] = useState<Off | null>(null), mine = s.conns.filter((c) => c.owner === s.me)
  if (!s.policies.personal) return <Section title="Your accounts"><p className="text-muted">Your admin hasn't allowed personal accounts. You can still use everything the company has connected.</p></Section>
  return <>
    <Section title="Your accounts" aside={<Button size="sm" icon={Plus} onClick={() => link.add('app')}>Connect an account</Button>}>
      {mine.length ? <List>{mine.map((c) => { const app = appOf(s, c.app)!, used = usedBy(s, c.id); return <ConnectionRow key={c.id} app={app} tools={connOf(s, c.id)!.tools} used={used} st={c.st} off={c.st === 'on' ? [{ label: 'Disconnect', run: () => setOff({ title: `Disconnect your ${app.n}?`, action: 'Disconnect', agents: used, go: () => act.disconnect(c.id) }) }] : []}>{c.st === 'off' && <Button look="main" aria-label={`Reconnect ${app.n}`} onClick={() => act.reconnect(c.id)}>Reconnect</Button>}</ConnectionRow> })}</List>
        : <p className="text-muted">You haven't connected any. You can also do it while building an agent, on the Connect step.</p>}
    </Section>
    {link.ui}
    {off && <DisconnectDialog {...off} onClose={() => setOff(null)} onGo={() => { off.go(); setOff(null) }} />}
  </>
}
