import { LoaderCircle, Scale } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { Schemas } from '../../api/client'
import { runEvents } from '../../api/stream'
import { seconds, usd } from '../../model/format'
import { ROUTING } from '../../model/plan'
import { words } from '../../model/store'
import { Button, Facts, Notice } from '../../ui'

type Side = { text: string; run: Schemas['Run'] | null }
const SIDES = ['cost', 'quality'] as const
/** The same job at both ends of the price list, side by side. Reading two answers beats reading a benchmark. */
export function ModelCompare({ onStart, blocked }: { onStart: () => Promise<Schemas['Run'][]>; blocked: string | null }) {
  const [sides, setSides] = useState<Side[] | null>(null), [err, setErr] = useState(''), stop = useRef<AbortController>(null)
  useEffect(() => () => stop.current?.abort(), [])
  const start = async () => {
    stop.current?.abort()
    const c = (stop.current = new AbortController())
    setErr(''); setSides(SIDES.map(() => ({ text: '', run: null })))
    const put = (i: number, f: (x: Side) => Side) => !c.signal.aborted && setSides((all) => all && all.map((x, k) => (k === i ? f(x) : x)))
    try {
      const runs = await onStart()
      await Promise.all(runs.map(async (r, i) => { for await (const e of runEvents(r.id, c.signal)) put(i, (x) => (e.type === 'snapshot' ? { ...x, text: e.output } : e.type === 'delta' ? { ...x, text: x.text + e.text } : e.type === 'done' ? { text: e.run.output ?? x.text, run: e.run } : x)) }))
    } catch (e) { setErr(words(e)); setSides(null) }
  }
  const [a, b] = sides?.map((x) => x.run?.served) ?? []
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-3"><Button icon={Scale} disabled={!!blocked} onClick={start}>{sides ? 'Compare again' : 'Compare both'}</Button><p className="min-w-0 flex-1 basis-48 text-sm text-muted">{blocked ? `${blocked}.` : 'Runs this job once at lowest cost and once at best quality. Nothing is sent.'}</p></div>
      {err && <Notice tone="stop" icon={Scale} title="The comparison stopped">{err}</Notice>}
      {sides && (
        <ul className="grid gap-3" aria-live="polite">
          {sides.map((x, i) => (
            <li key={SIDES[i]} className="grid gap-3 rounded-card border border-line p-4">
              <h3 className="flex items-center gap-2 text-sm">{ROUTING[SIDES[i]].name}{!x.run && <LoaderCircle size={14} className="animate-spin text-muted" aria-label="Writing" />}</h3>
              <p className="text-read whitespace-pre-wrap">{x.text || <span className="text-muted">Waiting for a model</span>}</p>
              {x.run?.served && <Facts rows={[['Model', x.run.served.model], ['Cost', usd(x.run.served.cost_usd)], ['Time', seconds(x.run.served.latency_ms)]]} />}
            </li>
          ))}
        </ul>
      )}
      {a && b && a.cost_usd > 0 && b.cost_usd > a.cost_usd && <p role="status" className="text-muted">Best quality costs {(b.cost_usd / a.cost_usd).toFixed(1)} times as much here.</p>}
    </div>
  )
}
