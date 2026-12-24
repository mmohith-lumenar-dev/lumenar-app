import type { ReactNode } from 'react'
import { cx } from '../ui'

/** A scrolling page with one centred column. */
export const Page = ({ children, wide }: { children: ReactNode; wide?: boolean }) => (
  <div role="region" aria-label="Page" tabIndex={0} className="fades min-h-0 flex-1 overflow-y-auto -outline-offset-2">
    <div className={cx('mx-auto grid grid-cols-[minmax(0,1fr)] gap-12 px-4 pt-8 pb-24 md:px-8 md:pt-16', wide ? 'max-w-5xl' : 'max-w-3xl')}>{children}</div>
  </div>
)
export const PageHead = ({ title, hint, aside }: { title: string; hint?: ReactNode; aside?: ReactNode }) => (
  <div data-tour="page" className="flex flex-wrap items-start justify-between gap-3">
    <div className="min-w-0 flex-1 basis-72"><h1 className="text-title">{title}</h1>{hint && <p className="mt-1 max-w-prose text-muted">{hint}</p>}</div>
    {aside}
  </div>
)
