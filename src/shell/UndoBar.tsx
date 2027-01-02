import { useEffect, useRef, useState } from 'react'
import { Q, client, refresh } from '../api/queries'
import type { Chat } from '../model/chat'
import { verbs } from '../model/rules'
import { act, goingWords, useStore } from '../model/store'
import { Button, cx } from '../ui'

const HOLD = 20_000
/** Nothing has left yet. Stays on screen on every page until the time is over. `inline`: part of the card that asked. */
export function UndoBar({ label, words: v, until, onUndo, onSend, inline }: { inline?: boolean; label: string; words: ReturnType<typeof verbs>; until: number; onUndo: () => void; onSend: () => void }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(t) }, [])
  // The server decides when it goes. This clock may differ a little, so it only ever shows 0 to 20.
  const left = Math.min(HOLD, Math.max(0, until - now))
  return (
    <section aria-label={v.did === 'Sent' ? 'Undo sending' : 'Undo your yes'} className={cx('rise relative flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 overflow-hidden bg-canvas px-4 py-3', !inline && 'mx-2 mb-2 rounded-card border border-line2 shadow-float')}>
      <span aria-hidden className="absolute inset-x-0 bottom-0 h-0.5 origin-left bg-ink transition-transform duration-250 ease-linear" style={{ transform: `scaleX(${left / HOLD})` }} />
      <p className="min-w-0 flex-1 basis-56"><span role="status"><strong className="font-medium">{v.not} yet:</strong> {label}.</span> <span className="text-muted">{left ? `${v.soon} in ${Math.ceil(left / 1000)} s` : `${v.soon} now`}</span></p>
      <div className="flex gap-2"><Button size="lg" look="main" onClick={onUndo}>Undo</Button><Button size="lg" onClick={onSend}>{v.now}</Button></div>
    </section>
  )
}
/** One bar for everything on its way out, and a message once the server says what became of it. */
export function Sending({ r }: { /** The page. A chat shows what it asked itself. */ r: string }) {
  // Followed until the server is done with it, which is a little longer than it can be undone.
  const s = useStore(), going = s.approvals.filter((p) => p.send_at || p.status === 'sending'), was = useRef(new Map<string, { label: string; items: string[] }>())
  useEffect(() => {
    const now = new Map(going.map((p) => [p.id, { label: goingWords(s, p), items: p.items?.filter((i) => i.status === 'sending').map((i) => i.id) ?? [] }]))
    for (const [id, { label, items }] of was.current) {
      if (now.has(id)) continue
      const p = s.approvals.find((x) => x.id === id)
      if (!p) void act.settled(id, label)
      else if (p.items?.some((i) => items.includes(i.id) && i.status === 'sent')) { act.say(`Sent: ${label}.`); void refresh('approvals', 'agents', 'runs') }
      else if (p.check.result === 'block') act.say(`${verbs(p.recipients).not}. ${p.check.reason}`)
    }
    was.current = now
  }, [s.approvals])
  const here = r.startsWith('chat-') ? client.getQueryData<Chat>(Q.chat(r.slice(5)).queryKey)?.messages.flatMap((m) => m.approval_ids) : undefined
  return going.filter((p) => p.send_at && !here?.includes(p.id)).map((p) => <UndoBar key={p.id} label={goingWords(s, p)} words={verbs(p.recipients)} until={Date.parse(p.send_at!)} onUndo={() => act.undo(p.id)} onSend={() => act.sendNow(p.id)} />)
}
