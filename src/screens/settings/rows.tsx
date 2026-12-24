import type { ReactNode } from 'react'
import { cx } from '../../ui'

/** Every settings page is made of these: a name and one line of help on the left, one control on the right. */
export const SettingRow = ({ title, hint, children, stack }: { title: ReactNode; hint?: ReactNode; children?: ReactNode; stack?: boolean }) => (
  <li className={cx('flex flex-wrap items-center gap-x-6 gap-y-3 px-4 py-4', stack && 'max-md:flex-col max-md:items-stretch')}>
    <div className={cx('min-w-0 flex-1 basis-56', stack && 'max-md:basis-auto')}><div className="font-medium">{title}</div>{hint && <div className="text-sm text-muted">{hint}</div>}</div>
    {children}
  </li>
)
