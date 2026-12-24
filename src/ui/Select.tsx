import { Select as S } from '@base-ui/react/select'
import { Check, ChevronsUpDown } from 'lucide-react'
import { cx } from './cx'

type Opt<V extends string> = { v: V; l: string; d?: string }
/** For settings with many values. Questions use ChoiceList instead, so every answer is visible. */
export function Select<V extends string>({ label, value, options, onChange, className }: { label: string; value: V; options: (V | Opt<V>)[]; onChange: (v: V) => void; className?: string }) {
  const items = options.map((o): Opt<V> => (typeof o === 'string' ? { v: o, l: o } : o))
  return (
    <S.Root value={value} onValueChange={(v) => v && onChange(v as V)} items={items.map((o) => ({ value: o.v, label: o.l }))}>
      <S.Trigger aria-label={label} className={cx('tap inline-flex h-9 min-w-28 items-center justify-between gap-2 rounded-ctl border border-line2 bg-canvas pr-2.5 pl-3 text-base shadow-raised press', className)}>
        <S.Value className="truncate" />
        <S.Icon><ChevronsUpDown size={14} className="text-faint" aria-hidden /></S.Icon>
      </S.Trigger>
      <S.Portal>
        <S.Positioner sideOffset={6} alignItemWithTrigger={false} className="z-50">
          <S.Popup className="pop max-h-80 min-w-(--anchor-width) overflow-auto rounded-card border border-line bg-float p-1 shadow-overlay outline-none">
            {items.map((o) => (
              <S.Item key={o.v} value={o.v} className="flex min-h-8 items-center justify-between gap-4 rounded-ctl px-2.5 py-1.5 text-base outline-none data-[highlighted]:bg-layer">
                <span><S.ItemText>{o.l}</S.ItemText>{o.d && <span className="block text-sm text-muted">{o.d}</span>}</span>
                <S.ItemIndicator><Check size={16} aria-hidden /></S.ItemIndicator>
              </S.Item>
            ))}
          </S.Popup>
        </S.Positioner>
      </S.Portal>
    </S.Root>
  )
}
