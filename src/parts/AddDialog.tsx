import { ArrowLeft, Check, Clock, Globe, Search, Server } from 'lucide-react'
import { useState } from 'react'
import type { App } from '../model/rules'
import { Badge, Button, Checkbox, Dialog, Field, Input, List, Notice, Segmented } from '../ui'
import { AppIcon, Where } from './AppIcon'

export type Offer = { app: App; state: 'ready' | 'connect' | 'ask' | 'asked' | 'approve' | 'added' }
const verbs = { ready: 'Add', connect: 'Connect', ask: 'Ask for it', approve: 'Review' }

/** What an outside server means, said before anyone agrees to it. */
export const WhereNotice = ({ app }: { app: App }) =>
  app.on_your_servers
    ? <Notice icon={Server} title="Runs on your servers">Nothing an agent does with it leaves your company.</Notice>
    : <Notice tone="wait" icon={Globe} title="Runs outside your servers">What an agent looks up or writes there leaves your company. Held-back data is still taken out first.</Notice>

/** An admin ticks each tool the company may use. Tools that make changes start unticked. */
export function ApproveTools({ app, blocked, on, onChange }: { app: App; blocked: string[]; on: string[]; onChange: (t: string[]) => void }) {
  return (
    <div className="grid gap-4">
      <WhereNotice app={app} />
      {(['look', 'change'] as const).map((does) => {
        const tools = app.tools.filter((t) => t.does === does)
        return tools.length > 0 && (
          <div key={does} className="grid gap-2"><h3 className="text-sm font-medium text-muted">{does === 'look' ? 'Looks things up' : 'Makes changes'}</h3>
            <List>{tools.map((t) => { const no = blocked.includes(t.name); return <li key={t.name} className="flex min-h-11 items-center gap-3 px-4 py-2"><Checkbox label={t.name} on={on.includes(t.name) && !no} disabled={no} onChange={(v) => onChange(v ? [...on, t.name] : on.filter((x) => x !== t.name))} /><span className="flex-1">{t.name}</span>{(no || does === 'change') && <span className="text-sm text-muted">{no ? 'Blocked by your company' : 'Asks first'}</span>}</li> })}</List>
          </div>
        )
      })}
    </div>
  )
}
export const lookTools = (app: App) => app.tools.filter((t) => t.does === 'look').map((t) => t.name)

type P = { offers: Offer[]; admin: boolean; /** Why there is no admin to ask. */ none?: string | null; blocked: (app: App) => string[]; start?: App['kind']; review?: App; onClose: () => void; onPick: (app: App) => void; onAsk: (app: App) => void; /** Reads a server's tools from its link. Throws words that can be shown. */ onInspect: (url: string) => Promise<App>; onApprove: (app: App, tools: string[]) => void }
/** Apps, plugins and MCP servers in one place. Admins review; everyone else picks or asks. */
export function AddDialog({ offers, admin, none, blocked, start = 'app', review, onClose, onPick, onAsk, onInspect, onApprove }: P) {
  const [kind, setKind] = useState<App['kind']>(review?.kind ?? start), [q, setQ] = useState(''), [url, setUrl] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  const [look, setLook] = useState<App | null>(review ?? null), [on, setOn] = useState<string[]>(review ? lookTools(review) : [])
  const open = (app: App) => { setLook(app); setOn(lookTools(app)) }
  const rows = offers.filter((o) => o.app.kind === kind && `${o.app.name} ${o.app.description}`.toLowerCase().includes(q.trim().toLowerCase()))
  const said = { app: 'Services your company already uses.', plugin: 'Small add-ons that give an agent one more skill.', mcp: "Links to another system's tools. MCP is the common way for systems to offer them." }[kind]
  if (look)
    return (
      <Dialog open onClose={onClose} title={look.name} hint={look.host ? `${look.description} · ${look.host}` : look.description} foot={<>
        {!review && <Button size="lg" look="quiet" icon={ArrowLeft} onClick={() => setLook(null)}>Back</Button>}<span className="flex-1" />
        {admin ? <Button size="lg" look="main" disabled={!on.length} onClick={() => onApprove(look, on)}>Approve {on.length} tool{on.length === 1 ? '' : 's'}</Button> : !none && <Button size="lg" look="main" onClick={() => onAsk(look)}>Ask your admin</Button>}
      </>}>
        {admin ? <ApproveTools app={look} blocked={blocked(look)} on={on} onChange={setOn} /> : <div className="grid gap-4"><WhereNotice app={look} /><p>An admin checks its {look.tools.length} tools before anyone can use it. {none ?? 'You can keep building while you wait.'}</p></div>}
      </Dialog>
    )
  return (
    <Dialog open onClose={onClose} title="Add something it can use" hint={said} className="h-[min(86dvh,620px)] w-[min(94vw,580px)]">
      <div className="grid gap-4">
        {__LATER__ && <Segmented label="Kind" value={kind} onChange={(k) => { setKind(k); setQ('') }} className="flex w-full" options={[{ v: 'app', l: 'Apps' }, { v: 'plugin', l: 'Plugins' }, { v: 'mcp', l: 'MCP servers' }]} />}
        {kind === 'mcp' ? (
          <form noValidate className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); if (busy) return; setBusy(true); onInspect(url).then(open, (x: Error) => setErr(x.message)).finally(() => setBusy(false)) }}>
            <div className="min-w-0 flex-1"><Field label="Paste a link" error={err} hint="It starts with https://">{(p) => <Input {...p} type="url" value={url} onChange={(e) => { setUrl(e.target.value); setErr('') }} placeholder="https://mcp.example.com" />}</Field></div>
            <Button type="submit" className="mb-6" aria-busy={busy || undefined}>{busy ? 'Checking' : 'Check it'}</Button>
          </form>
        ) : <label className="relative"><Search size={16} className="absolute top-1/2 left-2.5 -translate-y-1/2 text-faint" aria-hidden /><Input type="search" aria-label="Search" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} className="pl-8!" /></label>}
        {none && rows.some((o) => o.state === 'ask') && <p className="text-muted">Some of these need an admin. {none}</p>}
        {rows.length ? (
          <List>
            {rows.map(({ app, state }) => (
              <li key={app.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
                <AppIcon app={app} /><div className="min-w-0 flex-1 basis-44"><p className="font-medium">{app.name}</p><p className="text-sm text-muted">{app.description}. <Where app={app} />.</p></div>
                {state === 'added' ? <Badge icon={Check}>Added</Badge> : state === 'asked' ? <Badge tone="wait" icon={Clock}>Asked your admin</Badge>
                  : state === 'ask' && none ? <Badge>Needs an admin</Badge>
                  : <Button size="sm" aria-label={`${verbs[state]}: ${app.name}`} onClick={() => (state === 'approve' || (state === 'ask' && app.kind !== 'app') ? open(app) : state === 'ask' ? onAsk(app) : onPick(app))}>{verbs[state]}</Button>}
              </li>
            ))}
          </List>
        ) : <p className="py-6 text-center text-muted">{q ? `Nothing matches "${q}".` : 'Nothing here yet.'}</p>}
      </div>
    </Dialog>
  )
}
