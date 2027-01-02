import { CircleAlert } from 'lucide-react'
import { useRef, useState } from 'react'
import { readHints } from '../../model/hints'
import { jobOf } from '../../model/plan'
import { checkPeople } from '../../model/rules'
import { act, useStore } from '../../model/store'
import { GateLine } from '../../parts/Gate'
import { gateOfPlan } from '../../parts/status'
import { Button, Notice } from '../../ui'

export type Start = { title: string; request: string; when: string; source: string }

/** Named by outcome. Choosing one fills the box; it never starts anything. */
export function StartingPoints({ items, onPick, label }: { items: Start[]; onPick: (s: Start) => void; label: string }) {
  return (
    <ul aria-label={label} className="flex flex-wrap gap-2">
      {items.map((s) => <li key={s.title + s.request}><button type="button" title={`${s.when}, ${s.source}`} onClick={() => onPick(s)} className="tap press h-8 rounded-full border border-line px-3 text-sm text-muted hover:border-line2 hover:text-ink">{s.title}</button></li>)}
    </ul>
  )
}

/** One question, one box. While you type, the sentence turns into the line it will run along. */
export function Composer({ starts, all, onSubmit }: { starts: Start[]; all: Start[]; onSubmit: (text: string) => Promise<void> }) {
  const [err, setErr] = useState(false)
  const box = useRef<HTMLTextAreaElement>(null)
  const s = useStore(), { text, busy, problem } = s.job, d = readHints(text, s), understood = !!(d.schedule.days.length || d.source_id || d.recipients.team_id)
  const words = text.toLowerCase().match(/[a-z]{4,}/g) ?? []
  const exact = all.some((s) => s.request === text)
  const hits = words.length && !exact ? all.map((s) => ({ s, n: words.filter((w) => `${s.title} ${s.request}`.toLowerCase().includes(w)).length })).filter((x) => x.n >= Math.min(2, words.length)).sort((a, b) => b.n - a.n).slice(0, 3).map((x) => x.s) : []
  const submit = async () => {
    if (busy) return
    if (!text.trim()) { setErr(true); return box.current?.focus() }
    await onSubmit(text)
  }
  const pick = (s: Start) => {
    act.typeJob(s.request); setErr(false)
    requestAnimationFrame(() => { box.current?.focus(); box.current?.setSelectionRange(s.request.length, s.request.length) })
  }
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <div data-tour="composer" onClick={(e) => { if (!(e.target as HTMLElement).closest('button')) box.current?.focus() }} className="cursor-text rounded-panel border border-line2 bg-canvas shadow-float transition-[border-color,box-shadow] duration-150 hover:border-control/70 focus-within:border-control focus-within:shadow-[var(--sh2),0_0_0_4px_var(--line)]">
        <textarea
          ref={box} rows={2} value={text} aria-label="What should be done?" aria-invalid={err || undefined} aria-describedby="composer-hint"
          placeholder="Say it the way you'd ask a colleague."
          readOnly={busy} onChange={(e) => { act.typeJob(e.target.value); setErr(false) }}
          onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); submit() } }}
          className="field-sizing-content block max-h-72 min-h-18 w-full resize-none bg-transparent px-6 pt-5 pb-2 text-read outline-none"
        />
        {/* The space is always there, so nothing jumps when the line appears. */}
        <div className="min-h-[92px] px-6 pt-2">{understood && <div className="rise"><GateLine quiet job={jobOf(s, d)} gate={gateOfPlan(d, checkPeople(s, d.recipients))} /></div>}</div>
        <div className="flex flex-wrap items-center justify-between gap-3 p-3 pl-6">
          <p id="composer-hint" role={err ? 'alert' : 'status'} className={err ? 'text-sm text-stop' : 'text-sm text-muted'}>{err ? 'Say what you need first, in your own words.' : busy ? 'Reading your request. It can take a minute, and you can leave this page.' : 'Nothing runs yet.'}</p>
          <Button look="main" size="lg" onClick={submit} aria-busy={busy || undefined}>Show me the steps</Button>
        </div>
      </div>
      {problem && <div role="alert"><Notice tone="stop" icon={CircleAlert} title={problem.text} action={problem.again && <Button size="sm" onClick={submit}>{problem.again}</Button>}>Your words are still in the box. Nothing was started.</Notice></div>}
      <StartingPoints items={hits.length ? hits : starts} onPick={pick} label={hits.length ? 'Did you mean something like this?' : 'Good starting points'} />
    </div>
  )
}
