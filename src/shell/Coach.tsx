import { ArrowLeft, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Button, IconButton } from '../ui'

type P = { title: string; text: string; at: string; small?: { at?: string; text?: string }; step?: { n: number; of: number }; next: string; onNext: () => void; onBack?: () => void; onClose: () => void; closeLabel: string; second?: { label: string; run: () => void } }
type Box = { x: number; y: number; w: number; h: number }
const GAP = 12
const phone = () => innerWidth < 820
/** Points at a real part of the page. The page stays usable, and Escape always closes it.
    On a phone the card takes the half of the screen its target isn't in, and the outline stops where the card starts. */
export function Coach({ title, text, at, small, step, next, onNext, onBack, onClose, closeLabel, second }: P) {
  const card = useRef<HTMLElement>(null), head = useRef<HTMLHeadingElement>(null), [box, setBox] = useState<Box | null>(null), [size, setSize] = useState({ w: 340, h: 200 }), [up, setUp] = useState(false)
  const mark = small?.at
  useEffect(() => {
    let shown = false, top = false
    const look = () => {
      const tight = phone(), el = [...document.querySelectorAll<HTMLElement>(`[data-tour~="${(tight && mark) || at}"]`)].find((e) => e.checkVisibility({ visibilityProperty: true }))
      if (!el) return setBox((b) => (b ? null : b))
      const room = (card.current?.offsetHeight ?? 200) + GAP * 2
      if (!shown) {
        shown = true
        if (el.offsetHeight < innerHeight) el.scrollIntoView({ block: 'nearest' })
        const r = el.getBoundingClientRect()
        // Decided once per stop: deciding again after the scroll below would make the card jump sides.
        top = tight && r.y + r.height / 2 > innerHeight / 2
        setUp(top)
        if (tight && (top ? r.y < room : r.bottom > innerHeight - room)) el.scrollIntoView({ block: top ? 'end' : 'start' })
      }
      const from = tight && top ? room : 0, to = tight && !top ? innerHeight - room : innerHeight
      const r = el.getBoundingClientRect(), y = Math.max(from, r.y), n = { x: r.x, y, w: r.width, h: Math.max(0, Math.min(r.bottom, to) - y) }
      setBox((b) => (b && b.x === n.x && b.y === n.y && b.w === n.w && b.h === n.h ? b : n))
      if (card.current) { const w = card.current.offsetWidth, h = card.current.offsetHeight; setSize((s) => (s.w === w && s.h === h ? s : { w, h })) }
    }
    look()
    const t = setInterval(look, 120)
    return () => clearInterval(t)
  }, [at, mark])
  useEffect(() => { const t = setTimeout(() => head.current?.focus({ preventScroll: true }), 60); return () => clearTimeout(t) }, [title])
  useEffect(() => {
    const on = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('[role=dialog]:not([data-coach]),[role=menu],[role=listbox]')) onClose() }
    addEventListener('keydown', on)
    return () => removeEventListener('keydown', on)
  }, [onClose])
  const place = (): React.CSSProperties => {
    if (phone()) return up ? { left: GAP, right: GAP, top: GAP } : { left: GAP, right: GAP, bottom: `calc(${GAP}px + env(safe-area-inset-bottom))` }
    if (!box) return { left: 12, right: 12, bottom: 12 }
    const cx = Math.min(Math.max(GAP, box.x + box.w / 2 - size.w / 2), innerWidth - size.w - GAP), cy = Math.min(Math.max(GAP, box.y), innerHeight - size.h - GAP)
    if (box.y + box.h + GAP + size.h < innerHeight) return { left: cx, top: box.y + box.h + GAP }
    if (box.y - GAP - size.h > 0) return { left: cx, top: box.y - GAP - size.h }
    if (box.x + box.w + GAP + size.w < innerWidth) return { left: box.x + box.w + GAP, top: cy }
    if (box.x - GAP - size.w > 0) return { left: box.x - GAP - size.w, top: cy }
    return { right: 24, bottom: 24 }
  }
  return <>
    {box && box.h > 0 && <div aria-hidden className="pointer-events-none fixed z-30 rounded-panel outline-2 outline-ink" style={{ left: box.x - 4, top: box.y - 4, width: box.w + 8, height: box.h + 8, boxShadow: '0 0 0 9999px rgb(0 0 0 / 0.28)' }} />}
    <section ref={card} role="dialog" data-coach aria-labelledby="coach-title" aria-describedby="coach-text" className="rise fixed z-40 rounded-panel border border-line2 bg-float p-4 shadow-overlay md:w-85" style={place()}>
      <div className="flex items-start gap-2"><h2 id="coach-title" ref={head} tabIndex={-1} className="flex-1 text-read outline-none">{title}</h2><IconButton label={closeLabel} icon={X} className="-mt-1 -mr-1" onClick={onClose} /></div>
      <p id="coach-text" className="mt-1 text-muted">{(phone() && small?.text) || text}</p>
      <div className="mt-4 flex items-center gap-2">
        <p className="flex-1 text-xs text-muted">{step && `${step.n} of ${step.of}`}</p>
        {onBack && <Button look="quiet" icon={ArrowLeft} onClick={onBack}>Back</Button>}
        {second && <Button look="quiet" onClick={second.run}>{second.label}</Button>}
        <Button look="main" onClick={onNext}>{next}</Button>
      </div>
    </section>
  </>
}
