import { useState } from 'react'
import type { Schemas } from '../../api/client'
import { type World, canEdit, isMessage, sendLabel, toText, verbs } from '../../model/rules'
import { UnusualFacts, fits } from '../../parts/Decide'
import { Button, Dialog, Facts, Segmented, Textarea } from '../../ui'

/** The same decision away from the desk. A forwarded email can't approve anything, because the page needs a sign-in. */
export function PhonePreview({ w, p, agent, blocked, out, open, onClose, onSend, onSendEdited, onReject }: { w: Pick<World, 'teams'> & { people?: Schemas['Person'][] }; p: Schemas['Approval']; agent: string; blocked: string | null; out: string | null; open: boolean; onClose: () => void; onSend: () => void; onSendEdited: (b: string) => void; onReject: () => void }) {
  const [tab, setTab] = useState<'chat' | 'page'>('chat'), [signed, setSigned] = useState(false), [edit, setEdit] = useState(false), [body, setBody] = useState(p.body), message = isMessage(p.recipients), v = verbs(p.recipients)
  const buttons = out ? <p role="status" className="font-medium">{out}</p> : blocked ? <p className="text-stop">This can't be {v.sent}. {blocked}</p> : (
    <div className="grid gap-2">
      <Button size="lg" className={fits} onClick={onSend}>{sendLabel(w, p.recipients)}</Button>
      {canEdit(p) && <Button size="lg" onClick={() => { setTab('page'); setEdit(true) }}>Edit first</Button>}
      <Button size="lg" onClick={onReject}>{v.no}</Button>
    </div>
  )
  return (
    <Dialog open={open} onClose={onClose} title="On a phone" className="w-[min(94vw,420px)]">
      <Segmented label="Where" value={tab} onChange={setTab} className="mb-4 flex w-full" options={[{ v: 'chat', l: 'Slack message' }, { v: 'page', l: 'Approval page' }]} />
      <div className="mx-auto w-full max-w-80 rounded-[32px] border-[6px] border-main bg-canvas px-4 pt-6 pb-7">
        {tab === 'chat' ? (
          <div className="grid gap-3"><p className="text-sm text-muted">Lumenar · app · just now</p><p><strong>{agent}</strong> {message ? `wants to email ${toText(w, p.recipients)}.` : `asks: ${p.question}`}</p><UnusualFacts facts={p.notices} /><p className="line-clamp-4 border-l-2 border-line2 pl-3">{p.body}</p>{buttons}</div>
        ) : !signed ? (
          <div className="grid gap-3 py-6 text-center"><h3 className="text-read">Sign in to answer</h3><p className="text-muted">This needs your work sign-in, so a forwarded email can't approve anything.</p><Button size="lg" look="main" onClick={() => setSigned(true)}>Continue with Google</Button></div>
        ) : (
          <div className="grid gap-3">
            <p className="text-sm text-muted">{agent}</p><h3 className="text-read">{p.question}</h3><UnusualFacts facts={p.notices} />{message && <Facts rows={[['To', toText(w, p.recipients)]]} />}
            {edit && !out ? <><Textarea aria-label="Edit the message" rows={5} value={body} onChange={(e) => setBody(e.target.value)} /><Button size="lg" disabled={!body.trim() || body === p.body} onClick={() => onSendEdited(body)}>Send my version</Button><Button size="lg" look="quiet" onClick={() => setEdit(false)}>Cancel</Button></> : <><p>{p.body}</p>{buttons}</>}
          </div>
        )}
      </div>
    </Dialog>
  )
}
