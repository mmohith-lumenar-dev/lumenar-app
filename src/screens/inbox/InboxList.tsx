import { Inbox } from 'lucide-react'
import type { InboxItem } from '../../parts/status'
import { Empty, Segmented, cx } from '../../ui'
import { ItemMark } from '../home/HomeLists'

export type Decided = { key: string; title: string; agent: string; out: string }

/** Approvals, stopped agents and requests together, most urgent first. */
export function InboxList({ items, done, view, onView, sel, onSel }: { items: InboxItem[]; done: Decided[]; view: 'waiting' | 'done'; onView: (v: 'waiting' | 'done') => void; sel: string | null; onSel: (key: string) => void }) {
  const row = (key: string, title: string, under: string, side?: string, kind?: InboxItem['kind']) => (
    <li key={key}>
      <button type="button" aria-current={sel === key || undefined} onClick={() => onSel(key)} className={cx('flex w-full items-start gap-3 rounded-ctl px-3 py-3', sel === key ? 'bg-layer2' : 'press')}>
        {kind && <ItemMark kind={kind} />}
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-3"><span className="truncate font-medium" title={title}>{title}</span>{side && <span className="shrink-0 text-sm text-muted">{side}</span>}</span>
          <span className="block truncate text-sm text-muted" title={under}>{under}</span>
        </span>
      </button>
    </li>
  )
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center justify-between gap-2 px-6 pt-5 pb-3"><h1 className="text-title">Approvals</h1><Segmented label="Show" value={view} onChange={onView} options={[{ v: 'waiting', l: 'Waiting', n: items.length }, { v: 'done', l: 'Decided' }]} /></div>
      <div className="fades min-h-0 flex-1 overflow-y-auto px-3 pt-1 pb-4">
        {view === 'done'
          ? done.length ? <ul className="grid grid-cols-[minmax(0,1fr)] gap-1">{done.map((d) => row(d.key, d.title, d.agent, d.out))}</ul> : <Empty icon={Inbox} title="Nothing decided yet" />
          : items.length ? <ul className="grid grid-cols-[minmax(0,1fr)] gap-1">{items.map((i) => row(i.key, i.title, [i.agent, i.why].filter(Boolean).join(' · '), i.wait, i.kind))}</ul>
          : <Empty icon={Inbox} title="Nothing is waiting">Your agents ask here before they send, delete or spend anything.</Empty>}
      </div>
    </div>
  )
}
