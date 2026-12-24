import { Lock } from 'lucide-react'
import type { ComponentType } from 'react'
import { SETTINGS } from '../../model/data'
import { act, go, isAdmin, useStore } from '../../model/store'
import { Page, PageHead } from '../../parts/Page'
import { Button, Empty, Select } from '../../ui'
import { Audit, Health } from './Activity'
import { Exceptions, Pause, Policies, Rules } from './Safety'
import { Connections, MyConnections } from './Connections'
import { Models, People, Setup } from './Setup'
import { Preferences } from './You'

const PAGES: Record<string, [body: ComponentType, hint: string]> = {
  preferences: [Preferences, 'How Lumenar looks, and when it tells you things.'],
  'my-connections': [MyConnections, 'Accounts only you use. Company sources are managed by your admin.'],
  setup: [Setup, 'Check these once. You can come back at any time.'],
  connections: [Connections, 'What the company has connected. Each agent then gets only the part it needs.'],
  models: [Models, 'Which open models your agents may use.'],
  people: [People, 'Who can use Lumenar, and what they can do.'],
  policies: [Policies, "These rules apply to every agent. Owners can't switch them off, not even in Advanced."],
  rules: [Rules, 'Taken out before anything is stored or sent to the AI. Whole columns go first, then patterns in the text.'],
  exceptions: [Exceptions, 'People asking to use data that a rule holds back.'],
  pause: [Pause, 'Stops every agent at once. Scheduled runs are skipped until you resume.'],
  audit: [Audit, 'Everything agents and people did, in plain words.'],
  health: [Health, 'Everything runs on your own hardware.'],
}
export function Settings({ page }: { page: string }) {
  const s = useStore(), admin = isAdmin(s), groups = SETTINGS.map((g) => ({ ...g, pages: g.pages.filter((p) => admin || !p.admin) })).filter((g) => g.pages.length)
  const info = SETTINGS.flatMap((g) => g.pages).find((p) => p.id === page)!, [Body, hint] = PAGES[page], waiting = s.exc.filter((x) => x.st === 'waiting').length
  return (
    <div className="flex min-h-0 flex-1 max-md:flex-col">
      <nav aria-label="Settings" className="fades w-56 shrink-0 overflow-y-auto border-r border-line px-3 py-4 max-md:hidden">
        {groups.map((g) => (
          <div key={g.group} className="mb-6"><h2 className="px-3 pb-1 text-sm font-normal tracking-normal text-faint">{g.group}</h2>
            {g.pages.map((p) => <button key={p.id} type="button" aria-current={p.id === page ? 'page' : undefined} onClick={() => go(p.id)} className="press flex h-8 w-full items-center justify-between rounded-ctl px-3 text-muted hover:text-ink aria-[current=page]:bg-layer2 aria-[current=page]:font-medium aria-[current=page]:text-ink">{p.label}{p.id === 'exceptions' && waiting > 0 && <span className="text-xs" aria-label={`${waiting} waiting`}>{waiting}</span>}</button>)}
          </div>
        ))}
      </nav>
      <div className="border-b border-line p-2 md:hidden"><Select label="Settings page" className="w-full" value={page} onChange={go} options={groups.flatMap((g) => g.pages.map((p) => ({ v: p.id, l: p.label, d: g.group })))} /></div>
      <Page key={page}>
        <PageHead title={info.label} hint={hint} />
        {info.admin && !admin ? <Empty icon={Lock} title="Only admins can see this" action={<Button onClick={() => act.patch((x) => { x.viewAs = 'admin' })}>View as admin</Button>}>In this sample you can switch between the two views.</Empty> : <Body />}
      </Page>
    </div>
  )
}
