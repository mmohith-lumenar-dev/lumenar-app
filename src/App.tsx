import { CircleAlert, Compass, Hourglass, PauseCircle } from 'lucide-react'
import { Suspense, lazy, useEffect, useMemo, useState } from 'react'
import { demo } from './api/demo'
import { moment } from './model/format'
import { GUIDE, TOUR } from './model/guide'
import { open, useRoute } from './model/nav'
import { appOf } from './model/rules'
import { CONSOLE, SETTINGS, isConsole, isSettings } from './model/settings'
import { type State, Store, act, agentOf, draftOf, go, hasTour, isAdmin, isOff, openTab, tabOf, useBoot, useStore, useUi } from './model/store'
import { AgentMark } from './parts/AgentMark'
import { Consent } from './parts/Consent'
import { Page, PageHead } from './parts/Page'
import { inboxItems, nextRun, statusOf, statusWord } from './parts/status'
import { Agents, rank } from './screens/agents/Agents'
import { Guide, topicsFor } from './screens/guide/Guide'
import { Home } from './screens/home/Home'
import { InboxScreen } from './screens/inbox/Inbox'
import { Library } from './screens/library/Library'
import { SignIn } from './screens/signin/SignIn'
import { Crash, Failed, Loading, NotBuilt } from './shell/Boot'
import { Coach } from './shell/Coach'
import { type Command, CommandPalette } from './shell/CommandPalette'
import { ServerStatus } from './shell/ServerStatus'
import { Sidebar } from './shell/Sidebar'
import { TitleBar } from './shell/TitleBar'
import { Sending } from './shell/UndoBar'
import { Button, Empty, Notice, SideSheet, TipProvider } from './ui'
import { Toasts } from './ui/Toast'

const Agent = lazy(() => import('./screens/agent/Agent').then((m) => ({ default: m.Agent })))
const Brief = lazy(() => import('./screens/assistant/Brief').then((m) => ({ default: m.Brief })))
const Meetings = lazy(() => import('./screens/assistant/Meetings').then((m) => ({ default: m.Meetings })))
const FollowUps = lazy(() => import('./screens/assistant/FollowUps').then((m) => ({ default: m.FollowUps })))
const Documents = lazy(() => import('./screens/assistant/Documents').then((m) => ({ default: m.Documents })))
const Builder = lazy(() => import('./screens/builder/Builder').then((m) => ({ default: m.Builder })))
const Settings = lazy(() => import('./screens/settings/Settings').then((m) => ({ default: m.Settings })))
// The gallery shows sample data, so it exists only where the sample data does.
const Components = __MOCK__ ? lazy(() => import('./screens/components/Components').then((m) => ({ default: m.Components }))) : null
const AuthHandoff = lazy(() => import('./screens/auth/AuthHandoff').then((m) => ({ default: m.AuthHandoff })))

const names: Record<string, string> = { home: 'New agent', approvals: 'Approvals', agents: 'Agents', brief: 'Morning brief', meetings: 'Meetings', 'follow-ups': 'Follow-ups', documents: 'Documents', templates: 'Templates', connections: 'Connections', guide: 'Docs', lost: 'Not found' }
const label = (s: State, r: string) => names[r] ?? (isSettings(r) ? 'Settings' : isConsole(r) ? pages.find((p) => p.id === r)?.label : r.startsWith('agent-') ? agentOf(s, r.slice(6))?.plan.name : draftOf(s, r.slice(6))?.plan.name) ?? 'Closed'
const titled = (page: string) => `${page} · Lumenar${demo ? ' demo' : ''}`
const pages = CONSOLE.flatMap((g) => g.pages)
const dark = typeof matchMedia === 'undefined' ? null : matchMedia('(prefers-color-scheme: dark)')

function Screen({ r }: { r: string }) {
  const s = useStore()
  // Settings says it below its own heading, so the menu beside it stays.
  if (isOff(s, r) && !isSettings(r) && !isConsole(r)) return <Page><PageHead title={names[r] ?? (r.startsWith('draft-') ? 'Draft' : 'Agent')} /><NotBuilt /></Page>
  if (r.startsWith('draft-')) return <Builder key={r} id={r.slice(6)} />
  if (r.startsWith('agent-')) return <Agent key={r} id={r.slice(6)} />
  if (r === 'approvals') return <InboxScreen />
  if (r === 'templates') return <Library />
  if (r === 'agents') return <Agents />
  if (r === 'brief') return <Brief />
  if (r === 'meetings') return <Meetings />
  if (r === 'follow-ups') return <FollowUps />
  if (r === 'documents') return <Documents />
  if (r === 'guide') return <Guide />
  if (isSettings(r) || isConsole(r)) return <Settings page={r} />
  return r === 'home' ? <Home /> : <Page><Empty icon={Compass} title="There is no page here" action={<Button onClick={() => go('agents')}>Go to Agents</Button>}>The link may be old, or cut off.</Empty></Page>
}

