import { Check, CircleAlert, Plus } from 'lucide-react'
import type { App } from '../../model/rules'
import { ConnectionCard, type ConnectionCardProps } from '../../parts/ConnectionCard'
import { Button, ChoiceList, Notice, Section } from '../../ui'

type P = {
  needs: ConnectionCardProps[]; extras: ConnectionCardProps[]; request: string
  /** Only when the request didn't say where the data is. */
  where?: { value: string | null; options: App[]; onPick: (app: string) => void }
  said: { app: string; how: 'cancelled' | 'failed' } | null; /** Left out when an agent can only use what its job needs. */ onAdd?: () => void
  /** Admins approve plugins and MCP servers, so only they see those words. */
  admin?: boolean; /** Why there is no admin to ask. */ none?: string | null
}
/** Only what this agent needs, with what it may do. Anything missing is connected from here. */
export function ConnectStep({ needs, extras, request, where, said, onAdd, admin, none }: P) {
  const open = needs.filter((n) => n.state !== 'ok').length, all = !open && !(where && !where.value), n = needs.length
  return (
    <div className="mx-auto grid max-w-2xl grid-cols-[minmax(0,1fr)] gap-6">
      <div className="grid gap-2">
        <h2 className="flex items-center gap-2 text-title">{all && <Check size={16} aria-hidden />}{all ? 'All set' : where && !where.value ? 'Where is the data?' : `This agent needs ${n} thing${n === 1 ? '' : 's'}`}</h2>
        <p className="text-muted">{all ? 'Everything this agent needs is connected. Check what it may do, then continue.' : 'It only gets what you allow here, and nothing else.'}</p>
        {request && <p className="text-muted">You asked: "{request}"</p>}
      </div>
      {said && <Notice tone={said.how === 'failed' ? 'stop' : 'plain'} icon={CircleAlert} title={said.how === 'failed' ? `${said.app} didn't connect` : `You cancelled the ${said.app} sign-in`}>{said.how === 'failed' ? `The sign-in didn't go through, so nothing changed. Try again${none ? '.' : ', or ask your admin if it keeps happening.'}` : 'Nothing changed. You can connect it when you are ready.'}</Notice>}
      {where && <ChoiceList label="Where is the data?" value={where.value} onChange={where.onPick} options={where.options.map((a) => ({ v: a.id, l: a.name, d: a.description }))} />}
      {n > 0 && <ul data-tour="connect" className="grid gap-3">{needs.map((c) => <ConnectionCard key={c.app.id} {...c} />)}</ul>}
      {(onAdd || extras.length > 0) && <Section title="Anything else it can use" aside={onAdd && <Button size="sm" icon={Plus} onClick={onAdd}>{admin ? 'Add an app, plugin or MCP server' : 'Add an app'}</Button>}>
        {extras.length ? <ul className="grid gap-3">{extras.map((c) => <ConnectionCard key={c.app.id} {...c} />)}</ul> : <p className="text-muted">Nothing extra. Most agents don't need any.</p>}
      </Section>}
    </div>
  )
}
