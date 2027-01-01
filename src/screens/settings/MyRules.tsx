import { useQuery } from '@tanstack/react-query'
import { Ban, Check, Hand, Sparkles } from 'lucide-react'
import { type FormEvent, useState } from 'react'
import type { Schemas } from '../../api/client'
import { Q } from '../../api/queries'
import { DAYS, EFFECT, type No, choicesFrom, fromBox, limitWords, toBox, zoneWords } from '../../model/assistant'
import { ZONE } from '../../model/schedule'
import { act, useStore } from '../../model/store'
import { ReadyNotice, Refused, useReady } from '../../parts/Ready'
import { Failed, Loading } from '../../shell/Boot'
import { Badge, Button, Checkbox, Field, Fold, Input, List, Notice, Section, Segmented, Textarea } from '../../ui'
import { SettingRow } from './rows'

type Rule = Schemas['MyRule']
type Limits = Schemas['Limits']
const ICONS = { allow: Check, ask: Hand, block: Ban }, NONE: Limits = { max_meeting_minutes: null, working_hours_only: false, only_own_domains: false }
/** Limits only mean something for what goes to other people. */
const LIMITED = ['mail.send', 'calendar.accept', 'calendar.decline', 'calendar.propose'], TIMED = ['calendar.accept', 'calendar.decline']

