import { type ReactNode, useRef, useState } from 'react'
import { Segmented } from './Choice'
import { cx } from './cx'

const KEY = 'lumenar-split'
const clamp = (n: number) => Math.min(62, Math.max(30, n))
/** Two panes with a divider that can be dragged or moved with the arrow keys. A two-way switch on small screens. */
export function SplitPane({ left, right, labels, start = 46, show, onShow }: { left: ReactNode; right: ReactNode; labels: [string, string]; start?: number; show: 'left' | 'right'; onShow: (s: 'left' | 'right') => void }) {
  const box = useRef<HTMLDivElement>(null)
  const [pct, setPct] = useState(() => { try { return clamp(+(localStorage.getItem(KEY) || start)) } catch { return start } })
  const move = (n: number) => { const v = clamp(n); setPct(v); try { localStorage.setItem(KEY, String(v)) } catch { /* fine without */ } }
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="border-b border-line p-2 md:hidden">
        <Segmented label="Show" value={show} onChange={onShow} className="flex w-full" options={[{ v: 'left', l: labels[0] }, { v: 'right', l: labels[1] }]} />
      </div>
      <div ref={box} className="flex min-h-0 flex-1" style={{ '--left': pct + '%' } as React.CSSProperties}>
        <section aria-label={labels[0]} className={cx('min-w-0 flex-col max-md:flex-1 md:flex md:w-(--left)', show === 'left' ? 'flex' : 'max-md:hidden')}>{left}</section>
        <div
          role="separator" aria-orientation="vertical" aria-label="Resize panes" aria-valuenow={Math.round(pct)} aria-valuemin={30} aria-valuemax={62} tabIndex={0}
          className="relative w-px shrink-0 cursor-col-resize bg-line outline-offset-0 transition-colors duration-120 after:absolute after:inset-y-0 after:-left-1.5 after:w-3 hover:bg-control max-md:hidden"
          onKeyDown={(e) => { const d = e.key === 'ArrowLeft' ? -2 : e.key === 'ArrowRight' ? 2 : 0; if (d) { e.preventDefault(); move(pct + d) } }}
          onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
          onPointerMove={(e) => { if (!e.currentTarget.hasPointerCapture(e.pointerId)) return; const r = box.current!.getBoundingClientRect(); move(((e.clientX - r.left) / r.width) * 100) }}
        />
        <section aria-label={labels[1]} className={cx('min-w-0 flex-1 flex-col md:flex', show === 'right' ? 'flex' : 'max-md:hidden')}>{right}</section>
      </div>
    </div>
  )
}
