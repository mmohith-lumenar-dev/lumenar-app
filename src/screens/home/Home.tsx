import { Inbox } from 'lucide-react'
import { STARTS, TPL } from '../../model/data'
import { makeDraft, when } from '../../model/logic'
import { act, go, useStore } from '../../model/store'
import { Page } from '../../parts/Page'
import { inboxItems } from '../../parts/status'
import { Button, Empty, Section } from '../../ui'
import { Composer, type Start } from './Composer'
import { NeedsYou } from './HomeLists'

const toStart = (title: string, request: string): Start => { const d = makeDraft(request, 'x'); return { title, request, when: when(d), source: d.source ?? 'You choose the data' } }
/** The first ones suit the work this person does. */
export const startsFor = (role: string) => [...STARTS].sort((a, b) => +(b[2] === role) - +(a[2] === role)).slice(0, 3).map(([t, r]) => toStart(t, r))
const useStarts = () => { const s = useStore(); return [...TPL.flatMap((g) => g.items), ...s.teamT].map((t) => toStart(t.n, t.r)) }

export function Home() {
  const s = useStore(), items = inboxItems(s)
  return (
    <Page>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
        <h1 className="text-hero">What should be done?</h1>
        <Composer starts={startsFor(s.role)} all={useStarts()} onSubmit={act.describe} />
      </div>
      <Section title={items.length && items.every((i) => i.kind === 'yes') ? 'Waiting for your yes' : 'Needs you'} aside={items.length > 3 && <Button look="quiet" size="sm" className="-mr-3" onClick={() => go('approvals')}>See all {items.length}</Button>}>
        {items.length ? <NeedsYou items={items.slice(0, 3)} onOpen={(k) => { act.select(k); go('approvals') }} /> : <Empty icon={Inbox} title="Nothing is waiting">Your agents ask here before they send, delete or spend anything.</Empty>}
      </Section>
    </Page>
  )
}
