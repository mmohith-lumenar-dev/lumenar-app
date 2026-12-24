import type { LucideIcon } from 'lucide-react'
import type { ComponentProps, ReactNode } from 'react'
import { cx } from './cx'

export const Kbd = ({ children }: { children: ReactNode }) => (
  <kbd aria-hidden className="inline-flex h-5 min-w-5 items-center justify-center rounded-in border border-line bg-canvas px-1 font-mono text-xs text-muted">{children}</kbd>
)
const tones = { plain: 'border-line bg-layer text-muted', wait: 'border-waitline bg-waitbg text-wait', stop: 'border-stopline bg-stopbg text-stop' }
/** A status in words. Amber and red always come with an icon as well. */
export const Badge = ({ tone = 'plain', icon: Icon, children }: { tone?: keyof typeof tones; icon?: LucideIcon; children: ReactNode }) => (
  <span className={cx('inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full border px-2 text-sm whitespace-nowrap', tones[tone])}>
    {Icon && <Icon size={14} aria-hidden />}
    {children}
  </span>
)
/** A message on the page itself. Results that matter never live only in a passing toast. */
export const Notice = ({ tone = 'plain', icon: Icon, title, children, action }: { tone?: keyof typeof tones; icon: LucideIcon; title?: ReactNode; children?: ReactNode; action?: ReactNode }) => (
  <div className={cx('flex flex-wrap items-start gap-x-3 gap-y-3 rounded-card border p-4 text-ink', tone === 'plain' ? 'border-line bg-chrome' : tone === 'wait' ? 'border-waitline bg-waitbg' : 'border-stopline bg-stopbg')}>
    <Icon size={16} aria-hidden className={cx('mt-[3px] shrink-0', tone === 'wait' ? 'text-wait' : tone === 'stop' ? 'text-stop' : 'text-muted')} />
    <div className="min-w-0 flex-1 basis-56">
      {title && <p className="font-medium">{title}</p>}
      {children && <div className={cx('text-base', !!title && 'mt-0.5')}>{children}</div>}
    </div>
    {action}
  </div>
)
export const Empty = ({ icon: Icon, title, children, action }: { icon: LucideIcon; title: string; children?: ReactNode; action?: ReactNode }) => (
  <div className="flex flex-col items-center gap-1 rounded-card px-6 py-12 text-center">
    <Icon size={20} className="mb-3 text-faint" aria-hidden />
    <p className="font-medium">{title}</p>
    {children && <p className="max-w-80 text-muted">{children}</p>}
    {action && <div className="mt-4">{action}</div>}
  </div>
)
/** Rows inside one hairline box. */
export const List = ({ className, ...rest }: ComponentProps<'ul'>) => <ul className={cx('divide-y divide-line overflow-hidden rounded-card border border-line bg-canvas', className)} {...rest} />

export function Table({ label, head, children }: { label: string; head: string[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-card border border-line bg-canvas" tabIndex={0} role="region" aria-label={label}>
      <table className="w-full border-collapse text-left text-base [&_td]:px-4 [&_td]:py-3 [&_tbody_tr]:border-t [&_tbody_tr]:border-line">
        <thead><tr>{head.map((h) => <th key={h} scope="col" className="px-4 py-3 text-sm font-medium whitespace-nowrap text-muted">{h}</th>)}</tr></thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  )
}
/** Label on the left, value on the right. Used for every To, Subject and When. */
export const Facts = ({ rows }: { rows: [label: string, value: ReactNode][] }) => (
  <dl className="grid grid-cols-[auto_1fr] items-baseline gap-x-4 gap-y-2">
    {rows.map(([k, v]) => <div key={k} className="contents"><dt className="text-muted">{k}</dt><dd className="min-w-0 break-words">{v}</dd></div>)}
  </dl>
)
export const Section = ({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) => (
  <section className="grid gap-3">
    <div className="flex min-h-7 items-center justify-between gap-3"><h2 className="text-base">{title}</h2>{aside}</div>
    {children}
  </section>
)
export const Fold = ({ title, children, open }: { title: ReactNode; children: ReactNode; open?: boolean }) => (
  <details open={open} className="group">
    <summary className="tap inline-flex min-h-7 cursor-default list-none items-center gap-2 rounded-in text-sm text-muted transition-colors duration-120 hover:text-ink [&::-webkit-details-marker]:hidden">
      <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden className="transition-transform duration-150 group-open:rotate-90"><path d="M3 1.5 7 5 3 8.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
      {title}
    </summary>
    <div className="pt-2">{children}</div>
  </details>
)