function useTheme() {
  const { theme } = useUi()
  useEffect(() => {
    // Everything changes at once: without `still`, some parts would fade while others snap.
    const paint = () => {
      const root = document.documentElement
      root.classList.add('still')
      root.dataset.theme = theme === 'Dark' || (theme === 'System' && dark?.matches) ? 'dark' : 'light'
      setTimeout(() => root.classList.remove('still'), 50)
    }
    paint()
    dark?.addEventListener('change', paint)
    return () => dark?.removeEventListener('change', paint)
  }, [theme])
}

export function App() {
  const r = useRoute(), boot = useBoot()
  useTheme()
  // The last page's title can name an agent, so it goes with the session.
  useEffect(() => { if (boot.is === 'signed-out') document.title = titled('Sign in') }, [boot.is])
  const inside = boot.is === 'signed-out' ? <SignIn /> : boot.is === 'loading' ? <Loading full /> : boot.is === 'failed' ? <Failed full error={boot.error} retry={boot.retry} />
    // Outside the Store on purpose: the same place in the tree as the sign-in above, so its panel stays and only the card changes.
    : !boot.state.me.job && !boot.state.me.onboarded && !boot.state.welcomed ? <SignIn welcome={boot.state.me.name} tour={hasTour(boot.state)} />
    : <Store.Provider value={boot.state}><Shell r={r} partly={boot.partly} retry={boot.retry} /></Store.Provider>
  return <TipProvider delay={400}><Suspense fallback={<Loading full />}>{r === 'components' && Components ? <><Components /><Toasts raise="bottom-4" /></> : inside}</Suspense></TipProvider>
}

