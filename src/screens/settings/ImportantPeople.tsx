import { useQuery } from '@tanstack/react-query'
import { Star } from 'lucide-react'
import { type FormEvent, useState } from 'react'
import type { Schemas } from '../../api/client'
import { Q } from '../../api/queries'
import { type No, isEmail, many } from '../../model/assistant'
import { act } from '../../model/store'
import { ReadyNotice, Refused, useReady } from '../../parts/Ready'
import { Failed, Loading } from '../../shell/Boot'
import { Button, Empty, Field, Input, List, Section } from '../../ui'
import { SettingRow } from './rows'

type P = Schemas['ImportantPerson']
const seen = (p: P) => [p.name ? p.email : '', p.emails ? many(p.emails, 'email') : '', p.meetings ? many(p.meetings, 'meeting') : ''].filter(Boolean).join(', ')
export function ImportantPeople() {
  const q = useQuery(Q.importantPeople), ready = useReady(), [email, setEmail] = useState(''), [name, setName] = useState(''), [err, setErr] = useState(''), [no, setNo] = useState<No | null>(null), [busy, setBusy] = useState(false)
  if (q.isPending) return <Loading />
  if (!q.data) return <Failed error={q.error} retry={() => void q.refetch()} />
  const own = q.data.filter((p) => p.status === 'active'), maybe = q.data.filter((p) => p.status === 'suggested')
  const add = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    if (!isEmail(email.trim())) return setErr('Enter a valid email address.')
    setBusy(true)
    const out = await act.addPerson(email.trim(), name.trim())
    setBusy(false); setErr(out?.fields.email ?? ''); setNo(out?.fields.email ? null : out)
    if (!out) { setEmail(''); setName('') }
  }
  // Suggestions need only the yes to the privacy notice, not a connected account.
  const consent = ready.why === 'agree' || ready.why === 'off'
  return <>
    <div className="grid gap-3">
      {consent && <ReadyNotice why={ready.why} />}
      <Refused no={no} />
      <form noValidate className="flex flex-wrap items-start gap-3" onSubmit={add}>
        <div className="min-w-0 flex-1 basis-56"><Field label="Email address" error={err}>{(p) => <Input {...p} type="email" value={email} onChange={(e) => { setEmail(e.target.value); setErr('') }} />}</Field></div>
        <div className="min-w-0 flex-1 basis-40"><Field label="Name, if you like">{(p) => <Input {...p} maxLength={200} value={name} onChange={(e) => setName(e.target.value)} />}</Field></div>
        <Button type="submit" className="mt-6.5" disabled={busy}>Add</Button>
      </form>
    </div>
    <Section title="Important to you">
      {own.length ? <List>{own.map((p) => <SettingRow key={p.id} title={p.name ?? p.email} hint={seen(p)}><Button size="sm" aria-label={`Remove ${p.name ?? p.email}`} onClick={async () => setNo(await act.removePerson(p.id))}>Remove</Button></SettingRow>)}</List> : <Empty icon={Star} title="Nobody here yet">Add someone above, or say yes to a suggestion.</Empty>}
    </Section>
    <Section title="Suggestions" aside={<Button size="sm" disabled={ready.why === 'off'} onClick={async () => setNo(await act.findPeople())}>Look again</Button>}>
      {maybe.length ? <List>{maybe.map((p) => <SettingRow key={p.id} title={p.name ?? p.email} hint={seen(p)}><div className="flex gap-2"><Button size="sm" aria-label={`Add ${p.name ?? p.email}`} onClick={async () => setNo(await act.answerPerson(p.id, 'active'))}>Add</Button><Button size="sm" look="quiet" aria-label={`Not important: ${p.name ?? p.email}`} onClick={async () => setNo(await act.answerPerson(p.id, 'dismissed'))}>Not important</Button></div></SettingRow>)}</List> : <p className="text-muted">No suggestions. Lumenar looks at who you write to and meet most.</p>}
    </Section>
  </>
}
