import { Check, ChevronRight, Cpu, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { act, go, useStore } from '../../model/store'
import type { State } from '../../model/types'
import { Badge, Button, Dialog, Field, Input, List, Notice, Section, Select, Switch, Table } from '../../ui'
import { SettingRow } from './rows'

/** Everything already works on safe defaults, so only one step is ever "next". */
export function SetupList({ steps, onOpen, onDone }: { steps: State['setup']; onOpen: (go: string) => void; onDone: (i: number) => void }) {
  const next = steps.findIndex((s) => s.st !== 'Done')
  return (
    <ol className="rounded-card border border-line bg-canvas">
      {steps.map((s, i) => {
        const ok = s.st === 'Done', safe = /Safe/.test(s.st)
        return (
          <li key={s.n} className="flex flex-wrap items-center gap-4 border-line px-4 py-4 not-first:border-t">
            <span className={`flex size-6 items-center justify-center rounded-full border text-xs ${ok ? 'border-main bg-main text-onmain' : 'border-line2 text-muted'}`}>{ok ? <Check size={14} strokeWidth={3} aria-hidden /> : i + 1}</span>
            <div className="min-w-0 flex-1 basis-40"><p className="font-medium">{s.n}</p><p className="flex items-center gap-1 text-sm text-muted">{safe && <ShieldCheck size={14} aria-hidden />}{s.st}</p></div>
            {!ok && <Button look="quiet" size="sm" aria-label={`Mark as done: ${s.n}`} onClick={() => onDone(i)}>Mark as done</Button>}
            <Button size="sm" look={i === next ? 'main' : 'plain'} aria-label={`${ok ? 'Open' : 'Review'} ${s.n}`} onClick={() => onOpen(s.go)}>{ok ? 'Open' : 'Review'}<ChevronRight size={14} aria-hidden /></Button>
          </li>
        )
      })}
    </ol>
  )
}
export function Setup() {
  const s = useStore()
  return <><Notice icon={ShieldCheck} title="Everyone can start now">The safety rules are already on. Skipped steps keep their safe defaults.</Notice><SetupList steps={s.setup} onOpen={go} onDone={(i) => act.admin(`Marked setup step done: ${s.setup[i].n}`, (x) => { x.setup[i].st = 'Done' })} /></>
}

export const HardwareLine = ({ hw }: { hw: string }) => <Notice icon={Cpu} title={hw}>Found on your servers. Only models this hardware can run are listed.</Notice>
export const ModelRow = ({ m, onChange }: { m: State['models'][number]; onChange: (on: boolean) => void }) => <SettingRow title={m.n} hint={m.d}><Badge icon={Check}>Fits your hardware</Badge><Switch label={`Allow ${m.n}`} on={m.on} onChange={onChange} /></SettingRow>
export function Models() {
  const s = useStore(), on = s.models.filter((m) => m.on).length
  return <><HardwareLine hw={s.hw} /><Section title="Allowed models"><List>{s.models.map((m, i) => <ModelRow key={m.n} m={m} onChange={(v) => (!v && on === 1 ? act.say('At least one model has to stay on.') : act.admin(`${v ? 'Allowed' : 'Stopped'} the ${m.n} model`, (x) => { x.models[i].on = v }))} />)}</List><p className="text-muted">Agents use Automatic: the smallest allowed model that does the job well.</p></Section></>
}

type Person = State['people'][number]
export const PeopleTable = ({ people, me, onRole }: { people: Person[]; me: string; onRole: (p: Person, r: string) => void }) => (
  <Table label="People" head={['Name', 'Role', 'Joined through']}>
    {people.map((p) => <tr key={p.n}><td className="font-medium">{p.n}{p.n === me && <span className="font-normal text-muted"> (you)</span>}</td><td><Select label={`Role for ${p.n}`} value={p.r} onChange={(r) => r !== p.r && onRole(p, r)} options={['Admin', 'Member']} /></td><td className="text-muted">{p.via}</td></tr>)}
  </Table>
)
export function InviteBar({ onInvite }: { onInvite: (email: string, role: string) => void }) {
  const [e, setE] = useState(''), [r, setR] = useState('Member'), [err, setErr] = useState('')
  return (
    <form noValidate className="flex flex-wrap items-end gap-2" onSubmit={(x) => { x.preventDefault(); if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) { onInvite(e, r); setE('') } else setErr('Enter an email address, for example sam@company.com.') }}>
      <div className="min-w-52 flex-1"><Field label="Invite by email" error={err}>{(p) => <Input {...p} type="email" value={e} onChange={(x) => { setE(x.target.value); setErr('') }} />}</Field></div>
      <Select label="Role" value={r} onChange={setR} options={['Member', 'Admin']} /><Button type="submit">Send invite</Button>
    </form>
  )
}
export function People() {
  const s = useStore(), [ask, setAsk] = useState<{ p: Person; r: string } | null>(null)
  const effects = ask?.r === 'Admin' ? ['Can change every safety rule', 'Can connect and disconnect company sources', 'Can read the full audit log'] : ['Loses access to Setup, Safety and Activity', 'Keeps their own agents and approvals']
  const role = (p: Person, r: string) => (r === 'Member' && s.people.filter((x) => x.r === 'Admin').length === 1 ? act.say('Someone has to stay an admin. Make another person an admin first.') : setAsk({ p, r }))
  return <>
    <Section title="People"><InviteBar onInvite={(n, r) => { act.admin(`Invited ${n} as ${r}`, (x) => { x.people.push({ n, r, via: 'Invite sent' }) }); act.say(`Invite sent to ${n}.`) }} /><PeopleTable people={s.people} me={s.me} onRole={role} /></Section>
    <Section title="Joining"><List><SettingRow title="Anyone with a company.com account can join" hint="They start as a Member."><Switch label="Anyone with a company.com account can join" on={s.autojoin} onChange={(on) => act.admin(`${on ? 'Allowed' : 'Stopped'} joining by company domain`, (x) => { x.autojoin = on })} /></SettingRow></List></Section>
    <Dialog open={!!ask} onClose={() => setAsk(null)} title={ask ? `Make ${ask.p.n} ${ask.r === 'Admin' ? 'an admin' : 'a member'}?` : ''} foot={<><Button size="lg" look="quiet" onClick={() => setAsk(null)}>Cancel</Button><Button size="lg" look="main" onClick={() => { const { p, r } = ask!; act.admin(`${p.n} is now ${r}`, (x) => { x.people.find((y) => y.n === p.n)!.r = r }); setAsk(null) }}>{ask?.r === 'Admin' ? 'Make admin' : 'Make member'}</Button></>}>
      <List>{effects.map((e) => <li key={e} className="px-4 py-3">{e}</li>)}</List>
    </Dialog>
  </>
}
