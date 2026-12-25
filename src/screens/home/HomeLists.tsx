import { ChevronRight, CircleAlert, UserRound } from 'lucide-react'
import { link } from '../../model/nav'
import { Lamp } from '../../parts/AgentMark'
import type { InboxItem } from '../../parts/status'
import { List } from '../../ui'

/** What kind of thing is waiting: a yes, a stopped agent or a colleague. Shared by Home and the Inbox. */
export const ItemMark = ({ kind }: { kind: InboxItem['kind'] }) => (
  <span className="flex h-5.5 w-4 shrink-0 items-center justify-center">
    {kind === 'yes' ? <Lamp label="Waiting for a yes" /> : kind === 'stopped' ? <CircleAlert size={16} className="text-stop" aria-label="Stopped" /> : <UserRound size={16} className="text-muted" aria-label="Request" />}
  </span>
)
/** The most urgent things, with what is unusual about each. */
export const NeedsYou = ({ items, onOpen }: { items: InboxItem[]; onOpen: (key: string) => void }) => (
  <List>
    {items.map((i) => (
      <li key={i.key}>
        <a {...link('approvals', () => onOpen(i.key))} className="press group flex cursor-default w-full items-start gap-3 px-4 py-3 -outline-offset-2">
          <ItemMark kind={i.kind} />
          <span className="min-w-0 flex-1"><span className="block font-medium">{i.title}</span><span className="block truncate text-sm text-muted" title={i.why}>{i.agent}{i.why && <> · {i.why}</>}</span></span>
          {i.wait && <span className="shrink-0 text-sm leading-[22px] text-muted">{i.wait}</span>}
          <ChevronRight size={16} className="mt-[3px] shrink-0 text-faint transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden />
        </a>
      </li>
    ))}
  </List>
)
