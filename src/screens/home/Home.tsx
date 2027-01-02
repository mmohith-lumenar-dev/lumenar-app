import { Inbox } from 'lucide-react'
import type { Schemas } from '../../api/client'
import { readHints } from '../../model/hints'
import { sourceOf } from '../../model/rules'
import { when } from '../../model/schedule'
import { type State, act, go, isOff, useStore } from '../../model/store'
import { Page, PageHead } from '../../parts/Page'
import { inboxItems } from '../../parts/status'
import { NotBuilt } from '../../shell/Boot'
import { Button, Empty, Section } from '../../ui'
import { Composer, type Start } from './JobComposer'
import { NeedsYou } from './HomeLists'

/** Starting points of the first version, which has no templates yet. Each reads one of the three things an agent can read, and sends one email. */
const STARTS: (Pick<Schemas['Template'], 'name' | 'request'> & { source_id: string })[] = [
  { name: 'Emails that need me', request: 'Every weekday at 8, list my new emails that need me and email it to me.', source_id: 'inbox' },
  { name: 'Meetings of the week', request: 'Every Monday at 8, list my meetings for the week and email it to me.', source_id: 'calendar' },
  { name: 'Weekly follow-ups', request: "Every Monday at 9, email me a summary of last week's follow-ups.", source_id: 'follow-ups' },
]
/** Templates that suit this person's work come first. */
export const startsFor = (s: Pick<State, 'templates' | 'sources' | 'teams' | 'me'>): Start[] => {
  const start = (x: Pick<Schemas['Template'], 'name' | 'request'>, id?: string): Start => { const h = readHints(x.request, s); return { title: x.name, request: x.request, when: when(h.schedule), source: sourceOf(s, id ?? h.source_id)?.name ?? 'You choose the data' } }
  return __LATER__ ? [...s.templates].sort((a, b) => +(b.job === s.me.job) - +(a.job === s.me.job)).map((t) => start(t)) : STARTS.map((x) => start(x, x.source_id))
}

/** An agent for something that comes back, described in one sentence. */
export function NewAgent() {
  const s = useStore(), starts = startsFor(s)
  return <Page><PageHead title="New agent" hint="For a job that comes back, like every Monday. You check the steps and try it before it is on." />{isOff(s, 'draft') ? <NotBuilt /> : <Composer starts={starts.slice(0, 3)} all={starts} onSubmit={act.describe} />}</Page>
}

/** The first page for as long as the server has no chats. */
export function Home() {
  const s = useStore(), items = inboxItems(s), starts = startsFor(s)
  return (
    <Page>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
        <h1 className="text-hero">What should be done?</h1>
        {isOff(s, 'draft') ? <NotBuilt /> : <Composer starts={starts.slice(0, 3)} all={starts} onSubmit={act.describe} />}
      </div>
      <Section title={items.length && items.every((i) => i.kind === 'yes') ? 'Waiting for your yes' : 'Needs you'} aside={items.length > 3 && <Button look="quiet" size="sm" className="-mr-3" onClick={() => go('approvals')}>See all {items.length}</Button>}>
        {items.length ? <NeedsYou items={items.slice(0, 3)} onOpen={(k) => { act.select(k); go('approvals') }} /> : isOff(s, 'approvals') ? <NotBuilt /> : <Empty icon={Inbox} title="Nothing is waiting">Your agents ask here before they send, delete or spend anything.</Empty>}
      </Section>
    </Page>
  )
}
