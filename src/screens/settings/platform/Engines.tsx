import { Check, CircleAlert, TriangleAlert } from 'lucide-react'
import type { Schemas } from '../../../api/client'
import { type Engine, partlyUp } from '../../../api/inferstack'
import { count, uptime, usd } from '../../../model/format'
import { ROUTING } from '../../../model/plan'
import { act, isOff, useStore } from '../../../model/store'
import { Badge, Facts, List, Notice, Section, Switch } from '../../../ui'
import { SettingRow } from '../rows'

type Policy = Schemas['RoutingPolicy']
export const EngineRow = ({ e }: { e: Engine }) => (
  <SettingRow title={e.model} hint={[`${e.name}${e.tier && e.tier !== e.name ? `, ${e.tier}` : ''}`, e.precision, e.context && `reads up to ${count(e.context)} tokens`, e.hourly_cost_usd && `${usd(e.hourly_cost_usd)} an hour`, e.score && `scored ${e.score}`, partlyUp(e) && `${e.copies!.up} of ${e.copies!.of} copies answer`, !e.up && e.error].filter(Boolean).join(' · ')}>
    {partlyUp(e) ? <Badge tone="wait" icon={TriangleAlert}>Partly up</Badge> : e.up ? <Badge icon={Check}>Ready</Badge> : <Badge tone="stop" icon={CircleAlert}>Not answering</Badge>}
  </SettingRow>
)
/** Which choices people get in Advanced. At least one always stays on. */
export const RoutingList = ({ on, onChange }: { on: Policy[]; onChange: (p: Policy[]) => void }) => (
  <List>{(Object.keys(ROUTING) as Policy[]).map((p) => <SettingRow key={p} title={ROUTING[p].name} hint={`${ROUTING[p].hint}.`}><Switch label={`Allow ${ROUTING[p].name}`} on={on.includes(p)} disabled={on.length === 1 && on.includes(p)} onChange={(v) => onChange(v ? [...on, p] : on.filter((x) => x !== p))} /></SettingRow>)}</List>
)
export function EnginesPage() {
  const s = useStore(), E = s.engines, down = E.data.filter((e) => !e.up), unknown = E.status === 'unknown'
  return <>
    {unknown && <Notice tone="stop" icon={CircleAlert} title="The engines can't be reached">Lumenar got no answer about them, so nobody can say here which ones work. This page keeps asking.</Notice>}
    {down.length > 0 && <Notice tone="stop" icon={CircleAlert} title={down.length === E.data.length ? 'No engine is answering' : `${down.map((e) => e.model).join(' and ')} ${down.length > 1 ? "aren't" : "isn't"} answering`}>{down.length === E.data.length ? 'If the machine was just switched on, this takes a few minutes.' : 'Work goes to the other engine in the meantime.'}</Notice>}
    {!unknown && <Section title="Engines">{E.data.length ? <List>{E.data.map((e) => <EngineRow key={e.name} e={e} />)}</List> : <p className="text-muted">No engine is set up on the server yet.</p>}</Section>}
    {__LATER__ && !isOff(s, 'policies') && <Section title="What agents may use"><RoutingList on={s.workspace.routing} onChange={(routing) => void act.rules({ routing })} /></Section>}
    {E.version && <Section title="Gateway"><Facts rows={[['Version', E.version], ['Running for', uptime(E.uptime_s)], ...(E.policy ? [['Without a choice', ROUTING[E.policy as Policy]?.name ?? E.policy] as [string, string]] : [])]} /></Section>}
  </>
}
