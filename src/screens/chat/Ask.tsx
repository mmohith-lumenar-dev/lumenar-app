import { ArrowUp, Square } from 'lucide-react'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { act, typedIn } from '../../model/store'
import { cx } from '../../ui'

const MOST = 20_000
/** A finger instead of a mouse: no Shift key, and opening the page must not open the keyboard. */
const touch = () => typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches
/** The box everything starts in. One button: it sends, and while an answer is being made it stops. `waits`: the last thing said is still on its way. */
export function Ask({ chat, working, waits, onTell, onStop, status, label = 'Message Lumenar' }: { chat: string; working: boolean; waits: boolean; onTell: (text: string) => void; onStop: () => unknown; status: ReactNode; label?: string }) {
  const [text, setText] = useState(() => typedIn(chat)), [hint, setHint] = useState(''), [stopping, setStopping] = useState(false), box = useRef<HTMLTextAreaElement>(null), sent = useRef(0)
  const type = (t: string) => { setText(t); setHint(''); act.keepTyped(chat, t) }
  useEffect(() => { const b = box.current; if (b && !touch() && !document.querySelector('[role=dialog]')) { b.focus(); b.setSelectionRange(b.value.length, b.value.length) } }, [])
  useEffect(() => { if (!working) { setStopping(false); setHint('') } }, [working])
  const tell = () => {
    if (!text.trim()) return
    if (working || waits) return setHint(working ? 'Lumenar is still answering. Wait, or stop it first.' : 'Your last message is still on its way.')
    if (text.length > MOST) return setHint(`That is ${(text.length - MOST).toLocaleString('en-GB')} letters too long. Shorten it, or send it in parts.`)
    sent.current = Date.now()
    onTell(text); type('')
    box.current?.focus()
  }
  // The button changes its meaning right after sending, so the second half of a double click is not a stop.
  const stop = async () => { if (stopping || Date.now() - sent.current < 700) return; setStopping(true); await onStop(); setStopping(false) }
  const ready = !!text.trim() && !waits
  return (
    <div>
      <div data-tour="composer" onClick={(e) => { if (!(e.target as HTMLElement).closest('button')) box.current?.focus() }} className="flex cursor-text items-end gap-2 rounded-panel border border-line2 bg-canvas p-2 pl-4 shadow-float transition-[border-color,box-shadow] duration-150 hover:border-control/70 focus-within:border-control focus-within:shadow-[var(--sh2),0_0_0_4px_var(--line)]">
        <textarea
          ref={box} rows={1} value={text} aria-label={label} aria-describedby="ask-status" aria-invalid={text.length > MOST || undefined} placeholder="Ask, or hand over a job"
          enterKeyHint={touch() ? 'enter' : 'send'} onChange={(e) => type(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing && (e.ctrlKey || e.metaKey || (!e.shiftKey && !e.altKey && !touch()))) { e.preventDefault(); tell() }
            if (e.key === 'Escape' && working) { e.preventDefault(); void stop() }
          }}
          className="field-sizing-content block max-h-[40dvh] min-h-9 w-full min-w-0 flex-1 resize-none bg-transparent py-1.5 text-read outline-none pointer-coarse:min-h-11 pointer-coarse:py-2.5"
        />
        <button
          type="button" aria-label={working ? 'Stop' : 'Send'} title={working ? 'Stop (Esc)' : 'Send (Enter)'} aria-disabled={(working ? stopping : !ready) || undefined} onClick={working ? () => void stop() : tell}
          className={cx('tap-sq flex size-9 shrink-0 items-center justify-center rounded-ctl transition-[background-color,color,scale] duration-120 active:scale-[0.96]', working || ready ? 'bg-main text-onmain hover:bg-mainhover' : 'bg-layer2 text-muted', stopping && 'opacity-50')}
        >{working ? <Square size={14} fill="currentColor" aria-hidden /> : <ArrowUp size={18} aria-hidden />}</button>
      </div>
      {/* The line is always there, so nothing moves when it has something to say. */}
      <p id="ask-status" role="status" className={cx('mt-2 min-h-5 text-center text-sm', hint ? 'text-ink' : 'text-muted')}>{hint || status}</p>
    </div>
  )
}
