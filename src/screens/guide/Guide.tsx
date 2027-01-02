import { Check, ChevronDown, Compass, Search } from 'lucide-react'
import { useState } from 'react'
import { GUIDE, type Topic } from '../../model/guide'
import { pageOf as settingsPage } from '../../model/settings'
import { type State, act, canAdvance, hasTour, isAdmin, isOff, mayOpen, useStore } from '../../model/store'
import { Page, PageHead } from '../../parts/Page'
import { NotBuilt } from '../../shell/Boot'
import { Button, Empty, List, SearchBox, Section } from '../../ui'

/** Only what this person may do, and only what the server can do today. */
export const topicsFor = (s: State) => GUIDE.filter((t) => (__LATER__ || !t.later) && (!t.only || (t.only === 'admin' ? isAdmin(s) : canAdvance(s))) && !isOff(s, pageOf(t)) && mayShow(s, t.place.to))
const mayShow = (s: State, to: string) => { const p = settingsPage(to); return !p || mayOpen(s, p) }
/** The practice agent and the job box need a server that can build one. "Stop everything" is a company rule. */
const pageOf = ({ id, place: { to } }: Topic) => (id === 'pause' ? 'policies' : id === 'ask' ? 'chats' : to === 'new-agent' || to === 'draft-practice' ? 'draft' : to.startsWith('agent-') ? 'agent' : to)

/** A title you can open. Inside: three lines on how to use it, and a button that goes to the real thing. */
export const TopicRow = ({ t, done, open, onOpen, onShow }: { t: Topic; done: boolean; open: boolean; onOpen: () => void; onShow: () => void }) => (
  <li>
    <h3 className="font-medium tracking-normal"><button type="button" aria-expanded={open} aria-controls={'topic-' + t.id} onClick={onOpen} className="press flex w-full items-center gap-3 px-4 py-3 -outline-offset-2">
      <span className="flex-1">{t.title}</span>
      {done && <span className="flex items-center gap-1 text-sm font-normal text-muted"><Check size={14} aria-hidden />Tried</span>}
      <ChevronDown size={16} className={`shrink-0 text-faint transition-transform duration-150 ${open ? 'rotate-180' : ''}`} aria-hidden />
    </button></h3>
    <div id={'topic-' + t.id} hidden={!open} className="rise px-4 pt-1 pb-4">
      <ol className="grid gap-2 text-muted">{t.how.map((h, i) => <li key={h} className="grid grid-cols-[16px_1fr] gap-2"><span aria-hidden className="text-faint">{i + 1}</span><span>{h}</span></li>)}</ol>
      <Button size="sm" className="mt-4 ml-6" aria-label={`Show me: ${t.title}`} onClick={onShow}>Show me</Button>
    </div>
  </li>
)
export function Guide() {
  const s = useStore(), all = topicsFor(s), [q, setQ] = useState(''), [open, setOpen] = useState<string | null>(null), words = q.toLowerCase().split(/\s+/).filter(Boolean)
  const hits = all.filter((t) => words.every((w) => `${t.title} ${t.how.join(' ')} ${t.group}`.toLowerCase().includes(w))), done = all.filter((t) => s.tour.done.includes(t.id)).length
  return (
    <Page>
      <PageHead title="Docs" hint="Every feature, and a button that takes you there." aside={hasTour(s) && <Button icon={Compass} onClick={() => act.tour(0)}>Take the tour</Button>} />
      <div className="-mt-6 flex flex-wrap items-center gap-x-4 gap-y-2">
        <SearchBox label="Search Docs" placeholder="What do you want to do?" value={q} onChange={setQ} />
        <p role="status" className="text-sm text-muted">{q ? `${hits.length} found` : `${done} of ${all.length} tried`}</p>
      </div>
      {(['Chat', 'Build', 'Decide', 'Look after', 'Assistant', 'Advanced', 'Admin'] as const).map((g) => {
        const own = hits.filter((t) => t.group === g)
        return own.length > 0 && <Section key={g} title={g}><List>{own.map((t) => <TopicRow key={t.id} t={t} done={s.tour.done.includes(t.id)} open={open === t.id || hits.length === 1} onOpen={() => setOpen(open === t.id ? null : t.id)} onShow={() => act.showMe(t.id)} />)}</List></Section>
      })}
      {!hits.length && (all.length ? <Empty icon={Search} title={`Nothing matches "${q}"`}>Try one word, like "send" or "undo".</Empty> : <NotBuilt />)}
    </Page>
  )
}
