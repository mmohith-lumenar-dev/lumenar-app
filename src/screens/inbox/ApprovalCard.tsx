import { ShieldAlert, Smartphone } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import type { Check } from '../../model/logic'
import { audience, sendLabel, toText } from '../../model/logic'
import type { Approval } from '../../model/types'
import { DecisionBar, UnusualFacts } from '../../parts/Decide'
import { MessagePreview, WordDiff } from '../../parts/Message'
import { Button, Field, Fold, Input, Notice, Textarea } from '../../ui'

/** Head, scrolling body, and a decision bar that never moves. The gate sits right above the buttons that open it. */
export const CardFrame = ({ agent, wait, title, line, children, bar }: { agent: string; wait?: string; title: string; line?: ReactNode; children: ReactNode; bar?: ReactNode }) => (
  <div className="card-frame flex min-h-0 flex-1 flex-col">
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
  onSend: (always?: boolean) => void; onSendEdited: (body: string) => void; onReject: (reason: string) => void; onSendRest: (drop: string[]) => void
  onSaw: () => void; onPhone: () => void; onRule: () => void
}
type P = ApprovalActions & { line?: ReactNode; p: Approval; agent: string; subject: string; source: string; rows: number; check: Check; admin: boolean; canAlways: boolean; timeout: { remind: string; backup: string; expire: string } }

/** Unusual facts, exact recipients, the message, the evidence. Then the decision, with no answer highlighted. */
export function ApprovalCard({ line, p, agent, subject, source, rows, check, admin, canAlways, timeout, ...on }: P) {
  const [mode, setMode] = useState<'read' | 'edit' | 'reject'>('read'), [body, setBody] = useState(p.body), [reason, setReason] = useState('')
  const blocked = check.kind === 'block', rest = blocked && check.drop ? { team: p.team, extra: p.extra.filter((x) => !check.drop!.includes(x)) } : null
  const bar = blocked ? (
    <DecisionBar status="No one can approve past this rule.">
      <Button size="lg" onClick={() => on.onReject('')}>Don't send</Button>
      {(admin || /Reconnect/.test(check.why)) && <Button size="lg" onClick={on.onRule}>{/Reconnect/.test(check.why) ? 'Open the agent' : 'See the rule'}</Button>}
      {rest && <Button size="lg" onClick={() => on.onSendRest(check.drop!)}>Send to the other {audience(rest)}</Button>}
    </DecisionBar>
  ) : mode === 'edit' ? (
    <DecisionBar status={body.trim() === p.body ? 'No changes yet' : 'Your changes are marked above'}>
      <Button size="lg" look="quiet" onClick={() => { setMode('read'); setBody(p.body) }}>Cancel</Button>
      <Button size="lg" disabled={!body.trim() || body.trim() === p.body} onClick={() => on.onSendEdited(body)}>{sendLabel(p).replace('Send', 'Send my version')}</Button>
    </DecisionBar>
  ) : mode === 'reject' ? (
    <DecisionBar above={<div className="pb-3"><Field label="Why not? You can leave this empty." hint={`The owner of ${agent} sees it.`}>{(f) => <Input {...f} autoFocus value={reason} onChange={(e) => setReason(e.target.value)} />}</Field></div>}>
      <Button size="lg" look="quiet" onClick={() => setMode('read')}>Cancel</Button>
      <Button size="lg" onClick={() => on.onReject(reason)}>Don't send it</Button>
    </DecisionBar>
  ) : (
    <DecisionBar status="You can undo for 20 seconds after sending.">
      <Button size="lg" onClick={() => setMode('reject')}>Don't send</Button>
      <Button size="lg" onClick={() => setMode('edit')}>Edit first</Button>
      <Button size="lg" onClick={() => on.onSend()}>{sendLabel(p)}</Button>
    </DecisionBar>
  )
  return (
    <CardFrame line={line} agent={agent} wait={p.wait} title={p.q} bar={bar}>
      {blocked && <Notice tone="stop" icon={ShieldAlert} title="This can't be sent">{check.why} {/Reconnect/.test(check.why) ? '' : admin ? 'As an admin, you can change the rule.' : 'Your admin can change the rule.'}</Notice>}
      <UnusualFacts facts={p.odd ?? []} />
      <MessagePreview to={p} subject={subject} body={p.body}>
        {mode === 'edit' && (
          <div className="grid gap-3">
            <Textarea autoFocus aria-label="Edit the message" rows={6} value={body} onChange={(e) => setBody(e.target.value)} />
            {body.trim() !== p.body && <div className="rounded-card bg-chrome p-3"><p className="mb-1 text-sm text-muted">Your changes to the AI's draft</p><WordDiff before={p.body} after={body} /></div>}
          </div>
        )}
      </MessagePreview>
      <p className="-mt-2 text-sm text-muted">{p.facts && <>{p.facts}. </>}From {rows} rows in {source}. <button type="button" data-tour="saw" onClick={on.onSaw} className="rounded-in text-ink underline decoration-control underline-offset-3 hover:decoration-ink">What the AI saw</button></p>
      <div className="grid justify-items-start gap-2 border-t border-line pt-4">
        {canAlways && !blocked && mode === 'read' && (
          <Fold title="Stop asking me about this one">
            <p>It will send without asking, but <strong>only</strong> to {toText(p)}, and only for 30 days. If the steps change, it asks again.</p>
            <Button className="mt-2" onClick={() => on.onSend(true)}>Send, and allow for 30 days</Button>
          </Fold>
        )}
        <Fold title="What happens if nobody answers?"><p className="text-muted">After {timeout.remind} there's a reminder, then it goes to {timeout.backup}. Still nothing after {timeout.expire}: it's cancelled, and nothing is sent.</p></Fold>
        <button type="button" onClick={on.onPhone} className="tap flex min-h-7 items-center gap-2 rounded-in text-sm text-muted transition-colors duration-120 hover:text-ink"><span className="flex w-2.5 justify-center"><Smartphone size={14} className="shrink-0" aria-hidden /></span>See it on a phone</button>
      </div>
    </CardFrame>
  )
}
