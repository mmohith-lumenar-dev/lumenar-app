import { Bell, CircleAlert, Clock, Inbox, Plus, Settings2, Trash2 } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import type { Schemas } from '../../api/client'
import type { Engine } from '../../api/inferstack'
import { ENGINES, seed } from '../../mock/seed'
import { type Job, jobOf } from '../../model/plan'
import { practiceDraft, practiceWorld } from '../../model/practice'
import { checkPeople, verbs } from '../../model/rules'
import { type State, Store, act, go, useUi } from '../../model/store'
import { AccessEditor } from '../../parts/AccessEditor'
import { AddDialog } from '../../parts/AddDialog'
import { AgentMark } from '../../parts/AgentMark'
import { Star, StarShape, Wordmark } from '../../parts/Brand'
import { ConnectDialog } from '../../parts/ConnectDialog'
import { ConnectionCard, type ConnectionCardProps } from '../../parts/ConnectionCard'
import { DataSeen } from '../../parts/DataSeen'
import { DarkBar, GateLine, GateRow } from '../../parts/Gate'
import { DecisionBar, UnusualFacts } from '../../parts/Decide'
import { DisconnectDialog } from '../../parts/DisconnectDialog'
import { MessagePreview, WordDiff } from '../../parts/Message'
import { PlanChip, PlanList } from '../../parts/PlanList'
import { type Gate, type Status, statusWord } from '../../parts/status'
import { PauseAll } from '../../shell/PauseAll'
import { Sidebar } from '../../shell/Sidebar'
import { UndoBar } from '../../shell/UndoBar'
import { Badge, Button, Checkbox, ChoiceList, Dialog, Drawer, Empty, Field, Fold, IconButton, Input, Kbd, List, Menu, MenuItem, Notice, Popover, Segmented, Select, Switch, Tabs, Textarea, Tip } from '../../ui'
import { GUIDE } from '../../model/guide'
import { AuthCard } from '../auth/AuthHandoff'
import { TopicRow } from '../guide/Guide'
import { AgentHeader } from '../agent/AgentHeader'
import { CostLimit, ExceptionForm, StopAsking, StyleOffer } from '../agent/AgentSettings'
import { RunList, ServedFacts, attemptsWords } from '../agent/Runs'
import { ShareList } from '../agent/ShareList'
import { VersionList } from '../agent/Versions'
import { AdvancedPanel } from '../builder/AdvancedPanel'
import { ConnectStep } from '../builder/ConnectStep'
import { StageBar } from '../builder/StageBar'
import { ChangeBox } from '../builder/ChangeBox'
import { FixCard } from '../builder/FixCard'
import { QuestionDock, SchedulePicker } from '../builder/QuestionDock'
import { TestTimeline } from '../builder/TestTimeline'
import { Ask } from '../chat/Ask'
import { Reply, Said } from '../chat/Reply'
import { Composer } from '../home/JobComposer'
import { startsFor } from '../home/Home'
import { NeedsYou } from '../home/HomeLists'
import { ApprovalCard } from '../inbox/ApprovalCard'
import { GroupReview } from '../inbox/GroupReview'
import { InboxList } from '../inbox/InboxList'
import { ConnectRequest, ExceptionRequest, StoppedCard } from '../inbox/RequestCard'
import { TemplateRow } from '../library/Library'
import { LogTable } from '../settings/Activity'
import { EngineRow, RoutingList } from '../settings/platform/Engines'
import { KeyTable, SecretBox } from '../settings/platform/Keys'
import { CallTable } from '../settings/platform/Requests'
import { CostByAgent, TotalFigures } from '../settings/platform/Usage'
import { callFrom } from '../../api/inferstack'
import { LimitRow, PolicyRow, RuleRow, RuleTester } from '../settings/Safety'
import { InviteBar, PeopleTable, SetupList } from '../settings/Setup'
import { ConnectionRow } from '../settings/Connections'
import { ChannelRow, NotifyGrid, ThemePicker } from '../settings/You'
import { JoinCard, SignInCard, WelcomeCard } from '../signin/SignIn'

