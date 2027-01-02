import { Check, CircleSlash, FileQuestion, Loader } from 'lucide-react'
import { type ReactNode, useEffect, useState } from 'react'
import { refresh } from '../../api/queries'
import { jobOf } from '../../model/plan'
import { canEdit, isMessage, sendLabel, verbs } from '../../model/rules'
import { act, approvalOf, draftOf, go, isOff, useStore } from '../../model/store'
import { Lamp } from '../../parts/AgentMark'
import { StarShape } from '../../parts/Brand'
import { UnusualFacts, fits } from '../../parts/Decide'
import { GateLine } from '../../parts/Gate'
import { Recipients, WordDiff } from '../../parts/Message'
import { gateOfPlan, outcome } from '../../parts/status'
import { UndoBar } from '../../shell/UndoBar'
import { Button, Facts, Textarea } from '../../ui'

const Card = ({ title, mark, aside, children, foot }: { title: string; mark: ReactNode; aside?: ReactNode; children?: ReactNode; foot?: ReactNode }) => (
  <section aria-label={title} className="rise overflow-hidden rounded-card border border-line2 bg-canvas shadow-raised">
    <div className="flex items-center gap-3 border-b border-line px-4 py-3"><span className="flex w-4 shrink-0 justify-center">{mark}</span><h4 className="min-w-0 flex-1 font-medium break-words">{title}</h4>{aside}</div>
    {children && <div className="grid gap-4 px-4 py-4">{children}</div>}
    {foot && <div className="flex min-h-15 flex-wrap items-center gap-x-4 gap-y-3 border-t border-line px-4 py-3">{foot}</div>}
  </section>
)
/** Something an answer names may be newer than the list on this page. Null while it is being looked for. */
function useFound<T>(x: T | undefined, list: 'approvals' | 'drafts', id: string): T | null | undefined {
  const [looked, setLooked] = useState(false)
  useEffect(() => { let here = true; if (!x) void refresh(list).then(() => { if (here) setLooked(true) }); return () => { here = false } }, [id])
  return x ?? (looked ? undefined : null)
}
const Looking = () => <div aria-hidden className="h-40 rounded-card border border-line bg-layer/50" />
const Gone = ({ children, to, label }: { children: string; to: string; label: string }) => <div className="flex flex-wrap items-center gap-3 rounded-card border border-line px-4 py-3 text-muted"><FileQuestion size={16} aria-hidden /><p className="min-w-0 flex-1 basis-48">{children}</p><Button size="sm" onClick={() => go(to)}>{label}</Button></div>

/** A question, answered where it was asked. Everything that will leave is on it in full, and no answer stands out. */
export function QuestionCard({ id }: { id: string }) {
  const s = useStore(), p = useFound(approvalOf(s, id), 'approvals', id), edit = s.edits[id]
  if (p === null) return <Looking />
  if (!p) return <Gone to="approvals" label="Needs you">This question isn't here any more.</Gone>
  const v = verbs(p.recipients), message = isMessage(p.recipients), waiting = p.status === 'waiting', blocked = p.check.result === 'block', changed = edit !== undefined && !!edit.trim() && edit.trim() !== p.body
  const open = () => { act.select('a:' + id); go('approvals') }
  const foot = !waiting ? (p.send_at ? <div className="-mx-4 -my-3 flex-1"><UndoBar inline label={message ? `email to ${p.recipients.extra.join(', ') || 'your team'}` : p.question.replace(/\?$/, '')} words={v} until={Date.parse(p.send_at)} onUndo={() => act.undo(id)} onSend={() => act.sendNow(id)} /></div> : <p role="status">{outcome(p)}</p>)
    : p.items || blocked ? <><p className="min-w-0 flex-1 basis-48 text-muted">{blocked ? p.check.reason : 'This one has several messages.'}</p><Button size="lg" onClick={open}>Look at it</Button></>
    : edit !== undefined ? <><Button size="lg" look="quiet" onClick={() => act.keepEdit(id, null)}>Cancel</Button><Button size="lg" className={fits} disabled={!changed} onClick={async () => { if (await act.decide(id, { action: 'approve', body: edit })) act.keepEdit(id, null) }}>{sendLabel(s, p.recipients).replace('Send', 'Send my version')}</Button></>
    : <>
      <Button size="lg" className={fits} onClick={() => act.decide(id, { action: 'approve' })}>{sendLabel(s, p.recipients)}</Button>
      {canEdit(p) && <Button size="lg" onClick={() => act.keepEdit(id, p.body)}>Edit first</Button>}
      <Button size="lg" onClick={() => act.decide(id, { action: 'reject' })}>{v.no}</Button>
    </>
  return (
    <Card title={p.question} mark={waiting ? <Lamp label="Waiting for your yes" /> : p.status === 'sent' ? <Check size={16} aria-hidden /> : p.status === 'sending' ? <Loader size={16} className="text-muted" aria-hidden /> : <CircleSlash size={16} className="text-muted" aria-hidden />} foot={foot}>
      {waiting && <UnusualFacts facts={p.notices} />}
      {message && <Facts rows={[['To', <Recipients key="to" w={s} to={p.recipients} />], ...(p.subject ? [['Subject', p.subject] as [string, string]] : [])]} />}
      {edit !== undefined && waiting ? <div className="grid gap-3"><Textarea autoFocus aria-label="Edit the message" rows={7} value={edit} onChange={(e) => act.keepEdit(id, e.target.value)} />{changed && <div className="rounded-card bg-chrome p-3"><p className="mb-1 text-sm text-muted">Your changes</p><WordDiff before={p.body} after={edit} /></div>}</div>
        : p.body && <p className="text-read break-words whitespace-pre-wrap">{p.body}</p>}
    </Card>
  )
}

/** An agent made from a sentence. It runs only after the person looked at it and turned it on. */
export function DraftCard({ id }: { id: string }) {
  const s = useStore(), d = useFound(draftOf(s, id), 'drafts', id)
  if (isOff(s, 'draft')) return null
  if (d === null) return <Looking />
  if (!d) return <Gone to="agents" label="Open Agents">This draft was turned on or thrown away.</Gone>
  const n = d.questions.length
  return (
    <Card title={d.plan.name} mark={<StarShape className="text-agent" />} aside={<span className="text-sm text-muted">Draft</span>} foot={<><p className="min-w-0 flex-1 basis-48 text-muted">{n ? `${n} question${n > 1 ? 's' : ''} left. ` : ''}Nothing runs until you turn it on.</p><Button size="lg" look="main" onClick={() => go('draft-' + id)}>Check it</Button></>}>
      <GateLine quiet job={jobOf(s, d.plan)} gate={gateOfPlan(d.plan, d.check)} />
    </Card>
  )
}
