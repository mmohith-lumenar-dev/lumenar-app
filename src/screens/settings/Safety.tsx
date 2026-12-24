import { Ban, Check, CirclePause, EyeOff, Hand, ShieldAlert, X } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { type Schemas, api, ok } from '../../api/client'
import { moment } from '../../model/format'
import { teamOf } from '../../model/rules'
import { act, useStore, words } from '../../model/store'
import { Badge, Button, Empty, Field, IconButton, Input, List, Notice, Section, Segmented, Select, Switch, Textarea } from '../../ui'
import { SettingRow } from './rows'

type Policy = Schemas['PolicyChoice']
type Policies = Schemas['Policies']
/** Allow, ask or block, in words as well as icons, with how many agents it touches. */
export const PolicyRow = ({ title, hint, value, onChange }: { title: string; hint: string; value: Policy; onChange: (p: Policy) => void }) => (
  <SettingRow stack title={title} hint={hint}><Segmented label={title} value={value} onChange={onChange} options={[{ v: 'allow', l: 'Allow', icon: Check }, { v: 'ask', l: 'Ask first', icon: Hand }, { v: 'block', l: 'Block', icon: Ban }]} /></SettingRow>
)
/** A limit no approval can get past. */
export const LimitRow = ({ title, hint, children }: { title: string; hint: ReactNode; children: ReactNode }) => <SettingRow title={<span className="flex items-center gap-2"><ShieldAlert size={16} className="text-muted" aria-hidden />{title}</span>} hint={hint}>{children}</SettingRow>

export function Policies() {
  const s = useStore(), W = s.workspace, P = W.policies, sends = s.agents.filter((a) => a.plan.sends), domain = s.me.company.domain
  const out = sends.filter(({ plan: p }) => teamOf(s, p.recipients.team_id)?.kind === 'customers' || p.recipients.extra.some((x) => !x.toLowerCase().endsWith('@' + domain))).length
  const [mail, setMail] = useState(''), [err, setErr] = useState('')
  const set = (policies: Partial<Policies>) => void act.rules({ policies }), hours = (list: number[], now: number) => [...new Set([...list, now])].sort((a, b) => a - b).map((n) => ({ v: String(n), l: `${n} hour${n === 1 ? '' : 's'}` }))
  const affects = (k: number) => (k ? `Affects ${k} agent${k > 1 ? 's' : ''}.` : 'No agent does this yet.')
  return <>
    <Section title="When an agent wants to">
      <List>
        <PolicyRow title="Send something" hint={`Emails, messages and posts. ${affects(sends.length)}`} value={P.send} onChange={(send) => set({ send })} />
        <PolicyRow title="Share outside the company" hint={`Anyone not on ${domain}. ${affects(out)}`} value={P.share_outside} onChange={(share_outside) => set({ share_outside })} />
        <PolicyRow title="Delete something" hint="Rows, files and records." value={P.delete} onChange={(v) => set({ delete: v })} />
        <PolicyRow title="Spend money" hint="Orders and payments." value={P.spend} onChange={(spend) => set({ spend })} />
      </List>
    </Section>
    <Section title="Never, even if someone says yes">
      <List>
        <LimitRow title="Too many people at once" hint="Stops one message going to more people than this."><Input type="number" min={1} aria-label="Most people per message" className="w-20!" key={W.max_people_per_message} defaultValue={W.max_people_per_message} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} onBlur={(e) => { const v = Math.max(1, Math.round(+e.target.value) || 1); e.target.value = String(v); if (v !== W.max_people_per_message) void act.rules({ max_people_per_message: v }) }} /></LimitRow>
        <LimitRow title="Outside addresses nobody has added" hint="People typed in by hand. Customers come from your own records."><Switch label="Block outside addresses nobody has added" on={W.block_unknown_addresses} onChange={(on) => void act.rules({ block_unknown_addresses: on })} /></LimitRow>
        <LimitRow title="Messages with held-back data" hint="Checked again just before sending."><Badge icon={Check}>Always on</Badge></LimitRow>
      </List>
    </Section>
    {W.block_unknown_addresses && (
      <Section title="Allowed outside addresses">
        <form noValidate className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); const m = mail.trim().toLowerCase(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m)) return setErr('Enter a full email address.'); if (!W.allowed_addresses.includes(m)) void act.rules({ allowed_addresses: [...W.allowed_addresses, m] }); setMail('') }}>
          <div className="flex-1"><Field label="Add an address" error={err}>{(p) => <Input {...p} type="email" value={mail} onChange={(e) => { setMail(e.target.value); setErr('') }} />}</Field></div><Button type="submit">Add</Button>
        </form>
        {W.allowed_addresses.length ? <List>{W.allowed_addresses.map((m) => <li key={m} className="flex items-center justify-between gap-3 py-2 pr-2 pl-4">{m}<IconButton label={`Remove ${m}`} icon={X} onClick={() => act.rules({ allowed_addresses: W.allowed_addresses.filter((y) => y !== m) })} /></li>)}</List> : <p className="text-muted">No outside address is allowed yet.</p>}
      </Section>
    )}
    <Section title="When nobody answers">
      <List>
        <SettingRow title="Send a reminder after"><Select label="Remind after" value={String(P.remind_after_hours)} onChange={(v) => set({ remind_after_hours: +v })} options={hours([1, 2, 4], P.remind_after_hours)} /></SettingRow>
        <SettingRow title="Then ask someone else"><Select label="Backup approver" value={P.backup_approver_id ?? ''} onChange={(v) => set({ backup_approver_id: v || null })} options={[{ v: '', l: 'Nobody' }, ...s.people.filter((p) => p.status === 'active').map((p) => ({ v: p.id, l: p.name }))]} /></SettingRow>
        <SettingRow title="Cancel after" hint="In working hours. Nothing is ever sent because nobody answered."><Select label="Cancel after" value={String(P.cancel_after_hours)} onChange={(v) => set({ cancel_after_hours: +v })} options={hours([4, 8, 24], P.cancel_after_hours)} /></SettingRow>
      </List>
    </Section>
    <Section title="For trusted people">
      <List>
        <SettingRow title="Approvers may stop the questions" hint="For one agent and the same people, for 30 days."><Switch label="Approvers may stop the questions" on={P.standing_yes} onChange={(standing_yes) => set({ standing_yes })} /></SettingRow>
        <SettingRow title="Business users can open Advanced" hint="It can never change the rules on this page."><Switch label="Business users can open Advanced" on={P.members_advanced} onChange={(members_advanced) => set({ members_advanced })} /></SettingRow>
      </List>
    </Section>
  </>
}