/* Sample data only. Nothing on this page changes the app. */
const no = () => {}
const ASKS: Gate = { kind: 'asks', note: 'Stops here for a yes' }
const GATES: Gate[] = [ASKS, { kind: 'waiting', note: 'Waiting for a yes' }, { kind: 'opening', note: 'Sending soon. You can undo' }, { kind: 'sent', note: 'Yes from Priya Nair' }, { kind: 'unsent', note: 'Not sent' }, { kind: 'allowed', note: 'Already allowed until 3 Jan' }, { kind: 'blocked', note: 'Blocked by a company rule' }, { kind: 'paused', note: 'Paused. Nothing goes out' }, { kind: 'stopped', note: 'Stopped. Nothing goes out' }, { kind: 'test', note: 'Shut during a test' }, { kind: 'none', note: 'Shown to you, in Lumenar' }]
const soon = async () => {}
const db = seed(), world = practiceWorld('plan'), { apps: APPS, sources: SOURCES } = world, W = { ...world, me: db.me, workspace: db.workspace }
const agents = db.agents.map(({ was: _, standing: __, edits: ___, ...a }, i): Schemas['Agent'] => ({ ...a, my_role: 'owner', next_run_at: new Date(Date.now() + 864e5).toISOString(), check: checkPeople(W, a.plan.recipients), waiting_approval_id: null, standing_yes: null, spent_usd: [0.021, 0.034, 0.008, 5.02][i], reference_spent_usd: [0.09, 0.12, 0.03, 9.4][i] }))
const approvals = db.approvals.map(({ pending: _, ...a }): Schemas['Approval'] => ({ ...a, agent_name: agents.find((x) => x.id === a.agent_id)?.plan.name ?? 'Your assistant', check: checkPeople(W, a.recipients) })), [stockAsk, salesAsk, group, meetingAsk] = approvals
const engines = ENGINES.map((e, i): Engine => ({ ...e, up: !i, copies: i ? null : { up: 1, of: 2 }, error: i ? 'connection refused' : null, context: e.ctx, sha256: null, score: null }))
const sample: State = { ...blankUi(), ...W, connections: db.connections, agents, chats: db.chats, approvals, drafts: [], decided_list: [], people: db.people, templates: db.templates, requests: db.requests, engines: { status: 'ok', version: '0.4', uptime_s: 9e4, policy: 'balanced', data: engines }, off: [] }
function blankUi() { return { theme: 'System' as const, side: true, agentTab: {}, sel: null, decided: false, justOn: null, bench: {}, tour: { at: null, tip: null, done: [] }, practice: null, connected: null, live: {}, edits: {}, talk: { sending: {}, asked: null, lost: false }, job: { text: '', busy: false, problem: null }, tasks: [], building: null, preparing: [], learning: false, say: { text: '', busy: false, no: null, found: null }, consent: false, welcomed: false, gone: null } }
const sales = agents[0], sup = agents[3], tested = practiceDraft('test'), said = practiceDraft('plan').plan, full = tested.plan, job: Job = jobOf(W, full), test = tested.test!
const running = { ...test, status: 'running' as const, runs: test.runs.map((r, i) => ({ ...r, status: (['done', 'running', 'queued'] as const)[i], output: i ? null : r.output })) }
const stopped = { msg: sup.stopped!.message, tries: attemptsWords(sup.stopped!.attempts), tech: sup.stopped!.detail }
const timeout = { remind: '2 hours', backup: 'Ravi Menon' }
const cardActs = { onSend: no, onSendEdited: no, onReject: no, onSendRest: no, onSaw: no, onPhone: no, onRule: no }
const headActs = { mayEdit: true, onPause: no, onResume: no, onChange: no, onAdvanced: no, onRunNow: no, onFix: no, onDelete: no }

const card = (p: Partial<ConnectionCardProps>): ConnectionCardProps => ({ app: APPS[0], why: 'To read the Sales 2026 sheet', state: 'ok', owner: 'Company account', tools: ['Read sheets'], allowed: ['Read sheets', 'Find files'], need: ['Read sheets'], mayConnect: true, mayManage: true, onConnect: no, onReconnect: no, onAsk: no, onTools: no, ...p })
const Show = ({ name, children, wide, tall }: { name: string; children: ReactNode; wide?: boolean; tall?: number }) => (
  <figure className={`grid min-w-0 content-start gap-2 ${wide ? 'lg:col-span-2' : ''}`}>
    <figcaption className="font-mono text-xs text-muted">{name}</figcaption>
    <div className="relative flex min-w-0 flex-col overflow-hidden rounded-panel border border-line bg-canvas" style={{ height: tall }}><div className={tall ? 'flex min-h-0 flex-1 flex-col' : 'p-4'}>{children}</div></div>
  </figure>
)
const Group = ({ title, children }: { title: string; children: ReactNode }) => (
  <section id={'c-' + title.toLowerCase()} className="grid scroll-mt-20 gap-6"><h2 className="border-b border-line pb-2 text-title">{title}</h2><div className="grid gap-6 lg:grid-cols-2">{children}</div></section>
)
const Row = ({ children }: { children: ReactNode }) => <div className="flex flex-wrap items-center gap-3">{children}</div>

