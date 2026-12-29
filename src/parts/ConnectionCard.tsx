import { Check, CircleAlert, Clock, Plug } from 'lucide-react'
import { useId, useState } from 'react'
import type { AccessState, App } from '../model/rules'
import { Badge, Button, ChoiceList, cx } from '../ui'
import { AccessEditor } from './AccessEditor'
import { AppIcon, Where } from './AppIcon'

export type ConnectionCardProps = {
  app: App; why: string; state: AccessState; owner?: string; asked?: boolean
  tools: string[]; allowed: string[]; need: string[]
  accounts?: { v: string; l: string; d?: string }[]; account?: string
  mayConnect: boolean; mayManage: boolean
  /** The company turned personal accounts off, so nobody can connect or reconnect one here. */
  notAllowed?: boolean
  onConnect: () => void; onReconnect: () => void; onAsk: () => void
  onAccount?: (id: string) => void; onTools?: (t: string[]) => void; onAllow?: (tool: string) => void; onRemove?: () => void
}
/** One app this agent uses: why, whose account, what it may do, and the one thing to do if something is missing. */
export function ConnectionCard(p: ConnectionCardProps) {
  const [open, setOpen] = useState(false), id = useId(), { app, state } = p, ok = state === 'ok'
  const act = ok || p.notAllowed ? null
    : p.asked && !(state === 'none' && p.mayConnect) ? null
    : state === 'none' ? <Button look={p.asked ? 'plain' : 'main'} icon={Plug} aria-label={p.asked ? `Use my own ${app.name} account` : `${p.mayConnect ? 'Connect' : 'Ask for it:'} ${app.name}`} onClick={p.mayConnect ? p.onConnect : p.onAsk}>{p.asked ? 'Use my own' : p.mayConnect ? 'Connect' : 'Ask for it'}</Button>
    : p.mayManage ? <Button look="main" aria-label={`${state === 'off' ? 'Reconnect' : 'Allow it:'} ${app.name}`} onClick={p.onReconnect}>{state === 'off' ? 'Reconnect' : 'Allow it'}</Button>
    : <Button onClick={p.onAsk} aria-label={`Ask for it: ${app.name}`}>Ask for it</Button>
  return (
    <li className="rounded-panel border border-line bg-canvas shadow-raised">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 p-4">
        <AppIcon app={app} />
        <div className="min-w-0 flex-1 basis-44"><h3 className="text-read font-semibold">{app.name}</h3><p className="text-sm text-muted">{p.why}</p></div>
        {ok ? <Badge icon={Check}>Connected</Badge> : p.notAllowed ? <Badge tone="stop" icon={CircleAlert}>Turned off by your company</Badge> : state === 'off' ? <Badge tone="stop" icon={CircleAlert}>Signed out</Badge> : state === 'less' ? <Badge tone="wait" icon={CircleAlert}>Needs one more permission</Badge> : !p.asked && <Badge tone="wait" icon={CircleAlert}>Not connected</Badge>}
        {!ok && p.asked && <Badge tone="wait" icon={Clock}>Asked your admin</Badge>}
        {act}
      </div>
      {state !== 'none' && (
        <div className="border-t border-line px-4 py-2">
          <div className="flex flex-wrap items-center justify-between gap-x-3">
            <p className="min-w-0 flex-1 basis-52 text-sm text-muted">{p.owner} · {p.tools.length ? <>may <span className="text-ink">{p.tools.join(', ').toLowerCase()}</span></> : 'may do nothing yet'} · <Where app={app} /></p>
            <div className="flex">
              {p.onRemove && <Button size="sm" look="quiet" aria-label={`Remove ${app.name}`} onClick={p.onRemove}>Remove</Button>}
              <Button size="sm" look="quiet" data-tour="permissions" aria-expanded={open} aria-controls={id} aria-label={`Permissions for ${app.name}`} onClick={() => setOpen(!open)}>Permissions</Button>
            </div>
          </div>
          <div id={id} hidden={!open} className={cx('gap-6 pt-3 pb-2', open && 'grid')}>
            {p.accounts && p.onAccount && (
              <div className="grid gap-2"><h4 className="text-sm font-medium text-muted">Account</h4>
                <ChoiceList label={`Account for ${app.name}`} value={p.account ?? null} onChange={p.onAccount} options={p.accounts} />
                {p.mayConnect && <div><Button size="sm" onClick={p.onConnect}>Use another account</Button></div>}
              </div>
            )}
            <AccessEditor app={app} on={p.tools} allowed={p.allowed} need={p.onTools ? p.need : app.tools.map((t) => t.name)} onChange={p.onTools ?? (() => {})} onAllow={p.mayManage ? p.onAllow : undefined} />
          </div>
        </div>
      )}
    </li>
  )
}
