import { CircleAlert, Clock, FileQuestion } from 'lucide-react'
import { useEffect, useState } from 'react'
import { appOf, needs } from '../../model/access'
import { changesIn, outcomeLine, runDates, src, writeOut, ZONE } from '../../model/logic'
import { act, agentOf, canAdvance, firstRun, go, useStore } from '../../model/store'
import { cardFor, useConnector } from '../../parts/Connector'
import { MessagePreview } from '../../parts/Message'
import { Page } from '../../parts/Page'
import { PlanList } from '../../parts/PlanList'
import { gateOf, nextRun, sendRule, statusOf } from '../../parts/status'
import { Button, Empty, Fold, List, Notice, Section, SplitPane, Tabs } from '../../ui'
import { AgentConnections } from './AgentConnections'
import { AgentHeader } from './AgentHeader'
import { ExceptionForm, StopAsking, StyleOffer } from './AgentSettings'
import { RunBadge, RunDetail, RunList } from './Runs'
import { ShareList } from './ShareList'
import { VersionList } from './Versions'

export function Agent({ id }: { id: string }) {
  const s = useStore(), a = agentOf(s, id), [run, setRun] = useState<number | null>(null), [show, setShow] = useState<'left' | 'right'>(s.tour.tip && s.agentTab[id] ? 'right' : 'left'), link = useConnector(s, { uses: a?.uses, why: a?.name })
  const [justOn] = useState(s.justOn === id)
  useEffect(() => { act.clearJustOn() }, [])
  if (!a) return <Page><Empty icon={FileQuestion} title="This agent doesn't exist any more" action={<Button onClick={() => go('home')}>Go to Home</Button>} /></Page>

  const status = statusOf(s, a), asks = sendRule(s, a) === 'Asks first', waiting = s.approvals.find((p) => p.ag === id && p.st === 'waiting')
  const wrote = a.runs.map((r, i) => ({ r, i })).filter(({ r }) => r.ok && r.wrote && r.wrote !== 'Nothing'), last = wrote[0]
  const plan = (
    <div role="region" aria-label="Steps of this agent" tabIndex={0} className="min-h-0 flex-1 fades overflow-y-auto px-4 py-8 -outline-offset-2 md:px-8">
      <div className="grid max-w-xl gap-8">
        {justOn && <div role="status" className="rise"><p className="text-hero font-semibold tracking-[-0.022em]">Turned on</p><p className="mt-1 text-muted">First run: {firstRun(a)}.{asks && a.sends && ' It will ask you before it sends anything.'}</p></div>}
        {a.fail && <div className="grid gap-2"><Notice tone="stop" icon={CircleAlert} title={a.fail.msg}>Nothing was sent. {a.fail.conn ? 'It starts again by itself once the account is back.' : 'The schedule is still on.'}</Notice><Fold title="Details for your admin"><p className="text-sm text-muted">{a.fail.tries}</p><code className="font-mono text-sm break-words">{a.fail.tech}</code></Fold></div>}
        <h2 className={justOn ? 'text-read' : 'text-title'}>{outcomeLine(a, asks)}</h2>
        <PlanList d={a} gate={gateOf(s, a)} play={justOn} gateAside={waiting && <Button size="sm" onClick={() => { act.select('a:' + waiting.id); go('approvals') }}>Open in Inbox</Button>} />
        {status !== 'paused' && <p className="border-t border-line pt-4 text-sm text-muted">Next runs: {runDates(a, 3, 1).join(', ')}, at {a.time}{ZONE && ` ${ZONE}`}.{a.sends && ` ${[a.owner, ...a.share.filter((x) => x.r === 'Approver').map((x) => x.n)].join(' or ')} can say yes.`}</p>}
      </div>
    </div>
  )
  const results = last ? (
    <div className="mx-auto grid max-w-xl gap-6">
      <Section title="Latest" aside={last.r.appr !== 'Waiting' && <RunBadge r={last.r} />}><MessagePreview to={a} subject={a.name} sends={a.sends} body={last.r.wrote!} note={last.r.appr === 'Waiting' ? `${last.r.when}.` : `${last.r.when}. ${last.r.sum}.`} /></Section>
      {wrote.length > 1 && <Section title="Earlier"><List>{wrote.slice(1).map(({ r, i }) => <li key={i}><button type="button" onClick={() => setRun(i)} className="grid w-full gap-1 px-4 py-3 -outline-offset-2 press"><span className="flex justify-between gap-3"><span className="font-medium">{r.when}</span><span className="text-sm text-muted">{r.sum}</span></span><span className="line-clamp-2 text-muted">{r.wrote}</span></button></li>)}</List></Section>}
    </div>
  ) : <Empty icon={Clock} title="No results yet">First run: {firstRun(a)}.</Empty>
  const want = needs(a), cards = [...want.map((n) => cardFor(s, appOf(s, n.app)!, a.uses?.find((u) => u.app === n.app), n, link.connect, a.name)), ...(a.uses ?? []).filter((u) => !want.some((n) => n.app === u.app)).map((u) => cardFor(s, appOf(s, u.app)!, u, undefined, link.connect, a.name))]
  const now = writeOut(src(a.source).past[0], a)
  const body = (x: React.ReactNode) => <div className="mx-auto max-w-xl">{x}</div>
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <AgentHeader
        name={a.name} status={status} line={`${a.status === 'failed' ? 'Nothing was sent' : nextRun(s, a)} · version ${a.v}`} canAdvance={canAdvance(s)} signedOut={!!a.fail?.conn} allPaused={!!s.pausedAll}
        onPause={() => act.pause(id)} onResume={() => act.resume(id)} onChange={() => act.change(id)} onAdvanced={() => act.change(id, true)} onRunNow={() => act.runNow(id)} onFix={() => act.fix(id)}
      />
      <SplitPane
        labels={['Plan', 'Activity']} left={plan} show={show} onShow={setShow}
        right={
          <div data-tour="agent-tabs" className="min-h-0 flex-1 bg-chrome">
            <Tabs label="About this agent" value={s.agentTab[id] ?? 'results'} onChange={(t) => act.agentTab(id, t)} tabs={[
              { v: 'results', l: 'Results', body: results },
              { v: 'runs', l: 'Runs', n: a.runs.length, body: body(<RunList runs={a.runs} onOpen={setRun} first={firstRun(a)} />) },
              { v: 'connections', l: 'Connections', n: cards.length, body: body(<AgentConnections cards={cards} onChange={() => act.change(id, false, 'connect')} />) },
              { v: 'versions', l: 'Versions', n: a.versions.length, body: body(<VersionList onRestore={(v) => act.restore(id, v)} rows={a.versions.map((v) => ({ ...v, changes: v.core && changesIn(a, v.core), before: now, after: v.core && writeOut(src(v.core.source).past[0], v.core) }))} />) },
              { v: 'sharing', l: 'Sharing', n: a.share.length, body: body(<ShareList runsAs={(a.uses ?? []).some((u) => u.owner !== 'company') ? `It runs with ${a.owner}'s own ${a.uses!.filter((u) => u.owner !== 'company').map((u) => u.n).join(' and ')} account. Someone who makes their own copy connects their own.` : 'It runs with the company\'s accounts, whoever opens it.'} owner={a.owner} share={a.share} others={s.people.map((p) => p.n).filter((n) => n !== a.owner && !a.share.some((x) => x.n === n))} onAdd={(n, r) => act.share(id, n, r)} onRole={(n, r) => act.shareRole(id, n, r)} onRemove={(n) => act.unshare(id, n)} onTemplate={() => act.saveTemplate(id)} />) },
              { v: 'settings', l: 'Settings', body: body(<div className="grid gap-8">{a.sends && <StopAsking always={s.policies.always ? a.always : null} onAskAgain={() => act.askAgain(id)} />}<StyleOffer state={a.learn} edits={a.edits} onLearn={() => act.learn(id, true)} onStop={() => act.learn(id, false)} /><ExceptionForm onSend={(w) => act.requestException(id, w)} /></div>) },
            ]} />
          </div>
        }
      />
      {link.ui}
      <RunDetail runs={a.runs} at={run} source={a.source ?? ''} onAt={setRun} onClose={() => setRun(null)} />
    </div>
  )
}
