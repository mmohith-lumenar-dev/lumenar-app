import { Check, TriangleAlert, X } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import type { Schemas } from '../../api/client'
import { since } from '../../model/format'
import { DecisionBar } from '../../parts/Decide'
import { Button, Facts, Fold, Section, Table, Textarea } from '../../ui'
import { CardFrame } from './ApprovalCard'

type Item = Schemas['ApprovalItem']
type Decide = (ids: string[], how: 'approve' | 'reject', body?: string) => unknown
const OUT: Record<Item['status'], string> = { waiting: '', sending: 'Sending in a moment', sent: 'Sent', not_sent: 'Not sent' }
/** One message that doesn't look like the others. Decided on its own, never with the group. */
export function ExceptionCard({ x, onDecide }: { x: Item; onDecide: Decide }) {
  const [edit, setEdit] = useState(false), [body, setBody] = useState(x.body)
  if (x.status !== 'waiting')
    return (
      <li className="flex items-center gap-3 rounded-card border border-line px-4 py-3">
        {x.status === 'sending' ? null : x.status === 'not_sent' ? <X size={16} aria-hidden /> : <Check size={16} aria-hidden />}
        <span className="flex-1 font-medium">{x.name} <span className="text-sm font-normal">{x.amount}</span></span><span className="text-muted">{OUT[x.status]}</span>
      </li>
    )
  return (
    <li className="overflow-hidden rounded-card border border-waitline">
      <div className="flex items-start gap-3 border-b border-waitline bg-waitbg px-4 py-3"><TriangleAlert size={16} className="mt-[3px] shrink-0 text-wait" aria-hidden /><div><h3 className="font-medium">{[x.name, x.amount].filter(Boolean).join(', ')}</h3><p>{x.notice}</p></div></div>
      <div className="grid gap-4 p-4">
        <Facts rows={[['To', x.address ?? 'No address']]} />
        {edit ? <Textarea autoFocus aria-label={`Edit the message to ${x.name}`} rows={4} value={body} onChange={(e) => setBody(e.target.value)} /> : <p className="text-read">{x.body}</p>}
        <div className="flex flex-wrap gap-2">
          {edit
            ? <><Button onClick={() => { setEdit(false); setBody(x.body) }} look="quiet">Cancel</Button><Button disabled={!body.trim() || body === x.body} onClick={() => onDecide([x.id], 'approve', body)}>Send my version</Button></>
            : <><Button onClick={() => onDecide([x.id], 'reject')}>Don't send</Button><Button onClick={() => setEdit(true)}>Edit first</Button><Button onClick={() => onDecide([x.id], 'approve')}>Send to {x.name}</Button></>}
        </div>
      </div>
    </li>
  )
}

/** Exceptions first and already open. The routine ones sit in one table, with the exact number on the button. */
export function GroupReview({ line, p, onDecide, onSaw }: { line?: ReactNode; p: Schemas['Approval']; onDecide: Decide; onSaw?: () => void }) {
  const odd = p.items!.filter((x) => x.notice), same = p.items!.filter((x) => !x.notice), left = odd.filter((x) => x.status === 'waiting').length, open = same.filter((x) => x.status === 'waiting').map((x) => x.id)
  const state = same[0]?.status, n = same.length
  return (
    <CardFrame
      line={line}
      agent={p.agent_name} wait={since(p.asked_at)} title={p.question}
      bar={n > 0 &&
        <DecisionBar status={open.length ? `Only the ${open.length} routine ones. The unusual ones are never included.` : state === 'sending' ? `${n} messages are about to go.` : `The ${n} routine ones: ${OUT[state].toLowerCase()}.${left ? ` ${left} still to decide above.` : ''}`}>
          {open.length > 0 && <><Button size="lg" onClick={() => onDecide(open, 'reject')}>Don't send any</Button><Button size="lg" onClick={() => onDecide(open, 'approve')}>Send these {open.length}</Button></>}
        </DecisionBar>
      }
    >
      {odd.length > 0 && <Section title={left ? 'Look at these first' : 'The unusual ones are decided'}><ul className="grid gap-3">{odd.map((x) => <ExceptionCard key={x.id} x={x} onDecide={onDecide} />)}</ul></Section>}
      {n > 0 && (
        <Section title={`${n} routine ones`} aside={onSaw && <Button size="sm" look="quiet" className="-mr-3" onClick={onSaw}>What the AI saw</Button>}>
          <div className="rounded-card border border-line p-4"><p className="mb-2 text-sm text-muted">Example, to {same[0].name}. Open the list to read any of the others.</p><p className="text-read">{same[0].body}</p></div>
          <Fold title={`See all ${n}`}>
            <Table label="Routine messages" head={['Name', 'Amount', 'Message']}>{same.map((x) => <tr key={x.id}><td><span className="block">{x.name}</span><span className="block text-sm text-muted">{x.address}</span></td><td className="text-sm whitespace-nowrap">{x.amount}</td><td className="min-w-60 text-sm">{x.body}</td></tr>)}</Table>
          </Fold>
        </Section>
      )}
    </CardFrame>
  )
}
