import { Dialog as D } from '@base-ui/react/dialog'
import { X } from 'lucide-react'
import type { ReactNode } from 'react'
import { IconButton } from './Button'
import { cx } from './cx'

type P = { open: boolean; onClose: () => void; title: string; hint?: ReactNode; children: ReactNode; foot?: ReactNode; className?: string; aside?: ReactNode }
const Shade = () => <D.Backdrop className="fade fixed inset-0 z-40 bg-shade" />
const Head = ({ title, hint, aside }: Pick<P, 'title' | 'hint' | 'aside'>) => (
  <div className="flex items-start gap-3 px-6 pt-5 pb-4">
    <div className="min-w-0 flex-1">
      <D.Title className="text-read font-semibold tracking-[-0.012em]">{title}</D.Title>
      {hint && <D.Description className="mt-1 text-muted">{hint}</D.Description>}
    </div>
    {aside}
    <D.Close render={<IconButton label="Close" icon={X} />} />
  </div>
)
const Foot = ({ children }: { children: ReactNode }) => <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line px-6 py-4">{children}</div>

export function Dialog({ open, onClose, title, hint, children, foot, className }: P) {
  return (
    <D.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <D.Portal>
        <Shade />
        <D.Popup className={cx('pop fixed top-1/2 left-1/2 z-40 flex max-h-[min(86dvh,760px)] w-[min(94vw,520px)] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-panel border border-line bg-canvas shadow-overlay outline-none', className)}>
          <Head title={title} hint={hint} />
          <div className="min-h-0 flex-1 fades overflow-y-auto px-6 pb-6">{children}</div>
          {foot && <Foot>{foot}</Foot>}
        </D.Popup>
      </D.Portal>
    </D.Root>
  )
}
/** Details beside the page they belong to. */
export function Drawer({ open, onClose, title, hint, children, foot, aside }: P) {
  return (
    <D.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <D.Portal>
        <Shade />
        <D.Popup className="slide-in fixed inset-y-2 right-2 z-40 flex w-[min(calc(100vw-16px),460px)] flex-col overflow-hidden rounded-panel border border-line bg-canvas shadow-overlay outline-none">
          <Head title={title} hint={hint} aside={aside} />
          <div className="min-h-0 flex-1 fades overflow-y-auto px-6 pb-6">{children}</div>
          {foot && <Foot>{foot}</Foot>}
        </D.Popup>
      </D.Portal>
    </D.Root>
  )
}
/** The sidebar on small screens. */
export function SideSheet({ open, onClose, title, children }: Pick<P, 'open' | 'onClose' | 'title' | 'children'>) {
  return (
    <D.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <D.Portal>
        <Shade />
        <D.Popup className="slide-left fixed inset-y-0 left-0 z-40 flex w-[min(86vw,288px)] flex-col border-r border-line bg-chrome shadow-overlay outline-none">
          <D.Title className="sr-only">{title}</D.Title>
          {children}
        </D.Popup>
      </D.Portal>
    </D.Root>
  )
}
