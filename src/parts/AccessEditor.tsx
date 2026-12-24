import { Hand } from 'lucide-react'
import type { App, Tool } from '../model/types'
import { Button, List, Switch } from '../ui'

export type ToolRule = 'free' | 'ask' | 'block'
/** Single tools, in two groups. An agent can have less than the account allows, never more. */
export function AccessEditor({ app, on, allowed, need, rule, onChange, onAllow }: { app: App; on: string[]; allowed: string[]; need: string[]; rule: (t: Tool) => ToolRule; onChange: (tools: string[]) => void; onAllow?: (tool: string) => void }) {
  const group = (does: Tool['does'], title: string) => {
    const tools = app.tools.filter((t) => t.does === does)
    return tools.length > 0 && (
      <div className="grid gap-2">
        <h4 className="text-sm font-medium text-muted">{title}</h4>
        <List>
          {tools.map((t) => {
            const r = rule(t), must = need.includes(t.n), can = allowed.includes(t.n), is = on.includes(t.n) && can && r !== 'block'
            const why = r === 'block' ? 'Blocked by your company' : !can ? "This account doesn't allow it" : must ? 'Needed for this job' : ''
            return (
              <li key={t.n} className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2">
                <span className="min-w-0 flex-1 basis-40"><span className="block">{t.n}</span>{(why || r === 'ask') && <span className="flex items-center gap-1 text-sm text-muted">{!why && <Hand size={14} aria-hidden />}{why || 'Asks first, every time'}{must && r === 'ask' && can && '. Asks first, every time'}</span>}</span>
                {!can && r !== 'block' && onAllow ? <Button size="sm" aria-label={`Allow ${t.n} on this account`} onClick={() => onAllow(t.n)}>Allow</Button> : <Switch label={t.n} on={is} disabled={must || !can || r === 'block'} onChange={(v) => onChange(v ? [...on, t.n] : on.filter((x) => x !== t.n))} />}
              </li>
            )
          })}
        </List>
      </div>
    )
  }
  return <div className="grid gap-4">{group('look', 'Looks things up')}{group('change', 'Makes changes')}</div>
}