type Rule = Schemas['HoldRule']
/** Says where the rule really looks, so nobody trusts it to find something in a sentence when it only knows columns. */
export const RuleRow = ({ r, onChange }: { r: Rule; onChange: (on: boolean) => void }) => <SettingRow title={r.name} hint={`${r.description}. ${r.covers === 'columns' ? 'Only in protected columns, not inside text.' : 'In protected columns and inside text.'}`}><Switch label={`Hold back ${r.name.toLowerCase()}`} on={r.on} onChange={onChange} /></SettingRow>
type Part = Schemas['MaskedPart']
/** Try the rules on any text and see what the AI would get instead. */
export function RuleTester({ onTry }: { onTry: (text: string) => Promise<Part[]> }) {
  const [t, setT] = useState(''), [out, setOut] = useState<Part[] | null>(null), [err, setErr] = useState(''), n = out?.filter((x) => x.rule).length ?? 0
  return (
    <div className="grid gap-3">
      <Field label="Paste some text" hint="Your server checks it and doesn't keep it." error={err}>{(p) => <Textarea {...p} rows={3} value={t} onChange={(e) => { setT(e.target.value); setOut(null); setErr('') }} placeholder="For example, an order with a name, an email address and a bank account" />}</Field>
      <div><Button disabled={!t.trim()} onClick={() => onTry(t).then(setOut, (e) => setErr(words(e)))}>See what the AI gets</Button></div>
      {out && <div role="status" className="grid gap-2 rounded-card border border-line bg-chrome p-4"><p className="text-read whitespace-pre-wrap">{out.map((x, i) => x.rule ? <span key={i} className="mx-0.5 inline-flex items-center gap-1 rounded-[4px] bg-layer2 px-2 text-sm"><EyeOff size={14} aria-hidden />held back: {x.rule.toLowerCase()}</span> : <span key={i}>{x.text}</span>)}</p><p className="text-sm text-muted">{n} item{n === 1 ? '' : 's'} held back.</p></div>}
    </div>
  )
}
export function Rules() {
  const s = useStore(), W = s.workspace, [c, setC] = useState(''), [src, setSrc] = useState('any'), where = (id: string | null) => (id ? (s.sources.find((x) => x.id === id)?.name ?? 'a source that is gone') : 'any source')
  return <>
    <Section title="Kinds of data"><List>{W.rules.map((r) => <RuleRow key={r.id} r={r} onChange={(on) => void act.rules({ rules: W.rules.map((x) => (x.id === r.id ? { ...x, on } : x)) }, 'sources')} />)}</List></Section>
    <Section title="Protected columns and labels">
      <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); if (!c.trim()) return; void act.rules({ protected_columns: [...W.protected_columns, { column: c.trim(), source_id: src === 'any' ? null : src }] }, 'sources'); setC('') }}>
        <div className="min-w-44 flex-1"><Field label="Column or label">{(p) => <Input {...p} value={c} onChange={(e) => setC(e.target.value)} placeholder="For example, Salary" />}</Field></div>
        <Select label="Where" value={src} onChange={setSrc} options={[{ v: 'any', l: 'Any source' }, ...s.sources.map((x) => ({ v: x.id, l: x.name }))]} /><Button type="submit" disabled={!c.trim()}>Protect it</Button>
      </form>
      {W.protected_columns.length > 0 && <List>{W.protected_columns.map((r, i) => <li key={i} className="flex items-center justify-between gap-3 py-2 pr-2 pl-4"><span>{r.column} <span className="text-muted">in {where(r.source_id)}</span></span><IconButton label={`Stop protecting ${r.column}`} icon={X} onClick={() => act.rules({ protected_columns: W.protected_columns.filter((_, k) => k !== i) }, 'sources')} /></li>)}</List>}
    </Section>
    <Section title="Try the rules"><RuleTester onTry={(text) => ok(api.POST('/rules/preview', { body: { text } })).then((r) => r.parts)} /></Section>
  </>
}

