import { ShieldAlert, Smartphone } from 'lucide-react'
import { type ReactNode, useEffect, useState } from 'react'
import type { Schemas } from '../../api/client'
import { since, moment } from '../../model/format'
import { type World, audience, canEdit, headcount, isMessage, onlyOne, sendLabel, toText, verbs } from '../../model/rules'
import { DecisionBar, UnusualFacts, fits } from '../../parts/Decide'
import { MessagePreview, WordDiff } from '../../parts/Message'
import { Button, Field, Fold, Input, Notice, Textarea } from '../../ui'

/** Head, scrolling body, and a decision bar that never moves. The gate sits right above the buttons that open it. */
export const CardFrame = ({ agent, wait, title, line, children, bar }: { agent: string; wait?: string; title: string; line?: ReactNode; children: ReactNode; bar?: ReactNode }) => (
  <div className="card-frame rise flex min-h-0 flex-1 flex-col">
    <div role="region" aria-label={title} tabIndex={0} className="fades min-h-0 flex-1 overflow-y-auto px-4 py-8 [scrollbar-gutter:stable] -outline-offset-2 md:px-8 md:py-12">
      <div className="mx-auto grid max-w-2xl gap-6">
        <header>
          <h2 className="text-title">{title}</h2>
          <p className="mt-1 text-muted">{agent}{wait && <> · waiting {wait}</>}</p>
        </header>
        {children}
      </div>
    </div>
    {line && <div className="shrink-0 overflow-hidden border-t border-line px-4 pt-6 pb-4 [scrollbar-gutter:stable] max-md:hidden md:px-8"><div className="mx-auto max-w-2xl">{line}</div></div>}
    {bar && <div className={line ? 'md:[&>*]:border-t-0 md:[&>*]:pt-0' : ''}>{bar}</div>}
  </div>
)

export type ApprovalActions = {
  onSend: (always?: boolean) => unknown; /** False when the server refused it, so the rewrite is kept. */ onSendEdited: (body: string) => unknown; onReject: (reason: string) => unknown; onSendRest: (drop: string[]) => unknown
  onSaw?: () => void; onPhone?: () => void; onRule: () => void
}
type P = ApprovalActions & { /** An edit begun earlier, and where to keep the next one. */ draft?: string; onDraft?: (text: string | null) => void; line?: ReactNode; w: Pick<World, 'teams'> & { people?: Schemas['Person'][] }; p: Schemas['Approval']; source: string; rows: string; /** The agent is paused or its account is signed out, so there is something to do there, not a rule to read. */ agentOff?: boolean; admin: boolean; /** Why there is no admin to ask. */ none?: string | null; canAlways: boolean; /** Only what the server really does while nobody answers. */ timeout: { remind?: string; backup?: string } }

