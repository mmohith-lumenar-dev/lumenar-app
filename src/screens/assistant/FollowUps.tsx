import { useInfiniteQuery } from '@tanstack/react-query'
import { Check, ListChecks } from 'lucide-react'
import { useState } from 'react'
import type { Schemas } from '../../api/client'
import { Q } from '../../api/queries'
import { type No, dueWords } from '../../model/assistant'
import { act } from '../../model/store'
import { Page, PageHead } from '../../parts/Page'
import { ReadyNotice, Refused, useReady } from '../../parts/Ready'
import { Failed, Loading } from '../../shell/Boot'
import { Button, Empty, List } from '../../ui'

const KIND: Record<Schemas['FollowUp']['kind'], string> = { promise: 'You promised', waiting: 'Waiting for an answer' }
export const FollowUpRow = ({ f, onClose }: { f: Schemas['FollowUp']; onClose: (status: 'done' | 'dismissed') => Promise<unknown> }) => (
  <li className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3">
    <div className="min-w-0 flex-1 basis-56"><p className="font-medium break-words">{f.text}</p><p className="text-sm text-muted">{KIND[f.kind]}. {dueWords(f.due_at)}.</p></div>
    <Button size="sm" icon={Check} aria-label={`Done: ${f.text}`} onClick={() => onClose('done')}>Done</Button>
    <Button size="sm" look="quiet" aria-label={`Not a follow-up: ${f.text}`} onClick={() => onClose('dismissed')}>Not a follow-up</Button>
  </li>
)
export function FollowUps() {
  const q = useInfiniteQuery(Q.followUps), rows = q.data?.pages.flatMap((p) => p.data) ?? [], ready = useReady(), [no, setNo] = useState<No | null>(null)
  return (
    <Page>
      <PageHead title="Follow-ups" hint="What you promised in email, and what you still wait for. Closing one can't be undone, and tells nobody." />
      {q.isPending ? <Loading /> : q.error && !q.data ? <Failed error={q.error} retry={() => void q.refetch()} /> : <div className="grid gap-4">
        <ReadyNotice why={ready.why} />
        <Refused no={no} />
        {rows.length ? <List>{rows.map((f) => <FollowUpRow key={f.id} f={f} onClose={async (status) => setNo(await act.closeFollowUp(f.id, status))} />)}</List> : ready.empty && <Empty icon={ListChecks} title="Nothing to follow up">Lumenar finds these in your email and lists them here.</Empty>}
        {q.hasNextPage && <Button className="justify-self-center" onClick={() => q.fetchNextPage()}>Show more</Button>}
      </div>}
    </Page>
  )
}
