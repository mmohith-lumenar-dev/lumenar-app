import { Tabs as T } from '@base-ui/react/tabs'
import type { ReactNode } from 'react'

export type Tab = { v: string; l: string; n?: number; body: ReactNode }
export function Tabs({ label, value, onChange, tabs, aside }: { label: string; value: string; onChange: (v: string) => void; tabs: Tab[]; aside?: ReactNode }) {
  return (
    <T.Root value={value} onValueChange={(v) => onChange(String(v))} className="flex h-full min-h-0 flex-col">
      <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-line px-4">
        <T.List aria-label={label} className="relative flex h-full min-w-0 items-center gap-1 overflow-x-auto max-lg:gap-0 [scrollbar-width:none]">
          {tabs.map((t) => (
            <T.Tab key={t.v} value={t.v} className="relative flex h-full items-center gap-1.5 px-2 text-sm max-lg:px-1.5 font-medium whitespace-nowrap text-muted transition-colors duration-120 -outline-offset-4 hover:text-ink data-[active]:text-ink">
              {t.l}
              {!!t.n && <span className="text-xs text-muted max-lg:hidden">{t.n}</span>}
            </T.Tab>
          ))}
          <T.Indicator className="absolute bottom-0 left-0 h-[1.5px] w-(--active-tab-width) translate-x-(--active-tab-left) bg-ink transition-[translate,width] duration-200 ease-out" />
        </T.List>
        {aside}
      </div>
      {/* The rise sits inside: Base UI keeps a panel on screen until an animation on the panel itself ends. */}
      {tabs.map((t) => (
        <T.Panel key={t.v} value={t.v} className="min-h-0 flex-1 overflow-y-auto p-4 -outline-offset-2 md:p-6"><div className="rise">{t.body}</div></T.Panel>
      ))}
    </T.Root>
  )
}
