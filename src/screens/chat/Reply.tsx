import { Check, ChevronDown, CircleAlert, Copy, LoaderCircle, RotateCw } from 'lucide-react'
import { memo, useEffect, useId, useRef, useState } from 'react'
import { type Message, type Step, flow, isWorking, mayAgain, stepWords } from '../../model/chat'
import { act } from '../../model/store'
import { AgentMark } from '../../parts/AgentMark'
import { Markdown } from '../../parts/Markdown'
import { Button, IconButton, Notice, cx } from '../../ui'
import { DraftCard, QuestionCard } from './Cards'

const still = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
/** The text so far, let out evenly and never in half words. What was there when the page opened is simply there. */
function useFlow(all: string, live: boolean): string {
  const text = live ? all.slice(0, Math.max(0, all.search(/\s\S*$/))) : all, [n, setN] = useState(text.length), at = useRef(n)
  useEffect(() => {
    // Starts again with every piece that comes in: a loop that ended on the last one would leave the rest unseen.
    if (at.current >= text.length) { at.current = text.length; return setN(text.length) }
    if (still()) { at.current = text.length; return setN(text.length) }
    let was = performance.now(), id = requestAnimationFrame(function step(t) {
      at.current = flow(at.current, text, Math.min(100, Math.max(0, t - was))); was = t
      setN(at.current)
      if (at.current < text.length) id = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(id)
  }, [text])
  return text.slice(0, n)
}

/** One quiet line for everything it did. The line keeps its height, and the list opens only when asked. */
function Steps({ steps, live }: { steps: Step[]; live: boolean }) {
  const [open, setOpen] = useState(false), id = useId(), now = steps.at(-1)
  return (
    <div>
      <div className="flex min-h-7 items-center gap-3 text-muted pointer-coarse:min-h-11">
        <AgentMark status={live ? 'working' : 'live'} size={18} named={false} />
        {now ? (
          <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)} className="tap flex min-h-7 min-w-0 items-center gap-1.5 rounded-in transition-colors duration-120 hover:text-ink">
            <span className="truncate">{live ? now.label : stepWords(steps)}</span><ChevronDown size={14} className={cx('shrink-0 transition-transform duration-150', open && 'rotate-180')} aria-hidden />
          </button>
        ) : <span>Thinking</span>}
      </div>
      <ol id={id} hidden={!open} aria-label="Steps" className="rise mt-1 mb-1 ml-[9px] grid gap-2 border-l border-line py-1 pl-5">
        {steps.map((s) => <li key={s.id} className="flex items-center gap-2.5 text-muted">{s.status === 'running' ? <LoaderCircle size={14} className="shrink-0 animate-spin" aria-label="Working on it" /> : s.status === 'failed' ? <CircleAlert size={14} className="shrink-0 text-stop" aria-label="Didn't work" /> : <Check size={14} className="shrink-0" aria-label="Done" />}<span className="min-w-0 break-words">{s.label}{s.status === 'failed' && ". It didn't work"}</span></li>)}
      </ol>
    </div>
  )
}

/** An answer: what was done, the words, and anything that needs the person. Only the last one can be asked for again. */
export const Reply = memo(({ m, last, onAgain }: { m: Message; last: boolean; onAgain?: () => void }) => {
  const working = isWorking(m), text = useFlow(m.text, working), flowing = text.length < m.text.length, [copied, setCopied] = useState(false), again = last && onAgain && mayAgain(m)
  useEffect(() => { if (!copied) return; const t = setTimeout(() => setCopied(false), 2000); return () => clearTimeout(t) }, [copied])
  const copy = () => void Promise.resolve(navigator.clipboard?.writeText(m.text) ?? Promise.reject()).then(() => setCopied(true), () => act.say("Your browser didn't allow copying. Select the text instead."))
  return (
    <article aria-label="Lumenar" aria-busy={working || undefined} className="group grid grid-cols-[minmax(0,1fr)] gap-3">
      {(m.steps.length > 0 || (working && !text)) && <Steps steps={m.steps} live={working && !text} />}
      {text && <Markdown text={text} live={working || flowing} />}
      {!flowing && <>
        {m.approval_ids.map((id) => <QuestionCard key={id} id={id} />)}
        {m.draft_id && <DraftCard id={m.draft_id} />}
        {m.status === 'failed' && <div role="alert"><Notice tone="stop" icon={CircleAlert} title={m.error ?? "That didn't work. Nothing was sent."} action={again && <Button size="sm" onClick={onAgain}>Try again</Button>} /></div>}
        {m.status === 'stopped' && <p className="text-muted">{m.error ?? 'Stopped.'}</p>}
        {!working && (m.text || m.status === 'stopped') && (
          <div className={cx('-mt-1 -ml-1.5 flex items-center gap-1 transition-opacity duration-120', !last && 'opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100')}>
            {m.text && <IconButton label={copied ? 'Copied' : 'Copy'} icon={copied ? Check : Copy} onClick={copy} />}
            {again && m.status !== 'failed' && <IconButton label="Ask again" icon={RotateCw} onClick={onAgain} />}
          </div>
        )}
      </>}
    </article>
  )
})
export const Said = memo(({ text, no, waiting, fix = 'Try again', onAgain, onBack }: { text: string; no?: string | null; waiting?: boolean; /** What the button that fixes it says. */ fix?: string; onAgain?: () => void; onBack?: () => void }) => (
  <article aria-label="You" aria-busy={waiting || undefined} className="grid justify-items-end gap-2">
    <p className="max-w-[85%] rounded-panel rounded-br-in bg-layer px-4 py-2.5 text-read break-words whitespace-pre-wrap">{text}</p>
    {no && <div role="alert" className="flex max-w-full flex-wrap items-center justify-end gap-x-3 gap-y-2"><p className="text-sm text-stop">Not sent. {no}</p><Button size="sm" look="quiet" onClick={onBack}>Change it</Button><Button size="sm" onClick={onAgain}>{fix}</Button></div>}
  </article>
))
