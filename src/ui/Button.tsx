import type { LucideIcon } from 'lucide-react'
import { type ComponentProps, type MouseEvent, type ReactNode, useState } from 'react'
import { cx } from './cx'
import { Tip } from './Popup'

const base =
  'tap inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-ctl font-medium transition-[background-color,border-color,color,scale] duration-120 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-40 aria-disabled:opacity-40 aria-busy:pointer-events-none aria-busy:opacity-60'
const looks = {
  main: 'bg-main text-onmain hover:bg-mainhover',
  plain: 'border border-line2 bg-canvas shadow-raised hover:border-control/70 hover:bg-layer active:bg-layer2',
  quiet: 'text-muted hover:bg-layer hover:text-ink active:bg-layer2',
}
const sizes = { sm: 'h-7 px-3 text-sm', md: 'h-9 px-3.5 text-base', lg: 'h-10 px-4 text-base' }

/** While an answer is on its way the button waits too, so a second click can't do it twice. */
function useBusy(onClick: ComponentProps<'button'>['onClick']) {
  const [busy, setBusy] = useState(false), done = () => setBusy(false)
  return {
    ...(busy && { 'aria-busy': true }),
    onClick: onClick && ((e: MouseEvent<HTMLButtonElement>) => {
      if (busy) return
      const r: unknown = onClick(e)
      if (r instanceof Promise) { setBusy(true); void r.then(done, done) }
    }),
  }
}
export type ButtonProps = ComponentProps<'button'> & { look?: keyof typeof looks; size?: keyof typeof sizes; icon?: LucideIcon }
export function Button({ look = 'plain', size = 'md', icon: Icon, className, children, onClick, ...rest }: ButtonProps) {
  const wait = useBusy(onClick)
  return (
    <button type="button" className={cx(base, looks[look], sizes[size], className)} {...rest} {...wait}>
      {Icon && <Icon size={size === 'sm' ? 14 : 16} aria-hidden className="-ml-0.5" />}
      {children}
    </button>
  )
}

/** A square button with only an icon. It always has a name, shown on hover and focus. */
export function IconButton({ label, icon: Icon, className, tip = label, size = 16, onClick, ...rest }: Omit<ComponentProps<'button'>, 'children'> & { label: string; icon: LucideIcon; tip?: ReactNode; size?: number }) {
  const wait = useBusy(onClick)
  return (
    <Tip text={tip}>
      <button type="button" aria-label={label} className={cx('tap-sq inline-flex size-7 shrink-0 items-center justify-center rounded-ctl text-muted press hover:text-ink disabled:pointer-events-none disabled:opacity-40 aria-busy:pointer-events-none aria-busy:opacity-60', className)} {...rest} {...wait}>
        <Icon size={size} aria-hidden />
      </button>
    </Tip>
  )
}
