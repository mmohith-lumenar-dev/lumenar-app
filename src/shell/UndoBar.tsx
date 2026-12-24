import { useEffect, useState } from 'react'
import { HOLD } from '../model/store'
import { Button } from '../ui'

/** Nothing has left yet. Stays on screen on every page until the time is over. */
export function UndoBar({ label, until, onUndo, onSend }: { label: string; until: number; onUndo: () => void; onSend: () => void }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(t) }, [])
  const left = Math.max(0, until - now)
  return (
    <section aria-label="Undo sending" className="rise relative mx-2 mb-2 flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 overflow-hidden rounded-card border border-line2 bg-canvas px-4 py-3 shadow-float">
      <span aria-hidden className="absolute inset-x-0 bottom-0 h-0.5 origin-left bg-ink transition-transform duration-250 ease-linear" style={{ transform: `scaleX(${left / HOLD})` }} />
      <p className="min-w-0 flex-1 basis-56"><span role="status"><strong className="font-medium">Not sent yet:</strong> {label}.</span> <span className="text-muted">Sending in {Math.ceil(left / 1000)} s</span></p>
      <Button size="lg" look="main" onClick={onUndo}>Undo</Button>
      <Button size="lg" onClick={onSend}>Send now</Button>
    </section>
  )
}
