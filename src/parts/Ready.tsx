import { useQuery } from '@tanstack/react-query'
import { Ban, CircleAlert, Hourglass, PauseCircle, Plug, ShieldCheck, X } from 'lucide-react'
import { type ReactNode, useEffect } from 'react'
import type { Schemas } from '../api/client'
import { Q } from '../api/queries'
import { type No, type Started, type TaskLine, type What, taskLine } from '../model/assistant'
import { appOf } from '../model/rules'
import { type State, act, go, useStore } from '../model/store'
import { Badge, Button, IconButton, List, Notice, Section } from '../ui'

type Why = 'agree' | 'off' | 'accounts' | 'connect' | 'signed_out' | 'calendar' | 'paused'
const CALENDAR = /calendar/i
/** What stands in the way, the first thing to fix first. Null when nothing does, or when the server doesn't say. */
function why(s: State, c: Schemas['Consent'] | undefined, calendar: boolean): Why | null {
  const run = c?.purposes.find((p) => p.id === 'run'), mail = s.connections.filter((x) => x.app_id === 'mail'), on = mail.filter((x) => x.status === 'on')
  if (c?.needs_agreement) return 'agree'
  if (run && !run.on) return 'off'
  if (!s.off.includes('workspace') && !s.workspace.policies.personal_accounts) return 'accounts'
  if (!s.off.includes('connections')) {
    if (!mail.length) return 'connect'
    if (!on.length) return 'signed_out'
    // Only when this server knows a calendar at all. Otherwise there is nothing to allow.
    if (calendar && appOf(s, 'mail')?.tools.some((t) => CALENDAR.test(t.name)) && !on.some((x) => x.tools.some((t) => CALENDAR.test(t)))) return 'calendar'
  }
  return s.workspace.paused ? 'paused' : null
}
/** `empty`: an empty list means there is nothing, and not that nothing could be read. `stuck`: nothing new can start. */
export function useReady(calendar = false) {
  const s = useStore(), c = useQuery(Q.consent), is = why(s, c.data, calendar)
  return { why: is, empty: !c.isPending && (!is || is === 'paused'), stuck: is !== null && is !== 'agree' }
}
const accounts = <Button size="sm" onClick={() => go('my-connections')}>Open My connections</Button>
export function ReadyNotice({ why }: { why: Why | null }) {
  switch (why) {
    case 'agree': return <Notice icon={ShieldCheck} title="Lumenar needs your yes first" action={<Button size="sm" onClick={act.openConsent}>Read the notice</Button>}>It reads your email and calendar only after you agree to the privacy notice.</Notice>
    case 'off': return <Notice icon={ShieldCheck} title={'"Run your assistant" is off'} action={<Button size="sm" onClick={() => go('privacy')}>Open Privacy</Button>}>Allow it, and Lumenar can work with your email again.</Notice>
    case 'accounts': return <Notice icon={Ban} title="Your company has turned off personal accounts">Lumenar can't read your email or calendar, so nothing new comes in here.</Notice>
    case 'connect': return <Notice icon={Plug} title="Connect your email account first" action={accounts}>This page fills up from your own email and calendar.</Notice>
    case 'signed_out': return <Notice icon={Plug} title="Your email account is signed out" action={accounts}>Connect it again. Until then nothing new comes in here.</Notice>
    case 'calendar': return <Notice icon={Plug} title="Lumenar can't read your calendar" action={accounts}>Connect your account again and allow the calendar.</Notice>
    case 'paused': return <Notice icon={PauseCircle} title="Lumenar is paused">You can read what is here. Nothing new starts until it is resumed.</Notice>
    default: return null
  }
}

/** Why the server said no, in its own words, and where to go to change that. */
export function Refused({ no, account = true }: { no: No | null; /** On pages where "not ready" is never about the account. */ account?: boolean }) {
  if (!no) return null
  const action = no.code === 'consent_required' || no.code === 'needs_agreement' ? <Button size="sm" onClick={() => go('privacy')}>Open Privacy</Button>
    : no.code === 'account_signed_out' || (no.code === 'not_ready' && account) ? accounts
    : no.code === 'busy' && account ? <Button size="sm" onClick={() => go('approvals')}>Open Needs you</Button> : undefined
  return <div role="alert"><Notice tone="stop" icon={CircleAlert} title={no.text} action={action} /></div>
}

/* ---------- what was started here ---------- */
const NAMES: Record<What, string> = { answer: 'Answer a meeting', new_times: 'Suggest new times', document: 'Write a document', share: 'Share a document' }
/** How one task is going, asked again until it is over. */
export function useTask(t: Started | undefined): { task: Schemas['Task'] | undefined; line: TaskLine | null } {
  const q = useQuery({ ...Q.task(t?.id ?? '', t?.at ?? 0), enabled: !!t }), status = q.data?.status, question = q.data?.approval_id
  // What it changed is on another list, so that list is asked for again.
  useEffect(() => { if (status) act.taskMoved() }, [status, question])
  return { task: q.data, line: t ? taskLine(q.data, q.error, Math.max(q.errorUpdatedAt, q.dataUpdatedAt, t.at) - t.at) : null }
}
export function TaskRow({ title, line, onOpen, onClear }: { title: string; line: TaskLine; onOpen?: () => void; onClear: () => void }) {
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3">
      <div className="min-w-0 flex-1 basis-56"><p className="font-medium break-words">{title}</p>{line.text && <p className="text-sm text-muted">{line.text}</p>}</div>
      <Badge tone={line.tone} icon={line.tone === 'stop' ? CircleAlert : line.tone === 'wait' ? Hourglass : undefined}>{line.state}</Badge>
      {onOpen && <Button size="sm" aria-label={`Open the question: ${title}`} onClick={onOpen}>Open the question</Button>}
      {line.over && <IconButton label={`Clear: ${title}`} tip="Clear" icon={X} onClick={onClear} />}
    </li>
  )
}
function Row({ t }: { t: Started }) {
  const { task, line } = useTask(t), ask = task?.approval_id
  return <TaskRow title={task?.title ?? NAMES[t.what]} line={line!} onOpen={ask ? () => void act.openQuestion(ask) : undefined} onClear={() => act.clearTask(t.id)} />
}
export function StartedHere({ what }: { what: What[] }) {
  const s = useStore(), own = s.tasks.filter((t) => what.includes(t.what))
  return own.length > 0 && <Section title="Started here"><div role="status"><List>{own.map((t) => <Row key={t.id} t={t} />)}</List></div></Section>
}
/** Emails that belong to something. No page opens an email yet, so they are only named. */
export const EmailLines = ({ rows, none }: { rows: Schemas['EmailLine'][]; none?: ReactNode }) =>
  rows.length ? <List>{rows.map((e) => <li key={e.id} className="px-4 py-3"><p className="font-medium break-words">{e.title}</p>{e.detail && <p className="text-sm text-muted">{e.detail}</p>}</li>)}</List> : <p className="text-muted">{none}</p>
