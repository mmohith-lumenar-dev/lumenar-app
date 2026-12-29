import { FilePen, Menu as MenuIcon, PanelLeft, Search, X } from 'lucide-react'
import { AgentMark } from '../parts/AgentMark'
import { Star, Wordmark } from '../parts/Brand'
import type { Status } from '../parts/status'
import { IconButton, Kbd, cx } from '../ui'

export type TabInfo = { id: string; label: string; status?: Status }

/** Open agents and drafts. Middle-click or the cross closes one. */
export function TabStrip({ tabs, at, onGo, onClose }: { tabs: TabInfo[]; at: string; onGo: (id: string) => void; onClose: (id: string) => void }) {
  return (
    <div role="group" aria-label="Open tabs" className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto [scrollbar-width:none]">
      {tabs.map((t) => {
        const on = t.id === at
        return (
          <div key={t.id} ref={on ? (e) => e?.scrollIntoView({ block: 'nearest', inline: 'nearest' }) : undefined} className={cx('group rise flex h-8 max-w-56 min-w-28 shrink items-center rounded-ctl border transition-colors duration-120', on ? 'border-line bg-canvas shadow-raised' : 'border-transparent hover:bg-layer2/70')} onAuxClick={(e) => e.button === 1 && onClose(t.id)}>
            <button type="button" aria-current={on ? 'page' : undefined} onClick={() => onGo(t.id)} className={cx('flex h-full min-w-0 flex-1 items-center gap-2 rounded-ctl pl-3 text-sm', on ? 'text-ink' : 'text-muted')}>
              {t.status ? <AgentMark status={t.status} size={14} /> : <FilePen size={14} className="shrink-0" aria-hidden />}
              <span className="truncate" title={t.label}>{t.label}</span>
            </button>
            <button type="button" aria-label={`Close ${t.label}`} onClick={() => onClose(t.id)} className={cx('mr-1 inline-flex size-6 shrink-0 items-center justify-center rounded-in text-muted transition-opacity duration-120 hover:bg-layer2 hover:text-ink focus-visible:opacity-100 group-hover:opacity-100', !on && 'opacity-0')}><X size={14} aria-hidden /></button>
          </div>
        )
      })}
    </div>
  )
}

export function TitleBar({ tabs, at, title, side, onSide, onDrawer, onGo, onClose, onSearch }: { tabs: TabInfo[]; at: string; title: string; side: boolean; onSide: () => void; onDrawer: () => void; onGo: (id: string) => void; onClose: (id: string) => void; onSearch: () => void }) {
  return (
    <header className="flex h-12 shrink-0 items-center gap-2 px-3">
      <IconButton className="md:hidden" data-tour="guide status" label="Open menu" icon={MenuIcon} onClick={onDrawer} />
      <IconButton className="max-md:hidden" label={side ? 'Hide sidebar' : 'Show sidebar'} icon={PanelLeft} onClick={onSide} />
      <span className={cx('flex items-center gap-3 overflow-hidden px-1 transition-[width] duration-320 ease-glide', side ? 'md:w-[204px]' : 'md:w-[30px]')}><Star size={22} /><span aria-hidden={!side || undefined} className={cx('shrink-0 transition-opacity duration-200 max-md:hidden', !side && 'opacity-0')}><Wordmark height={12} /></span></span>
      <p className="flex-1 truncate font-medium md:hidden">{title}</p>
      <div className="flex min-w-0 flex-1 items-center gap-1 max-md:hidden">
        <TabStrip tabs={tabs} at={at} onGo={onGo} onClose={onClose} />
      </div>
      <button type="button" onClick={onSearch} aria-keyshortcuts="Control+K" className="tap press flex h-8 items-center gap-2 rounded-ctl pr-1.5 pl-2.5 text-sm text-muted hover:text-ink">
        <Search size={14} aria-hidden /><span className="max-md:sr-only">Search</span><span className="max-md:hidden"><Kbd>Ctrl K</Kbd></span>
      </button>
    </header>
  )
}
