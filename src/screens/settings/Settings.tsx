import { Lock } from 'lucide-react'
import type { ComponentType } from 'react'
import { isSettings, pageOf } from '../../model/settings'
import { go, isAdmin, isAlone, isOff, mayOpen, noAdmin, useStore } from '../../model/store'
import { Page, PageHead } from '../../parts/Page'
import { NotBuilt } from '../../shell/Boot'
import { Button, Empty } from '../../ui'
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
  audit: [Audit, __LATER__ ? 'Everything agents and people did, in plain words.' : 'When agents ran, and what people did with agents, approvals and company settings. What is private to a person is never listed.'],
  engines: [EnginesPage, __LATER__ ? 'The models on your servers, and which of them agents may use.' : 'The models on your servers, and whether they answer.'],
  usage: [Usage, 'What the models cost, and what reusing earlier work saved.'],
  requests: [Requests, 'Every call to a model: which engine took it, how long it took and what it cost.'],
  keys: [Keys, 'For your own software that calls the models. Agents in Lumenar never need one.'],
}
export function Settings({ page }: { page: string }) {
  const s = useStore(), info = pageOf(page)!, [Body, hint] = PAGES[page], none = noAdmin(s)
  return (
    <Page wide={!isSettings(page)}>
      <PageHead title={info.label} hint={none && page === 'my-connections' ? 'Accounts only you use.' : hint} />
      {info.company && isAlone(s) ? <Empty icon={Lock} title="You work on your own">This page is for companies, where several people use Lumenar.</Empty>
        : info.admin && !isAdmin(s) && none ? <Empty icon={Lock} title="This page needs an admin" action={<Button onClick={() => go('my-rules')}>Open My rules</Button>}>{none} Until then the usual safety rules apply, and you can set your own.</Empty>
        : info.admin && !isAdmin(s) ? <Empty icon={Lock} title="Only admins can see this">Ask an admin if you need something changed here.</Empty>
        : !mayOpen(s, info) ? <Empty icon={Lock} title="Only whoever runs this server can see this">It is about the models that everyone here shares.</Empty> : isOff(s, page) ? <NotBuilt /> : <Body />}
    </Page>
  )
}
