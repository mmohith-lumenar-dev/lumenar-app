import { Check, ChevronRight } from 'lucide-react'
import { cx } from '../../ui'

export type Stage = 'connect' | 'answer' | 'test' | 'on'
const STAGES: { v: Stage; l: string }[] = [{ v: 'connect', l: 'Connect' }, { v: 'answer', l: 'Answer' }, { v: 'test', l: 'Test' }, { v: 'on', l: 'Turn on' }]
/** Where you are, and a way back to the steps you've done. */
export function StageBar({ at, onGo }: { at: Stage; onGo: (s: 'connect' | 'answer') => void }) {
  const now = STAGES.findIndex((s) => s.v === at)
  return (
    <nav aria-label="Steps">
      <ol className="flex items-center gap-1">
        {STAGES.map((s, i) => {
          const back = i !== now && (s.v === 'connect' || (s.v === 'answer' && now > 1)), here = i === now
          const cls = cx('tap inline-flex h-7 items-center gap-1 rounded-ctl px-2 text-sm', here ? 'font-medium text-ink' : 'text-muted')
          const body = <>{i < now && <Check size={14} aria-hidden />}{s.l}</>
          return (
            <li key={s.v} className={cx('flex items-center gap-1', !here && 'max-md:hidden')}>
              {i > 0 && <ChevronRight size={14} className="text-faint max-md:hidden" aria-hidden />}
              {back ? <button type="button" className={cx(cls, 'press hover:text-ink')} onClick={() => onGo(s.v as 'connect' | 'answer')}>{body}</button> : <span className={cls} aria-current={here ? 'step' : undefined}>{body}{here && <span className="font-normal text-muted md:hidden"> · {i + 1} of 4</span>}</span>}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
