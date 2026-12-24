import { BookOpen, ChevronsUpDown, FilePen, House, Inbox, LibraryBig, LogOut, type LucideIcon, Plug, Plus, Settings2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { AgentMark } from '../parts/AgentMark'
import type { Status } from '../parts/status'
import { IconButton, Menu, MenuChoice, MenuItem, MenuLine, cx } from '../ui'

export type SideAgent = { id: string; name: string; status: Status }
type P = {
  at: string; agents: SideAgent[]; drafts?: { id: string; name: string }[]; inbox: number; me: string; role: 'admin' | 'member'; theme: 'Light' | 'Dark' | 'System'
  onGo: (r: string) => void; onNew: () => void; /** Only with the mock server. A real role comes from the company. */ onViewAs?: (v: 'admin' | 'member') => void; onTheme: (t: 'Light' | 'Dark' | 'System') => void; onSignOut: () => void; server: ReactNode
}
const rowCls = 'tap press flex h-9 w-full items-center gap-3 rounded-ctl px-3 text-muted hover:text-ink aria-[current=page]:bg-layer2 aria-[current=page]:font-medium aria-[current=page]:text-ink'
function Row({ icon: Icon, children, to, at, onGo, n, tour }: { icon: LucideIcon; children: ReactNode; to: string; at: string; onGo: P['onGo']; n?: number; tour?: string }) {
  return (
    <button type="button" data-tour={tour} className={rowCls} aria-current={at === to ? 'page' : undefined} onClick={() => onGo(to)}>
      <Icon size={16} className="shrink-0" aria-hidden /><span className="flex-1">{children}</span>
      {!!n && <span className="text-xs text-muted" aria-label={`${n} waiting`}>{n}</span>}
    </button>
  )
}
export function Sidebar({ at, agents, drafts = [], inbox, me, role, theme, onGo, onNew, onViewAs, onTheme, onSignOut, server }: P) {
  const initials = me.split(' ').map((x) => x[0]).join('')
  return (
    <nav aria-label="Main" className="flex h-full min-h-0 w-full flex-col p-3 pt-2">
      <Row icon={House} to="home" at={at} onGo={onGo}>Home</Row>
      <Row icon={Inbox} to="approvals" at={at} onGo={onGo} n={inbox}>Inbox</Row>
      <Row icon={LibraryBig} to="templates" at={at} onGo={onGo}>Library</Row>
      <div className="mt-6 mb-1 flex items-center justify-between pr-1 pl-3"><h2 className="text-sm font-normal tracking-normal text-faint">Agents</h2><IconButton label="New agent" icon={Plus} onClick={onNew} /></div>
      <ul className="fades grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] content-start gap-px overflow-y-auto">
        {agents.map((a) => (
          <li key={a.id}>
            <button type="button" className={rowCls} aria-current={at === 'agent-' + a.id ? 'page' : undefined} onClick={() => onGo('agent-' + a.id)}>
              <span className="flex w-4 justify-center"><AgentMark status={a.status} /></span>
              <span className="flex-1 truncate" title={a.name}>{a.name}</span>
            </button>
          </li>
        ))}
        {drafts.map((d) => <li key={d.id}><button type="button" className={rowCls} aria-current={at === 'draft-' + d.id ? 'page' : undefined} onClick={() => onGo('draft-' + d.id)}><FilePen size={14} className="mx-px shrink-0" aria-hidden /><span className="flex-1 truncate" title={d.name}>{d.name}</span><span className="text-xs text-muted">Draft</span></button></li>)}
        {!agents.length && !drafts.length && <li className="px-3 py-1 text-sm text-muted">No agents yet.</li>}
      </ul>
      <div className="mt-2 grid gap-px">
        <Row icon={BookOpen} to="guide" at={at} onGo={onGo} tour="guide">Guide</Row>
        {server}
        <Menu
          side="top" align="start"
          trigger={
            <button type="button" className={cx(rowCls, 'mt-2 h-12')}>
              <span aria-hidden className="flex -ml-1 size-7 items-center justify-center rounded-full bg-layer2 text-xs font-medium text-ink ring-1 ring-line">{initials}</span>
              <span className="min-w-0 flex-1"><span className="block truncate leading-5 font-medium text-ink">{me}</span><span className="block text-sm leading-4 text-muted">{role === 'admin' ? 'Admin' : 'Business user'}</span></span>
              <ChevronsUpDown size={14} className="text-faint" aria-hidden />
            </button>
          }
        >
          <MenuItem icon={Settings2} onClick={() => onGo('preferences')}>Settings</MenuItem>
          <MenuItem icon={Plug} onClick={() => onGo('my-connections')}>My connections</MenuItem>
          {onViewAs && <><MenuLine /><MenuChoice label="View the sample as" value={role} onChange={onViewAs} options={[{ v: 'admin', l: 'Admin' }, { v: 'member', l: 'Business user' }]} /></>}
          <MenuLine />
          <MenuChoice label="Theme" value={theme} onChange={onTheme} options={[{ v: 'Light', l: 'Light' }, { v: 'Dark', l: 'Dark' }, { v: 'System', l: 'Same as my computer' }]} />
          <MenuLine />
          <MenuItem icon={LogOut} onClick={onSignOut}>Sign out</MenuItem>
        </Menu>
      </div>
    </nav>
  )
}
