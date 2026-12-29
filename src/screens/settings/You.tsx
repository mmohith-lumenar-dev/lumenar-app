import { Monitor, Moon, Sun } from 'lucide-react'
import type { Schemas } from '../../api/client'
import { demo } from '../../api/demo'
import { type Theme, act, hasTour, useStore } from '../../model/store'
import { Button, Input, List, Section, Segmented, Switch, Table, Checkbox } from '../../ui'
import { SettingRow } from './rows'

export const ThemePicker = ({ value, onChange }: { value: Theme; onChange: (t: Theme) => void }) => <Segmented label="Theme" value={value} onChange={onChange} options={[{ v: 'Light', l: 'Light', icon: Sun }, { v: 'Dark', l: 'Dark', icon: Moon }, { v: 'System', l: 'System', icon: Monitor }]} />

const KINDS = [['approval', 'Something needs your yes'], ['stopped', 'An agent stopped'], ['result', 'A copy of each result']] as const
const PLACES = [['email', 'Email'], ['slack', 'Slack'], ['teams', 'Teams']] as const
type Notify = Schemas['Notifications']
export const NotifyGrid = ({ value, onChange }: { value: Notify; onChange: (k: (typeof KINDS)[number][0], p: (typeof PLACES)[number][0], on: boolean) => void }) => (
  <Table label="Where to tell you" head={['Tell me when', 'In the app', ...PLACES.map((p) => p[1])]}>
    {KINDS.map(([k, l]) => <tr key={k}><td>{l}</td><td><Checkbox label={`${l}: in the app`} on disabled onChange={() => {}} /></td>{PLACES.map(([p, n]) => <td key={p}><Checkbox label={`${l}: ${n}`} on={value[k].includes(p)} onChange={(on) => onChange(k, p, on)} /></td>)}</tr>)}
  </Table>
)
export function Preferences() {
  const s = useStore(), n = s.me.notifications, set = (x: Partial<Notify>) => void act.updateMe({ notifications: { ...n, ...x } })
  return <>
    <Section title="Appearance"><List><SettingRow title="Theme" hint="System follows your computer."><ThemePicker value={s.theme} onChange={(t) => act.look((u) => { u.theme = t })} /></SettingRow></List></Section>
    <Section title="Notifications">
      <NotifyGrid value={n} onChange={(k, p, on) => set({ [k]: on ? [...n[k], p] : n[k].filter((x) => x !== p) })} />
      <List>
        <SettingRow title="Weekly digest by email" hint="What your agents did, every Friday."><Switch label="Weekly digest by email" on={n.weekly_digest} onChange={(weekly_digest) => set({ weekly_digest })} /></SettingRow>
        <SettingRow title="Quiet hours" hint="Messages outside the app wait until these hours are over."><div className="flex items-center gap-2">{([['quiet_from', 'from'], ['quiet_to', 'to']] as const).map(([k, l]) => <Input key={k + n[k]} type="time" aria-label={`Quiet hours ${l}`} className="w-auto! text-sm" defaultValue={n[k]} onBlur={(e) => e.target.value && e.target.value !== n[k] && set({ [k]: e.target.value })} />)}</div></SettingRow>
      </List>
    </Section>
    <Section title="Help"><List>{hasTour(s) && <SettingRow title="The tour" hint="Five short stops. Docs have every feature."><Button onClick={() => act.tour(0)}>Take the tour again</Button></SettingRow>}{demo && <SettingRow title="Reset the sample data" hint="Puts every agent, approval and setting back to how it was."><Button onClick={async () => { demo!.reset(); await act.refreshAll(); act.say('Everything is back to the sample data.') }}>Reset</Button></SettingRow>}</List></Section>
  </>
}

