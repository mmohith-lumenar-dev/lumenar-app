import { Menu as M } from '@base-ui/react/menu'
import { Popover as P } from '@base-ui/react/popover'
import { Tooltip as T } from '@base-ui/react/tooltip'
import { Check, type LucideIcon } from 'lucide-react'
import type { ReactElement, ReactNode } from 'react'
import { cx } from './cx'

const box = 'pop z-50 rounded-card border border-line bg-float shadow-overlay outline-none'

/** Only ever repeats or extends a visible name. Nothing essential lives here. */
export function Tip({ text, children }: { text: ReactNode; children: ReactElement }) {
  return (
    <T.Root>
      <T.Trigger render={children} />
      <T.Portal>
        <T.Positioner sideOffset={6} className="z-50">
          <T.Popup className="fade max-w-64 rounded-in bg-main px-2 py-1 text-sm text-onmain">{text}</T.Popup>
        </T.Positioner>
      </T.Portal>
    </T.Root>
  )
}
export const TipProvider = T.Provider

export function Popover({ trigger, title, children, side = 'bottom', align = 'start', className }: { trigger: ReactElement; title: string; children: ReactNode; side?: 'top' | 'bottom' | 'right'; align?: 'start' | 'center' | 'end'; className?: string }) {
  return (
    <P.Root>
      <P.Trigger render={trigger} />
      <P.Portal>
        <P.Positioner side={side} align={align} sideOffset={6} className="z-50">
          <P.Popup className={cx(box, 'w-72 p-4', className)}>
            <P.Title className="mb-2 text-sm font-semibold">{title}</P.Title>
            {children}
          </P.Popup>
        </P.Positioner>
      </P.Portal>
    </P.Root>
  )
}
export const PopoverClose = P.Close

const row = 'flex min-h-8 cursor-default items-center gap-2.5 rounded-ctl px-2.5 text-base outline-none data-[highlighted]:bg-layer'
export function Menu({ trigger, children, side = 'bottom', align = 'end' }: { trigger: ReactElement; children: ReactNode; side?: 'top' | 'bottom'; align?: 'start' | 'end' }) {
  return (
    <M.Root>
      <M.Trigger render={trigger} />
      <M.Portal>
        <M.Positioner side={side} align={align} sideOffset={6} className="z-50">
          <M.Popup className={cx(box, 'min-w-52 p-1')}>{children}</M.Popup>
        </M.Positioner>
      </M.Portal>
    </M.Root>
  )
}
export function MenuItem({ icon: Icon, children, onClick }: { icon?: LucideIcon; children: ReactNode; onClick: () => void }) {
  return (
    <M.Item className={row} onClick={onClick}>
      {Icon && <Icon size={16} className="text-muted" aria-hidden />}
      {children}
    </M.Item>
  )
}
export const MenuLine = () => <M.Separator className="my-1 h-px bg-line" />
export function MenuChoice<V extends string>({ label, value, options, onChange }: { label: string; value: V; options: { v: V; l: string }[]; onChange: (v: V) => void }) {
  return (
    <M.Group>
      <M.GroupLabel className="px-2.5 pt-2 pb-1 text-sm text-muted">{label}</M.GroupLabel>
      <M.RadioGroup value={value} onValueChange={(v) => onChange(v as V)}>
        {options.map((o) => (
          <M.RadioItem key={o.v} value={o.v} className={cx(row, 'justify-between')}>
            {o.l}
            <M.RadioItemIndicator><Check size={16} aria-hidden /></M.RadioItemIndicator>
          </M.RadioItem>
        ))}
      </M.RadioGroup>
    </M.Group>
  )
}
