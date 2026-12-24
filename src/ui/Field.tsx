import { Search } from 'lucide-react'
import type { ComponentProps, ReactNode } from 'react'
import { useId } from 'react'
import { cx } from './cx'

const box = 'w-full rounded-ctl border border-control/60 bg-canvas text-base transition-[border-color,box-shadow] duration-120 hover:border-control focus-visible:border-ink focus-visible:shadow-[0_0_0_3px_var(--line)] focus-visible:outline-none aria-invalid:border-stop disabled:opacity-50'
export const Input = ({ className, ...rest }: ComponentProps<'input'>) => <input className={cx(box, 'tap h-9 px-3', className)} {...rest} />
/** The same search box on every page. */
export const SearchBox = ({ label, placeholder = 'Search', value, onChange }: { label: string; placeholder?: string; value: string; onChange: (v: string) => void }) => (
  <label className="relative min-w-48 flex-1"><Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-faint" aria-hidden /><Input type="search" aria-label={label} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} className="pl-9!" /></label>
)
export const Textarea = ({ className, ...rest }: ComponentProps<'textarea'>) => <textarea className={cx(box, 'block resize-y px-3 py-2 text-read', className)} {...rest} />

/** A visible label, an optional hint and an optional error, wired to one control. */
export function Field({ label, hint, error, children }: { label: string; hint?: ReactNode; error?: string; children: (p: { id: string; 'aria-describedby'?: string; 'aria-invalid'?: true }) => ReactNode }) {
  const id = useId()
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">{label}</label>
      {children({ id, 'aria-describedby': hint || error ? id + 'h' : undefined, 'aria-invalid': error ? true : undefined })}
      {(error || hint) && <p id={id + 'h'} role={error ? 'alert' : undefined} className={cx('text-sm', error ? 'text-stop' : 'text-muted')}>{error || hint}</p>}
    </div>
  )
}
