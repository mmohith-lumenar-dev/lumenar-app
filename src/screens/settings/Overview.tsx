import { ChevronRight, CircleAlert, Info } from 'lucide-react'
import { useState } from 'react'
import { demo } from '../../api/demo'
import { link } from '../../model/nav'
import { DIRECTORY } from '../../model/settings'
import { type State, act, isAdmin, formedOf, isAlone, isOff, mayJoin, mayOpen, noAdmin, useStore, workspaceOf } from '../../model/store'
import { Page, PageHead } from '../../parts/Page'
import { PauseDialog } from '../../shell/PauseAll'
import { Button, List, Notice, Section, Segmented } from '../../ui'
import { LeaveDialog } from './Leave'
import { SettingRow } from './rows'

/** Only what this person can open. Someone who works alone has no colleagues to manage and no servers to run. */
export const groupsFor = (s: State) => DIRECTORY.map((g) => ({ group: g.group === 'Company' && isAlone(s) ? 'Safety' : g.group, pages: g.pages.filter((p) => mayOpen(s, p)) })).filter((g) => g.pages.length)
/** Everything that isn't the chat, on one page, each with a line that says what it is for. */
export function Overview() {
  const s = useStore(), [ask, setAsk] = useState(false), [leaving, setLeaving] = useState(false), [no, setNo] = useState<string | null>(null), join = mayJoin(s.me), work = workspaceOf(s.me), formed = formedOf(s.me), none = noAdmin(s)
  return (
    <Page>
      <PageHead title="Settings" hint={`${s.me.name}, ${s.me.email}${work ? `. ${isAlone(s) ? 'You work on your own.' : `You work in ${work.name}.`}` : ''}`} aside={<Button onClick={act.signOut}>Sign out</Button>} />
      {join && <div className="grid gap-3"><Notice icon={ChevronRight} title={`You can work with others at ${join}`} action={<Button size="sm" onClick={async () => setNo(await act.join(join))}>Join {join}</Button>}>This is possible until you have made something or agreed to the privacy notice.</Notice>{no && <div role="alert"><Notice tone="stop" icon={CircleAlert} title={no} /></div>}</div>}
      {none && <Notice icon={Info} title={none}>Until then the usual safety rules apply, and you set your own under My rules. Nobody can invite people or change company rules yet.</Notice>}
      {groupsFor(s).map((g) => (
        <Section key={g.group} title={g.group}>
          <ul className="grid overflow-hidden rounded-card border border-line bg-canvas md:grid-cols-2 [&>li]:border-line [&>li]:not-first:border-t md:[&>li]:nth-[2]:border-t-0 md:[&>li]:even:border-l md:[&>li:last-child:nth-child(odd)]:col-span-2">
            {g.pages.map((p) => <li key={p.id}><a {...link(p.id)} className="press block h-full px-4 py-3 -outline-offset-2"><span className="block font-medium">{p.label}</span><span className="block text-sm text-muted">{p.hint}</span></a></li>)}
          </ul>
        </Section>
      ))}
      {isAdmin(s) && !isOff(s, 'policies') && <div data-tour="status"><Section title="Stop everything"><List>
        <SettingRow title={s.workspace.paused ? 'All agents are paused' : 'Pause all agents'} hint={s.workspace.paused ? 'Nothing runs and nothing is sent.' : 'For emergencies. Nothing runs and nothing is sent until you resume.'}>{s.workspace.paused ? <Button onClick={act.resumeAll}>Resume all</Button> : <Button onClick={() => setAsk(true)}>Pause all</Button>}</SettingRow>
      </List></Section></div>}
      {formed && <Section title="Your company"><List><SettingRow title={`Leave ${formed}`} hint="You go on by yourself, with everything you made."><Button onClick={() => setLeaving(true)}>Leave</Button></SettingRow></List></Section>}
      {demo && <Section title="This sample"><List><SettingRow title="View the sample as" hint="Members don't see company settings."><Segmented label="View the sample as" value={s.me.role} onChange={(v) => { demo!.viewAs(v); void act.refreshAll() }} options={[{ v: 'admin', l: 'Admin' }, { v: 'member', l: 'Member' }]} /></SettingRow></List></Section>}
      {formed && <LeaveDialog open={leaving} company={formed} onClose={() => setLeaving(false)} onLeave={act.leaveCompany} />}
      <PauseDialog open={ask} onClose={() => setAsk(false)} alone={isAlone(s)} onPause={act.pauseAll} />
    </Page>
  )
}
