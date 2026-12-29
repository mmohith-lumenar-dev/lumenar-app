import { Check, X } from 'lucide-react'
import { useState } from 'react'
import type { Schemas } from '../../api/client'
import type { Engine } from '../../api/inferstack'
import { ROUTING, VARS, badVars, ifNow, planText, standardInstructions } from '../../model/plan'
import { type Plan, type World, sourceOf } from '../../model/rules'
import { Badge, Button, ChoiceList, Field, IconButton, Input, List, Section, Select, Tabs, Textarea } from '../../ui'
import { ModelCompare } from './ModelCompare'

type P = { w: World; plan: Plan; engines: Engine[]; blocked: string | null; onClose: () => void; onEdit: (p: Schemas['PlanPatch']) => void; onCompare: () => Promise<Schemas['Run'][]> }
function Instructions({ w, plan, onEdit }: P) {
  const standard = standardInstructions(w, plan), [t, setT] = useState(plan.instructions || standard), bad = badVars(t)
  const save = (v: string) => { setT(v); onEdit({ instructions: !v.trim() || v.trim() === standard ? null : v.trim() }) }
  return (
    <div className="grid gap-3">
      <Field label="What the AI is told when it writes" error={bad.length ? `{${bad[0]}} isn't something this agent knows. Use one of the details below.` : undefined} hint="Changes show in the plan as customised by you.">
        {(p) => <Textarea {...p} rows={7} maxLength={8000} value={t} onChange={(e) => setT(e.target.value)} onBlur={() => t.trim() !== (plan.instructions || standard) && save(t)} />}
      </Field>
      <div className="flex flex-wrap items-center gap-2 text-sm text-muted">Add a detail that changes each run:{VARS.map((v) => <Button key={v} size="sm" onClick={() => save(`${t.trimEnd()} {${v}}`)}>{`{${v}}`}</Button>)}</div>
      {plan.instructions && <div><Button size="sm" onClick={() => save(standard)}>Go back to the standard wording</Button></div>}
    </div>
  )
}
function OnlyIfForm({ w, plan, onEdit }: P) {
  const s = sourceOf(w, plan.source_id), o = plan.only_if ?? { field: 'rows' as const, op: 'gt' as const, value: 0 }, now = ifNow(o, s ?? { rows: 0 })
  const put = (x: Partial<typeof o>) => onEdit({ only_if: { ...o, ...x } })
  return (
    <div className="grid gap-3">
      <p className="text-muted">Skip the run unless this is true.</p>
      <div className="flex flex-wrap gap-2">
        <Select label="What to check" value={o.field} onChange={(field) => put({ field })} options={[{ v: 'rows', l: 'Number of rows' }, ...(s?.total ? [{ v: 'total' as const, l: 'Total value' }] : [])]} />
        <Select label="Compare" value={o.op} onChange={(op) => put({ op })} options={[{ v: 'gt', l: 'is more than' }, { v: 'lt', l: 'is less than' }]} />
        <Input key={o.value} type="number" aria-label="Value" className="w-32" defaultValue={o.value} onBlur={(e) => { const value = +e.target.value || 0; if (value !== o.value) put({ value }) }} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
      </div>
      {plan.only_if ? (
        <><p className="flex items-center gap-2"><Badge icon={now.ok ? Check : X}>{now.ok ? 'True right now' : 'Not true right now'}</Badge><span className="text-muted">It is {now.v.toLocaleString('en-GB')}</span></p>
          <div><Button size="sm" onClick={() => onEdit({ only_if: null })}>Remove this condition</Button></div></>
      ) : <div><Button onClick={() => put({})}>Add this condition</Button></div>}
    </div>
  )
}
function Cases({ plan, onEdit }: P) {
  const [n, setN] = useState(''), [e, setE] = useState('')
  return (
    <div className="grid gap-3">
      <p className="text-muted">Tricky situations to try every time this agent is tested.</p>
      <List>
        <li className="px-4 py-3"><p className="font-medium">Nothing to report</p><p className="text-sm text-muted">Always included</p></li>
        {plan.cases.map((c, i) => <li key={i} className="flex items-center gap-3 px-4 py-3"><div className="flex-1"><p className="font-medium">{c.name}</p><p className="text-sm text-muted">Should: {c.expect}</p></div><IconButton label={`Remove ${c.name}`} icon={X} onClick={() => onEdit({ cases: plan.cases.filter((_, k) => k !== i) })} /></li>)}
      </List>
      <form className="grid gap-3" onSubmit={(x) => { x.preventDefault(); if (n.trim() && e.trim()) { onEdit({ cases: [...plan.cases, { name: n.trim(), expect: e.trim() }] }); setN(''); setE('') } }}>
        <Field label="What happens">{(p) => <Input {...p} value={n} onChange={(x) => setN(x.target.value)} placeholder="For example, a refund" />}</Field>
        <Field label="What it should do">{(p) => <Input {...p} value={e} onChange={(x) => setE(x.target.value)} placeholder="Leave it out of the total" />}</Field>
        <div><Button type="submit" disabled={!n.trim() || !e.trim()}>Add test</Button></div>
      </form>
    </div>
  )
}
/** How Inferstack picks a model for each run. A named engine wins over the choice above it. */
function Model({ w, plan, engines, onEdit, onCompare, blocked }: P) {
  const pick = plan.engine ? 'engine:' + plan.engine : plan.routing
  return (
    <div className="grid gap-8">
      <Section title="Which model should write?">
        <ChoiceList label="Which model should write?" value={pick} onChange={(v) => onEdit(v.startsWith('engine:') ? { engine: v.slice(7) } : { engine: null, routing: v as Schemas['RoutingPolicy'] })} options={[...w.workspace.routing.map((r) => ({ v: r as string, l: ROUTING[r].name, d: ROUTING[r].hint })), ...(__LATER__ ? engines : []).map((e) => ({ v: 'engine:' + e.name, l: `Always ${e.model}`, d: `The ${e.tier} engine, even when another would do` }))]} />
      </Section>
      {__LATER__ && <Section title="See the difference"><ModelCompare onStart={onCompare} blocked={blocked} /></Section>}
    </div>
  )
}
function Code({ w, plan }: P) {
  const code = planText(w, plan), [said, setSaid] = useState('')
  return (
    <div className="grid gap-3">
      <pre tabIndex={0} aria-label="This agent as text" className="overflow-x-auto rounded-card border border-line bg-chrome p-4 font-mono text-sm leading-6">{code}</pre>
      <div className="flex flex-wrap items-center gap-3"><Button size="sm" onClick={() => navigator.clipboard?.writeText(code).then(() => setSaid('Copied.'), () => setSaid("Couldn't copy here. Select the text instead."))}>Copy</Button><p role="status" className="text-sm text-muted">{said || 'You can read it here. Change it with the other tabs.'}</p></div>
    </div>
  )
}
/** The same agent with the details open. One level deep, and company safety rules can't be changed here. */
export function AdvancedPanel(p: P) {
  const [t, setT] = useState('instr')
  return (
    <div data-tour="advanced" className="absolute inset-0 z-10 flex flex-col bg-canvas">
      <div className="flex items-start gap-3 px-6 pt-4 pb-2">
        <div className="flex-1"><h2 className="font-semibold">Advanced</h2><p className="text-sm text-muted">Every change needs a new test. Company safety rules can't be changed here.</p></div>
        <IconButton label="Close Advanced" icon={X} onClick={p.onClose} />
      </div>
      <div className="min-h-0 flex-1">
        <Tabs label="Advanced" value={t} onChange={setT} tabs={[
          { v: 'instr', l: 'Instructions', body: <Instructions {...p} /> }, ...(__LATER__ ? [{ v: 'only', l: 'Only if', body: <OnlyIfForm {...p} /> }, { v: 'cases', l: 'Tests', n: p.plan.cases.length, body: <Cases {...p} /> }] : []),
          { v: 'model', l: 'Model', body: <Model {...p} /> }, { v: 'code', l: 'Code', body: <Code {...p} /> },
        ]} />
      </div>
    </div>
  )
}