/** Every look one control can have, side by side. The forced ones use the same classes the real states use. */
const States = () => {
  const looks = [['Main', 'main', 'bg-mainhover', 'bg-mainhover scale-[0.98]'], ['Plain', 'plain', 'border-control/70 bg-layer', 'bg-layer2 scale-[0.98]'], ['Quiet', 'quiet', 'bg-layer text-ink', 'bg-layer2 text-ink scale-[0.98]']] as const
  return (
    <div className="grid grid-cols-[repeat(6,auto)] items-center justify-start gap-x-6 gap-y-4 overflow-x-auto p-1">
      {['', 'Resting', 'Hover', 'Pressed', 'Focus', 'Off'].map((h) => <span key={h} className="text-sm text-muted">{h}</span>)}
      {looks.flatMap(([n, look, over, down]) => [<span key={n} className="text-sm text-muted">{n}</span>, ...['', over, down, 'outline-2 outline-offset-2 outline-ink', 'off'].map((c, i) => <Button key={n + i} look={look} disabled={c === 'off'} className={c === 'off' ? '' : c}>Button</Button>)])}
    </div>
  )
}
function Basics() {
  const [seg, setSeg] = useState('a'), [ch, setCh] = useState<string | null>('a'), [on, setOn] = useState(true), [sel, setSel] = useState('Every Monday'), [tab, setTab] = useState('1'), [open, setOpen] = useState<'dialog' | 'drawer' | null>(null)
  return (
    <Group title="Basics">
      <Show name="Button · every state" wide><States /></Show>
      <Show name="Button · main, plain, quiet, disabled, three sizes"><div className="grid gap-3"><Row><Button look="main">Turn it on</Button><Button>Edit first</Button><Button look="quiet">Cancel</Button><Button look="main" disabled>Turn it on</Button></Row><Row><Button size="sm">Small</Button><Button icon={Plus}>With icon</Button><Button size="lg">Send to 8 people</Button></Row></div></Show>
      <Show name="IconButton, Tooltip, Kbd, Menu, Popover"><Row><IconButton label="Settings" icon={Settings2} /><Tip text="Only repeats a visible name"><Button>Hover me</Button></Tip><Kbd>Ctrl K</Kbd><Menu align="start" trigger={<Button>Menu</Button>}><MenuItem icon={Settings2} onClick={no}>Settings</MenuItem><MenuItem icon={Trash2} onClick={no}>Remove</MenuItem></Menu><Popover title="8 people get this" trigger={<Button>Popover</Button>}><p>Priya Nair, Sam Patel and 6 others.</p></Popover></Row></Show>
      <Show name="Field with Input, hint and error"><div className="grid gap-4"><Field label="Work email" hint="We send a sign-in link.">{(p) => <Input {...p} />}</Field><Field label="Work email" error="Enter your work email.">{(p) => <Input {...p} defaultValue="jordan" />}</Field></div></Show>
      <Show name="Textarea, Select"><div className="grid gap-3"><Textarea aria-label="Message" rows={3} defaultValue="Sales were up 6% on last week." /><div><Select label="Day" value={sel} onChange={setSel} options={['Every Monday', 'Every Tuesday', 'Every weekday']} /></div></div></Show>
      <Show name="ChoiceList, with number keys"><ChoiceList label="Example" value={ch} onChange={setCh} keys options={[{ v: 'a', l: 'Sales team (8)' }, { v: 'b', l: 'Each customer', d: 'People outside your company' }]} /></Show>
      <Show name="Segmented, Switch, Checkbox"><div className="grid justify-items-start gap-4"><Segmented label="Example" value={seg} onChange={setSeg} options={[{ v: 'a', l: 'Waiting', n: 6 }, { v: 'b', l: 'Decided' }]} /><Row><Switch label="On" on={on} onChange={setOn} /><Switch label="Off" on={!on} onChange={(x) => setOn(!x)} /><Checkbox label="On" on={on} onChange={setOn} /><Checkbox label="Off" on={!on} onChange={(x) => setOn(!x)} /><Checkbox label="Always on" on disabled onChange={no} /></Row></div></Show>
      <Show name="Badge, Notice"><div className="grid gap-3"><Row><Badge>Needs a test</Badge><Badge tone="wait" icon={Clock}>Waiting for a yes</Badge><Badge tone="stop" icon={CircleAlert}>Stopped</Badge></Row><Notice icon={Bell} title="Everyone can start now">The safety rules are already on.</Notice><Notice tone="wait" icon={Clock} title="HubSpot isn't connected yet" action={<Button size="sm">Connect it</Button>} /><Notice tone="stop" icon={CircleAlert} title="This can't be sent">The address isn't on the allowed list.</Notice></div></Show>
      <Show name="Empty, Fold"><div className="grid gap-4"><Empty icon={Inbox} title="Nothing is waiting">Your agents ask here first.</Empty><Fold title="Details for your admin">Tried 3 times today.</Fold></div></Show>
      <Show name="Tabs" tall={150}><Tabs label="Example" value={tab} onChange={setTab} tabs={[{ v: '1', l: 'Results', body: 'Results' }, { v: '2', l: 'Runs', n: 3, body: 'Runs' }, { v: '3', l: 'Versions', body: 'Versions' }]} /></Show>
      <Show name="Dialog, Drawer, Toast"><Row><Button onClick={() => setOpen('dialog')}>Open dialog</Button><Button onClick={() => setOpen('drawer')}>Open drawer</Button><Button onClick={() => act.say('Weekly brief is paused.', no)}>Show toast</Button></Row></Show>
      <Dialog open={open === 'dialog'} onClose={() => setOpen(null)} title="Connect HubSpot" hint="Choose what agents may do with it." foot={<Button look="main" size="lg" onClick={() => setOpen(null)}>Continue</Button>}><ChoiceList label="Access" value="a" onChange={no} options={[{ v: 'a', l: 'Read only' }, { v: 'b', l: 'Read and write' }]} /></Dialog>
      <Drawer open={open === 'drawer'} onClose={() => setOpen(null)} title="Mon 14 Dec, 09:00" hint="Sent after approval">Details of one run.</Drawer>
    </Group>
  )
}

