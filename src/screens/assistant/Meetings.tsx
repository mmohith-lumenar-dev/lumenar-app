import { useQuery } from '@tanstack/react-query'
import { CalendarClock, CalendarDays, Check, CircleAlert, X } from 'lucide-react'
import { useState } from 'react'
import type { Schemas } from '../../api/client'
import { Q } from '../../api/queries'
import { ASKS, type No, RESPONSE, inside, nameOf, span } from '../../model/assistant'
import { act, useStore } from '../../model/store'
import { Page, PageHead } from '../../parts/Page'
import { EmailLines, ReadyNotice, Refused, StartedHere, useReady, useTask } from '../../parts/Ready'
import { Failed, Loading } from '../../shell/Boot'
import { Badge, Button, Empty, Fold, Notice, Section } from '../../ui'

type Meeting = Schemas['Meeting']
const Prep = ({ p }: { p: NonNullable<Meeting['prep']> }) => (
  <div className="grid gap-4">
    <p className={p.summary ? 'max-w-prose' : 'text-muted'}>{p.summary ?? 'No overview could be written.'}</p>
    {p.people.length > 0 && <ul aria-label="Who is there" className="flex flex-wrap gap-2">{p.people.map((x) => <li key={x.email}><Badge>{nameOf(x)}{x.important && ', important to you'}</Badge></li>)}</ul>}
    <EmailLines rows={p.emails} none="No emails about it were found." />
    <p className="text-sm text-muted">Prepared {inside(p.prepared_at)}.</p>
  </div>
)
export function MeetingCard({ m, stuck }: { m: Meeting; stuck: boolean }) {
  const s = useStore(), own = s.tasks.find((t) => t.about === m.id && (t.what === 'answer' || t.what === 'new_times')), { line } = useTask(own), [no, setNo] = useState<No | null>(null)
  const preparing = s.preparing.includes(m.id), moving = !!line && !line.over, mine = m.my_response === 'organizer', answer = async (a: 'accept' | 'decline') => setNo(await act.answerMeeting(m.id, a))
  return (
    <article aria-label={m.title} className="grid gap-4 rounded-card border border-line bg-canvas p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-56"><h3 className="font-medium break-words">{m.title}</h3><p className="text-muted">{span(m.start, m.end)}</p>{m.organizer && !mine && <p className="text-sm break-words text-muted">From {nameOf(m.organizer)}</p>}</div>
        <Badge>{RESPONSE[m.my_response]}</Badge>
      </div>
      {m.clash_with && <p className="flex items-start gap-2 text-sm"><CircleAlert size={14} className="mt-0.5 shrink-0 text-muted" aria-hidden />At the same time as "{m.clash_with}", which you accepted.</p>}
      {m.question ? <Notice tone="wait" icon={CalendarClock} title={ASKS[m.question.asks]} action={<Button size="sm" aria-label={`Open the question: ${m.title}`} onClick={() => act.openQuestion(m.question!.approval_id)}>Open the question</Button>}>This waits for your yes in Approvals.</Notice>
        : moving ? <p className="text-sm text-muted">You asked for something here. See "Started here" above.</p>
        : <div className="flex flex-wrap gap-2">
          {!mine && m.my_response !== 'accepted' && <Button size="sm" icon={Check} aria-label={`Accept: ${m.title}`} disabled={stuck} onClick={() => answer('accept')}>Accept</Button>}
          {!mine && m.my_response !== 'declined' && <Button size="sm" icon={X} aria-label={`Decline: ${m.title}`} disabled={stuck} onClick={() => answer('decline')}>Decline</Button>}
          {!mine && m.organizer && <Button size="sm" icon={CalendarClock} aria-label={`Suggest new times: ${m.title}`} disabled={stuck} onClick={async () => setNo(await act.newTimes(m.id))}>Suggest new times</Button>}
        </div>}
      <Refused no={no} />
      <div className="grid justify-items-start gap-3">
        {m.prep && <Fold title="What to know before it"><Prep p={m.prep} /></Fold>}
        {preparing ? <p role="status" className="text-sm text-muted">Preparing. This can take up to 3 minutes. You can leave this page.</p>
          : <Button size="sm" look="quiet" aria-label={`${m.prep ? 'Prepare again' : 'Prepare me'}: ${m.title}`} disabled={stuck} onClick={async () => setNo(await act.prepare(m.id, m.title))}>{m.prep ? 'Prepare again' : 'Prepare me'}</Button>}
      </div>
    </article>
  )
}
export function Meetings() {
  const q = useQuery(Q.meetings), ready = useReady(true), { next = null, invitations = [] } = q.data ?? {}
  return (
    <Page>
      <PageHead title="Meetings" hint="What comes next, and invitations that wait for an answer. Your own rules decide whether Lumenar asks you again before an answer goes out." />
      {q.isPending ? <Loading /> : q.error && !q.data ? <Failed error={q.error} retry={() => void q.refetch()} /> : <>
        {ready.why && <ReadyNotice why={ready.why} />}
        <StartedHere what={['answer', 'new_times']} />
        {next && <Section title="Next"><MeetingCard key={next.id} m={next} stuck={ready.stuck} /></Section>}
        {invitations.length > 0 && <Section title="Waiting for your answer">{invitations.map((m) => <MeetingCard key={m.id} m={m} stuck={ready.stuck} />)}</Section>}
        {ready.empty && !next && !invitations.length && <Empty icon={CalendarDays} title="Nothing coming up">No meeting in the next day, and no invitation waits for an answer.</Empty>}
      </>}
    </Page>
  )
}