type Ask = Schemas['AdminRequest']
type Verdict = 'allowed_once' | 'allowed' | 'declined'
const SAID: Record<Verdict, string> = { allowed_once: 'Allowed once', allowed: 'Allowed for this agent', declined: 'Declined' }
export const RequestCard = ({ x, agent, onDecide }: { x: Ask; agent?: string; onDecide: (v: Verdict) => unknown }) => (
  <li className="grid gap-3 rounded-panel border border-line bg-canvas p-4 shadow-raised">
    <div><p className="font-medium">{x.by.name} {agent && <span className="font-normal text-muted">for {agent}</span>}</p><p className="text-sm text-muted">Wants to use: {x.title}. {moment(x.asked_at)}</p></div>
    <p className="text-read">"{x.reason}"</p>
    {x.status === 'waiting' ? <div className="flex flex-wrap gap-2">{(['declined', 'allowed', 'allowed_once'] as const).map((v) => <Button key={v} onClick={() => onDecide(v)}>{{ declined: 'Decline', allowed: 'Allow for this agent', allowed_once: 'Allow once' }[v]}</Button>)}</div> : <div><Badge icon={x.status === 'declined' ? X : Check}>{SAID[x.status]}</Badge></div>}
  </li>
)
export function Exceptions() {
  const s = useStore(), all = s.requests.filter((x) => x.kind === 'held_data')
  return all.length ? <ul className="grid gap-3">{all.map((x) => <RequestCard key={x.id} x={x} agent={s.agents.find((a) => a.id === x.agent_id)?.plan.name} onDecide={(v) => act.answerRequest(x.id, v)} />)}</ul> : <Empty icon={EyeOff} title="No requests">When someone needs data that a rule holds back, they ask here.</Empty>
}

/** For emergencies. Needs a reason, but no extra confirmation, because it is easy to undo. */
export function PauseAll({ paused, onPause, onResume }: { paused: Schemas['Workspace']['paused']; onPause: (why: string) => unknown; onResume: () => unknown }) {
  const [why, setWhy] = useState(''), [err, setErr] = useState('')
  if (paused) return <Notice tone="wait" icon={CirclePause} title="All agents are paused" action={<Button look="main" onClick={onResume}>Resume all agents</Button>}>{paused.by.name}, {moment(paused.at)}: "{paused.reason}"</Notice>
  return (
    <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); if (why.trim()) onPause(why.trim()); else setErr('Add a reason first. It goes in the audit log.') }}>
      <Field label="Why are you pausing everything?" hint="Your name and the reason go in the audit log." error={err}>{(p) => <Input {...p} maxLength={500} value={why} onChange={(e) => { setWhy(e.target.value); setErr('') }} />}</Field>
      <div><Button type="submit" size="lg" icon={CirclePause}>Pause all agents</Button></div>
    </form>
  )
}
export function Pause() {
  const s = useStore()
  return <PauseAll paused={s.workspace.paused} onPause={act.pauseAll} onResume={act.resumeAll} />
}