function Windows() {
  const [w, setW] = useState<'connect' | 'add' | 'off' | null>(null), shut = () => setW(null)
  return <>
    <div className="flex flex-wrap gap-2"><Button onClick={() => setW('connect')}>ConnectDialog</Button><Button onClick={() => setW('add')}>AddDialog</Button><Button onClick={() => setW('off')}>DisconnectDialog</Button></div>
    {w === 'connect' && <ConnectDialog app={APPS[3]} owners={['me', 'company']} need={['Read leads']} max={APPS[3].tools.map((t) => t.name)} canAsk={false} onClose={shut} onGo={shut} onAsk={shut} />}
    {w === 'add' && <AddDialog admin offers={APPS.map((app, i) => ({ app, state: (['added', 'ready', 'connect', 'ask', 'asked', 'approve'] as const)[i % 6] }))} blocked={() => []} onClose={shut} onPick={shut} onAsk={shut} onApprove={shut} onInspect={async () => APPS[10]} />}
    {w === 'off' && <DisconnectDialog title="Disconnect Company Drive?" action="Disconnect" agents={['Monday sales brief', 'Weekly stock check']} onClose={shut} onGo={shut} />}
  </>
}

export function Components() {
  const { theme: now } = useUi(), [until] = useState(() => Date.now() + 20_000), [theme, setTheme] = useState(now), starts = startsFor(sample)
  const items = [{ key: 'a:1', kind: 'yes' as const, title: 'Email this summary to 8 people?', agent: 'Monday sales brief', why: 'Priya Nair and Sam Patel have never received this before.', wait: '20 min' }, { key: 'f:1', kind: 'stopped' as const, title: 'It stopped. Nothing was sent.', agent: 'Daily support digest', why: "Couldn't find the sheet." }, { key: 'e:1', kind: 'request' as const, title: 'Sam Patel asks to use held-back data', agent: 'Payroll check' }]
  const groups = ['Basics', 'Shell', 'Gate', 'Home', 'Builder', 'Inbox', 'Agent', 'Connections', 'Guide', 'Library', 'Settings', 'Platform', 'Sign-in']
  return (
    <Store.Provider value={sample}><div className="h-dvh overflow-y-auto bg-chrome">
      <header className="sticky top-0 z-20 flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line bg-chrome px-6 py-3">
        <h1 className="text-read">Components</h1>
        <nav aria-label="Groups" className="flex flex-1 gap-1 overflow-x-auto">{groups.map((g) => <Button key={g} size="sm" look="quiet" onClick={() => document.getElementById('c-' + g.toLowerCase())?.scrollIntoView()}>{g}</Button>)}</nav>
        <ThemePicker value={now} onChange={(t) => act.look((u) => { u.theme = t })} /><Button size="sm" onClick={() => go('home')}>Back to the app</Button>
      </header>
      <main className="mx-auto grid max-w-6xl gap-16 px-6 py-12">
        <Basics />
        <Group title="Shell">
          <Show name="Brand"><Row><Star size={32} /><Wordmark height={14} /><StarShape size={32} className="text-agent" /><DarkBar /></Row></Show>
          <Show name="AgentMark · one shape per status"><Row>{(Object.keys(statusWord) as Status[]).map((x) => <span key={x} className="inline-flex items-center gap-2"><AgentMark status={x} named={false} />{statusWord[x]}</span>)}</Row></Show>
          <Show name="Sidebar" tall={640}><Sidebar at="chat-ch-week" chats={db.chats} needs={3} me="Jordan Lee" onNew={no} onGo={no} onSearch={no} onHide={no} /></Show>
          <div className="grid content-start gap-6"><Show name="UndoBar"><UndoBar label="email to Sales team (8)" words={verbs(full.recipients)} until={until} onUndo={no} onSend={no} /></Show></div>
        </Group>
        <Group title="Gate">
          {GATES.map((g) => <Show key={g.kind} name={`GateLine · ${g.kind}`}><GateLine gate={g} job={{ ...job, sends: g.kind !== 'none' }} /></Show>)}
          <Show name="GateLine · parts still to choose"><GateLine gate={ASKS} job={{ ...job, day: null, when: 'No day chosen yet', to: null, near: null }} /></Show>
          <Show name="GateRow · inside lists" wide><ol className="grid gap-4">{GATES.slice(0, 7).map((g) => <GateRow key={g.kind} gate={g} />)}</ol></Show>
        </Group>
        <Group title="Chat">
          <Show name="Ask · ready, and while it answers" wide><div className="grid gap-4"><Ask chat="sample" label="Sample message" working={false} waits={false} onTell={no} onStop={no} status="Asks before sending, unless your rules allow it." /></div></Show>
          <Show name="Said, Reply" wide><div className="grid gap-6">{db.chats[1].messages.map((m) => m.role === 'person' ? <Said key={m.id} text={m.text} /> : <Reply key={m.id} m={m} last />)}</div></Show>
          <Show name="Said · not sent"><Said text="Email Noor that Friday works" no="You seem to be offline." onAgain={no} onBack={no} /></Show>
          <Show name="Reply · stopped, failed"><div className="grid gap-6">{(['stopped', 'failed'] as const).map((status) => <Reply key={status} last onAgain={no} m={{ id: status, role: 'lumenar', text: '', status, steps: [{ id: '1', label: 'Searched your email', status: 'done' }], approval_ids: [], draft_id: null, error: null, created_at: '' }} />)}</div></Show>
        </Group>
        <Group title="Home">
          <Show name="Composer, StartingPoints" wide><Composer starts={starts.slice(0, 3)} all={starts} onSubmit={soon} /></Show>
          <Show name="NeedsYou"><NeedsYou items={items} onOpen={no} /></Show>
        </Group>
        <Group title="Builder">
          <Show name="PlanChip · you said, our guess, choose, open"><Row><PlanChip k="schedule" text="Monday" state="said" onOpen={no} /><PlanChip k="schedule" text="09:00" state="guess" onOpen={no} /><PlanChip k="recipients" text={null} state="choose" onOpen={no} /><PlanChip k="schedule" text="Monday" state="said" open onOpen={no} /></Row></Show>
          <Show name="ChangeBox"><ChangeBox hint='"make it Tuesdays and add ana@company.com"' onSay={async () => "I couldn't find a change in that. Try a day, a time or a name."} /></Show>
          <Show name="PlanList · editable"><PlanList w={W} plan={{ ...said, recipients: { team_id: null, extra: ['priya.nair@company.com'] } }} guessed={['source_id', 'write']} gate={ASKS} onOpen={no} onDrop={no} /></Show>
          <Show name="PlanList · read only, customised"><PlanList w={W} plan={{ ...full, instructions: 'x', customised_by: { instructions: 'Ravi Menon', only_if: 'Ravi Menon' }, only_if: { field: 'rows', op: 'gt', value: 0 } }} gate={ASKS} /></Show>
          <Show name="QuestionDock" tall={400}><div className="flex-1" /><QuestionDock title="Who should get it?" left={2} more value={null} onAnswer={no} onSkip={no} onBack={no} onUnsure={{ label: "I'm not sure, just me for now", run: no }} options={[{ v: '1', l: 'Sales team (8)' }, { v: '2', l: 'Support team (5)' }, { v: '3', l: 'Each customer', d: 'People outside your company' }]} /></Show>
          <Show name="SchedulePicker" tall={400}><div className="flex-1" /><SchedulePicker title="When should it run?" left={1} more={false} value={full.schedule} onAnswer={no} onSkip={no} /></Show>
          <Show name="MessagePreview"><MessagePreview w={W} to={full.recipients} subject="Monday sales brief" body={tested.preview} note="An example from last week's data. Nothing has been sent." /></Show>
          <Show name="MessagePreview · nothing chosen yet"><MessagePreview w={W} to={{ team_id: null, extra: [] }} subject="Weekly numbers brief" body={null} /></Show>
          <Show name="TestTimeline · running"><TestTimeline source={SOURCES[0]} test={running} cases={[]} odd={null} onOdd={no} askOdd /></Show>
          <Show name="TestTimeline · done, with the odd case"><TestTimeline source={SOURCES[0]} test={test} cases={[{ name: 'A refund', expect: 'Leave it out of the total' }]} odd={null} onOdd={no} askOdd /></Show>
          <Show name="AdvancedPanel" tall={460}><AdvancedPanel w={W} plan={full} engines={engines} blocked={null} onClose={no} onEdit={no} onCompare={async () => []} /></Show>
          <Show name="FixCard"><FixCard {...stopped} suggested="s-tickets" sources={SOURCES.map((x) => ({ v: x.id, l: x.name, d: `${x.rows} rows` }))} value="s-tickets" onChoose={no} /></Show>
        </Group>
        <Group title="Inbox">
          <Show name="InboxList" tall={420}><InboxList items={items} done={[]} view="waiting" onView={no} sel="a:1" onSel={no} /></Show>
          <Show name="ApprovalCard" tall={620}><ApprovalCard w={W} p={salesAsk} source="Sales 2026 sheet" rows="214" admin canAlways timeout={timeout} {...cardActs} /></Show>
          <Show name="ApprovalCard · not a message" tall={480}><ApprovalCard w={W} p={meetingAsk} source="" rows="0" admin canAlways={false} timeout={timeout} {...cardActs} /></Show>
          <Show name="ApprovalCard · blocked by a limit" tall={560}><ApprovalCard w={W} p={stockAsk} source="Stock sheet" rows="310" admin canAlways timeout={timeout} {...cardActs} /></Show>
          <Show name="GroupReview" tall={560}><GroupReview p={group} onDecide={no} onSaw={no} /></Show>
          <Show name="StoppedCard" tall={320}><StoppedCard agent={sup.plan.name} {...stopped} onFix={no} onOpen={no} /></Show>
          <Show name="ExceptionRequest" tall={320}><ExceptionRequest who="Sam Patel" agent="Payroll check" rule="HR: Salary column" why={db.requests[1].reason} onDecide={no} /></Show>
          <Show name="ConnectRequest · app" tall={330}><ConnectRequest who="Priya Nair" why="a new leads digest" app={APPS[3]} approve={false} blocked={[]} on={[]} onChange={no} onYes={no} onNo={no} /></Show>
          <Show name="ConnectRequest · MCP server" tall={520}><ConnectRequest who="Sam Patel" why="a weekly notes brief" app={APPS[10]} approve blocked={[]} on={['Search pages']} onChange={no} onYes={no} onNo={no} /></Show>
          <Show name="UnusualFacts, WordDiff"><div className="grid gap-4"><UnusualFacts facts={['Priya Nair and Sam Patel have never received this before.']} /><WordDiff before="Two big orders moved to next week." after="One big order moved to next week." /></div></Show>
          <Show name="DecisionBar" wide tall={66}><DecisionBar status="You can undo for 20 seconds after sending."><Button size="lg">Don't send</Button><Button size="lg">Edit first</Button><Button size="lg">Send to 8 people</Button></DecisionBar></Show>
        </Group>
        <Group title="Agent">
          <Show name="AgentHeader · on" wide tall={84}><AgentHeader name="Monday sales brief" status="live" line="Next run Mon 28 Dec at 09:00 · version 3" canAdvance allPaused={false} {...headActs} /></Show>
          <Show name="AgentHeader · stopped" wide tall={84}><AgentHeader name="Daily support digest" status="stopped" line="Nothing was sent · version 2" canAdvance allPaused={false} {...headActs} /></Show>
          <Show name="RunList"><RunList runs={db.runs.slice(0, 7)} onOpen={no} first="" more={soon} /></Show>
          <Show name="VersionList"><VersionList onRestore={no} rows={db.versions.sales.map((v, i) => ({ v: v.version, note: v.note, by: v.by.name, when: '11 Dec', changes: ['Runs every Monday at 08:00 instead of every Monday at 09:00'], before: 'Sales were up 6% on last week.', after: i === 1 ? 'Sales were up 6% on last week.' : 'Sales up 6%.' }))} /></Show>
          <Show name="ShareList"><ShareList runsAs="It runs with the company's accounts, whoever opens it." owner="Jordan Lee" share={sales.shares} others={db.people.slice(1, 3)} onAdd={no} onRole={no} onRemove={no} onTemplate={no} /></Show>
          <Show name="StyleOffer, StopAsking, CostLimit, ExceptionForm"><div className="grid gap-6"><StyleOffer state="offered" onLearn={no} onStop={no} /><StopAsking to="Support team (5)" until={new Date(Date.now() + 9e8).toISOString()} onAskAgain={no} /><CostLimit spent={1.2} budget={5} onSave={soon} /><ExceptionForm onSend={soon} /></div></Show>
          <Show name="DataSeen" wide><DataSeen source={SOURCES[0]} /></Show>
          <Show name="ServedFacts" wide><ServedFacts x={{ ...db.runs[0].served!, route: 'escalated:code' }} /></Show>
        </Group>
        <Group title="Connections">
          <Show name="ConnectionCard · every state" wide><ul className="grid gap-3"><ConnectionCard {...card({})} /><ConnectionCard {...card({ app: APPS[3], why: 'To read your leads', state: 'none', tools: [] })} /><ConnectionCard {...card({ app: APPS[3], why: 'To read your leads', state: 'none', asked: true, tools: [] })} /><ConnectionCard {...card({ app: APPS[1], why: 'To send it', state: 'off', owner: 'Your account' })} /><ConnectionCard {...card({ app: APPS[1], why: 'To send it', state: 'less', owner: 'Your account', tools: ['Read messages'] })} /></ul></Show>
          <Show name="AccessEditor"><AccessEditor app={APPS[0]} on={['Read sheets', 'Edit sheets']} allowed={['Find files', 'Read sheets', 'Edit sheets']} need={['Read sheets']} onChange={no} /></Show>
          <div className="grid content-start gap-6"><Show name="StageBar"><StageBar at="test" onGo={no} /></Show><Show name="Windows"><Windows /></Show></div>
          <Show name="ConnectStep · the request didn't say where the data is" wide><ConnectStep needs={[card({ app: APPS[1], why: 'To send it', need: ['Send email'], tools: ['Send email'], allowed: ['Send email'] })]} extras={[]} request="email me the numbers" where={{ value: null, options: [APPS[0], APPS[3]], onPick: no }} said={{ app: 'HubSpot', how: 'cancelled' }} onAdd={no} /></Show>
          <Show name="AuthCard" wide><div><AuthCard app={APPS[3]} owner="company" tools={['Read leads']} onDone={no} /></div></Show>
        </Group>
        <Group title="Guide">
          <Show name="TopicRow, tried, and open"><ul className="-m-4 divide-y divide-line"><TopicRow t={GUIDE[1]} done open={false} onOpen={no} onShow={no} /><TopicRow t={GUIDE[9]} done={false} open onOpen={no} onShow={no} /></ul></Show>
        </Group>
        <Group title="Library">
          <Show name="TemplateRow, and one from your team" wide><ul className="-m-4 divide-y divide-line">{[db.templates[0], db.templates.at(-1)!].map((t) => <TemplateRow key={t.id} t={t} runs="Every Monday at 09:00" source="Sales 2026 sheet" onOpen={no} />)}</ul></Show>
        </Group>
        <Group title="Settings">
          <Show name="ThemePicker"><ThemePicker value={theme} onChange={setTheme} /></Show>
          <Show name="InviteBar"><InviteBar onInvite={soon} /></Show>
          <Show name="NotifyGrid"><NotifyGrid value={db.me.notifications} ready={['email', 'slack']} onChange={no} /></Show>
          <Show name="SetupList"><SetupList steps={db.workspace.setup.slice(2, 7)} onOpen={no} onDone={no} /></Show>
          <Show name="ConnectionRow · connected, signed out, not connected" wide><ul className="divide-y divide-line"><ConnectionRow app={APPS[0]} tools={['Read sheets']} used={['Monday sales brief']} st="on"></ConnectionRow><ConnectionRow app={APPS[1]} tools={['Send email']} used={[]} st="off"><Button look="main">Reconnect</Button></ConnectionRow><ConnectionRow app={APPS[3]} tools={[]} used={[]} st="none" ask="Priya Nair asked for this, for a new leads digest."><Button look="main">Connect</Button></ConnectionRow></ul></Show>
          <Show name="ChannelRow" wide><List>{([['email', true, db.me.email], ['slack', true, 'U04SAMPLE1'], ['teams', false, null]] as const).map(([kind, connected, detail]) => <ChannelRow key={kind} c={{ kind, offered: true, connected, detail }} onConnect={soon} onDisconnect={no} />)}</List></Show>
          <Show name="PeopleTable" wide><PeopleTable people={db.people} me={db.me.id} onRole={no} onTakeBack={no} /></Show>
          <Show name="PolicyRow, LimitRow" wide><ul className="divide-y divide-line"><PolicyRow title="Send something" hint="Affects 4 agents." value="ask" onChange={no} /><PolicyRow title="Delete something" hint="No agent does this yet." value="block" onChange={no} /><LimitRow title="Too many people at once" hint="No approval gets past this."><Badge>20 people</Badge></LimitRow></ul></Show>
          <Show name="RuleRow, RuleTester"><ul className="mb-4 divide-y divide-line">{db.workspace.rules.slice(1).map((r) => <RuleRow key={r.id} r={r} onChange={no} />)}</ul><RuleTester onTry={async (text) => [{ text, rule: null }, { text: '', rule: 'Personal data' }]} /></Show>
          <Show name="PauseAll"><PauseAll paused={null} onPause={no} onResume={no} /></Show>
          <Show name="PauseAll · paused"><PauseAll paused={{ by: db.people[0], at: new Date().toISOString(), reason: 'Checking the stock numbers' }} onPause={no} onResume={no} /></Show>
          <Show name="LogTable" wide><LogTable rows={db.audit.slice(0, 4)} onOpen={no} /></Show>
        </Group>
        <Group title="Platform">
          <Show name="TotalFigures" wide><TotalFigures t={{ requests: 1840, sessions: 212, cost: 0.92, reference: 3.71, saved: 2.79, hit: 0.86, ms: 1340, errors: 4 }} /></Show>
          <Show name="CostByAgent" wide><CostByAgent agents={agents} onOpen={no} /></Show>
          <Show name="CallTable" wide><CallTable rows={db.ledger.slice(3, 9).map(callFrom)} from={() => 'Monday sales brief'} onOpen={no} /></Show>
          <Show name="EngineRow"><ul className="divide-y divide-line">{engines.map((e) => <EngineRow key={e.name} e={e} />)}</ul></Show>
          <Show name="RoutingList"><RoutingList on={['balanced', 'cost']} onChange={no} /></Show>
          <Show name="KeyTable" wide><KeyTable keys={db.keys} onRevoke={no} /></Show>
          <Show name="SecretBox"><SecretBox secret="sk-lmn-sample-0000" /></Show>
        </Group>
        <Group title="Sign-in"><Show name="SignInCard"><div className="flex justify-center py-4"><SignInCard onIn={no} /></div></Show><Show name="WelcomeCard"><div className="flex justify-center py-4"><WelcomeCard name="Jordan Lee" onDone={no} /></div></Show><Show name="JoinCard"><div className="flex justify-center py-4"><JoinCard domain="company.com" onJoin={async () => null} onAlone={no} /></div></Show></Group>
      </main>
    </div></Store.Provider>
  )
}
