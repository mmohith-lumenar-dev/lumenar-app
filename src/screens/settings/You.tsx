import { Monitor, Moon, Sun } from 'lucide-react'
import { act, useStore } from '../../model/store'
import type { State, Theme } from '../../model/types'
import { Button, Input, List, Section, Segmented, Switch, Table, Checkbox } from '../../ui'
import { SettingRow } from './rows'

export const ThemePicker = ({ value, onChange }: { value: Theme; onChange: (t: Theme) => void }) => <Segmented label="Theme" value={value} onChange={onChange} options={[{ v: 'Light', l: 'Light', icon: Sun }, { v: 'Dark', l: 'Dark', icon: Moon }, { v: 'System', l: 'System', icon: Monitor }]} />

const KINDS = [['appr', 'Something needs your yes'], ['fail', 'An agent stopped'], ['res', 'A copy of each result']] as const
const PLACES = [['email', 'Email'], ['slack', 'Slack'], ['teams', 'Teams']] as const
export const NotifyGrid = ({ value, onChange }: { value: State['notify']; onChange: (k: 'appr' | 'fail' | 'res', p: 'email' | 'slack' | 'teams', on: boolean) => void }) => (
  <Table label="Where to tell you" head={['Tell me when', 'In the app', ...PLACES.map((p) => p[1])]}>
    {KINDS.map(([k, l]) => <tr key={k}><td>{l}</td><td><Checkbox label={`${l}: in the app`} on disabled onChange={() => {}} /></td>{PLACES.map(([p, n]) => <td key={p}><Checkbox label={`${l}: ${n}`} on={value[k][p]} onChange={(on) => onChange(k, p, on)} /></td>)}</tr>)}
  </Table>
)
export function Preferences() {
  const s = useStore(), n = s.notify
  return <>
    <Section title="Appearance"><List><SettingRow title="Theme" hint="System follows your computer."><ThemePicker value={s.theme} onChange={(t) => act.patch((x) => { x.theme = t })} /></SettingRow></List></Section>
    <Section title="Notifications">
      <NotifyGrid value={n} onChange={(k, p, on) => act.patch((x) => { x.notify[k][p] = on })} />
      <List>
        <SettingRow title="Weekly digest by email" hint="What your agents did, every Friday."><Switch label="Weekly digest by email" on={n.digest} onChange={(on) => act.patch((x) => { x.notify.digest = on })} /></SettingRow>
        <SettingRow title="Quiet hours" hint="Questions wait until the morning, unless an agent is marked urgent."><div className="flex items-center gap-2">{(['from', 'to'] as const).map((k) => <Input key={k} type="time" aria-label={`Quiet hours ${k}`} className="w-auto! text-sm" value={n[k]} onChange={(e) => act.patch((x) => { x.notify[k] = e.target.value })} />)}</div></SettingRow>
      </List>
    </Section>
    <Section title="Help and sample data"><List><SettingRow title="The tour" hint="Five short stops. The Guide has every feature."><Button onClick={() => act.tour(0)}>Take the tour again</Button></SettingRow><SettingRow title="Start again" hint="Puts every agent, approval and setting back to how it was."><Button onClick={() => { const before = structuredClone(s); act.reset(); act.say('Everything is back to the sample data.', () => act.patch((x) => { Object.assign(x, before) })) }}>Reset</Button></SettingRow></List></Section>
  </>
}

