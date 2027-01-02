import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { CircleAlert, FileQuestion, Hourglass } from 'lucide-react'
import { type ReactNode, useEffect, useState } from 'react'
import { Q } from '../../api/queries'
import { moment, runWords } from '../../model/format'
import { outcomeLine, planChanges } from '../../model/plan'
import { appOf, connOf, isAdmin, needs, sourceOf, toText } from '../../model/rules'
import { ZONE, runDates } from '../../model/schedule'
import { act, agentOf, canAdvance, go, noAdmin, useStore } from '../../model/store'
import { cardFor, useConnector } from '../../parts/Connector'
import { MessagePreview } from '../../parts/Message'
import { Page } from '../../parts/Page'
import { PlanList } from '../../parts/PlanList'
import { asksFirst, gateOf, nextRun, statusOf } from '../../parts/status'
import { Failed, Loading } from '../../shell/Boot'
import { Button, Dialog, Empty, Fold, List, Notice, Section, SplitPane, Tabs } from '../../ui'
import { AgentConnections } from './AgentConnections'
import { AgentHeader } from './AgentHeader'
import { CostLimit, ExceptionForm, StopAsking, StyleOffer } from './AgentSettings'
import { RunBadge, RunDetail, RunList, attemptsWords } from './Runs'
import { ShareList } from './ShareList'
import { VersionList } from './Versions'

