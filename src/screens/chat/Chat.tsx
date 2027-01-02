import { useQuery } from '@tanstack/react-query'
import { ArrowDown, ChevronRight, MessageCircleQuestion, Plug } from 'lucide-react'
import { type ReactNode, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { notBuilt } from '../../api/client'
import { Q } from '../../api/queries'
import { type Message, askedBefore, isWorking } from '../../model/chat'
import { markdown, plain } from '../../model/markdown'
import { link } from '../../model/nav'
import { act, go, isAdmin, noAdmin, useStore } from '../../model/store'
import { Lamp } from '../../parts/AgentMark'
import { Star3D } from '../../parts/Brand'
import { useConnector } from '../../parts/Connector'
import { useReady } from '../../parts/Ready'
import { inboxItems } from '../../parts/status'
import { Failed, Loading } from '../../shell/Boot'
import { Button, Empty, IconButton } from '../../ui'
import { Ask } from './Ask'
import { Reply, Said } from './Reply'

/** Three things people really ask, one of each kind: a question, a job for now and a job for every week. */
export const STARTS = ['What needs my answer?', 'When am I free this week?', 'Every Monday, email me my meetings']
const ASKS = 'Asks before sending, unless your rules allow it.'
const Column = ({ children, className = '' }: { children: ReactNode; className?: string }) => <div className={`mx-auto grid w-full max-w-3xl grid-cols-[minmax(0,1fr)] px-4 md:px-8 ${className}`}>{children}</div>

const online = (f: () => void) => { addEventListener('online', f); addEventListener('offline', f); return () => { removeEventListener('online', f); removeEventListener('offline', f) } }
const useOnline = () => useSyncExternalStore(online, () => navigator.onLine)
/** True after a while, for work that takes longer than people expect. */
function useSlow(on: boolean, ms = 15_000) {
  const [slow, setSlow] = useState(false)
  useEffect(() => { setSlow(false); if (!on) return; const t = setTimeout(() => setSlow(true), ms); return () => clearTimeout(t) }, [on, ms])
  return slow
}
/** For people who listen: each step as it starts, and the whole answer once, when it is complete. */
function Spoken({ m }: { m: Message | undefined }) {
  const live = useRef<string | null>(null), [say, setSay] = useState(''), step = m?.steps.at(-1)?.label, working = !!m && isWorking(m)
  useEffect(() => {
    if (!m || m.role !== 'lumenar') return
    if (working) { live.current = m.id; setSay(step ?? 'Lumenar is thinking'); return }
    if (live.current !== m.id) return
    live.current = null
    setSay(m.status === 'done' ? `Lumenar answered. ${plain(markdown(m.text)).slice(0, 3000)}${m.approval_ids.length ? ' There is a question for you.' : ''}${m.draft_id ? ' There is a draft to check.' : ''}` : m.status === 'stopped' ? 'Stopped.' : '')
  }, [m?.id, step, working])
  return <p role="status" className="sr-only">{say}</p>
}

/** Keeps the newest words in view, until the person scrolls away. A new question moves to the top, so its answer has room to grow without pushing anything. */
function Thread({ label, children, room, sent }: { label: string; /** Changes when the person says something. That always shows, wherever they were. */ sent?: string; children: ReactNode; /** Gives the last question the whole height. */ room: boolean }) {
  const box = useRef<HTMLDivElement>(null), inner = useRef<HTMLDivElement>(null), stuck = useRef(true), was = useRef(0), [away, setAway] = useState(false)
  const down = (behavior: ScrollBehavior = 'auto') => box.current?.scrollTo({ top: box.current.scrollHeight, behavior })
  const left = () => { const b = box.current!; return b.scrollHeight - b.scrollTop - b.clientHeight }, far = () => setAway(!stuck.current && left() > 120)
  useEffect(() => {
    const b = box.current!, look = new ResizeObserver(() => { b.style.setProperty('--room', `${b.clientHeight - 64}px`); if (stuck.current) down(); far() })
    look.observe(b); look.observe(inner.current!)
    return () => look.disconnect()
  }, [])
  useEffect(() => { if (sent) { stuck.current = true; down() } }, [sent])
  // Heard before the page has moved: new text in that moment would otherwise pull it back down.
  const up = () => { if (box.current!.scrollTop > 0) stuck.current = false }, finger = useRef(0)
  const scrolled = () => {
    const b = box.current!
    // Going up lets go, from the first pixel on. Only going down to the end holds on again. A list that closed moves the page too, and ends at the end.
    if (b.scrollTop < was.current) { if (left() >= 1) stuck.current = false } else if (b.scrollTop > was.current && left() < 8) stuck.current = true
    was.current = b.scrollTop
    far()
  }
  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div ref={box} role="region" aria-label={label} tabIndex={0} onScroll={scrolled} onWheel={(e) => { if (e.deltaY < 0) up() }} onTouchStart={(e) => { finger.current = e.touches[0].clientY }} onTouchMove={(e) => { const y = e.touches[0].clientY; if (y > finger.current) up(); finger.current = y }}
        onKeyDown={(e) => { if (e.target === e.currentTarget && ['ArrowUp', 'PageUp', 'Home'].includes(e.key)) up() }} className="fades min-h-0 flex-1 overflow-y-auto [overflow-anchor:none] -outline-offset-2">
        <div ref={inner} className={room ? '[&>div>:last-child]:min-h-(--room)' : ''}><Column className="gap-8 pt-6 pb-10 md:pt-8">{children}</Column></div>
      </div>
      {away && <div className="rise pointer-events-none absolute inset-x-0 bottom-3 flex justify-center"><IconButton label="Go to the newest" icon={ArrowDown} onClick={() => { stuck.current = true; down(matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth') }} className="pointer-events-auto size-9! rounded-full! border border-line2 bg-float shadow-float" /></div>}
    </div>
  )
}

/** One line for what waits elsewhere. It names the most urgent one, because a number alone says nothing. */
function Waiting() {
  const s = useStore(), items = inboxItems(s), first = items[0], { why } = useReady(), link2 = useConnector(s)
  const row = 'tap press flex min-h-11 w-full items-center gap-3 rounded-card border border-line px-4 py-2 text-left'
  if (why === 'connect' || why === 'signed_out') return <>
    <div className="flex flex-wrap items-center gap-3 rounded-card border border-line px-4 py-3"><Plug size={16} className="text-muted" aria-hidden /><p className="min-w-0 flex-1 basis-48">{why === 'connect' ? 'Connect your email and calendar, so Lumenar has something to work with.' : 'Your email account is signed out.'}</p><Button look="main" onClick={() => link2.connect('mail')}>{why === 'connect' ? 'Connect' : 'Connect again'}</Button></div>{link2.ui}
  </>
  return first ? <a {...link('approvals', () => { act.select(first.key); go('approvals') })} className={row}>
    <Lamp /><span className="min-w-0 flex-1 truncate"><span className="sr-only">Needs you: </span>{first.kind === 'stopped' ? `${first.agent} stopped` : first.title}</span>{items.length > 1 && <span className="shrink-0 text-muted">and {items.length - 1} more</span>}<ChevronRight size={16} className="shrink-0 text-faint" aria-hidden />
  </a> : null
}

/** Home is an empty chat, and a chat is Home with something in it. `id` is null until something was said. */
export function Chat({ id }: { id: string | null }) {
  const s = useStore(), key = id ?? 'new', out = s.talk.sending[key], q = useQuery({ ...Q.chat(id ?? ''), enabled: !!id }), up = useOnline(), [back, setBack] = useState(0), thread = useRef({ at: key, n: 0 })
  const c = id ? q.data : undefined, messages = c?.messages ?? [], end = messages.at(-1), working = !!end && isWorking(end), slow = useSlow(working), paused = out?.no?.code === 'paused'
  useEffect(() => { if (c) act.sawChat(c) }, [c])
  if (id && !c && !out) {
    if (q.error && notBuilt(q.error)) return <div className="m-auto"><Empty icon={MessageCircleQuestion} title="This chat isn't here" action={<Button look="main" onClick={act.newChat}>New chat</Button>}>It was deleted, or it belongs to someone else.</Empty></div>
    return q.error ? <Failed error={q.error} retry={() => void q.refetch()} /> : <Loading />
  }
  const tell = (text: string) => void act.tell(id, text)
  const status = !up || s.talk.lost ? (working ? 'No connection. Lumenar carries on, and this page catches up by itself.' : 'No connection. What you write stays here.') : slow ? 'This one takes longer. You can leave the page, and it carries on.' : ASKS
  const ask = <Ask key={`${key} ${back}`} chat={key} working={working} waits={!!out} onTell={tell} onStop={() => id && act.stopChat(id)} status={status} />
  if (!messages.length && !out) return (
    <div role="region" aria-label="New chat" className="fades flex min-h-0 flex-1 flex-col overflow-y-auto">
      <Column className="my-auto gap-6 py-8 max-md:mb-0 max-md:pb-3 md:pb-[14vh]">
        <div className="grid justify-items-center gap-5 text-center"><Star3D className="star-float h-20 md:h-24" /><h1 className="text-hero">What should be done?</h1></div>
        {ask}
        <ul aria-label="Things to ask" className="-mt-2 flex flex-wrap justify-center gap-2">{STARTS.map((t) => <li key={t}><button type="button" onClick={() => tell(t)} className="tap press min-h-9 rounded-ctl border border-line px-3 py-1.5 text-muted hover:border-line2 hover:text-ink">{t}</button></li>)}</ul>
        <Waiting />
      </Column>
    </div>
  )
  // A chat that was just made is the same page as the empty one it grew out of.
  if (thread.current.at !== key) { if (!(thread.current.at === 'new' && s.talk.asked === key)) thread.current.n++; thread.current.at = key }
  // A question and its answer belong together, so the last pair can take the height of the page.
  const turns: Message[][] = []
  for (const m of messages) if (m.role === 'person' || !turns.length) turns.push([m]); else turns.at(-1)!.push(m)
  const last = messages.findLast((m) => m.role === 'lumenar')
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <Thread key={thread.current.n} sent={out?.client_id} label="Chat" room={s.talk.asked === key}>
        {turns.map((t, i) => <div key={i} className="grid grid-cols-[minmax(0,1fr)] content-start gap-6">{t.map((m) => m.role === 'person' ? <Said key={m.id} text={m.text} /> : <Reply key={m.id} m={m} last={m === last && !out} onAgain={m === last ? () => { const was = askedBefore({ messages }, m.id); if (was) tell(was) } : undefined} />)}</div>)}
        {out && <div key={turns.length} className="grid grid-cols-[minmax(0,1fr)] content-start gap-6"><Said text={out.text} waiting={!out.no} no={paused && !isAdmin(s) ? `${out.no!.text} ${noAdmin(s) ?? 'Ask an admin to resume it.'}` : out.no?.text} fix={out.no?.code === 'consent_required' ? 'Read and allow' : paused && isAdmin(s) ? 'Resume and send' : undefined} onAgain={async () => { if (paused && isAdmin(s)) await act.resumeAll(); void act.tellAgain(key) }} onBack={() => { act.takeBack(key); setBack(back + 1) }} /></div>}
      </Thread>
      <Spoken m={end} />
      <Column className="pb-[max(8px,env(safe-area-inset-bottom))]">{ask}</Column>
    </div>
  )
}
