import { Ban, Check, CirclePause, EyeOff, Hand, ShieldAlert, X } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { SOURCES } from '../../model/data'
import { type Masked, mask } from '../../model/logic'
import { act, useStore } from '../../model/store'
import type { Policy, State } from '../../model/types'
import { Badge, Button, Empty, Field, IconButton, Input, List, Notice, Section, Segmented, Select, Switch, Textarea } from '../../ui'
import { SettingRow } from './rows'

/** Allow, ask or block, in words as well as icons, with how many agents it touches. */
export const PolicyRow = ({ title, hint, value, onChange }: { title: string; hint: string; value: Policy; onChange: (p: Policy) => void }) => (
  <SettingRow stack title={title} hint={hint}><Segmented label={title} value={value} onChange={onChange} options={[{ v: 'Allow', l: 'Allow', icon: Check }, { v: 'Ask', l: 'Ask first', icon: Hand }, { v: 'Block', l: 'Block', icon: Ban }]} /></SettingRow>
)
/** A limit no approval can get past. */
export const LimitRow = ({ title, hint, children }: { title: string; hint: ReactNode; children: ReactNode }) => <SettingRow title={<span className="flex items-center gap-2"><ShieldAlert size={16} className="text-muted" aria-hidden />{title}</span>} hint={hint}>{children}</SettingRow>

export function Policies() {
  const s = useStore(), P = s.policies, n = s.agents.filter((a) => a.sends).length, out = s.agents.filter((a) => a.sends && (/customer/.test(a.team ?? '') || a.extra.some((x) => x.includes('@')))).length
  const [mail, setMail] = useState(''), [err, setErr] = useState('')
  const set = <K extends keyof State['policies']>(k: K, v: State['policies'][K], what: string) => act.admin(`${what}: ${v}`, (x) => { x.policies[k] = v })
  const affects = (k: number) => (k ? `Affects ${k} agent${k > 1 ? 's' : ''}.` : 'No agent does this yet.')
  return <>
    <Section title="When an agent wants to">
      <List>
        <PolicyRow title="Send something" hint={`Emails, messages and posts. ${affects(n)}`} value={P.send} onChange={(v) => set('send', v, 'Sending')} />
        <PolicyRow title="Share outside the company" hint={`Anyone not on company.com. ${affects(out)}`} value={P.share} onChange={(v) => set('share', v, 'Sharing outside')} />
        <PolicyRow title="Delete something" hint={`Rows, files and records. ${affects(0)}`} value={P.del} onChange={(v) => set('del', v, 'Deleting')} />
        <PolicyRow title="Spend money" hint={`Orders and payments. ${affects(0)}`} value={P.spend} onChange={(v) => set('spend', v, 'Spending')} />
      </List>
    </Section>
    <Section title="Never, even if someone says yes">
      <List>
        <LimitRow title="Too many people at once" hint="Stops one message going to more people than this."><Input type="number" min={1} aria-label="Most people per message" className="w-20!" key={s.limits.people} defaultValue={s.limits.people} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} onBlur={(e) => { const v = Math.max(1, Math.round(+e.target.value) || 1); e.target.value = String(v); if (v !== s.limits.people) act.admin(`Most people per message: ${v}`, (x) => { x.limits.people = v }) }} /></LimitRow>
        <LimitRow title="Outside addresses nobody has added" hint="Only addresses on the list below can be emailed."><Switch label="Block outside addresses nobody has added" on={s.limits.outside} onChange={(on) => act.admin(`${on ? 'Blocked' : 'Allowed'} outside addresses nobody has added`, (x) => { x.limits.outside = on })} /></LimitRow>
        <LimitRow title="Messages with held-back data" hint="Checked again just before sending."><Badge icon={Check}>Always on</Badge></LimitRow>
      </List>
    </Section>
    {s.limits.outside && (
      <Section title="Allowed outside addresses">
        <form noValidate className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); const m = mail.trim().toLowerCase(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m)) return setErr('Enter a full email address.'); if (!s.allowed.includes(m)) act.admin(`Allowed ${m}`, (x) => { x.allowed.push(m) }); setMail('') }}>
          <div className="flex-1"><Field label="Add an address" error={err}>{(p) => <Input {...p} type="email" value={mail} onChange={(e) => { setMail(e.target.value); setErr('') }} />}</Field></div><Button type="submit">Add</Button>
        </form>
        {s.allowed.length ? <List>{s.allowed.map((m) => <li key={m} className="flex items-center justify-between gap-3 py-2 pr-2 pl-4">{m}<IconButton label={`Remove ${m}`} icon={X} onClick={() => act.admin(`Removed ${m} from the allowed list`, (x) => { x.allowed = x.allowed.filter((y) => y !== m) })} /></li>)}</List> : <p className="text-muted">No outside address is allowed yet.</p>}
      </Section>
    )}
    <Section title="When nobody answers">
      <List>
        <SettingRow title="Send a reminder after"><Select label="Remind after" value={P.remind} onChange={(v) => set('remind', v, 'Reminder')} options={['1 hour', '2 hours', '4 hours']} /></SettingRow>
        <SettingRow title="Then ask someone else"><Select label="Backup approver" value={P.backup} onChange={(v) => set('backup', v, 'Backup approver')} options={s.people.map((p) => p.n)} /></SettingRow>
        <SettingRow title="Cancel after" hint="Nothing is ever sent because nobody answered."><Select label="Cancel after" value={P.expire} onChange={(v) => set('expire', v, 'Cancel after')} options={['8 hours', '1 working day', '3 working days']} /></SettingRow>
      </List>
    </Section>
    <Section title="For trusted people">
      <List>
        <SettingRow title="Approvers may stop the questions" hint="For one agent and the same people, for 30 days."><Switch label="Approvers may stop the questions" on={P.always} onChange={(v) => set('always', v, 'Approvers may stop the questions')} /></SettingRow>
        <SettingRow title="Business users can open Advanced" hint="It can never change the rules on this page."><Switch label="Business users can open Advanced" on={P.advanced} onChange={(v) => set('advanced', v, 'Business users can open Advanced')} /></SettingRow>
      </List>
    </Section>
  </>
}

