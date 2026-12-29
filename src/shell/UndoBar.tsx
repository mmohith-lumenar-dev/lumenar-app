import { useEffect, useRef, useState } from 'react'
import { refresh } from '../api/queries'
import { act, goingWords, useStore } from '../model/store'
import { Button } from '../ui'

const HOLD = 20_000
/** Nothing has left yet. Stays on screen on every page until the time is over. */
export function UndoBar({ label, until, onUndo, onSend }: { label: string; until: number; onUndo: () => void; onSend: () => void }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(t) }, [])
  // The server decides when it goes. This clock may differ a little, so it only ever shows 0 to 20.
  const left = Math.min(HOLD, Math.max(0, until - now))
  return (
    <section aria-label="Undo sending" className="rise relative mx-2 mb-2 flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 overflow-hidden rounded-card border border-line2 bg-canvas px-4 py-3 shadow-float">
      <span aria-hidden className="absolute inset-x-0 bottom-0 h-0.5 origin-left bg-ink transition-transform duration-250 ease-linear" style={{ transform: `scaleX(${left / HOLD})` }} />
      <p className="min-w-0 flex-1 basis-56"><span role="status"><strong className="font-medium">Not sent yet:</strong> {label}.</span> <span className="text-muted">{left ? `Sending in ${Math.ceil(left / 1000)} s` : 'Sending now'}</span></p>
      <Button size="lg" look="main" onClick={onUndo}>Undo</Button>
      <Button size="lg" onClick={onSend}>Send now</Button>
    </section>
  )
}
/** One bar for everything on its way out, and a message once the server says what became of it. */
export function Sending() {
  const s = useStore(), going = s.approvals.filter((p) => p.send_at), was = useRef(new Map<string, { label: string; items: string[] }>())
  useEffect(() => {
    const now = new Map(going.map((p) => [p.id, { label: goingWords(s, p), items: p.items?.filter((i) => i.status === 'sending').map((i) => i.id) ?? [] }]))
    for (const [id, { label, items }] of was.current) {
      if (now.has(id)) continue
      const p = s.approvals.find((x) => x.id === id)
      if (!p) void act.settled(id, label)
      else if (p.items?.some((i) => items.includes(i.id) && i.status === 'sent')) { act.say(`Sent: ${label}.`); void refresh('approvals', 'agents', 'runs') }
      else if (p.check.result === 'block') act.say(`Not sent. ${p.check.reason}`)
    }
    was.current = now
  }, [s.approvals])
  return going.map((p) => <UndoBar key={p.id} label={goingWords(s, p)} until={Date.parse(p.send_at!)} onUndo={() => act.undo(p.id)} onSend={() => act.sendNow(p.id)} />)
}
