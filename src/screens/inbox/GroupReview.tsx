import { Check, TriangleAlert, X } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import type { Approval, GroupItem } from '../../model/types'
import { DecisionBar } from '../../parts/Decide'
import { Button, Facts, Fold, Section, Table, Textarea } from '../../ui'
import { CardFrame } from './ApprovalCard'

/** One message that doesn't look like the others. Decided on its own, never with the group. */
export function ExceptionCard({ x, held, onDecide }: { x: GroupItem; held?: boolean; onDecide: (how: 'sent' | 'edited' | 'no', body?: string) => void }) {
  const [edit, setEdit] = useState(false), [body, setBody] = useState(x.body)
  if (x.st || held)
    return (
      <li className="flex items-center gap-3 rounded-card border border-line px-4 py-3">
        {held ? null : x.st === 'Not sent' ? <X size={16} aria-hidden /> : <Check size={16} aria-hidden />}
        <span className="flex-1 font-medium">{x.n} <span className="text-sm font-normal">{x.amt}</span></span><span className="text-muted">{held ? 'Sending in a moment' : x.st}</span>
      </li>
    )
  return (
    <li className="overflow-hidden rounded-card border border-waitline">
      <div className="flex items-start gap-3 border-b border-waitline bg-waitbg px-4 py-3"><TriangleAlert size={16} className="mt-[3px] shrink-0 text-wait" aria-hidden /><div><h3 className="font-medium">{x.n}, {x.amt}</h3><p>{x.odd}</p></div></div>
      <div className="grid gap-4 p-4">
        <Facts rows={[['To', x.to]]} />
        {edit ? <Textarea autoFocus aria-label={`Edit the message to ${x.n}`} rows={4} value={body} onChange={(e) => setBody(e.target.value)} /> : <p className="text-read">{x.body}</p>}
        <div className="flex flex-wrap gap-2">
          {edit
            ? <><Button onClick={() => { setEdit(false); setBody(x.body) }} look="quiet">Cancel</Button><Button disabled={!body.trim() || body === x.body} onClick={() => onDecide('edited', body)}>Send my version</Button></>
            : <><Button onClick={() => onDecide('no')}>Don't send</Button><Button onClick={() => setEdit(true)}>Edit first</Button><Button onClick={() => onDecide('sent')}>Send to {x.n}</Button></>}
        </div>
      </div>
    </li>
  )
}

/** Exceptions first and already open. The routine ones sit in one table, with the exact number on the button. */
export function GroupReview({ line, p, agent, held, onItem, onBulk, onSaw }: { line?: ReactNode; p: Approval; agent: string; held: number | 'bulk' | null; onItem: (i: number, how: 'sent' | 'edited' | 'no', body?: string) => void; onBulk: (send: boolean) => void; onSaw: () => void }) {
  const odd = p.items!.filter((x) => x.odd), same = p.items!.filter((x) => !x.odd), left = odd.filter((x) => !x.st).length
  return (
    <CardFrame
      line={line}
      agent={agent} wait={p.wait} title={p.q}
      bar={
        <DecisionBar status={p.bulk ? `The ${same.length} routine ones: ${p.bulk.toLowerCase()}.${left ? ` ${left} still to decide above.` : ''}` : held === 'bulk' ? `${same.length} reminders are about to go.` : `Only the ${same.length} routine ones. The unusual ones are never included.`}>
          {!p.bulk && held !== 'bulk' && <><Button size="lg" onClick={() => onBulk(false)}>Don't send any</Button><Button size="lg" onClick={() => onBulk(true)}>Send these {same.length}</Button></>}
        </DecisionBar>
      }
    >
      <Section title={left ? 'Look at these first' : 'The unusual ones are decided'}><ul className="grid gap-3">{odd.map((x, i) => <ExceptionCard key={x.n} x={x} held={held === i} onDecide={(how, b) => onItem(i, how, b)} />)}</ul></Section>
      <Section title={`${same.length} look like the ones you sent last month`} aside={<Button size="sm" look="quiet" className="-mr-3" onClick={onSaw}>What the AI saw</Button>}>
        <div className="rounded-card border border-line p-4"><p className="mb-2 text-sm text-muted">Example, to {same[0].n}. The others have the same words with their own name and amount.</p><p className="text-read">{same[0].body}</p></div>
        <Fold title={`See all ${same.length}`}>
          <Table label="Routine reminders" head={['Customer', 'Amount', 'Days late']}>{same.map((x) => <tr key={x.n}><td>{x.n}</td><td className="text-sm">{x.amt}</td><td className="text-sm">{x.late}</td></tr>)}</Table>
        </Fold>
      </Section>
    </CardFrame>
  )
}
