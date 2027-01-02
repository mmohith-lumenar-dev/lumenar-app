import { useQuery } from '@tanstack/react-query'
import { CircleAlert, FileQuestion, FlaskConical, MoreHorizontal, Plug, ShieldAlert, SlidersHorizontal, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { Schemas } from '../../api/client'
import { Q } from '../../api/queries'
import { count } from '../../model/format'
import { heldText, outcomeLine } from '../../model/plan'
import { type Need, appOf, connOf, isAdmin, missing, needs, sourceOf, teamOf } from '../../model/rules'
import { ZONE, runDates } from '../../model/schedule'
import { type Question, type State, act, agentOf, benchOf, canAdvance, draftOf, go, noAdmin, useWorld } from '../../model/store'
import { cardFor, useConnector } from '../../parts/Connector'
import { DataSeen } from '../../parts/DataSeen'
import { DecisionBar } from '../../parts/Decide'
import { MessagePreview } from '../../parts/Message'
import { Page } from '../../parts/Page'
import { PlanList } from '../../parts/PlanList'
import { TEST_GATE, gateOfPlan } from '../../parts/status'
import { Badge, Button, type Choice, Dialog, Empty, IconButton, Menu, MenuItem, Notice, SplitPane, Tabs } from '../../ui'
import { attemptsWords } from '../agent/Runs'
import { AdvancedPanel } from './AdvancedPanel'
import { ChangeBox } from './ChangeBox'
import { ConnectStep } from './ConnectStep'
import { FixCard } from './FixCard'
import { QuestionDock, SchedulePicker } from './QuestionDock'
import { StageBar } from './StageBar'
import { TestIntro, TestTimeline } from './TestTimeline'

type Draft = Schemas['Draft']
const QUESTION: Record<Question, string> = { schedule: 'When should it run?', source_id: 'Which data should it read?', recipients: 'Who should get it?', write: 'What should it write?' }
const isOpen = (s: State, app: string) => s.connections.some((c) => c.app_id === app && c.status === 'on')
/** Only the data in the app chosen on the Connect step, when one was chosen there. */
const sourceOptions = (s: State, app?: string): (Choice & { d: string; open: boolean })[] =>
  s.sources.filter((x) => !app || x.app_id === app).map((x) => { const open = isOpen(s, x.app_id); return { v: x.id, l: x.name, open, d: open ? [`${count(x.rows)} rows`, x.columns.filter((c) => !c.held).map((c) => c.name).join(', '), heldText(x)].filter(Boolean).join(' · ') : 'Not connected yet. You can still choose it.' } })

function Dock({ s, d, k, app, asked }: { s: State; d: Draft; k: Question; app?: string; asked: Question[] }) {
  const p = d.plan, at = asked.indexOf(k), prev = at > 0 ? asked[at - 1] : null, me = s.teams.find((t) => t.kind === 'me')
  const base = { title: QUESTION[k], left: d.questions.length, more: d.questions.some((x) => x !== k), onBack: prev ? () => act.ask(d.id, prev) : undefined, onSkip: () => act.ask(d.id, null) }
  if (k === 'schedule') return <SchedulePicker key="when" {...base} value={p.schedule} onAnswer={(schedule) => act.answer(d.id, { schedule })} onUnsure={p.schedule.days.length ? undefined : { label: "I'm not sure, use Monday", run: () => act.answer(d.id, { schedule: { ...p.schedule, days: ['mon'] } }, 'schedule') }} />
  if (k === 'source_id') return <QuestionDock key={k} {...base} options={sourceOptions(s, p.source_id ? undefined : app)} value={p.source_id} onAnswer={(source_id) => act.answer(d.id, { source_id })} />
  if (k === 'recipients') return (
    <QuestionDock key={k} {...base} value={p.recipients.team_id} onAnswer={(team_id) => act.answer(d.id, { recipients: { ...p.recipients, team_id } })}
      options={s.teams.filter((t) => __LATER__ || t.kind !== 'customers').map((t) => ({ v: t.id, l: t.kind === 'me' ? 'Just me, for now' : t.name, d: t.kind === 'customers' ? 'People outside your company' : t.kind === 'team' ? `${t.members.length} people` : undefined }))}
      onUnsure={me && !p.recipients.team_id ? { label: "I'm not sure, just me for now", run: () => act.answer(d.id, { recipients: { ...p.recipients, team_id: me.id } }, 'recipients') } : undefined} />
  )
  const ways = [...new Set([p.write, ...(/remind/i.test(p.write) ? ['Write a polite reminder for each', 'Write a short, direct reminder for each'] : ['Write a short summary', 'Write bullet points', 'Write one line'])])]
  return <QuestionDock key={k} {...base} options={ways.map((v) => ({ v, l: v }))} value={p.write} onAnswer={(write) => act.answer(d.id, { write })} />
}

export function Builder({ id }: { id: string }) {
  const s = useWorld(id), d = draftOf(s, id), b = d && benchOf(s, d), testing = !!d?.test && b?.stage === 'test', stage = testing ? 'test' : b?.stage === 'connect' ? 'connect' : 'plan'
  const [pane, setPane] = useState('message'), [show, setShow] = useState<'left' | 'right'>('left'), [asked] = useState<Question[]>(d?.questions ?? []), [drop, setDrop] = useState(false), [oddAsked, setOddAsked] = useState(false)
  const link = useConnector(s, { draft: id, uses: d?.plan.uses, why: `"${d?.plan.name}"` }), old = useQuery({ ...Q.versions(d?.agent_id ?? ''), enabled: d?.reason === 'change' })
  const isDone = testing && d.test!.status === 'passed', needsOdd = isDone && !d.plan.empty_case, practice = id === 'practice'
  useEffect(() => {
    if (stage === 'plan') setPane((p) => (p === 'tests' ? 'message' : p))
    if (stage === 'test') { setPane('tests'); setShow('right') }
    if (practice && b?.advanced) setShow('right')
  }, [stage])
  useEffect(() => { if (needsOdd) setOddAsked(true) }, [needsOdd])
  if (!d || !b) return <Page><Empty icon={FileQuestion} title="This draft is gone" action={<Button look="main" onClick={act.newAgent}>Start a new one</Button>}>If you turned it on, you'll find it under Agents.</Empty></Page>

  const p = d.plan, live = d.agent_id ? agentOf(s, d.agent_id) : undefined, fixing = d.reason === 'fix', source = sourceOf(s, p.source_id), why = d.blockers[0] ?? null, left = d.questions.length, ready = isDone && !needsOdd
  const lost = missing(s, p).map((x) => appOf(s, x)?.name ?? x), blocked = !left && p.sends && !lost.length && d.check.result === 'block' ? d.check.reason : null, connecting = stage === 'connect'
  const test = async () => { if (b.advanced) act.advanced(id, false); await act.test(id) }
  const fixPick = fixing && !testing, isNot = lost.length > 1 ? "aren't" : "isn't"
  const mayAdvance = canAdvance(s) && !fixing && !connecting, toggleAdvanced = () => { act.advanced(id, !b.advanced); setShow('right') }, discard = () => (practice ? act.leave('draft-' + id) : setDrop(true))
  // The question dock has its own Next. On a phone the bar under it would leave the plan no room.
  const docked = !connecting && !fixPick && !!b.open && show === 'left'

  const forWhat = `"${p.name}"`, first = !source && b.app ? s.sources.find((x) => x.app_id === b.app) : undefined
  const want: Need[] = [...(first ? [{ app: first.app_id, tools: [first.read_tool], why: 'To read your data' }] : []), ...needs(s, p)], extras = p.uses.filter((u) => u.extra && !want.some((n) => n.app === u.app_id))
  const card = (app: string, need?: Need) => { const x = appOf(s, app); return x ? [cardFor(s, x, p.uses.find((u) => u.app_id === app), need, link.connect, forWhat, id)] : [] }
  const connect = (
    <div role="region" aria-label="Connect" tabIndex={0} className="min-h-0 flex-1 overflow-y-auto px-4 py-8 -outline-offset-2 md:px-8">
      <ConnectStep
        request={d.request ?? ''} onAdd={__LATER__ ? () => link.add() : undefined} admin={isAdmin(s)} none={noAdmin(s)} said={s.connected} needs={want.flatMap((n) => card(n.app, n))} extras={extras.flatMap((u) => card(u.app_id))}
        where={source ? undefined : { value: b.app ?? null, options: s.apps.filter((a) => s.sources.some((x) => x.app_id === a.id)), onPick: (a) => void act.pickApp(id, a) }}
      />
    </div>
  )
  const plan = (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="fades min-h-24 flex-1 overflow-y-auto px-4 py-8 md:px-8">
        <div className="grid max-w-xl gap-8">
          {fixPick && live?.stopped
            ? <FixCard msg={live.stopped.message} tries={attemptsWords(live.stopped.attempts)} tech={live.stopped.detail} suggested={live.stopped.suggested_source_id} sources={sourceOptions(s).filter((x) => x.open)} value={p.source_id} onChoose={(source_id) => act.answer(id, { source_id })} />
            : <>
              <div className="grid gap-2">
                <h2 className="text-title">{outcomeLine(s, p, d.check.result === 'ask') || "Here's what I understood"}</h2>
                {d.request && <p className="text-muted">You asked: "{d.request}"</p>}
                {d.guessed.includes('name') && <p className="text-muted">We named it "{p.name}". You can change that at the top.</p>}
                {live && !fixing && <p className="text-muted">Version {live.version} keeps running until you switch over.{d.changes && d.changes.length > 0 && <> So far: {d.changes.join('. ')}.</>}</p>}
              </div>
              <PlanList
                w={s} plan={p} guessed={d.guessed} open={b.open} gate={testing ? TEST_GATE : gateOfPlan(p, d.check)} onOpen={(k) => act.ask(id, b.open === k ? null : k)} onDrop={(x) => void act.dropExtra(id, x)}
                sourceNote={lost.length > 0 && <Notice tone="wait" icon={Plug} title={`${lost.join(' and ')} ${isNot} connected yet`} action={<Button size="sm" onClick={() => act.stage(id, 'connect')}>Go to Connect</Button>}>You can keep building. The test waits for it.</Notice>}
              />
              {p.schedule.days.length > 0 && <p className="text-muted">Next runs: {runDates(p.schedule, 3, 1).join(', ')}, at {p.schedule.time}{p.schedule.timezone !== ZONE && ` in ${p.schedule.timezone.replaceAll('_', ' ')}`}.</p>}
              {blocked && <Notice tone="stop" icon={ShieldAlert} title="This can't be sent" action={isAdmin(s) && <Button size="sm" onClick={() => go('policies')}>See the rule</Button>}>{blocked} {!isAdmin(s) && (noAdmin(s) ?? 'Your admin can change the rule.')}</Notice>}
            </>}
        </div>
      </div>
      {!fixPick && b.open && <Dock s={s} d={d} k={b.open} app={b.app} asked={asked} />}
      {!fixPick && !b.open && !testing && <div className="shrink-0 px-4 pb-1 md:px-8"><div className="max-w-xl"><ChangeBox onSay={(t) => act.sayChange(id, t)} hint='Or say it: "make it Tuesdays and add ana@company.com"' /></div></div>}
    </div>
  )
  const uses = p.uses.filter((u) => u.extra && connOf(s, u.connection_id)).map((u) => ({ n: appOf(s, u.app_id)?.name ?? u.app_id, tools: u.tools }))
  const preview = (
    <div className="relative min-h-0 flex-1 bg-chrome">
      <Tabs label="Preview" value={pane} onChange={setPane} tabs={[
        { v: 'message', l: 'Message', body: <div className="mx-auto max-w-xl"><MessagePreview w={s} to={p.recipients} subject={p.name} sends={p.sends} body={d.preview} note={!source ? 'Choose which data to read, and a real example appears here.' : teamOf(s, p.recipients.team_id)?.kind === 'customers' ? "An example from last week's data. Each customer gets their own name and amount." : "An example from last week's data. Nothing has been sent."} /></div> },
        { v: 'data', l: 'Data the AI sees', body: source ? <DataSeen source={source} /> : <Empty icon={FileQuestion} title="No data chosen yet">You'll see the exact rows here, and what is held back.</Empty> },
        {
          v: 'tests', l: 'Tests', body: testing && source
            ? <div className="mx-auto max-w-xl"><TestTimeline source={source} test={d.test!} cases={p.cases} fixing={fixing} odd={p.empty_case ?? null} onOdd={(empty_case) => void act.edit(id, { empty_case })} askOdd={d.reason === 'new' || oddAsked} opened={uses} compare={live && !fixing && old.data ? { changes: d.changes ?? [], before: old.data[0].sample ?? '', after: d.preview ?? '' } : undefined} /></div>
            : <TestIntro why={why} action={<Button icon={FlaskConical} disabled={!!why} onClick={test}>Test it safely</Button>} />,
        },
      ]} />
      {b.advanced && canAdvance(s) && !fixing && <AdvancedPanel key={d.id} w={s} plan={p} engines={s.engines.data} blocked={practice ? 'Not in practice' : why} onClose={() => act.advanced(id, false)} onEdit={(x) => void act.edit(id, x)} onCompare={() => act.compare(id)} />}
    </div>
  )
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* On a phone this is one row: the name, the step, and one menu for the rest. */}
      <header className="flex min-h-14 shrink-0 flex-wrap items-center gap-x-2 gap-y-2 border-b border-line px-4 py-2 md:gap-x-4 md:px-8">
        <h1 className="sr-only">{fixing ? `Fix ${p.name}` : p.name}</h1>
        <input key={p.name} aria-label="Agent name" maxLength={120} defaultValue={p.name} onBlur={(e) => void act.rename(id, e.target.value)} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} className="-ml-2 h-9 min-w-0 flex-1 basis-24 truncate md:basis-40 rounded-ctl border border-transparent bg-transparent px-2 text-read font-semibold tracking-[-0.012em] transition-colors duration-120 hover:border-line2 focus:border-control" />
        {!fixing && <StageBar at={connecting ? 'connect' : !testing ? 'answer' : ready ? 'on' : 'test'} onGo={(x) => act.stage(id, x === 'connect' ? 'connect' : 'plan')} />}
        {practice && <span className="max-md:hidden"><Badge>Practice</Badge></span>}
        {mayAdvance && <Button size="sm" look="quiet" icon={SlidersHorizontal} aria-pressed={b.advanced} onClick={toggleAdvanced} className="aria-pressed:bg-layer aria-pressed:text-ink max-md:hidden">Advanced</Button>}
        <Button size="sm" look="quiet" className="-mr-3 max-md:hidden" onClick={discard}>Discard</Button>
        <Menu trigger={<IconButton label="More" icon={MoreHorizontal} className="-mr-2 md:hidden" />}>
          {mayAdvance && <MenuItem icon={SlidersHorizontal} onClick={toggleAdvanced}>{b.advanced ? 'Close Advanced' : 'Advanced'}</MenuItem>}
          <MenuItem icon={Trash2} onClick={discard}>Discard</MenuItem>
        </Menu>
      </header>
      {connecting ? connect : <SplitPane labels={['Plan', 'Preview']} left={plan} right={preview} show={show} onShow={setShow} />}
      {b.problem && <div role="alert" className="shrink-0 border-t border-line px-4 py-3 md:px-8"><Notice tone="stop" icon={CircleAlert} title={b.problem}>Nothing was sent, and your draft is saved.</Notice></div>}
      <DecisionBar className={docked ? 'max-md:hidden' : undefined}
        status={connecting ? (lost.length ? `${lost.join(' and ')} ${isNot} connected yet. You can carry on and do it later.` : 'You can change this at any time.') : ready ? 'Tested. Nothing was sent.' : isDone ? 'Answer the odd case to turn it on' : testing ? (d.test!.status === 'failed' ? "The test didn't finish. Nothing was sent." : `Testing ${Math.min(d.test!.runs.length, d.test!.runs.filter((r) => r.status === 'done').length + 1)} of ${d.test!.runs.length}`) : blocked ? 'Blocked by a company rule' : (why ?? 'Uses real data. Sends nothing.')}
      >
        {testing && <Button size="lg" onClick={() => act.stage(id, 'plan')}>{isDone ? "Something's wrong" : d.test!.status === 'failed' ? 'Back to the plan' : 'Stop watching'}</Button>}
        {connecting ? <Button size="lg" look="main" onClick={() => act.stage(id, 'plan')}>Continue</Button> : !testing || d.test!.status === 'failed' ? <Button size="lg" look="main" disabled={!!why} onClick={test}>{fixing || testing ? 'Test it again' : 'Test it safely'}</Button>
          : needsOdd && show === 'left' ? <Button size="lg" look="main" onClick={() => { setPane('tests'); setShow('right') }} className="md:hidden">See the question</Button> : null}
        {testing && d.test!.status !== 'failed' && <Button size="lg" look="main" disabled={!ready} onClick={() => act.turnOn(id)} className={needsOdd && show === 'left' ? 'max-md:hidden' : ''}>{fixing ? 'Turn it back on' : live ? 'Switch to the new version' : 'Turn it on'}</Button>}
      </DecisionBar>
      {link.ui}
      <Dialog open={drop} onClose={() => setDrop(false)} title="Discard this draft?" hint={live ? `${live.plan.name} keeps running as it is.` : "Its steps and test results go with it. This can't be undone."} foot={<><Button size="lg" look="quiet" onClick={() => setDrop(false)}>Keep it</Button><Button size="lg" onClick={() => act.discard(id)}>Discard</Button></>}><p className="text-muted">To come back later, just close its tab. Drafts are saved.</p></Dialog>
    </div>
  )
}
