import { Activity, BookOpen, Bot, ChartColumn, CalendarDays, ChevronsUpDown, Cpu, EyeOff, FileText, KeyRound, LayoutTemplate, ListChecks, LogOut, type LucideIcon, Plug, Plus, Scale, ScrollText, Settings2, ShieldCheck, Sun } from 'lucide-react'
import type { ReactNode } from 'react'
import { link } from '../model/nav'
import { CONSOLE } from '../model/settings'
import { Menu, MenuChoice, MenuItem, MenuLine, cx } from '../ui'

type P = {
  at: string; agents: number; inbox: number; me: string; role: 'admin' | 'member'
  onGo: (r: string) => void; onNew: () => void; /** Only with the mock server. A real role comes from the company. */ onViewAs?: (v: 'admin' | 'member') => void; onSignOut: () => void; server: ReactNode
}
type Item = { to: string; label: string; icon: LucideIcon; n?: number; tour?: string }
const ICONS: Record<string, LucideIcon> = { policies: Scale, rules: EyeOff, audit: ScrollText, engines: Cpu, usage: ChartColumn, requests: Activity, keys: KeyRound }
const rowCls = 'tap press cursor-default flex h-8 w-full items-center gap-3 rounded-ctl px-3 text-muted hover:text-ink aria-[current=page]:bg-layer2 aria-[current=page]:font-medium aria-[current=page]:text-ink'
const Row = ({ i, at, onGo }: { i: Item; at: string; onGo: P['onGo'] }) => (
  <li>
    <a {...link(i.to, onGo)} data-tour={i.tour} className={rowCls} aria-current={at === i.to || (i.to === 'agents' && /^(agent|draft)-/.test(at)) ? 'page' : undefined}>
      <i.icon size={16} className="shrink-0" aria-hidden /><span className="flex-1 truncate">{i.label}</span>
      {!!i.n && <span className="font-mono text-xs text-muted">{i.n}</span>}
    </a>
  </li>
)
export function Sidebar({ at, agents, inbox, me, role, onGo, onNew, onViewAs, onSignOut, server }: P) {
  const initials = me.split(' ').map((x) => x[0]).join(''), admin = role === 'admin'
  const groups: { group: string; items: Item[] }[] = [
    { group: 'Operate', items: [{ to: 'approvals', label: 'Approvals', icon: ShieldCheck, n: inbox }, { to: 'agents', label: 'Agents', icon: Bot, n: agents }] },
    { group: 'Your assistant', items: [{ to: 'brief', label: 'Morning brief', icon: Sun }, { to: 'meetings', label: 'Meetings', icon: CalendarDays }, { to: 'follow-ups', label: 'Follow-ups', icon: ListChecks }, { to: 'documents', label: 'Documents', icon: FileText }] },
    { group: 'Build', items: [...(__LATER__ ? [{ to: 'templates', label: 'Templates', icon: LayoutTemplate }] : []), { to: admin ? 'connections' : 'my-connections', label: 'Connections', icon: Plug }] },
    ...(admin ? CONSOLE.map((g) => ({ group: g.group, items: g.pages.map((p) => ({ to: p.id, label: p.label, icon: ICONS[p.id] })) })) : []),
  ]
  return (
    <nav aria-label="Main" className="flex h-full min-h-0 w-full flex-col p-3 pt-2">
      <a {...link('home', onNew)} aria-current={at === 'home' ? 'page' : undefined} className="tap press flex h-9 shrink-0 cursor-default items-center gap-3 rounded-ctl border border-line2 bg-canvas px-3 font-medium text-ink shadow-raised hover:border-control/70 aria-[current=page]:border-control"><Plus size={16} aria-hidden />New agent</a>
      <div className="fades -mx-3 min-h-0 flex-1 overflow-y-auto px-3 pb-2">
        {groups.map((g) => (
          <section key={g.group} aria-label={g.group} className="mt-5">
            <h2 className="px-3 pb-1 text-sm font-medium tracking-normal text-ink">{g.group}</h2>
            <ul className="grid gap-px">{g.items.map((i) => <Row key={i.to} i={i} at={at} onGo={onGo} />)}</ul>
          </section>
        ))}
      </div>
      <ul className="grid gap-px border-t border-line pt-2">
        <Row i={{ to: 'guide', label: 'Docs', icon: BookOpen, tour: 'guide' }} at={at} onGo={onGo} />
        <li>{server}</li>
      </ul>
      <Menu
        side="top" align="start"
        trigger={
          <button type="button" className={cx(rowCls, 'mt-2 h-12 shrink-0')}>
            <span aria-hidden className="-ml-1 flex size-7 items-center justify-center rounded-full bg-layer2 text-xs font-medium text-ink ring-1 ring-line">{initials}</span>
            <span className="min-w-0 flex-1"><span className="block truncate leading-5 font-medium text-ink">{me}</span><span className="block text-sm leading-4 text-muted">{admin ? 'Admin' : 'Member'}</span></span>
            <ChevronsUpDown size={14} className="text-faint" aria-hidden />
          </button>
        }
      >
        <MenuItem icon={Settings2} onClick={() => onGo('preferences')}>Settings</MenuItem>
        {onViewAs && <><MenuLine /><MenuChoice label="View the sample as" value={role} onChange={onViewAs} options={[{ v: 'admin', l: 'Admin' }, { v: 'member', l: 'Member' }]} /></>}
        <MenuLine />
        <MenuItem icon={LogOut} onClick={onSignOut}>Sign out</MenuItem>
      </Menu>
    </nav>
  )
}