function Shell({ r, partly, retry }: { r: string; partly: string[]; retry: () => void }) {
  const s = useStore(), [find, setFind] = useState(false), [drawer, setDrawer] = useState(false), title = label(s, r), admin = isAdmin(s)
  useEffect(() => { openTab(r); setDrawer(false); act.cameBack() }, [r])
  useEffect(() => { document.title = titled(title) }, [title])
  useEffect(() => {
    const on = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setFind((x) => !x) } }
    addEventListener('keydown', on)
    return () => removeEventListener('keydown', on)
  }, [])
  const agents = useMemo(() => s.agents.map((a) => ({ id: a.id, name: a.plan.name, status: statusOf(s, a) })).sort((a, b) => rank[a.status] - rank[b.status]), [s])

  // Only the mock server sends people here. A real one goes to the service's own page.
  const asked = r.startsWith('connect-') ? demo?.waiting(r.slice(8)) : undefined, going = asked && appOf(s, asked.app_id)
  if (going) return <AuthHandoff key={going.id} app={going} owner={asked.owner} tools={asked.tools} onDone={(how) => open(demo!.finishConnection(r.slice(8), how), true)} />

  const paused = s.workspace.paused, stop = s.tour.at === null ? undefined : TOUR[s.tour.at], tip = GUIDE.find((g) => g.id === s.tour.tip), live = s.agents.find((a) => a.status === 'on')
  const asleep = s.engines.data.length > 0 && !s.engines.data.some((e) => e.up)
  const commands: Command[] = [
    ...agents.map((a) => ({ group: 'Agents', label: a.name, hint: statusWord[a.status], mark: <AgentMark status={a.status} named={false} />, run: () => go('agent-' + a.id) })),
    ...['approvals', 'agents', 'brief', 'meetings', 'follow-ups', 'documents', ...(__LATER__ ? ['templates'] : []), ...(admin ? ['connections'] : []), 'guide'].map((p) => ({ group: 'Pages', label: names[p], run: () => go(p) })),
    { group: 'Actions', label: 'New agent', run: act.newAgent },
    ...[...CONSOLE, ...SETTINGS].flatMap((g) => g.pages.filter((p) => admin || !p.admin).map((p) => ({ group: CONSOLE.includes(g) ? 'Pages' : 'Settings', label: p.label, hint: g.group, run: () => go(p.id) }))),
    ...s.agents.filter((a) => a.status === 'on' && !paused).flatMap((a) => [{ group: 'Actions', label: `Change ${a.plan.name}`, run: () => void act.change(a.id) }, { group: 'Actions', label: `Pause ${a.plan.name}`, run: () => void act.does(a.id, 'pause') }]),
    ...s.agents.filter((a) => a.status === 'stopped').map((a) => ({ group: 'Actions', label: `Fix ${a.plan.name}`, run: () => void act.fix(a.id) })),
    ...topicsFor(s).map((t) => ({ group: 'Guide', label: t.title, hint: 'Show me', run: () => act.showMe(t.id) })),
    ...(hasTour(s) ? [{ group: 'Actions', label: 'Take the tour', run: () => act.tour(0) }] : []),
    { group: 'Actions', label: s.theme === 'Dark' ? 'Use the light theme' : 'Use the dark theme', run: () => act.look((u) => { u.theme = s.theme === 'Dark' ? 'Light' : 'Dark' }) },
  ]
  const side = (
    <Sidebar
      at={r} agents={s.agents.length} inbox={inboxItems(s).length} me={s.me.name} role={s.me.role} onGo={(x) => { setDrawer(false); go(x) }} onNew={() => { setDrawer(false); act.newAgent() }}
      onViewAs={demo ? (v) => { demo!.viewAs(v); void act.refreshAll() } : undefined} onSignOut={act.signOut}
      server={<ServerStatus paused={paused} engines={isOff(s, 'engines') ? null : s.engines.data} admin={admin} mayPause={!isOff(s, 'policies')} onEngines={() => go('engines')} onPause={act.pauseAll} onResume={act.resumeAll} next={paused ? 'All agents are paused.' : live ? `${live.plan.name}. ${nextRun(s, live)}.` : isOff(s, 'agents') ? null : 'No agent is on.'} />}
    />
  )
  return (
    <>
      <div className="flex h-dvh flex-col bg-chrome">
        {demo && <p className="shrink-0 border-b border-line bg-layer2 px-3 py-1 text-center text-sm text-ink">Demo with sample data. Nothing is real or sent.</p>}
        <TitleBar tabs={s.tabs.map((t) => { const a = t.startsWith('agent-') ? agentOf(s, t.slice(6)) : undefined; return { id: t, label: label(s, t), status: a && statusOf(s, a) } })} at={tabOf(r) ?? r} title={title} side={s.side} onSide={act.toggleSide} onDrawer={() => setDrawer(true)} onGo={go} onClose={act.closeTab} onSearch={() => setFind(true)} />
        <div className="flex min-h-0 flex-1">
          <aside inert={!s.side} data-open={s.side || undefined} className="side shrink-0 overflow-hidden max-md:hidden"><div>{side}</div></aside>
          <main className={`flex min-w-0 flex-1 flex-col overflow-hidden border-t border-line bg-canvas transition-[border-radius,border-color] duration-320 ease-glide md:border-l ${s.side ? 'md:rounded-tl-card' : 'md:border-l-transparent'}`}>
            {paused && <div className="p-3 pb-0"><Notice tone="wait" icon={PauseCircle} title="All agents are paused" action={admin && <Button size="sm" onClick={act.resumeAll}>Resume all</Button>}>{paused.by.name}, {moment(paused.at)}: "{paused.reason}"</Notice></div>}
            {asleep && <div className="p-3 pb-0"><Notice icon={Hourglass} title="No model is answering right now">A machine may still be starting, which takes a few minutes. Your agents and drafts are safe.</Notice></div>}
            {partly.length > 0 && <div className="p-3 pb-0"><Notice tone="stop" icon={CircleAlert} title="Some of this didn't load" action={<Button size="sm" onClick={retry}>Try again</Button>}>Missing: {partly.map((p) => (p === 'decided' ? 'earlier answers' : p)).join(', ')}.</Notice></div>}
            {/* Every page settles in. Settings shares one key, so its menu stays still between its pages. */}
            <div key={isSettings(r) ? 'settings' : r} className="rise flex min-h-0 flex-1 flex-col"><Crash at={r}><Suspense fallback={<Loading />}><Screen r={r} /></Suspense></Crash></div>
            <Sending />
          </main>
        </div>
      </div>
      <SideSheet open={drawer} onClose={() => setDrawer(false)} title="Menu">{side}</SideSheet>
      <CommandPalette open={find} onClose={() => setFind(false)} commands={commands} />
      {s.consent && <Consent />}
      {stop && <Coach key={'t' + s.tour.at} {...stop} at={stop.place.at} step={{ n: s.tour.at! + 1, of: TOUR.length }} next={s.tour.at === TOUR.length - 1 ? 'Finish' : 'Next'} onNext={() => act.tour(s.tour.at! + 1)} onBack={s.tour.at ? () => act.tour(s.tour.at! - 1) : undefined} onClose={() => act.tour(null)} closeLabel="Skip the tour" />}
      {tip && <Coach key={tip.id} title={tip.title} text={tip.how.join(' ')} at={tip.place.at} next="Got it" onNext={() => act.tipDone(false)} second={{ label: 'Back to Docs', run: () => act.tipDone(true) }} onClose={() => act.tipDone(false)} closeLabel="Close" />}
      <Toasts raise={r === 'approvals' ? 'bottom-52' : s.approvals.some((p) => p.send_at) || r.startsWith('draft-') ? 'bottom-24' : 'bottom-4'} />
    </>
  )
}
