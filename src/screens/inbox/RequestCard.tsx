import { CircleAlert, EyeOff } from 'lucide-react'
import type { App } from '../../model/rules'
import { ApproveTools, WhereNotice } from '../../parts/AddDialog'
import { DecisionBar } from '../../parts/Decide'
import { Button, Facts, Fold, Notice } from '../../ui'
import { CardFrame } from './ApprovalCard'

type Verdict = 'allowed_once' | 'allowed' | 'declined'
/** Someone wants an agent to use data that a rule holds back. */
export const ExceptionRequest = ({ who, agent, rule, why, onDecide }: { who: string; agent: string; rule: string; why: string; onDecide: (v: Verdict) => unknown }) => (
  <CardFrame agent={agent} title={`${who} asks to use held-back data`} bar={
    <DecisionBar status="Your answer goes in the audit log."><Button size="lg" onClick={() => onDecide('declined')}>Decline</Button><Button size="lg" onClick={() => onDecide('allowed')}>Allow for this agent</Button><Button size="lg" onClick={() => onDecide('allowed_once')}>Allow once</Button></DecisionBar>
  }>
    <Notice tone="wait" icon={EyeOff} title={rule}>This rule normally keeps the data away from the AI.</Notice>
    <Facts rows={[['Asked by', who], ['For', agent], ['Reason', `"${why}"`]]} />
  </CardFrame>
)
/** Someone asks for an app, plugin or MCP server. New tools are read and ticked here before anyone can use them. */
export const ConnectRequest = ({ who, why, app, approve, blocked, on, onChange, onYes, onNo }: { who: string; why: string; app: App; approve: boolean; blocked: string[]; on: string[]; onChange: (t: string[]) => void; onYes: () => unknown; onNo: () => unknown }) => (
  <CardFrame agent="Connections" title={approve ? `Let people use ${app.name}?` : `Connect ${app.name} for the company?`} bar={<DecisionBar status="They can keep building while they wait."><Button size="lg" onClick={onNo}>Decline</Button><Button size="lg" disabled={approve && !on.length} onClick={onYes}>{approve ? `Approve ${on.length} tool${on.length === 1 ? '' : 's'}` : 'Connect it'}</Button></DecisionBar>}>
    <Facts rows={[['Asked by', who], ['For', why], ['What it is', app.host ? `${app.description} · ${app.host}` : app.description]]} />
    {approve ? <ApproveTools app={app} blocked={blocked} on={on} onChange={onChange} /> : <WhereNotice app={app} />}
  </CardFrame>
)
/** An agent that stopped: what happened, whether anything was sent, and what to do next. */
export const StoppedCard = ({ agent, msg, tries, tech, onFix, onOpen }: { agent: string; msg: string; tries: string; tech: string; /** Left out when this person can't put it right. */ onFix?: () => unknown; onOpen: () => void }) => (
  <CardFrame agent={agent} title="It stopped. Nothing was sent." bar={<DecisionBar status="The schedule is still on."><Button size="lg" onClick={onOpen}>Open the agent</Button>{onFix && <Button size="lg" look="main" onClick={onFix}>Fix it</Button>}</DecisionBar>}>
    <Notice tone="stop" icon={CircleAlert} title={msg}>{tries}.</Notice>
    <Fold title="Details for your admin"><code className="block font-mono text-sm break-words">{tech}</code></Fold>
  </CardFrame>
)
