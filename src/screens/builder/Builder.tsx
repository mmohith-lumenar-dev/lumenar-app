import { FileQuestion, FlaskConical, Plug, ShieldAlert, SlidersHorizontal } from 'lucide-react'
import { useEffect, useState } from 'react'
import { APPS, READS, SOURCES, TEAMS } from '../../model/data'
import { appOf, missing, needs, sourceApp } from '../../model/access'
import { changesIn, heldText, needsOdd, outcomeLine, runDates, similarSource, src, tested, triesFor, unanswered, writeOut, ZONE } from '../../model/logic'
import { act, agentOf, canAdvance, draftOf, gate, go, isAdmin, notReady, useStore } from '../../model/store'
import type { Draft, Key, State } from '../../model/types'
import { DataSeen } from '../../parts/DataSeen'
import { DecisionBar } from '../../parts/Decide'
import { cardFor, useConnector } from '../../parts/Connector'
import { MessagePreview } from '../../parts/Message'
import { Page } from '../../parts/Page'
import { PlanList } from '../../parts/PlanList'
import { gateOf, sendRule, TEST_GATE } from '../../parts/status'
import { Badge, Button, type Choice, Empty, Notice, SplitPane, Tabs } from '../../ui'
import { AdvancedPanel } from './AdvancedPanel'
import { ChangeBox } from './ChangeBox'
import { ConnectStep } from './ConnectStep'
import { FixCard } from './FixCard'
import { QuestionDock, SchedulePicker } from './QuestionDock'
import { StageBar } from './StageBar'
import { TestIntro, TestTimeline } from './TestTimeline'

const QUESTION: Record<Key, string> = { day: 'When should it run?', time: 'When should it run?', source: 'Which data should it read?', team: 'Who should get it?', write: 'What should it write?' }
const open = (s: State, source: string) => s.conns.some((c) => c.app === sourceApp(source) && c.st === 'on')
/** Only the data in the app chosen on the Connect step, when one was chosen there. */
const sourceOptions = (s: State, app?: string): Choice[] =>
  SOURCES.filter((v) => !app || sourceApp(v) === app).map((v) => { const x = src(v); return { v, l: v, d: open(s, v) ? [`${x.rows} rows`, x.cols.filter((c) => !x.held.includes(c)).join(', '), heldText(x)].filter(Boolean).join(' · ') : 'Not connected yet. You can still choose it.' } })
function optionsFor(s: State, d: Draft, k: Key): Choice[] {
  if (k === 'source') return sourceOptions(s, d.source ? undefined : d.app)
  if (k === 'team') return [...new Set([d.team, ...TEAMS].filter((x): x is string => !!x))].map((v) => ({ v, l: v === 'Just me' ? 'Just me, for now' : v[0].toUpperCase() + v.slice(1), d: v === 'each customer' ? 'People outside your company' : undefined }))
  return [...new Set([d.write, ...(/remind/i.test(d.write) ? ['Write a polite reminder for each', 'Write a short, direct reminder for each'] : ['Write a short summary', 'Write bullet points', 'Write one line'])])].map((v) => ({ v, l: v }))
}

function Dock({ s, d, k }: { s: State; d: Draft; k: Key }) {
  const at = d.asks.indexOf(k), prev = at > 0 ? d.asks[at - 1] : null
  const base = { title: QUESTION[k], left: unanswered(d).length, more: unanswered(d).some((x) => x !== k), onBack: prev ? () => act.ask(d.id, prev) : undefined, onSkip: () => act.ask(d.id, null) }
  if (k === 'day' || k === 'time')
    return <SchedulePicker key="when" {...base} day={d.day} time={d.time} onAnswer={(day, time) => act.answer(d.id, { day, time })} onUnsure={d.day ? undefined : { label: "I'm not sure, use Monday", run: () => act.answer(d.id, { day: 'Monday' }, 'guess') }} />
  return <QuestionDock key={k} {...base} options={optionsFor(s, d, k)} value={d[k]} onAnswer={(v) => act.answer(d.id, { [k]: v })} onUnsure={k === 'team' && !d.team ? { label: "I'm not sure, just me for now", run: () => act.answer(d.id, { team: 'Just me' }, 'guess') } : undefined} />
}

