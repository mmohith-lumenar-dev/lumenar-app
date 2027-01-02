import { ChevronLeft, Menu as MenuIcon, PanelLeft, SquarePen } from 'lucide-react'
import type { ReactNode } from 'react'
import { link } from '../model/nav'
import { IconButton, cx } from '../ui'

/** Above the page: where you are, and the way back. On a wide screen it is only there when it has something to say. */
export function TopBar({ back, chat, side, home, label, onSide, onDrawer, onNew }: { back?: { to: string; label: string }; /** The menu of the open chat. */ chat?: ReactNode; side: boolean; home: boolean; /** What the button on the right starts. */ label: string; onSide: () => void; onDrawer: () => void; onNew: () => void }) {
  return (
    <header className={cx('flex h-12 shrink-0 items-center gap-1 px-2', side && !back && !chat && 'md:hidden')}>
      <IconButton className="md:hidden" data-tour="settings" label="Open menu" icon={MenuIcon} onClick={onDrawer} />
      {!side && <IconButton className="max-md:hidden" label="Show sidebar" icon={PanelLeft} onClick={onSide} />}
      {chat ?? (back && <a {...link(back.to)} className="tap press flex h-8 items-center gap-1 rounded-ctl pr-3 pl-1.5 text-muted hover:text-ink"><ChevronLeft size={16} aria-hidden />{back.label}</a>)}
      <span className="flex-1" />
      {!home && <IconButton className={cx(side && 'md:hidden')} label={label} icon={SquarePen} onClick={onNew} />}
    </header>
  )
}
