import { useQuery } from '@tanstack/react-query'
import { Monitor, Moon, Sun } from 'lucide-react'
import { useState } from 'react'
import type { Schemas } from '../../api/client'
import { demo } from '../../api/demo'
import { Q } from '../../api/queries'
import { type Theme, act, hasTour, useStore, words } from '../../model/store'
import { Button, Field, Input, List, Section, Segmented, Switch, Table, Checkbox } from '../../ui'
import { SettingRow } from './rows'

export const ThemePicker = ({ value, onChange }: { value: Theme; onChange: (t: Theme) => void }) => <Segmented label="Theme" value={value} onChange={onChange} options={[{ v: 'Light', l: 'Light', icon: Sun }, { v: 'Dark', l: 'Dark', icon: Moon }, { v: 'System', l: 'System', icon: Monitor }]} />

const KINDS = [['approval', 'Something needs your yes'], ['stopped', 'An agent stopped'], ['result', 'A result is ready']] as const
const PLACES = [['email', 'Email'], ['slack', 'Slack'], ['teams', 'Teams']] as const
type Notify = Schemas['Notifications']
type Place = (typeof PLACES)[number][0]
type Channel = Schemas['NotificationChannels']['data'][number]
/** `ready`: where this person can be reached. Something already ticked can always be unticked. */
export const NotifyGrid = ({ value, ready, onChange }: { value: Notify; ready: Place[]; onChange: (k: (typeof KINDS)[number][0], p: Place, on: boolean) => void }) => (
  <Table label="Where to tell you" head={['Tell me when', 'In the app', ...PLACES.map((p) => p[1])]}>
    {KINDS.map(([k, l]) => <tr key={k}><td>{l}</td><td><Checkbox label={`${l}: in the app`} on disabled onChange={() => {}} /></td>{PLACES.map(([p, n]) => <td key={p}><Checkbox label={`${l}: ${n}`} on={value[k].includes(p)} disabled={!value[k].includes(p) && !ready.includes(p)} onChange={(on) => onChange(k, p, on)} /></td>)}</tr>)}
  </Table>
)
const SETUP = {
  email: { name: 'Email', off: 'Your IT team has not turned on email notifications.', on: (d: string | null) => `To ${d}` },
  slack: { name: 'Slack', off: 'Your IT team has not connected Slack.', on: (d: string | null) => `To member ID ${d}`, field: 'Slack member ID', hint: 'In Slack, open your profile, choose the three dots and then "Copy member ID".' },
  teams: { name: 'Teams', off: "Teams isn't available on this server.", on: () => 'To the workflow link you gave. It is never shown again.', field: 'Teams workflow link', hint: 'In Teams, make a workflow that starts "When a webhook request is received", and copy its link.' },
}
/** One place outside the app. Slack and Teams need something from the person first. */
export function ChannelRow({ c, onConnect, onDisconnect }: { c: Channel; onConnect: (to: string) => Promise<void>; onDisconnect: () => void }) {
  const [to, setTo] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false), x = SETUP[c.kind]
  const save = async () => {
    if (!to.trim()) return setErr(`Enter your ${'field' in x ? x.field : x.name} first.`)
    setBusy(true)
    try { await onConnect(to.trim()); setTo('') } catch (e) { setErr(words(e)) }
    setBusy(false)
  }
  if (c.connected || !c.offered || !('field' in x)) return <SettingRow title={x.name} hint={c.offered ? x.on(c.detail) : x.off}>{c.connected && c.kind !== 'email' && <Button size="sm" aria-label={`Disconnect ${x.name}`} onClick={onDisconnect}>Disconnect</Button>}</SettingRow>
  return (
    <li className="px-4 py-4">
      <form noValidate className="flex flex-wrap items-start gap-2" onSubmit={(e) => { e.preventDefault(); if (!busy) void save() }}>
        <div className="min-w-52 flex-1"><Field label={x.field} error={err} hint={x.hint}>{(p) => <Input {...p} autoComplete="off" spellCheck={false} value={to} onChange={(e) => { setTo(e.target.value); setErr('') }} />}</Field></div>
        <Button type="submit" className="md:mt-6.5" aria-label={`Connect ${x.name}`} aria-busy={busy || undefined}>Connect</Button>
      </form>
    </li>
  )
}
function YourName() {
  const s = useStore(), [name, setName] = useState(s.me.name), now = name.trim()
  return <li className="px-4 py-4"><form className="flex flex-wrap items-end gap-2" onSubmit={async (e) => { e.preventDefault(); await act.updateMe({ name: now }); act.say('Your name is changed.') }}><div className="min-w-52 flex-1"><Field label="Your name">{(p) => <Input {...p} autoComplete="name" maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />}</Field></div><Button type="submit" disabled={!now || now === s.me.name}>Save</Button></form></li>
}
export function Preferences() {
  const s = useStore(), ch = useQuery(Q.channels), places = ch.data?.data ?? [], ready = ch.data ? places.filter((c) => c.offered && c.connected).map((c) => c.kind) : ['email' as const], mail = ready.includes('email'), n = s.me.notifications, set = (x: Partial<Notify>) => void act.updateMe({ notifications: { ...n, ...x } })
  return <>
    <Section title="You"><List><YourName /></List></Section>
    <Section title="Appearance"><List><SettingRow title="Theme" hint="System follows your computer."><ThemePicker value={s.theme} onChange={(t) => act.look((u) => { u.theme = t })} /></SettingRow></List></Section>
    <Section title="Notifications">
      <NotifyGrid value={n} ready={ready} onChange={(k, p, on) => set({ [k]: on ? [...n[k], p] : n[k].filter((x) => x !== p) })} />
      {places.length > 0 && <List>{places.map((c) => <ChannelRow key={c.kind} c={c} onConnect={(to) => act.connectChannel(c.kind as 'slack' | 'teams', to)} onDisconnect={() => void act.disconnectChannel(c.kind as 'slack' | 'teams')} />)}</List>}
      <List>
        <SettingRow title="Weekly digest by email" hint="What your agents did, every Friday."><Switch label="Weekly digest by email" on={n.weekly_digest} disabled={!mail && !n.weekly_digest} onChange={(weekly_digest) => set({ weekly_digest })} /></SettingRow>
        <SettingRow title="Quiet hours" hint={`Messages outside the app wait until these hours are over. The same time twice means no quiet hours.${ch.data ? ` In ${ch.data.time_zone.replaceAll('_', ' ')} time.` : ''}`}><div className="flex items-center gap-2">{([['quiet_from', 'from'], ['quiet_to', 'to']] as const).map(([k, l]) => <Input key={k + n[k]} type="time" aria-label={`Quiet hours ${l}`} className="w-auto! text-sm" defaultValue={n[k]} onBlur={(e) => e.target.value && e.target.value !== n[k] && set({ [k]: e.target.value })} />)}</div></SettingRow>
      </List>
    </Section>
    <Section title="Help"><List>{hasTour(s) && <SettingRow title="The tour" hint="Five short stops. Docs have every feature."><Button onClick={() => act.tour(0)}>Take the tour again</Button></SettingRow>}{demo && <SettingRow title="Reset the sample data" hint="Puts every agent, approval and setting back to how it was."><Button onClick={async () => { demo!.reset(); await act.refreshAll(); act.say('Everything is back to the sample data.') }}>Reset</Button></SettingRow>}</List></Section>
  </>
}