export function Builder({ id }: { id: string }) {
  const s = useStore(), d = draftOf(s, id)
  const [pane, setPane] = useState('message'), [show, setShow] = useState<'left' | 'right'>('left')
  const isDone = !!d && tested(d), link = useConnector(s, { draft: id, uses: d?.uses, why: `"${d?.name}"` })
  useEffect(() => {
    if (d?.stage === 'plan') setPane((p) => (p === 'tests' ? 'message' : p))
    if (d?.stage === 'test') { setPane('tests'); setShow('right') }
    if (d?.practice && d.advanced) setShow('right')
  }, [d?.stage])
  if (!d) return <Page><Empty icon={FileQuestion} title="This draft was closed" action={<Button look="main" onClick={act.newAgent}>Start a new one</Button>}>If you turned it on, you'll find it under Agents.</Empty></Page>

  const live = d.editing ? agentOf(s, d.editing) : undefined, c = src(d.source), tries = triesFor(d)
  const why = notReady(s, d), left = unanswered(d).length, testing = d.stage === 'test', ready = isDone && !needsOdd(d)
  const changes = live && !d.fixing ? changesIn(live, d) : []
  const lost = missing(s, d).map((x) => appOf(s, x)?.n ?? x), blocked = !left && d.sends && !lost.length && !s.pausedAll ? gate(s, d) : null, connecting = d.stage === 'connect'
  const test = () => { act.test(id); if (d.advanced) act.advanced(id, false) }
  const fixPick = d.fixing && !testing

  const sourceNote = lost.length > 0 && (
    <Notice tone="wait" icon={Plug} title={`${lost.join(' and ')} ${lost.length > 1 ? "aren't" : "isn't"} connected yet`} action={<Button size="sm" onClick={() => act.stage(id, 'connect')}>Go to Connect</Button>}>You can keep building. The test waits for it.</Notice>
  )
  const forWhat = `"${d.name}"`, want = needs(d), extras = (d.uses ?? []).filter((u) => u.extra)
  const connect = (
    <div role="region" aria-label="Connect" tabIndex={0} className="min-h-0 flex-1 overflow-y-auto px-4 py-8 -outline-offset-2 md:px-8">
      <ConnectStep
        request={d.request} onAdd={() => link.add()} said={s.authSaid && { app: appOf(s, s.authSaid.app)?.n ?? '', how: s.authSaid.how }}
        needs={want.map((n) => cardFor(s, appOf(s, n.app)!, d.uses?.find((u) => u.app === n.app), n, link.connect, forWhat, id))}
        extras={extras.filter((u) => !want.some((n) => n.app === u.app)).map((u) => cardFor(s, appOf(s, u.app)!, u, undefined, link.connect, forWhat, id))}
        where={d.source ? undefined : { value: d.app ?? null, options: APPS.filter((a) => a.id in READS), onPick: (a) => act.pickApp(id, a) }}
      />
    </div>
  )
  const plan = (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="fades min-h-0 flex-1 overflow-y-auto px-4 py-8 md:px-8">
        <div className="grid max-w-xl gap-8">
          {fixPick && live?.fail
            ? <FixCard {...live.fail} suggested={similarSource(live.source, SOURCES.filter((x) => open(s, x)))} sources={sourceOptions(s).filter((x) => open(s, x.v)) as { v: string; l: string; d: string }[]} value={d.source} onChoose={(v) => act.answer(id, { source: v })} />
            : <>
              <div className="grid gap-2">
                <h2 className="text-title">{outcomeLine(d, sendRule(s) === 'Asks first') || "Here's what I understood"}</h2>
                {d.request && <p className="text-muted">You asked: "{d.request}"</p>}
                {live && !d.fixing && <p className="text-muted">Version {live.v} keeps running until you switch over.{changes.length > 0 && <> So far: {changes.join('. ')}.</>}</p>}
              </div>
              <PlanList d={d} gate={testing ? TEST_GATE : gateOf(s, d)} onOpen={(k) => act.ask(id, d.open === k ? null : k)} onDrop={(x) => act.dropExtra(id, x)} sourceNote={sourceNote} />
              {d.day && <p className="text-muted">Next runs: {runDates(d, 3, 1).join(', ')}, at {d.time}{ZONE && ` ${ZONE}`}.</p>}
              {blocked && <Notice tone="stop" icon={ShieldAlert} title="This can't be sent" action={isAdmin(s) && <Button size="sm" onClick={() => go('policies')}>See the rule</Button>}>{blocked} {!isAdmin(s) && 'Your admin can change the rule.'}</Notice>}
            </>}
        </div>
      </div>
      {!fixPick && d.open && <Dock s={s} d={d} k={d.open} />}
      {!fixPick && !d.open && !testing && <div className="shrink-0 px-4 pb-1 md:px-8"><div className="max-w-xl"><ChangeBox onSay={(t) => act.sayChange(id, t)} hint='Or say it: "make it Tuesdays and add Priya"' /></div></div>}
    </div>
  )
  const preview = (
    <div className="relative min-h-0 flex-1 bg-chrome">
      <Tabs label="Preview" value={pane} onChange={setPane} tabs={[
        { v: 'message', l: 'Message', body: <div className="mx-auto max-w-xl"><MessagePreview to={d} subject={d.name} sends={d.sends} body={d.source ? writeOut(c.past[0], d) : null} note={!d.source ? 'Choose which data to read, and a real example appears here.' : d.team === 'each customer' ? "An example from last week's data. Each customer gets their own name and amount." : "An example from last week's data. Nothing has been sent."} /></div> },
        { v: 'data', l: 'Data the AI sees', body: d.source ? <DataSeen source={d.source} /> : <Empty icon={FileQuestion} title="No data chosen yet">You'll see the exact rows here, and what is held back.</Empty> },
        {
          v: 'tests', l: 'Tests', body: testing
            ? <div className="mx-auto max-w-xl"><TestTimeline source={c} sourceName={d.source!} tries={tries.map((t) => ({ n: t.n, text: writeOut(t.t, d) }))} done={d.prog} cases={d.cases ?? []} fixing={d.fixing} odd={d.odd || null} onOdd={(v) => act.oddAnswer(id, v)} askOdd={!d.fixing && !d.oddKnown} opened={extras.map((u) => ({ n: u.n, tools: u.tools }))} compare={live && !d.fixing ? { changes, before: writeOut(src(live.source).past[0], live), after: writeOut(c.past[0], d) } : undefined} /></div>
            : <TestIntro why={why} action={<Button icon={FlaskConical} disabled={!!why} onClick={test}>Test it safely</Button>} />,
        },
      ]} />
      {d.advanced && canAdvance(s) && !d.fixing && <AdvancedPanel key={d.id} d={d} models={s.models} send={s.policies.send} onClose={() => act.advanced(id, false)} onSet={(k, v) => act.customise(id, k, v)} onAddCase={(x) => act.addCase(id, x)} onDropCase={(i) => act.dropCase(id, i)} />}
    </div>
  )
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex min-h-14 shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b border-line px-4 py-2 md:px-8">
        <h1 className="sr-only">{d.fixing ? `Fix ${d.name}` : d.name}</h1>
        <input key={d.name} aria-label="Agent name" defaultValue={d.name} onBlur={(e) => act.rename(id, e.target.value)} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} className="-ml-2 h-9 min-w-0 flex-1 basis-40 truncate rounded-ctl border border-transparent bg-transparent px-2 text-read font-semibold tracking-[-0.012em] transition-colors duration-120 hover:border-line2 focus:border-control" />
        {!d.fixing && <StageBar at={connecting ? 'connect' : !testing ? 'answer' : ready ? 'on' : 'test'} onGo={(x) => act.stage(id, x === 'connect' ? 'connect' : 'plan')} />}
        {d.practice && <Badge>Practice</Badge>}
        {canAdvance(s) && !d.fixing && !connecting && <Button size="sm" look="quiet" icon={SlidersHorizontal} aria-pressed={!!d.advanced} onClick={() => { act.advanced(id, !d.advanced); setShow('right') }} className="aria-pressed:bg-layer aria-pressed:text-ink">Advanced</Button>}
        <Button size="sm" look="quiet" className="-mr-3" onClick={() => act.closeTab('draft-' + id)}>Discard</Button>
      </header>
      {connecting ? connect : <SplitPane labels={['Plan', 'Preview']} left={plan} right={preview} show={show} onShow={setShow} />}
      <DecisionBar
        status={connecting ? (lost.length ? `${lost.join(' and ')} ${lost.length > 1 ? "aren't" : "isn't"} connected yet. You can carry on and do it later.` : 'You can change this at any time.') : ready ? 'Tested. Nothing was sent.' : isDone ? 'Answer the odd case to turn it on' : testing ? `Testing ${d.prog + 1} of ${tries.length}` : why && !blocked ? why : blocked ? 'Blocked by a company rule' : 'Uses real data. Sends nothing.'}
      >
        {testing && <Button size="lg" onClick={() => act.answer(id, {})}>{isDone ? "Something's wrong" : 'Stop'}</Button>}
        {connecting ? <Button size="lg" look="main" onClick={() => act.stage(id, 'plan')}>Continue</Button> : !testing ? <Button size="lg" look="main" disabled={!!why} onClick={test}>{d.fixing ? 'Test it again' : 'Test it safely'}</Button>
          : isDone && needsOdd(d) && show === 'left' ? <Button size="lg" look="main" onClick={() => { setPane('tests'); setShow('right') }} className="md:hidden">See the question</Button> : null}
        {testing && <Button size="lg" look="main" disabled={!ready} onClick={() => act.turnOn(id)} className={isDone && !ready && show === 'left' ? 'max-md:hidden' : ''}>{d.fixing ? 'Turn it back on' : live ? 'Switch to the new version' : 'Turn it on'}</Button>}
      </DecisionBar>
      {link.ui}
    </div>
  )
}
