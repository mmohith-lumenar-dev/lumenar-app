import { LoaderCircle } from 'lucide-react'
import { useState } from 'react'
import type { Agent } from '../../model/types'
import { Button, Field, Section, Textarea } from '../../ui'

/** Offered after someone edits a few results the same way. Never on by itself. */
export const StyleOffer = ({ state, edits, onLearn, onStop }: { state: Agent['learn']; edits: number; onLearn: () => void; onStop: () => void }) => (
  <Section title="Learn my style">
    {state === 'offer' && <><p>You edited the last {edits || 3} results the same way: shorter, with bullet points. Should it write like that from now on?</p><div className="flex gap-2"><Button onClick={onLearn}>Learn my style</Button><Button look="quiet" onClick={onStop}>Not now</Button></div></>}
    {state === 'learning' && <p role="status" className="flex items-center gap-2 text-muted"><LoaderCircle size={16} className="animate-spin" aria-hidden />Learning from your past results, on your own servers</p>}
    {state === 'on' && <><p role="status">It now writes in your team's tone, learned from 12 past results. Nothing left your servers.</p><div><Button onClick={onStop}>Turn off</Button></div></>}
    {state === 'none' && <p className="text-muted">After you edit a few results the same way, Lumenar offers to learn your style.</p>}
  </Section>
)
export const StopAsking = ({ always, onAskAgain }: { always: Agent['always']; onAskAgain: () => void }) => (
  <Section title="Asking before it sends">
    {always ? <><p>Sends without asking, only to <strong>{always.to}</strong>, until {always.until}. If the steps change, it asks again.</p><div><Button onClick={onAskAgain}>Ask me again now</Button></div></> : <p className="text-muted">It asks before every send, as your company rules require.</p>}
  </Section>
)
export function ExceptionForm({ onSend }: { onSend: (why: string) => void }) {
  const [open, setOpen] = useState(false), [why, setWhy] = useState('')
  return (
    <Section title="Data held back">
      <p className="text-muted">Need data that a company rule protects? Ask your admin for an exception.</p>
      {open
        ? <div className="grid gap-3"><Field label="Why does it need the data?" hint="Your admin sees this.">{(p) => <Textarea {...p} rows={3} autoFocus value={why} onChange={(e) => setWhy(e.target.value)} />}</Field><div className="flex gap-2"><Button disabled={!why.trim()} onClick={() => { onSend(why.trim()); setOpen(false); setWhy('') }}>Send request</Button><Button look="quiet" onClick={() => setOpen(false)}>Cancel</Button></div></div>
        : <div><Button onClick={() => setOpen(true)}>Ask for an exception</Button></div>}
    </Section>
  )
}
