import { Lock } from 'lucide-react'
import type { ComponentType } from 'react'
import { CONSOLE, SETTINGS, isSettings } from '../../model/settings'
import { go, isAdmin, isOff, useStore } from '../../model/store'
import { Page, PageHead } from '../../parts/Page'
import { NotBuilt } from '../../shell/Boot'
import { Empty, Select } from '../../ui'
import { Audit } from './Activity'
import { Policies, Rules } from './Safety'
import { Connections, MyConnections } from './Connections'
import { People, Setup } from './Setup'
import { EnginesPage } from './platform/Engines'
import { Keys } from './platform/Keys'
import { Requests } from './platform/Requests'
import { Usage } from './platform/Usage'
import { ImportantPeople } from './ImportantPeople'
import { MyRules } from './MyRules'
import { Privacy } from './Privacy'
import { WritingStyle } from './WritingStyle'
import { Preferences } from './You'

const PAGES: Record<string, [body: ComponentType, hint: string]> = {
  preferences: [Preferences, 'How Lumenar looks, and when it tells you things.'],
  'my-connections': [MyConnections, 'Accounts only you use. Company sources are managed by your admin.'],
  privacy: [Privacy, 'What Lumenar may do with your data.'],
  'my-rules': [MyRules, 'What Lumenar may do for you with your own email, calendar and files. Company rules always come first.'],
  'writing-style': [WritingStyle, 'How your drafts sound, and what Lumenar learned about that.'],
  'important-people': [ImportantPeople, 'Lumenar always asks you before it does anything that involves them.'],
  setup: [Setup, 'Check these once. You can come back at any time.'],
  connections: [Connections, 'What the company has connected. Each agent then gets only the part it needs.'],
  people: [People, 'Who can use Lumenar, and what they can do.'],
  policies: [Policies, "These rules apply to every agent. Owners can't switch them off, not even in Advanced."],
  rules: [Rules, __LATER__ ? 'Taken out before anything is stored or sent to the AI. Whole columns go first, then patterns in the text.' : 'Numbers and secrets that are taken out of the text before the AI gets it.'],
  audit: [Audit, __LATER__ ? 'Everything agents and people did, in plain words.' : "What people did with agents, approvals and company settings. Runs that start on schedule aren't listed yet. What is private to a person is never listed."],
  engines: [EnginesPage, __LATER__ ? 'The models on your servers, and which of them agents may use.' : 'The models on your servers, and whether they answer.'],
  usage: [Usage, 'What the models cost, and what reusing earlier work saved.'],
  requests: [Requests, 'Every call to a model: which engine took it, how long it took and what it cost.'],
  keys: [Keys, 'For your own software that calls the models. Agents in Lumenar never need one.'],
}
export function Settings({ page }: { page: string }) {
  const s = useStore(), admin = isAdmin(s), groups = SETTINGS.map((g) => ({ ...g, pages: g.pages.filter((p) => admin || !p.admin) })).filter((g) => g.pages.length)
  const info = [{ id: 'connections', label: 'Connections', admin: true }, ...[...SETTINGS, ...CONSOLE].flatMap((g) => g.pages)].find((p) => p.id === page)!, [Body, hint] = PAGES[page]
  const body = (
    <Page wide={!isSettings(page)}>
      <PageHead title={info.label} hint={hint} />
      {info.admin && !admin ? <Empty icon={Lock} title="Only admins can see this">Ask an admin if you need something changed here.</Empty> : isOff(s, page) ? <NotBuilt /> : <Body />}
    </Page>
  )
  // Admin pages opened from the sidebar stand alone. Only what is under Settings gets the menu beside it.
  if (!isSettings(page)) return body
  return (
    <div className="flex min-h-0 flex-1 max-md:flex-col">
      <nav aria-label="Settings" className="fades w-56 shrink-0 overflow-y-auto border-r border-line px-3 py-4 max-md:hidden">
        {groups.map((g) => (
          <div key={g.group} className="mb-6"><h2 className="px-3 pb-1 text-sm font-normal tracking-normal text-faint">{g.group}</h2>
            {g.pages.map((p) => <button key={p.id} type="button" aria-current={p.id === page ? 'page' : undefined} onClick={() => go(p.id)} className="press flex h-8 w-full items-center justify-between rounded-ctl px-3 text-muted hover:text-ink aria-[current=page]:bg-layer2 aria-[current=page]:font-medium aria-[current=page]:text-ink">{p.label}</button>)}
          </div>
        ))}
      </nav>
      <div className="border-b border-line p-2 md:hidden"><Select label="Settings page" className="w-full" value={page} onChange={go} options={groups.flatMap((g) => g.pages.map((p) => ({ v: p.id, l: p.label, d: g.group })))} /></div>
      <div key={page} className="rise flex min-h-0 min-w-0 flex-1 flex-col">
        {body}
      </div>
    </div>
  )
}
