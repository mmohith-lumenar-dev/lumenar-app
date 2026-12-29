import { Inbox } from 'lucide-react'
import type { Schemas } from '../../api/client'
import { readHints } from '../../model/hints'
import { sourceOf } from '../../model/rules'
import { when } from '../../model/schedule'
import { type State, act, go, isOff, useStore } from '../../model/store'
import { Page } from '../../parts/Page'
import { inboxItems } from '../../parts/status'
import { NotBuilt } from '../../shell/Boot'
import { Button, Empty, Section } from '../../ui'
import { Composer, type Start } from './Composer'
import { NeedsYou } from './HomeLists'

/** Starting points of the first version, which has no templates yet. Each reads one thing and sends one email. */
const STARTS: Pick<Schemas['Template'], 'name' | 'request' | 'job'>[] = [
  { name: 'Weekly sales summary', request: "Every Monday at 9, pull last week's sales, write a short summary and email it to me.", job: 'Sales' },
  { name: 'New leads digest', request: 'Every weekday at 8, list new leads and email them to me.', job: 'Sales' },
  { name: 'Friday cash summary', request: 'Every Friday at 4, read the invoices, write a short summary of what came in and email it to me.', job: 'Finance' },
  { name: 'Daily support digest', request: "Every weekday at 8, summarise yesterday's support tickets and email it to me.", job: 'Support' },
  { name: 'Weekly stock check', request: 'Every Friday at 3, check the stock for items below minimum and email the list to me.', job: 'Operations' },
]
/** The ones that suit this person's work come first. */
export const startsFor = (s: Pick<State, 'templates' | 'sources' | 'teams' | 'me'>): Start[] =>
  [...(__LATER__ ? s.templates : STARTS)].sort((a, b) => +(b.job === s.me.job) - +(a.job === s.me.job)).map((t) => { const h = readHints(t.request, s); return { title: t.name, request: t.request, when: when(h.schedule), source: sourceOf(s, h.source_id)?.name ?? 'You choose the data' } })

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
