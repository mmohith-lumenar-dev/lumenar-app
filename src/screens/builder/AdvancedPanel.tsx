import { Check, X } from 'lucide-react'
import { useState } from 'react'
import { VARS, badVars, defInstr, ifNow, src, toCode } from '../../model/logic'
import type { Case, Core, Draft, OnlyIf, State } from '../../model/types'
import { Badge, Button, ChoiceList, Field, IconButton, Input, List, Select, Tabs, Textarea } from '../../ui'

type P = {
  d: Draft; models: State['models']; send: string; onClose: () => void; onAddCase: (c: Case) => void; onDropCase: (i: number) => void
  onSet: (key: 'instr' | 'onlyIf' | 'model', v: Core['instr'] | Core['onlyIf']) => void
}
function Instructions({ d, onSet }: P) {
  const standard = defInstr(d), [t, setT] = useState(d.instr || standard), bad = badVars({ ...d, instr: t })
  const save = (v: string) => { setT(v); onSet('instr', !v.trim() || v.trim() === standard ? '' : v.trim()) }
  return (
    <div className="grid gap-3">
      <Field label="What the AI is told when it writes" error={bad.length ? `{${bad[0]}} isn't something this agent knows. Use one of the details below.` : undefined} hint="Changes show in the plan as customised by you.">
        {(p) => <Textarea {...p} rows={7} value={t} onChange={(e) => setT(e.target.value)} onBlur={() => t.trim() !== (d.instr || standard) && save(t)} />}
      </Field>
      <div className="flex flex-wrap items-center gap-2 text-sm text-muted">Add a detail that changes each run:{VARS.map((v) => <Button key={v} size="sm" onClick={() => save(`${t.trimEnd()} {${v}}`)}>{`{${v}}`}</Button>)}</div>
      {d.instr && <div><Button size="sm" onClick={() => save(standard)}>Go back to the standard wording</Button></div>}
    </div>
  )
}
function OnlyIfForm({ d, onSet }: P) {
  const s = src(d.source), o: OnlyIf = d.onlyIf ?? { f: 'rows', op: 'more than', v: 0 }, now = ifNow(o, s)
  const put = (x: Partial<OnlyIf>) => onSet('onlyIf', { ...o, ...x })
  return (
    <div className="grid gap-3">
      <p className="text-muted">Skip the run unless this is true.</p>
      <div className="flex flex-wrap gap-2">
        <Select label="What to check" value={o.f} onChange={(f) => put({ f })} options={[{ v: 'rows', l: 'Number of rows' }, ...(s.total ? [{ v: 'total' as const, l: 'Total value' }] : [])]} />
        <Select label="Compare" value={o.op} onChange={(op) => put({ op })} options={[{ v: 'more than', l: 'is more than' }, { v: 'less than', l: 'is less than' }]} />
        <Input type="number" aria-label="Value" className="w-32" value={o.v} onChange={(e) => put({ v: +e.target.value || 0 })} />
      </div>
      {d.onlyIf ? (
        <><p className="flex items-center gap-2"><Badge icon={now.ok ? Check : X}>{now.ok ? 'True right now' : 'Not true right now'}</Badge><span className="text-muted">It is {now.v.toLocaleString('en-GB')}</span></p>
          <div><Button size="sm" onClick={() => onSet('onlyIf', null)}>Remove this condition</Button></div></>
      ) : <div><Button onClick={() => put({})}>Add this condition</Button></div>}
    </div>
  )
}
function Cases({ d, onAddCase, onDropCase }: P) {
  const [n, setN] = useState(''), [e, setE] = useState('')
  return (
    <div className="grid gap-3">
      <p className="text-muted">Tricky situations to try every time this agent is tested.</p>
      <List>
        <li className="px-4 py-3"><p className="font-medium">{src(d.source).odd.n}</p><p className="text-sm text-muted">Always included</p></li>
        {d.cases?.map((c, i) => <li key={i} className="flex items-center gap-3 px-4 py-3"><div className="flex-1"><p className="font-medium">{c.n}</p><p className="text-sm text-muted">Should: {c.e}</p></div><IconButton label={`Remove ${c.n}`} icon={X} onClick={() => onDropCase(i)} /></li>)}
      </List>
      <form className="grid gap-3" onSubmit={(x) => { x.preventDefault(); if (n.trim() && e.trim()) { onAddCase({ n: n.trim(), e: e.trim() }); setN(''); setE('') } }}>
        <Field label="What happens">{(p) => <Input {...p} value={n} onChange={(x) => setN(x.target.value)} placeholder="For example, a refund" />}</Field>
        <Field label="What it should do">{(p) => <Input {...p} value={e} onChange={(x) => setE(x.target.value)} placeholder="Leave it out of the total" />}</Field>
        <div><Button type="submit" disabled={!n.trim() || !e.trim()}>Add test</Button></div>
      </form>
    </div>
  )
}
function Code({ d, send }: P) {
  const code = toCode(d, send), [said, setSaid] = useState('')
  return (
    <div className="grid gap-3">
      <pre tabIndex={0} aria-label="This agent as text" className="overflow-x-auto rounded-card border border-line bg-chrome p-4 font-mono text-sm leading-6">{code}</pre>
      <div className="flex flex-wrap items-center gap-3"><Button size="sm" onClick={() => navigator.clipboard?.writeText(code).then(() => setSaid('Copied.'), () => setSaid("Couldn't copy here. Select the text instead."))}>Copy</Button><p role="status" className="text-sm text-muted">{said || 'You can read it here. Editing comes after the pilot.'}</p></div>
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
          { v: 'instr', l: 'Instructions', body: <Instructions {...p} /> },
          { v: 'only', l: 'Only if', body: <OnlyIfForm {...p} /> },
          { v: 'cases', l: 'Tests', n: p.d.cases?.length, body: <Cases {...p} /> },
          { v: 'model', l: 'Model', body: <ChoiceList label="Which model should write?" value={p.d.model} onChange={(v) => p.onSet('model', v)} options={[{ v: 'Automatic', l: 'Automatic', d: 'The smallest allowed model that does the job well' }, ...p.models.filter((m) => m.on).map((m) => ({ v: m.n, l: m.n, d: m.d }))]} /> },
          { v: 'code', l: 'Code', body: <Code {...p} /> },
        ]} />
      </div>
    </div>
  )
}