export const RuleRow = ({ r, onChange }: { r: State['rules'][number]; onChange: (on: boolean) => void }) => <SettingRow title={r.n} hint={r.d}><Switch label={`Hold back ${r.n.toLowerCase()}`} on={r.on} onChange={onChange} /></SettingRow>
/** Try the rules on any text and see what the AI would get instead. */
export function RuleTester({ rules }: { rules: State['rules'] }) {
  const [t, setT] = useState(''), [out, setOut] = useState<Masked | null>(null), n = out?.filter((x) => x.rule).length ?? 0
  return (
    <div className="grid gap-3">
      <Field label="Paste some text" hint="It stays on this page and isn't saved.">{(p) => <Textarea {...p} rows={3} value={t} onChange={(e) => { setT(e.target.value); setOut(null) }} placeholder="For example, an order with a name, an email address and a bank account" />}</Field>
      <div><Button disabled={!t.trim()} onClick={() => setOut(mask(t, rules))}>See what the AI gets</Button></div>
      {out && <div role="status" className="grid gap-2 rounded-card border border-line bg-chrome p-4"><p className="text-read whitespace-pre-wrap">{out.map((x, i) => x.rule ? <span key={i} className="mx-0.5 inline-flex items-center gap-1 rounded-[4px] bg-layer2 px-2 text-sm"><EyeOff size={14} aria-hidden />held back: {x.rule.toLowerCase()}</span> : <span key={i}>{x.t}</span>)}</p><p className="text-sm text-muted">{n} item{n === 1 ? '' : 's'} held back.</p></div>}
    </div>
  )
}
export function Rules() {
  const s = useStore(), [c, setC] = useState(''), [src, setSrc] = useState('Any source')
  return <>
    <Section title="Kinds of data"><List>{s.rules.map((r, i) => <RuleRow key={r.n} r={r} onChange={(on) => act.admin(`${on ? 'Held back' : 'Stopped holding back'} ${r.n}`, (x) => { x.rules[i].on = on })} />)}</List></Section>
    <Section title="Protected columns and labels">
      <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); if (!c.trim()) return; act.admin(`Protected "${c.trim()}"`, (x) => { x.custom.push({ c: c.trim(), s: src }) }); setC('') }}>
        <div className="min-w-44 flex-1"><Field label="Column or label">{(p) => <Input {...p} value={c} onChange={(e) => setC(e.target.value)} placeholder="For example, Salary" />}</Field></div>
        <Select label="Where" value={src} onChange={setSrc} options={['Any source', ...SOURCES]} /><Button type="submit" disabled={!c.trim()}>Protect it</Button>
      </form>
      {s.custom.length > 0 && <List>{s.custom.map((r, i) => <li key={i} className="flex items-center justify-between gap-3 py-2 pr-2 pl-4"><span>{r.c} <span className="text-muted">in {r.s === 'Any source' ? 'any source' : r.s}</span></span><IconButton label={`Stop protecting ${r.c}`} icon={X} onClick={() => act.admin(`Removed protection for "${r.c}"`, (x) => { x.custom.splice(i, 1) })} /></li>)}</List>}
    </Section>
    <Section title="Try the rules"><RuleTester rules={s.rules} /></Section>
  </>
}