export function Agent({ id }: { id: string }) {
  const s = useStore(), a = agentOf(s, id), [run, setRun] = useState<string | null>(null), [show, setShow] = useState<'left' | 'right'>(s.tour.tip && s.agentTab[id] ? 'right' : 'left'), [gone, setGone] = useState(false)
  const link = useConnector(s, { uses: a?.plan.uses, why: a?.plan.name }), [justOn] = useState(s.justOn === id)
  const history = useInfiniteQuery({ ...Q.runs(id), enabled: !!a }), versions = useQuery({ ...Q.versions(id), enabled: !!a })
  useEffect(() => { act.clearJustOn() }, [])
  useEffect(() => { if (history.data) act.sawRuns(id, history.data.pages[0].data) }, [history.data])
  if (!a) return <Page><Empty icon={FileQuestion} title="This agent isn't here" action={<Button onClick={() => go('agents')}>Go to Agents</Button>}>It was deleted, or nobody has shared it with you.</Empty></Page>

  const p = a.plan, status = statusOf(s, a), asks = asksFirst(a), first = a.next_run_at ? `First run: ${moment(a.next_run_at)}.` : status === 'paused' ? 'It runs once it is resumed.' : 'No run is planned right now.', mayEdit = a.my_role === 'owner' || a.my_role === 'editor' || isAdmin(s)
  const runs = history.data?.pages.flatMap((x) => x.data) ?? [], wrote = runs.filter((r) => r.status === 'done' && r.output && r.trigger !== 'test'), last = wrote[0], at = runs.findIndex((r) => r.id === run)
  const overLimit = a.stopped?.code === 'budget_reached', ruled = a.stopped?.code === 'personal_accounts_off'
  // A tab this browser remembers may be gone.
  const kept = s.agentTab[id], tab = !kept || kept === 'results' || (!__LATER__ && kept === 'sharing') ? 'runs' : kept
  const now = Object.entries(s.live).find(([, l]) => l.agent === id), tries = runs.find((r) => r.id === now?.[0])?.attempts.length ?? 0
  const plan = (
    <div role="region" aria-label="Steps of this agent" tabIndex={0} className="min-h-0 flex-1 fades overflow-y-auto px-4 py-8 -outline-offset-2 md:px-8">
      <div className="grid max-w-xl gap-8">
        {justOn && <div role="status" className="rise"><p className="text-hero font-semibold tracking-[-0.022em]">Turned on</p><p className="mt-1 text-muted">{first}{asks && ' It will ask you before it sends anything.'}</p></div>}
        {a.stopped && <div className="grid gap-2"><Notice tone="stop" icon={CircleAlert} title={a.stopped.message}>Nothing was sent. {a.stopped.connection_id ? 'It starts again by itself once the account is back.' : ruled ? noAdmin(s) ?? 'It starts again by itself when an admin allows them.' : overLimit ? 'It starts again by itself once you raise the limit.' : 'The schedule is still on.'}</Notice><Fold title="Details for your admin"><p className="text-sm text-muted">{attemptsWords(a.stopped.attempts)}</p><code className="font-mono text-sm break-words">{a.stopped.detail}</code></Fold></div>}
        <h2 className={justOn ? 'text-read' : 'text-title'}>{outcomeLine(s, p, asks) || p.name}</h2>
        <PlanList w={s} plan={p} gate={gateOf(s, a)} play={justOn} gateAside={a.waiting_approval_id && <Button size="sm" onClick={() => { act.select('a:' + a.waiting_approval_id); go('approvals') }}>Open the question</Button>} />
        {status !== 'paused' && (a.next_run_at || p.sends) && <p className="border-t border-line pt-4 text-sm text-muted">{a.next_run_at && `Next runs: ${runDates(p.schedule, 3, 1).join(', ')}, at ${p.schedule.time}${p.schedule.timezone !== ZONE ? ` in ${p.schedule.timezone.replaceAll('_', ' ')}` : ''}. `}{p.sends && `${[a.owner, ...a.shares.filter((x) => x.role === 'approver').map((x) => x.person)].map((x) => x.name).join(' or ')} can say yes.`}</p>}
      </div>
    </div>
  )
  const loading = (q: { isPending: boolean; error: unknown; refetch: () => unknown }, body: () => ReactNode) => (q.isPending ? <Loading /> : q.error ? <Failed error={q.error} retry={() => void q.refetch()} /> : body())
  // The newest thing it wrote sits above the list of runs. While the list loads, the list shows the wait.
  const results = (now || last) && (
    <div className="grid gap-6">
      {now && (
        <Section title="Now" aside={<Button size="sm" look="quiet" className="-mr-3" onClick={() => act.cancelRun(now[0])}>Stop</Button>}>
          {now[1].status === 'queued' && !now[1].text
            ? <Notice icon={Hourglass} title="Waiting for a model"><span role="status">The first run of the day can take a few minutes, while a machine starts. You can leave this page.</span></Notice>
            : <MessagePreview w={s} to={p.recipients} subject={p.name} sends={p.sends} body={now[1].text} note={tries > 1 ? `Try ${tries}. The ones before it didn't work, which can happen while the model isn't answering. Nothing has been sent.` : 'Writing now. Nothing has been sent.'} />}
        </Section>
      )}
      {last && (
        <Section title="Latest result" aside={last.approval.state !== 'waiting' && <RunBadge r={last} />}><MessagePreview w={s} to={p.recipients} subject={p.name} sends={p.sends} body={last.output} note={last.approval.state === 'waiting' ? `${moment(last.created_at)}.` : `${moment(last.created_at)}. ${runWords(last)}.`} /></Section>
      )}
    </div>
  )
  const want = needs(s, p), card = (app: string, need?: (typeof want)[number]) => { const x = appOf(s, app); return x ? [cardFor(s, x, p.uses.find((u) => u.app_id === app), need, link.connect, p.name)] : [] }
  const cards = [...want.flatMap((n) => card(n.app, n)), ...p.uses.filter((u) => !want.some((n) => n.app === u.app_id)).flatMap((u) => card(u.app_id))]
  const own = p.uses.filter((u) => connOf(s, u.connection_id)?.owner).map((u) => appOf(s, u.app_id)?.name), body = (x: ReactNode) => <div className="mx-auto max-w-xl">{x}</div>
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <AgentHeader
        name={p.name} status={status} line={`${a.status === 'stopped' ? 'Nothing was sent' : nextRun(s, a)} · version ${a.version}`} canAdvance={canAdvance(s)} mayEdit={mayEdit} fix={a.stopped?.connection_id ? 'Reconnect' : ruled ? (isAdmin(s) ? 'See the rule' : null) : overLimit ? 'Raise the limit' : 'Fix it'} allPaused={!!s.workspace.paused}
        onPause={() => act.does(id, 'pause')} onResume={() => act.does(id, 'resume')} onChange={() => act.change(id)} onAdvanced={() => act.change(id, true)} onRunNow={() => act.runNow(id)} onFix={() => { if (overLimit) setShow('right'); void act.fix(id) }} onDelete={() => setGone(true)}
      />
      <SplitPane
        labels={['Plan', 'Activity']} left={plan} show={show} onShow={setShow}
        right={
          <div data-tour="agent-tabs" className="min-h-0 flex-1 bg-chrome">
            <Tabs label="About this agent" value={tab} onChange={(t) => act.agentTab(id, t)} tabs={[
              { v: 'runs', l: 'Runs', body: body(<div className="grid gap-6">{results}{loading(history, () => <RunList runs={runs} onOpen={(i) => setRun(runs[i].id)} first={first} more={history.hasNextPage ? () => history.fetchNextPage() : undefined} />)}</div>) },
              { v: 'connections', l: 'Connections', n: cards.length, body: body(<AgentConnections cards={cards} onChange={mayEdit ? () => act.change(id, false, 'connect') : undefined} />) },
              { v: 'versions', l: 'Versions', n: versions.data?.length, body: body(loading(versions, () => <VersionList onRestore={mayEdit ? (v) => act.restore(id, v) : undefined} rows={versions.data!.map((v) => ({ v: v.version, note: v.note, by: v.by.name, when: moment(v.created_at), changes: planChanges(s, p, v.plan), before: versions.data![0].sample ?? '', after: v.sample ?? '' }))} />)) },
              ...(!__LATER__ || s.off.includes('people') ? [] : [{ v: 'sharing', l: 'Sharing', n: a.shares.length, body: body(<ShareList mayEdit={mayEdit} runsAs={own.length ? `It runs with ${a.owner.name}'s own ${own.join(' and ')} account. Someone who makes their own copy connects their own.` : "It runs with the company's accounts, whoever opens it."} owner={a.owner.name} share={a.shares} others={s.people.filter((x) => x.status === 'active' && x.id !== a.owner.id && !a.shares.some((y) => y.person.id === x.id))} onAdd={(x, r) => act.share(id, x, r)} onRole={(x, r) => act.share(id, x, r)} onRemove={(x) => act.unshare(id, x)} onTemplate={__LATER__ ? () => act.saveTemplate(id) : undefined} />) }]),
              ...(mayEdit ? [{ v: 'settings', l: 'Settings', body: body(<div className="grid gap-8">{p.sends && <StopAsking to={toText(s, p.recipients)} until={a.standing_yes?.until ?? null} onAskAgain={() => act.does(id, 'ask-again')} />}<CostLimit key={p.budget_usd} spent={a.spent_usd} budget={p.budget_usd} onSave={(v) => act.budget(id, v)} />{__LATER__ && <StyleOffer state={a.style} onLearn={() => act.does(id, 'learn-style')} onStop={() => act.does(id, 'forget-style')} />}{sourceOf(s, p.source_id)?.rule && <ExceptionForm onSend={(w) => act.requestException(id, w)} />}</div>) }] : []),
            ]} />
          </div>
        }
      />
      {link.ui}
      <RunDetail runs={runs} at={at < 0 ? null : at} sources={s.sources} onAt={(i) => setRun(runs[i].id)} onClose={() => setRun(null)} />
      <Dialog open={gone} onClose={() => setGone(false)} title={`Delete ${p.name}?`} hint="This can't be undone. To stop it for a while, pause it instead." foot={<><Button size="lg" look="quiet" onClick={() => setGone(false)}>Cancel</Button><Button size="lg" onClick={() => act.deleteAgent(id)}>Delete it</Button></>}>
        <List>{['It stops at once, and nothing it was about to send will go', 'Its runs, results and versions are deleted', 'The audit log and the cost records stay'].map((x) => <li key={x} className="px-4 py-3">{x}</li>)}</List>
      </Dialog>
    </div>
  )
}
