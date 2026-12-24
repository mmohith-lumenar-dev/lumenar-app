import { useEffect, useMemo, useState } from 'react'
import { appOf } from './model/access'
import { ROLES, SETTINGS } from './model/data'
import { GUIDE, TOUR } from './model/guide'
import { agentOf, act, draftOf, go, isAdmin, isSettings, openTab, tabOf, tick, useRoute, useStore } from './model/store'
import type { State } from './model/types'
import { AgentMark } from './parts/AgentMark'
import { inboxItems, statusOf, statusWord } from './parts/status'
import { Agent } from './screens/agent/Agent'
import { AuthHandoff } from './screens/auth/AuthHandoff'
import { Builder } from './screens/builder/Builder'
import { Components } from './screens/components/Components'
import { Guide, topicsFor } from './screens/guide/Guide'
import { Home } from './screens/home/Home'
import { InboxScreen } from './screens/inbox/Inbox'
import { Library } from './screens/library/Library'
import { Settings } from './screens/settings/Settings'
import { SignIn } from './screens/signin/SignIn'
import { Coach } from './shell/Coach'
import { type Command, CommandPalette } from './shell/CommandPalette'
import { ServerStatus } from './shell/ServerStatus'
import { Sidebar } from './shell/Sidebar'
import { TitleBar } from './shell/TitleBar'
import { UndoBar } from './shell/UndoBar'
import { nextRun } from './parts/status'
import { Button, Notice, SideSheet, TipProvider } from './ui'
import { Toasts } from './ui/Toast'
import { PauseCircle } from 'lucide-react'

const names: Record<string, string> = { home: 'Home', approvals: 'Inbox', templates: 'Library', settings: 'Settings', guide: 'Guide' }
const label = (s: State, t: string) => names[t] ?? (t.startsWith('agent-') ? agentOf(s, t.slice(6))?.name : draftOf(s, t.slice(6))?.name) ?? 'Closed'
const rank = { stopped: 0, waiting: 1, working: 2, live: 3, paused: 4 }
const dark = typeof matchMedia === 'undefined' ? null : matchMedia('(prefers-color-scheme: dark)')

function Screen({ r }: { r: string }) {
  if (r.startsWith('draft-')) return <Builder key={r} id={r.slice(6)} />
  if (r.startsWith('agent-')) return <Agent key={r} id={r.slice(6)} />
  if (r === 'approvals') return <InboxScreen />
  if (r === 'templates') return <Library />
  if (r === 'guide') return <Guide />
  if (isSettings(r)) return <Settings page={r} />
  return <Home />
}