type Exc = State['exc'][number]
export const RequestCard = ({ x, onDecide }: { x: Exc; onDecide: (v: 'Allowed once' | 'Allowed for this agent' | 'Declined') => void }) => (
  <li className="grid gap-3 rounded-panel border border-line bg-canvas p-4 shadow-raised">
    <div><p className="font-medium">{x.who} <span className="font-normal text-muted">for {x.ag}</span></p><p className="text-sm text-muted">Wants to use: {x.rule}</p></div>
    <p className="text-read">"{x.why}"</p>
    {x.st === 'waiting' ? <div className="flex flex-wrap gap-2"><Button onClick={() => onDecide('Declined')}>Decline</Button><Button onClick={() => onDecide('Allowed for this agent')}>Allow for this agent</Button><Button onClick={() => onDecide('Allowed once')}>Allow once</Button></div> : <div><Badge icon={x.st === 'Declined' ? X : Check}>{x.st}</Badge></div>}
  </li>
)
export function Exceptions() {
  const s = useStore()
  return s.exc.length ? <ul className="grid gap-3">{s.exc.map((x) => <RequestCard key={x.id} x={x} onDecide={(v) => act.exception(x.id, v)} />)}</ul> : <Empty icon={EyeOff} title="No requests">When someone needs data that a rule holds back, they ask here.</Empty>
}

/** For emergencies. Needs a reason, but no extra confirmation, because it is easy to undo. */
export function PauseAll({ paused, onPause, onResume }: { paused: State['pausedAll']; onPause: (why: string) => void; onResume: () => void }) {
  const [why, setWhy] = useState(''), [err, setErr] = useState('')
  if (paused) return <Notice tone="wait" icon={CirclePause} title="All agents are paused" action={<Button look="main" onClick={onResume}>Resume all agents</Button>}>{paused.by}, {paused.at}: "{paused.why}"</Notice>
  return (
    <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); if (why.trim()) onPause(why.trim()); else setErr('Add a reason first. It goes in the audit log.') }}>
      <Field label="Why are you pausing everything?" hint="Your name and the reason go in the audit log." error={err}>{(p) => <Input {...p} value={why} onChange={(e) => { setWhy(e.target.value); setErr('') }} />}</Field>
      <div><Button type="submit" size="lg" icon={CirclePause}>Pause all agents</Button></div>
    </form>
  )
}
export function Pause() {
  const s = useStore()
  return <PauseAll paused={s.pausedAll} onPause={act.pauseAll} onResume={act.resumeAll} />
}
