import { Checkbox as C } from '@base-ui/react/checkbox'
import { Switch as W } from '@base-ui/react/switch'
import { Check } from 'lucide-react'

type P = { label: string; on: boolean; onChange: (on: boolean) => void; disabled?: boolean }
export const Switch = ({ label, on, onChange, disabled }: P) => (
  <W.Root aria-label={label} checked={on} onCheckedChange={onChange} disabled={disabled} className="relative inline-flex h-5 w-9 shrink-0 items-center rounded-full bg-control p-0.5 transition-colors duration-150 hover:bg-muted data-[checked]:bg-main data-[checked]:hover:bg-mainhover data-[disabled]:opacity-50">
    <W.Thumb className="size-4 rounded-full bg-canvas shadow-[0_1px_2px_rgb(0_0_0/0.2)] transition-transform duration-150 data-[checked]:translate-x-4" />
  </W.Root>
)
export const Checkbox = ({ label, on, onChange, disabled }: P) => (
  <C.Root aria-label={label} checked={on} onCheckedChange={onChange} disabled={disabled} className="flex size-4 shrink-0 items-center justify-center rounded-[4px] border border-control bg-canvas transition-colors duration-120 hover:border-ink data-[checked]:border-main data-[checked]:bg-main data-[disabled]:opacity-50">
    <C.Indicator><Check size={12} strokeWidth={3} className="text-onmain" aria-hidden /></C.Indicator>
  </C.Root>
)