export function App() {
  const s = useStore(), r = useRoute(), [find, setFind] = useState(false), [drawer, setDrawer] = useState(false)
  useEffect(() => { openTab(r); setDrawer(false) }, [r])
  useEffect(() => { const t = setInterval(() => tick(), 250); return () => clearInterval(t) }, [])
  useEffect(() => {
    // Everything changes at once: without `still`, some parts would fade while others snap.
    const paint = () => {
      const root = document.documentElement
      root.classList.add('still')
      root.dataset.theme = s.theme === 'Dark' || (s.theme === 'System' && dark?.matches) ? 'dark' : 'light'
      setTimeout(() => root.classList.remove('still'), 50)
    }
    paint()
    dark?.addEventListener('change', paint)
    return () => dark?.removeEventListener('change', paint)
  }, [s.theme])
  useEffect(() => {
    const on = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setFind((x) => !x) } }
    addEventListener('keydown', on)
    return () => removeEventListener('keydown', on)
  }, [])

  const at = tabOf(r) ?? 'home', title = label(s, at), admin = isAdmin(s)
  useEffect(() => { document.title = `${title} · Lumenar` }, [title])
  const agents = useMemo(() => s.agents.map((a) => ({ id: a.id, name: a.name, status: statusOf(s, a) })).sort((a, b) => rank[a.status] - rank[b.status]), [s])
  if (r === 'components') return <TipProvider delay={400}><Components /><Toasts raise="bottom-4" /></TipProvider>
  if (!s.signedIn) return <SignIn onIn={act.signIn} up={{ name: s.me, roles: ROLES, taken: s.people.map((p) => p.n).filter((n) => n !== s.me), onUp: act.signUp }} />
  const going = r === 'auth' && s.auth ? appOf(s, s.auth.app) : undefined
  if (going) return <AuthHandoff key={going.id} app={going} owner={s.auth!.owner === 'company' ? 'company' : 'me'} tools={s.auth!.tools} onDone={act.signInDone} />

  const stop = s.tour.at === null ? undefined : TOUR[s.tour.at], tip = GUIDE.find((g) => g.id === s.tour.tip)
  const live = s.agents.find((a) => a.status === 'live')
  const commands: Command[] = [
    ...agents.map((a) => ({ group: 'Agents', label: a.name, hint: statusWord[a.status], mark: <AgentMark status={a.status} named={false} />, run: () => go('agent-' + a.id) })),
    ...['home', 'approvals', 'templates', 'guide'].map((p) => ({ group: 'Pages', label: names[p], run: () => go(p) })),
    { group: 'Actions', label: 'New agent', run: act.newAgent },
    ...SETTINGS.flatMap((g) => g.pages.filter((p) => admin || !p.admin).map((p) => ({ group: 'Settings', label: p.label, hint: g.group, run: () => go(p.id) }))),
    ...s.agents.filter((a) => a.status === 'live' && !s.pausedAll).flatMap((a) => [{ group: 'Actions', label: `Change ${a.name}`, run: () => act.change(a.id) }, { group: 'Actions', label: `Pause ${a.name}`, run: () => act.pause(a.id) }]),
    ...s.agents.filter((a) => a.status === 'failed').map((a) => ({ group: 'Actions', label: `Fix ${a.name}`, run: () => act.fix(a.id) })),
    ...topicsFor(s).map((t) => ({ group: 'Guide', label: t.title, hint: 'Show me', run: () => act.showMe(t.id) })),
    { group: 'Actions', label: 'Take the tour', run: () => act.tour(0) },
    { group: 'Actions', label: s.theme === 'Dark' ? 'Use the light theme' : 'Use the dark theme', run: () => act.patch((x) => { x.theme = s.theme === 'Dark' ? 'Light' : 'Dark' }) },
  ]
  const side = (
    <Sidebar
      at={isSettings(r) ? 'settings' : at} agents={agents} inbox={inboxItems(s).length} me={s.me} viewAs={s.viewAs} theme={s.theme} onGo={(x) => { setDrawer(false); go(x) }} onNew={() => { setDrawer(false); act.newAgent() }}
      onViewAs={(v) => act.patch((x) => { x.viewAs = v })} onTheme={(t) => act.patch((x) => { x.theme = t })} onSignOut={act.signOut}
      server={<ServerStatus paused={!!s.pausedAll} gpu={s.gpu} admin={admin} onHealth={() => go('health')} onPause={() => go('pause')} next={s.pausedAll ? 'All agents are paused.' : live ? `${live.name}. ${nextRun(s, live)}.` : 'No agent is on.'} />}
    />
  )
  return (
    <TipProvider delay={400}>
      <div className="flex h-dvh flex-col bg-chrome">
        <TitleBar tabs={s.tabs.map((t) => { const a = t.startsWith('agent-') ? agentOf(s, t.slice(6)) : undefined; return { id: t, label: label(s, t), status: a && statusOf(s, a) } })} at={at} title={title} side={s.side} onSide={act.toggleSide} onDrawer={() => setDrawer(true)} onGo={go} onClose={act.closeTab} onSearch={() => setFind(true)} />
        <div className="flex min-h-0 flex-1">
          {s.side && <aside className="w-62 shrink-0 max-md:hidden">{side}</aside>}
          <main className={`flex min-w-0 flex-1 flex-col overflow-hidden border-t border-line bg-canvas ${s.side ? 'md:rounded-tl-card md:border-l' : ''}`}>
            {s.pausedAll && <div className="p-3 pb-0"><Notice tone="wait" icon={PauseCircle} title="All agents are paused" action={admin && <Button size="sm" onClick={act.resumeAll}>Resume all</Button>}>{s.pausedAll.by}, {s.pausedAll.at}: "{s.pausedAll.why}"</Notice></div>}
            <Screen r={r} />
            {s.hold && <UndoBar label={s.hold.label} until={s.hold.until} onUndo={act.undo} onSend={act.sendNow} />}
          </main>
        </div>
      </div>
      <SideSheet open={drawer} onClose={() => setDrawer(false)} title="Menu">{side}</SideSheet>
      <CommandPalette open={find} onClose={() => setFind(false)} commands={commands} />
      {stop && <Coach key={'t' + s.tour.at} {...stop} at={stop.place.at} step={{ n: s.tour.at! + 1, of: TOUR.length }} next={s.tour.at === TOUR.length - 1 ? 'Finish' : 'Next'} onNext={() => act.tour(s.tour.at! + 1)} onBack={s.tour.at ? () => act.tour(s.tour.at! - 1) : undefined} onClose={() => act.tour(null)} closeLabel="Skip the tour" />}
      {tip && <Coach key={tip.id} title={tip.title} text={tip.how.join(' ')} at={tip.place.at} next="Got it" onNext={() => act.tipDone(false)} second={{ label: 'Back to the Guide', run: () => act.tipDone(true) }} onClose={() => act.tipDone(false)} closeLabel="Close" />}
      <Toasts raise={r === 'approvals' ? 'bottom-52' : s.hold || r.startsWith('draft-') ? 'bottom-24' : 'bottom-4'} />
    </TipProvider>
  )
}
