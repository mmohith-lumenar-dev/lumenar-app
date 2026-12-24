import { LoaderCircle } from 'lucide-react'
import { useState } from 'react'
import type { Schemas } from '../../api/client'
import { date, usd } from '../../model/format'
import { Button, Field, Input, Section, Textarea } from '../../ui'

/** Offered after someone edits a few results the same way. Never on by itself. */
export const StyleOffer = ({ state, onLearn, onStop }: { state: Schemas['Agent']['style']; onLearn: () => void; onStop: () => void }) => (
  <Section title="Learn my style">
    {state === 'offered' && <><p>You edited its last few results before sending them. Should it write the way you do from now on?</p><div className="flex gap-2"><Button onClick={onLearn}>Learn my style</Button><Button look="quiet" onClick={onStop}>Not now</Button></div></>}
    {state === 'learning' && <p role="status" className="flex items-center gap-2 text-muted"><LoaderCircle size={16} className="animate-spin" aria-hidden />Learning from your past results, on your own servers</p>}
    {state === 'on' && <><p role="status">It writes in your team's tone, learned from the results you edited. Nothing left your servers.</p><div><Button onClick={onStop}>Turn off</Button></div></>}
    {state === 'none' && <p className="text-muted">After you edit a few results the same way, Lumenar offers to learn your style.</p>}
  </Section>
)
export const StopAsking = ({ to, until, onAskAgain }: { to: string; until: string | null; onAskAgain: () => void }) => (
  <Section title="Asking before it sends">
    {until ? <><p>Sends without asking, only to <strong>{to}</strong>, until {date(until)}. If the steps change, it asks again.</p><div><Button onClick={onAskAgain}>Ask me again now</Button></div></> : <p className="text-muted">It asks before every send, as your company rules require.</p>}
  </Section>
)
/** What its model calls have cost, and the point where it stops. */
export function CostLimit({ spent, budget, onSave }: { spent: number; budget: number | null; onSave: (usd: number | null) => Promise<void> }) {
  const [v, setV] = useState(budget?.toString() ?? ''), n = Number(v), bad = v.trim() !== '' && !(n > 0), same = (v.trim() ? n : null) === budget
  return (
    <Section title="Cost limit">
      <p className="text-muted">Its models have cost {usd(spent)} so far{budget ? ` of ${usd(budget)}` : ''}. {budget ? 'It stops when it gets there, and tells you.' : 'There is no limit.'}</p>
      <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => e.preventDefault()}>
        <Field label="Stop at, in US dollars" error={bad ? 'Enter an amount above 0, or leave it empty.' : undefined}>{(p) => <Input {...p} type="number" min={0} step="0.5" inputMode="decimal" placeholder="No limit" className="w-40" value={v} onChange={(e) => setV(e.target.value)} />}</Field>
        <Button disabled={bad || same} onClick={() => onSave(v.trim() ? n : null)}>Save</Button>
      </form>
    </Section>
  )
}
export function ExceptionForm({ onSend }: { onSend: (why: string) => Promise<void> }) {
  const [open, setOpen] = useState(false), [why, setWhy] = useState('')
  return (
    <Section title="Data held back">
      <p className="text-muted">Need data that a company rule protects? Ask your admin for an exception.</p>
      {open
        ? <div className="grid gap-3"><Field label="Why does it need the data?" hint="Your admin sees this.">{(p) => <Textarea {...p} rows={3} autoFocus value={why} onChange={(e) => setWhy(e.target.value)} />}</Field><div className="flex gap-2"><Button disabled={!why.trim()} onClick={async () => { await onSend(why.trim()); setOpen(false); setWhy('') }}>Send request</Button><Button look="quiet" onClick={() => setOpen(false)}>Cancel</Button></div></div>
        : <div><Button onClick={() => setOpen(true)}>Ask for an exception</Button></div>}
    </Section>
  )
}