/** Unusual facts, exact recipients, the message, the evidence. Then the decision, with no answer highlighted. */
export function ApprovalCard({ draft, onDraft, line, w, p, source, rows, agentOff, admin, none, canAlways, timeout, ...on }: P) {
  const { check, agent_name: agent, recipients: to } = p, v = verbs(to), message = isMessage(to)
  const [mode, setMode] = useState<'read' | 'edit' | 'reject'>(draft === undefined ? 'read' : 'edit'), [body, setBodyOnly] = useState(draft ?? p.body), [reason, setReason] = useState('')
  const setBody = (t: string) => { setBodyOnly(t); onDraft?.(t.trim() === p.body ? null : t) }, unsaved = mode === 'edit' && body.trim() !== p.body
  // Closing or reloading the page would lose the rewrite, so the browser asks first.
  useEffect(() => {
    if (!unsaved) return
    const ask = (e: BeforeUnloadEvent) => e.preventDefault()
    addEventListener('beforeunload', ask)
    return () => removeEventListener('beforeunload', ask)
  }, [unsaved])
  const blocked = check.result === 'block', bad = check.addresses, rest = blocked && bad.length && (headcount(w, to) ?? 0) > bad.length ? { ...to, extra: to.extra.filter((x) => !bad.includes(x)) } : null
  const bar = blocked ? (
    <DecisionBar status={agentOff ? 'It can go once the agent runs again.' : 'No one can approve past this rule.'}>
      <Button size="lg" onClick={() => on.onReject('')}>{v.no}</Button>
      {(admin || agentOff) && <Button size="lg" onClick={on.onRule}>{agentOff ? 'Open the agent' : 'See the rule'}</Button>}
      {rest && <Button size="lg" className={fits} onClick={() => on.onSendRest(bad)}>{onlyOne(w, rest) ? `Send only to ${onlyOne(w, rest)}` : `Send to the other ${audience(w, rest)}`}</Button>}
    </DecisionBar>
  ) : mode === 'edit' ? (
    <DecisionBar status={body.trim() === p.body ? 'No changes yet' : 'Your changes are marked above'}>
      <Button size="lg" look="quiet" onClick={() => { setMode('read'); setBody(p.body) }}>Cancel</Button>
      <Button size="lg" className={fits} disabled={!body.trim() || body.trim() === p.body} onClick={async () => { if (await on.onSendEdited(body) !== false) onDraft?.(null) }}>{sendLabel(w, to).replace('Send', 'Send my version')}</Button>
    </DecisionBar>
  ) : mode === 'reject' ? (
    <DecisionBar above={<div className="pb-3"><Field label="Why not? You can leave this empty." hint={p.agent_id ? `The owner of ${agent} sees it.` : undefined}>{(f) => <Input {...f} autoFocus value={reason} onChange={(e) => setReason(e.target.value)} />}</Field></div>}>
      <Button size="lg" look="quiet" onClick={() => setMode('read')}>Cancel</Button>
      <Button size="lg" onClick={() => on.onReject(reason)}>{message ? "Don't send it" : v.no}</Button>
    </DecisionBar>
  ) : (
    <DecisionBar status={`You can undo for 20 seconds after ${message ? 'sending' : 'you approve'}.`}>
      <Button size="lg" onClick={() => setMode('reject')}>{v.no}</Button>
      {canEdit(p) && <Button size="lg" onClick={() => setMode('edit')}>Edit first</Button>}
      <Button size="lg" className={fits} onClick={() => on.onSend()}>{sendLabel(w, to)}</Button>
    </DecisionBar>
  )
  return (
    <CardFrame line={line} agent={agent} wait={since(p.asked_at)} title={p.question} bar={bar}>
      {blocked && <Notice tone="stop" icon={ShieldAlert} title={`This can't be ${v.sent}`}>{check.reason} {agentOff ? '' : admin ? 'As an admin, you can change the rule.' : (none ?? 'Your admin can change the rule.')}</Notice>}
      <UnusualFacts facts={p.notices} />
      {(message || p.body) && <MessagePreview w={w} to={message ? to : null} subject={p.subject ?? agent} body={p.body}>
        {mode === 'edit' && (
          <div className="grid gap-3">
            <Textarea autoFocus aria-label="Edit the message" rows={6} value={body} onChange={(e) => setBody(e.target.value)} />
            {body.trim() !== p.body && <div className="rounded-card bg-chrome p-3"><p className="mb-1 text-sm text-muted">Your changes to the AI's draft</p><WordDiff before={p.body} after={body} /></div>}
          </div>
        )}
      </MessagePreview>}
      <p className="-mt-2 text-sm text-muted">{p.facts && <>{p.facts}. </>}{source && <>From {rows} rows in {source}. </>}{on.onSaw && <button type="button" data-tour="saw" onClick={on.onSaw} className="rounded-in text-ink underline decoration-control underline-offset-3 hover:decoration-ink">What the AI saw</button>}</p>
      <div className="grid justify-items-start gap-2 border-t border-line pt-4">
        {canAlways && !blocked && mode === 'read' && (
          <Fold title="Stop asking me about this one">
            <p>It will send without asking, but <strong>only</strong> to {toText(w, to)}, and only for 30 days. If the steps change, it asks again.</p>
            <Button className="mt-2" onClick={() => on.onSend(true)}>Send, and allow for 30 days</Button>
          </Fold>
        )}
        <Fold title="What happens if nobody answers?"><p className="text-muted">{timeout.remind && `After ${timeout.remind} there's a reminder. `}{timeout.backup && `Then it goes to ${timeout.backup}. `}Without an answer by {moment(p.expires_at)}, it's cancelled and nothing is {v.sent}.</p></Fold>
        {on.onPhone && <button type="button" onClick={on.onPhone} className="tap flex min-h-7 items-center gap-2 rounded-in text-sm text-muted transition-colors duration-120 hover:text-ink"><span className="flex w-2.5 justify-center"><Smartphone size={14} className="shrink-0" aria-hidden /></span>See it on a phone</button>}
      </div>
    </CardFrame>
  )
}
