import { Check, ChevronRight, CircleAlert, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import type { Schemas } from '../../api/client'
import type { No } from '../../model/assistant'
import { act, formedOf, go, isOff, isOperator, useStore, words } from '../../model/store'
import { Badge, Button, Dialog, Field, Input, List, Notice, Section, Select, Switch, Table } from '../../ui'
import { SettingRow } from './rows'

type Step = Schemas['Workspace']['setup'][number]
const STEPS: Record<Step['id'], [name: string, page: string]> = { health: ['Check the engines', 'engines'], people: ['Sign-in and domain', 'people'], connections: ['Connect company sources', 'connections'], rules: ['Data held back', 'rules'], policies: ['What agents may do', 'policies'], models: ['Model choices', 'engines'], invites: ['Invite people', 'people'] }
const SAYS: Record<Step['status'], string> = { done: 'Done', safe_default: 'Safe defaults on', not_started: 'Not started' }
/** Everything already works on safe defaults, so only one step is ever "next". */
export function SetupList({ steps, onOpen, onDone }: { steps: Step[]; onOpen: (go: string) => void; onDone: (id: Step['id']) => unknown }) {
  const next = steps.findIndex((s) => s.status !== 'done')
  return (
    <ol className="rounded-card border border-line bg-canvas">
      {steps.map((s, i) => {
        const ok = s.status === 'done', safe = s.status === 'safe_default', [name, page] = STEPS[s.id]
        return (
          <li key={s.id} className="flex flex-wrap items-center gap-4 border-line px-4 py-4 not-first:border-t">
            <span className={`flex size-6 items-center justify-center rounded-full border text-xs ${ok ? 'border-main bg-main text-onmain' : 'border-line2 text-muted'}`}>{ok ? <Check size={14} strokeWidth={3} aria-hidden /> : i + 1}</span>
            <div className="min-w-0 flex-1 basis-40"><p className="font-medium">{name}</p><p className="flex items-center gap-1 text-sm text-muted">{safe && <ShieldCheck size={14} aria-hidden />}{SAYS[s.status]}</p></div>
            {!ok && <Button look="quiet" size="sm" aria-label={`Mark as done: ${name}`} onClick={() => onDone(s.id)}>Mark as done</Button>}
            <Button size="sm" look={i === next ? 'main' : 'plain'} aria-label={`${ok ? 'Open' : 'Review'} ${name}`} onClick={() => onOpen(page)}>{ok ? 'Open' : 'Review'}<ChevronRight size={14} aria-hidden /></Button>
          </li>
        )
      })}
    </ol>
  )
}
export function Setup() {
  const s = useStore()
  return <><Notice icon={ShieldCheck} title="Everyone can start now">The safety rules are already on. Skipped steps keep their safe defaults.</Notice><SetupList steps={s.workspace.setup.filter((x) => __LATER__ || (x.id !== 'people' && (STEPS[x.id][1] !== 'engines' || isOperator(s)) && !isOff(s, STEPS[x.id][1])))} onOpen={go} onDone={(id) => act.rules({ setup_done: [id] })} /></>
}

type Person = Schemas['Person']
type Role = Schemas['Role']
const ROLES: { v: Role; l: string }[] = [{ v: 'member', l: 'Member' }, { v: 'admin', l: 'Admin' }]
const VIA: Record<Person['joined_through'], string> = { sso: 'Single sign-on', domain: 'Company domain', invite: 'Invite' }
export const PeopleTable = ({ people, me, onRole, onTakeBack, onRemove }: { people: Person[]; me: string; /** Left out where the company's own sign-in decides who is in. */ onRemove?: (p: Person) => void; onRole: (p: Person, r: Role) => void; onTakeBack: (p: Person) => void }) => (
  <Table label="People" head={['Name', 'Role', 'Joined through']}>
    {people.map((p) => <tr key={p.id}><td><span className="block font-medium">{p.name}{p.id === me && <span className="font-normal text-muted"> (you)</span>}</span>{p.name !== p.email && <span className="block text-sm text-muted">{p.email}</span>}</td><td><div className="flex items-center gap-2 max-md:flex-col max-md:items-start"><Select label={`Role for ${p.name}`} value={p.role} onChange={(r) => r !== p.role && onRole(p, r)} options={ROLES} />{onRemove && p.id !== me && p.status === 'active' && <Button size="sm" look="quiet" aria-label={`Remove ${p.name}`} onClick={() => onRemove(p)}>Remove</Button>}</div></td><td className="text-muted">{p.status === 'invited' ? <span className="flex flex-wrap items-center gap-2"><Badge>Invited</Badge><Button size="sm" look="quiet" aria-label={`Take back the invite for ${p.email}`} onClick={() => onTakeBack(p)}>Take back</Button></span> : VIA[p.joined_through]}</td></tr>)}
  </Table>
)
export function InviteBar({ onInvite }: { onInvite: (email: string, role: Role) => Promise<void> }) {
  const [e, setE] = useState(''), [r, setR] = useState<Role>('member'), [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  const send = async () => {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) return setErr('Enter an email address, for example sam@company.com.')
    setBusy(true)
    try { await onInvite(e, r); setE('') } catch (x) { setErr(words(x)) }
    setBusy(false)
  }
  return (
    <form noValidate className="flex flex-wrap items-start gap-2" onSubmit={(x) => { x.preventDefault(); if (!busy) void send() }}>
      <div className="min-w-52 flex-1"><Field label="Invite by email" error={err} hint="Whoever has this address can then sign in, with the role you choose. Invite only people who should see Lumenar.">{(p) => <Input {...p} type="email" value={e} onChange={(x) => { setE(x.target.value); setErr('') }} />}</Field></div>
      <div className="flex gap-2 md:mt-6.5"><Select label="Role" value={r} onChange={setR} options={ROLES} /><Button type="submit" aria-busy={busy || undefined}>Send invite</Button></div>
    </form>
  )
}
const WHY: Record<string, string> = {
  yourself: "You can't remove yourself. You can leave the company under Settings.",
  not_supported: "People can't be removed here. Your company's own sign-in decides who can use Lumenar.",
}
/** Takes someone out of the company. Their work is theirs, so it goes with them, and that is said first. */
export function RemoveDialog({ person, company, onClose, onRemove }: { person: Person | null; company: string; onClose: () => void; onRemove: (p: Person) => Promise<No | null> }) {
  const [no, setNo] = useState<No | null>(null), shut = () => { setNo(null); onClose() }
  return (
    <Dialog open={!!person} onClose={shut} title={person ? `Remove ${person.name} from ${company}?` : ''} hint={person?.email} foot={<><Button size="lg" look="quiet" onClick={shut}>Cancel</Button><Button size="lg" look="main" onClick={async () => { const x = await onRemove(person!); if (x) setNo(x); else shut() }}>Remove</Button></>}>
      <div className="grid gap-4">
        <List>
          <li className="px-4 py-3">They go on in a workspace of their own, with their account and everything they made, and the accounts they connected.</li>
          <li className="px-4 py-3">The rules of {company} stop applying to them.</li>
          <li className="px-4 py-3 font-medium">They need a new invite to come back, and it only works if they have made nothing in Lumenar and haven't agreed to the privacy notice.</li>
        </List>
        {no && <div role="alert"><Notice tone="stop" icon={CircleAlert} title="Nobody was removed">{WHY[no.code] ?? no.text}</Notice></div>}
      </div>
    </Dialog>
  )
}
export function People() {
  const s = useStore(), company = formedOf(s.me), [out, setOut] = useState<Person | null>(null), [ask, setAsk] = useState<{ p: Person; r: Role } | null>(null), join = `Anyone with a ${s.me.company.domain} account can join`
  const effects = ask?.r === 'admin' ? ['Can change every company rule, and pause everything', __LATER__ ? 'Can connect and disconnect company sources' : 'Can invite people and change their role', 'Can make API keys and read the audit log'] : ['Loses the company rules, the audit log and the platform pages', 'Keeps their own agents and approvals']
  return <>
    <Section title="People"><InviteBar onInvite={act.invite} /><PeopleTable people={s.people} me={s.me.id} onRole={(p, r) => setAsk({ p, r })} onTakeBack={(p) => void act.removeInvite(p.id, p.email)} onRemove={company ? setOut : undefined} /></Section>
    {__LATER__ && !isOff(s, 'policies') && <Section title="Joining"><List><SettingRow title={join} hint="They start as a Member."><Switch label={join} on={s.workspace.join_by_domain} onChange={(on) => void act.rules({ join_by_domain: on })} /></SettingRow></List></Section>}
    {company && <RemoveDialog person={out} company={company} onClose={() => setOut(null)} onRemove={(p) => act.removeMember(p.id, p.name)} />}
    <Dialog open={!!ask} onClose={() => setAsk(null)} title={ask ? `Make ${ask.p.name} ${ask.r === 'admin' ? 'an admin' : 'a member'}?` : ''} foot={<><Button size="lg" look="quiet" onClick={() => setAsk(null)}>Cancel</Button><Button size="lg" look="main" onClick={async () => { await act.setRole(ask!.p.id, ask!.r); setAsk(null) }}>{ask?.r === 'admin' ? 'Make admin' : 'Make member'}</Button></>}>
      <List>{effects.map((e) => <li key={e} className="px-4 py-3">{e}</li>)}</List>
    </Dialog>
  </>
}