function LimitsOf({ r, onSet }: { r: Rule; onSet: (l: Limits) => void }) {
  const l = r.limits, box = (label: string, key: 'working_hours_only' | 'only_own_domains') => <label className="flex min-h-7 items-center gap-3"><Checkbox label={`${r.name}: ${label.toLowerCase()}`} on={l[key]} onChange={(on) => onSet({ ...l, [key]: on })} />{label}</label>
  return (
    <Fold title="Limits" open={!!limitWords(l)}>
      <div className="grid gap-2">
        <p className="text-sm text-muted">Outside these, Lumenar asks you first.</p>
        {box('Only in your working hours', 'working_hours_only')}
        {box('Only when everyone is from your company', 'only_own_domains')}
        {TIMED.includes(r.action) && <label className="flex flex-wrap items-center gap-3">Longest meeting, in minutes<Input type="number" min={5} max={600} aria-label={`${r.name}: longest meeting, in minutes`} placeholder="Any" className="w-24!" key={l.max_meeting_minutes} defaultValue={l.max_meeting_minutes ?? ''} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} onBlur={(e) => { const v = e.target.value === '' ? null : Math.min(600, Math.max(5, Math.round(+e.target.value) || 5)); e.target.value = String(v ?? ''); if (v !== l.max_meeting_minutes) onSet({ ...l, max_meeting_minutes: v }) }} /></label>}
      </div>
    </Fold>
  )
}
export function RuleItem({ r, onSet, onReset }: { r: Rule; onSet: (e: Rule['effect'], l: Limits) => void; onReset: () => Promise<unknown> }) {
  const limits = limitWords(r.limits), from = r.source === 'prompt' ? 'From your own words.' : r.source === 'you' ? 'Your choice.' : null
  return (
    <SettingRow stack={r.can_change} title={r.name} hint={<>
      {r.company_stop && <span className="block text-stop">{r.company_stop} Your choice here doesn't change that.</span>}
      {r.note && <span className="block">{r.note}</span>}
      {r.can_change && !r.note && <span className="block">{[r.lowest_effect !== 'allow' ? 'This can never happen without asking you.' : '', from, limits].filter(Boolean).join(' ') || 'The usual setting.'}</span>}
      {r.can_change && r.effect === 'allow' && LIMITED.includes(r.action) && <div className="mt-2 text-ink"><LimitsOf r={r} onSet={(l) => onSet('allow', l)} /></div>}
    </>}>
      {r.can_change ? <div className="grid justify-items-end gap-2 max-md:justify-items-stretch">
        <Segmented label={r.name} value={r.effect} onChange={(e) => onSet(e, e === 'allow' ? r.limits : NONE)} options={choicesFrom(r.lowest_effect).map((v) => ({ v, l: EFFECT[v], icon: ICONS[v] }))} />
        {r.source !== 'default' && <Button size="sm" look="quiet" aria-label={`Back to the usual setting: ${r.name}`} onClick={onReset}>Back to the usual</Button>}
      </div> : <Badge>Can't be changed</Badge>}
    </SettingRow>
  )
}
function Hours({ h }: { h: Schemas['MyRules']['working_hours'] }) {
  const [start, setStart] = useState(h.start), [end, setEnd] = useState(toBox(h.end)), [days, setDays] = useState(h.days), [no, setNo] = useState<No | null>(null), [busy, setBusy] = useState(false)
  const moves = h.timezone !== ZONE, same = !moves && start === h.start && fromBox(end) === h.end && days.join() === h.days.join(), said = no && Object.values(no.fields)[0]
  const local = (text: string, field: string) => setNo({ text, code: 'invalid', status: 422, fields: { [field]: text } })
  const save = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    if (!start || !end) return local('Fill in both times.', start ? 'end' : 'start')
    if (fromBox(end) <= start) return local('Working hours must end after they start.', 'end')
    if (!days.length) return local('Choose at least one day.', 'days')
    setBusy(true); setNo(await act.setHours({ start, end: fromBox(end), days })); setBusy(false)
  }
  return (
    <form noValidate className="grid gap-4 rounded-card border border-line bg-canvas p-4" onSubmit={save}>
      <div className="flex flex-wrap items-start gap-4">
        <Field label="From" error={no?.fields.start}>{(p) => <Input {...p} type="time" className="w-32!" value={start} onChange={(e) => { setStart(e.target.value); setNo(null) }} />}</Field>
        <Field label="To" hint="00:00 is the end of the day." error={no?.fields.end}>{(p) => <Input {...p} type="time" className="w-32!" value={end} onChange={(e) => { setEnd(e.target.value); setNo(null) }} />}</Field>
      </div>
      <fieldset><legend className="mb-1.5 text-sm font-medium">Days</legend><div className="flex flex-wrap gap-x-5 gap-y-2">{DAYS.map((d, i) => <label key={d} className="flex min-h-7 items-center gap-2"><Checkbox label={d} on={days.includes(i + 1)} onChange={(on) => { setDays(on ? [...days, i + 1].sort() : days.filter((x) => x !== i + 1)); setNo(null) }} />{d}</label>)}</div></fieldset>
      {no?.fields.days && <p role="alert" className="text-sm text-stop">{no.fields.days}</p>}
      <p className="text-sm text-muted">{moves ? `These hours are in ${zoneWords(h.timezone)} time now. Saving changes that to ${zoneWords(ZONE)}, and the morning brief moves with it.` : `In ${zoneWords(h.timezone)} time.`}</p>
      {no && !(said && (no.fields.start || no.fields.end || no.fields.days)) && <Refused no={no} />}
      <Button type="submit" className="justify-self-start" disabled={busy || same}>Save hours</Button>
    </form>
  )
}
function InYourWords({ zone, stuck }: { zone: string; stuck: boolean }) {
  const { say } = useStore(), f = say.found
  return (
    <Section title="Say it in your own words">
      <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); void act.readRules() }}>
        <Field label="Your rules" hint="Lumenar first shows what it understood. Nothing changes until you say yes.">{(p) => <Textarea {...p} rows={2} maxLength={2000} disabled={say.busy} placeholder="Accept meetings under 30 minutes. Always ask me before sending email." value={say.text} onChange={(e) => act.typeRules(e.target.value)} />}</Field>
        <Button type="submit" className="justify-self-start" icon={Sparkles} disabled={say.busy || stuck || !say.text.trim()}>{say.busy ? 'Reading' : 'Read my rules'}</Button>
        {say.busy && <p role="status" className="text-sm text-muted">This can take up to 3 minutes. You can leave this page.</p>}
      </form>
      <Refused no={say.no} account={false} />
      {f && <div role="status"><Notice tone="wait" icon={Hand} title="Is this right?">
        <ul className="mt-2 grid list-disc gap-1 pl-5">{f.rules.map((r) => <li key={r.action + r.text}>{r.text}</li>)}{f.working_hours && <li>{f.working_hours.text} In {zoneWords(zone)} time.</li>}</ul>
        {f.notes.length > 0 && <><p className="mt-3 font-medium">Good to know</p><ul className="grid list-disc gap-1 pl-5">{f.notes.map((n) => <li key={n}>{n}</li>)}</ul></>}
        <div className="mt-4 flex flex-wrap gap-2"><Button size="sm" look="main" onClick={() => act.decideRules('confirm')}>Use these rules</Button><Button size="sm" onClick={() => act.decideRules('discard')}>Don't use them</Button></div>
      </Notice></div>}
    </Section>
  )
}
export function MyRules() {
  const q = useQuery(Q.myRules), ready = useReady(), [no, setNo] = useState<No | null>(null)
  if (q.isPending) return <Loading />
  if (!q.data) return <Failed error={q.error} retry={() => void q.refetch()} />
  const { rules, working_hours: h, fixed } = q.data, groups = [...new Set(rules.map((r) => r.group))], consent = ready.why === 'agree' || ready.why === 'off'
  return <>
    {consent && <ReadyNotice why={ready.why} />}
    <InYourWords zone={h.timezone} stuck={ready.why === 'off'} />
    <Refused no={no} />
    {groups.map((g) => <Section key={g} title={g}><List>{rules.filter((r) => r.group === g).map((r) => <RuleItem key={r.action} r={r} onSet={async (e, l) => setNo(await act.setMyRule(r.action, e, l))} onReset={async () => setNo(await act.resetMyRule(r.action))} />)}</List></Section>)}
    <Section title="Working hours"><Hours key={JSON.stringify(h)} h={h} /></Section>
    <Section title="Always true, whatever you choose"><List>{fixed.map((x) => <li key={x} className="px-4 py-3">{x}</li>)}</List></Section>
  </>
}
