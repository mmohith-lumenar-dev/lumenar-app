import { Radio } from '@base-ui/react/radio'
import { RadioGroup } from '@base-ui/react/radio-group'
import type { LucideIcon } from 'lucide-react'
import { cx } from './cx'
import { Kbd } from './Bits'

export type Choice<V extends string = string> = { v: V; l: string; d?: string }
/** Every answer visible, large targets. Choosing never submits anything. */
export function ChoiceList<V extends string>({ label, value, options, onChange, keys, className }: { label: string; value: V | null; options: Choice<V>[]; onChange: (v: V) => void; keys?: boolean; className?: string }) {
  return (
    <RadioGroup aria-label={label} value={value ?? ''} onValueChange={(v) => onChange(v as V)} className={cx('overflow-hidden rounded-card border border-line bg-canvas', className)}>
      {options.map((o, i) => (
        <label key={o.v} className={cx('flex min-h-12 items-center gap-3 px-4 py-2 press', i > 0 && 'border-t border-line', value === o.v && 'bg-layer')}>
          {keys && <Kbd>{i + 1}</Kbd>}
          <span className="min-w-0 flex-1">
            <span className="block">{o.l}</span>
            {o.d && <span className="block text-sm text-muted">{o.d}</span>}
          </span>
          <Radio.Root value={o.v} className="size-4 shrink-0 rounded-full border border-control bg-canvas transition-[border-width,border-color] duration-120 data-[checked]:border-[5px] data-[checked]:border-main" />
        </label>
      ))}
    </RadioGroup>
  )
}

/** Two to four short options side by side. */
export function Segmented<V extends string>({ label, value, options, onChange, className }: { label: string; value: V; options: { v: V; l: string; icon?: LucideIcon; n?: number }[]; onChange: (v: V) => void; className?: string }) {
  return (
    <RadioGroup aria-label={label} value={value} onValueChange={(v) => onChange(v as V)} className={cx('inline-flex rounded-ctl bg-layer p-0.5 ring-1 ring-line ring-inset', className)}>
      {options.map(({ v, l, icon: Icon, n }) => (
        <Radio.Root key={v} value={v} aria-label={n === undefined ? l : `${l}, ${n}`} className="tap inline-flex h-7 flex-1 items-center justify-center gap-1.5 rounded-in px-3 text-sm font-medium whitespace-nowrap text-muted transition-colors duration-120 hover:text-ink data-[checked]:bg-pill data-[checked]:text-ink data-[checked]:shadow-raised">
          {Icon && <Icon size={14} aria-hidden />}
          {l}
          {n !== undefined && <span className="text-xs text-muted">{n}</span>}
        </Radio.Root>
      ))}
    </RadioGroup>
  )
}
