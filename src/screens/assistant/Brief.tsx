import { useQuery } from '@tanstack/react-query'
import { CircleAlert, RotateCw, Sun } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { Schemas } from '../../api/client'
import { Q } from '../../api/queries'
import { type No, buildState, dayWords, inside, many, span, zoneWords } from '../../model/assistant'
import { act, useStore } from '../../model/store'
import { Page, PageHead } from '../../parts/Page'
import { EmailLines, ReadyNotice, Refused, useReady } from '../../parts/Ready'
import { Failed, Loading } from '../../shell/Boot'
import { Button, Empty, Facts, List, Notice, Section } from '../../ui'

export function BriefBody({ b }: { b: Schemas['Brief'] }) {
  const more = b.counts.needs_you > b.emails.length && b.emails.length > 0
  return <>
    <div className="grid gap-4">
      <p className="text-sm text-muted">{dayWords(b.day)}. Made {inside(b.generated_at)}.</p>
      {!b.is_today && <Notice icon={Sun} title="This is not today's brief">It shows how things were on {dayWords(b.day)}.</Notice>}
      <p className={b.summary ? 'max-w-prose text-read' : 'text-muted'}>{b.summary ?? 'No overview could be written this time. The lists below are complete.'}</p>
      <Facts rows={[['Needs you', many(b.counts.needs_you, 'email')], ['Handled', many(b.counts.handled, 'email')], ['Can wait', many(b.counts.can_wait, 'email')]]} />
    </div>
    <Section title="Emails that need you" aside={more && <span className="text-sm text-muted">The newest {b.emails.length} of {b.counts.needs_you}</span>}><EmailLines rows={b.emails} none={b.counts.needs_you ? 'The emails can no longer be shown.' : 'No email needed you.'} /></Section>
    <Section title="Meetings that day">
      {b.meetings.length ? <List>{b.meetings.map((m) => <li key={m.start + m.title} className="px-4 py-3"><p className="font-medium break-words">{m.title}</p><p className="text-sm text-muted">{span(m.start, m.end)}</p></li>)}</List> : <p className="text-muted">There were no meetings in it.</p>}
    </Section>
  </>
}
export function Brief() {
  const s = useStore(), q = useQuery({ ...Q.brief, refetchInterval: s.building ? 3000 : false }), ready = useReady(), [no, setNo] = useState<No | null>(null)
  const state = buildState(s.building, q.data?.brief, q.dataUpdatedAt), building = state === 'building', b = q.data?.brief
  useEffect(() => { if (state === 'ready') act.briefDone() }, [state])
  const build = async () => setNo(await act.buildBrief())
  const head = <PageHead title="Morning brief" hint={q.data ? (q.data.daily_at ? `Comes by itself every day at ${q.data.daily_at}, ${zoneWords(q.data.timezone)} time.` : 'What needs you, on one page. None will come by itself right now.') : 'What needs you, on one page.'} aside={q.data && <Button icon={RotateCw} disabled={building || ready.stuck} onClick={build}>{b ? 'Make a new one' : 'Make one now'}</Button>} />
  return (
    <Page>
      {head}
      {q.isPending ? <Loading /> : q.error && !q.data ? <Failed error={q.error} retry={() => void q.refetch()} /> : <>
        {(ready.why || no || building || state === 'late') && <div className="grid gap-3">
          <ReadyNotice why={ready.why} />
          <Refused no={no} />
          {building && <div role="status"><Notice icon={RotateCw} title="Making a new brief">This can take a few minutes. It appears here when it is ready{b ? ', and until then you see the last one' : ''}.</Notice></div>}
          {state === 'late' && <div role="alert"><Notice tone="stop" icon={CircleAlert} title="No new brief came" action={<Button size="sm" onClick={act.briefDone}>OK</Button>}>Five minutes went by without one. You can try again.</Notice></div>}
        </div>}
        {b ? <BriefBody b={b} /> : ready.empty && !building && <Empty icon={Sun} title="No brief yet">{q.data?.daily_at ? 'The first one comes by itself. You can also make one now.' : 'Make one now to see what needs you.'}</Empty>}
      </>}
    </Page>
  )
}
