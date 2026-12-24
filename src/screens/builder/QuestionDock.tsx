import { ArrowLeft } from 'lucide-react'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { applyChange, runDates, when, ZONE } from '../../model/logic'
import type { Draft } from '../../model/types'
import { Button, type Choice, ChoiceList, Input, Kbd } from '../../ui'

/** Number keys pick an answer, unless someone is typing in a field. */
function useNumberKeys(max: number, pick: (i: number) => void) {
  const f = useRef(pick)
  f.current = pick
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (e.ctrlKey || e.metaKey || e.altKey || /^(TEXTAREA|SELECT)$/.test(t.tagName) || (t.tagName === 'INPUT' && !/radio|checkbox/.test((t as HTMLInputElement).type)) || document.querySelector('[role=dialog]')) return
      const n = +e.key
      if (n >= 1 && n <= max) { e.preventDefault(); f.current(n - 1) }
    }
    addEventListener('keydown', on)
    return () => removeEventListener('keydown', on)
  }, [max])
}

type Frame = { title: string; left: number; more: boolean; onBack?: () => void; onSkip: () => void; onUnsure?: { label: string; run: () => void }; onNext: () => void; ready: boolean; keys: number; children: ReactNode }
function DockFrame({ title, left, more, onBack, onSkip, onUnsure, onNext, ready, keys, children }: Frame) {
  const head = useRef<HTMLHeadingElement>(null)
  useEffect(() => { head.current?.focus({ preventScroll: true }) }, [title])
  return (
    <section aria-label={title} className="rise flex max-h-[62%] shrink-0 flex-col border-t border-line bg-chrome">
      <div className="flex items-center gap-2 px-4 pt-3 pb-2 md:px-8">
        {onBack && <Button look="quiet" size="sm" icon={ArrowLeft} onClick={onBack} className="-ml-2">Back</Button>}
        <h2 ref={head} tabIndex={-1} className="flex-1 text-read font-semibold outline-none">{title}</h2>
        {left > 0 && <p role="status" className="text-sm text-muted">{left} question{left > 1 ? 's' : ''} left</p>}
      </div>
      <div className="min-h-0 overflow-y-auto px-4 pb-1 md:px-8">{children}</div>
      <div className="flex flex-wrap items-center justify-end gap-2 px-4 py-3 md:px-8">
        <p className="flex flex-1 items-center gap-2 text-sm text-muted max-md:hidden">{keys > 1 && <><Kbd>1</Kbd>to<Kbd>{keys}</Kbd>to choose</>}</p>
        {onUnsure ? <Button look="quiet" onClick={onUnsure.run}>{onUnsure.label}</Button> : <Button look="quiet" onClick={onSkip}>Skip for now</Button>}
        <Button look="main" disabled={!ready} onClick={onNext}>{more ? 'Next' : 'Done'}</Button>
      </div>
    </section>
  )
}

type Base = Pick<Frame, 'left' | 'more' | 'onBack' | 'onSkip' | 'onUnsure' | 'title'>
/** One question at a time, every answer in view. Choosing only selects; Next confirms. */
export function QuestionDock({ options, value, onAnswer, ...frame }: Base & { options: Choice[]; value: string | null; onAnswer: (v: string) => void }) {
  const [v, setV] = useState(value)
  useNumberKeys(Math.min(9, options.length), (i) => setV(options[i].v))
  return (
    <DockFrame {...frame} keys={Math.min(9, options.length)} ready={!!v} onNext={() => v && onAnswer(v)}>
      <ChoiceList label={frame.title} value={v} onChange={setV} options={options} keys />
    </DockFrame>
  )
}

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Every weekday']
/** Say it in words or pick it. Either way it is repeated back with the next three dates. */
export function SchedulePicker({ day, time, onAnswer, ...frame }: Base & { day: string | null; time: string; onAnswer: (day: string, time: string) => void }) {
  const [d, setD] = useState(day), [t, setT] = useState(time), [words, setWords] = useState(''), [miss, setMiss] = useState(false)
  useNumberKeys(DAYS.length, (i) => setD(DAYS[i]))
  const read = () => {
    const probe = { day: d, time: t, extra: [] as string[], from: {} } as unknown as Draft
    if (!applyChange(probe, /\bat\b/.test(words) ? words : words.replace(/(\d{1,2}(:\d\d)?\s*(am|pm)?)\s*$/i, 'at $1'))) return setMiss(true)
    setD(probe.day); setT(probe.time); setWords(''); setMiss(false)
  }
  return (
    <DockFrame {...frame} keys={DAYS.length} ready={!!d && !!t} onNext={() => d && onAnswer(d, t)}>
      <div className="grid gap-3">
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (words.trim()) read() }}>
          <Input value={words} onChange={(e) => { setWords(e.target.value); setMiss(false) }} aria-label="Say when, in words" placeholder='Say it, for example "Fridays at 3"' />
          <Button type="submit">Set</Button>
        </form>
        {miss && <p role="alert" className="text-sm text-stop">I couldn't find a day or a time in that. Try "Tuesdays at 10".</p>}
        <div role="radiogroup" aria-label="Day" className="flex flex-wrap gap-2">
          {DAYS.map((x, i) => (
            <button key={x} type="button" role="radio" aria-checked={d === x} tabIndex={d === x || (!d && !i) ? 0 : -1} onClick={() => setD(x)}
              onKeyDown={(e) => { const m = /Right|Down/.test(e.key) ? 1 : /Left|Up/.test(e.key) ? -1 : 0; if (m) { e.preventDefault(); const n = (i + m + DAYS.length) % DAYS.length; setD(DAYS[n]); (e.currentTarget.parentElement!.children[n] as HTMLElement).focus() } }}
              className="tap h-9 rounded-ctl border border-line2 bg-canvas px-3 font-medium press aria-checked:border-main aria-checked:bg-main aria-checked:text-onmain">{x}</button>
          ))}
          <label className="tap flex h-9 items-center gap-2 rounded-ctl border border-line2 bg-canvas px-3">at<input type="time" value={t} onChange={(e) => setT(e.target.value)} aria-label="Time" className="bg-transparent text-sm outline-none" /></label>
        </div>
        <p role="status" className="pb-1 text-muted">{d ? <><span className="text-ink">{when({ day: d, time: t })}</span>{ZONE && `, ${ZONE}`}. Next: {runDates({ day: d, time: t }, 3, 1).join(', ')}.</> : 'Pick a day to see the next three dates.'}</p>
      </div>
    </DockFrame>
  )
}
