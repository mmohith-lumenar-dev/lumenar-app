import { Bot, type LucideIcon, PanelLeft, Search, SquarePen } from 'lucide-react'
import type { ReactNode } from 'react'
import { titleOf } from '../model/chat'
import { link } from '../model/nav'
import { Lamp } from '../parts/AgentMark'
import { Star, Wordmark } from '../parts/Brand'
import { IconButton, cx } from '../ui'

type P = {
  at: string; /** Null on a server without chats. */ chats: { id: string; title: string }[] | null; /** How many things wait for this person. */ needs: number; me: string
  onGo: (r: string) => void; onNew: () => void; onSearch: () => void; onHide: () => void
}
const row = 'tap press cursor-default flex min-h-8 w-full items-center gap-3 rounded-ctl px-3 text-muted hover:text-ink aria-[current=page]:bg-layer2 aria-[current=page]:font-medium aria-[current=page]:text-ink'
/** Where you can go: a new chat, what needs you, your agents, your chats. All the rest is one step behind Settings. */
export function Sidebar({ at, chats, needs, me, onGo, onNew, onSearch, onHide }: P) {
  const here = (on: boolean) => (on ? ('page' as const) : undefined)
  const item = (to: string, label: string, mark: ReactNode, on: boolean, n?: number) => <li><a {...link(to, onGo)} className={row} aria-current={here(on)}><span className="flex w-4 shrink-0 justify-center">{mark}</span><span className="flex-1 truncate">{label}</span>{!!n && <span className="text-sm">{n}</span>}</a></li>
  const icon = (I: LucideIcon) => <I size={16} aria-hidden />
  return (
    <nav aria-label="Main" className="flex h-full min-h-0 w-full flex-col px-3 pb-3">
      <div className="flex h-12 shrink-0 items-center gap-1 pl-2">
        <Star size={20} /><span className="ml-1.5 flex-1"><Wordmark height={11} /></span>
        <IconButton label="Search" tip="Search (Ctrl K)" icon={Search} aria-keyshortcuts="Control+K" onClick={onSearch} />
        <IconButton label="Hide sidebar" icon={PanelLeft} onClick={onHide} />
      </div>
      <ul className="mt-2 grid shrink-0 grid-cols-[minmax(0,1fr)] gap-px">
        <li><a {...link('home', onNew)} className={cx(row, 'font-medium text-ink!')} aria-current={here(at === 'home')}><span className="flex w-4 shrink-0 justify-center">{icon(SquarePen)}</span>{chats ? 'New chat' : 'New agent'}</a></li>
        {(needs > 0 || at === 'approvals') && item('approvals', 'Needs you', needs ? <Lamp /> : <span className="size-2 rounded-full border border-control" aria-hidden />, at === 'approvals', needs)}
        {item('agents', 'Agents', icon(Bot), at === 'agents' || at === 'new-agent' || /^(agent|draft)-/.test(at))}
      </ul>
      <div className="fades -mx-3 mt-5 min-h-0 flex-1 overflow-y-auto px-3 pb-2">
        {!!chats?.length && <section aria-label="Chats"><h2 className="px-3 pb-1 text-sm font-normal tracking-normal text-muted">Chats</h2><ul className="grid grid-cols-[minmax(0,1fr)] gap-px">{chats.map((c) => <li key={c.id}><a {...link('chat-' + c.id, onGo)} title={titleOf(c)} className={row} aria-current={here(at === 'chat-' + c.id)}><span className="truncate">{titleOf(c)}</span></a></li>)}</ul></section>}
      </div>
      <a {...link('settings', onGo)} data-tour="settings" aria-label={`Settings, ${me}`} className={cx(row, 'mt-2 h-12 shrink-0')} aria-current={here(at === 'settings')}>
        <span aria-hidden className="-ml-1 flex size-7 shrink-0 items-center justify-center rounded-full bg-layer2 text-xs font-medium text-ink ring-1 ring-line">{me.split(' ').map((x) => x[0]).join('').slice(0, 2).toUpperCase()}</span>
        <span className="min-w-0 flex-1"><span className="block truncate leading-5 font-medium text-ink">{me}</span><span className="block text-sm leading-4 font-normal text-muted">Settings</span></span>
      </a>
    </nav>
  )
}
