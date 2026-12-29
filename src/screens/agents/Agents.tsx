import { Bot, Plus } from 'lucide-react'
import { link } from '../../model/nav'
import { when } from '../../model/schedule'
import { act, useStore } from '../../model/store'
import { AgentMark } from '../../parts/AgentMark'
import { Page, PageHead } from '../../parts/Page'
import { type Status, nextRun, statusOf, statusWord } from '../../parts/status'
import { Badge, Button, Empty, Table } from '../../ui'

/** Most urgent first: the ones that stopped, then the ones waiting for a person. */
export const rank: Record<Status, number> = { stopped: 0, waiting: 1, working: 2, live: 3, paused: 4 }
const name = 'press font-medium text-ink underline-offset-4 hover:underline'

/** Every agent and unfinished draft, with what each is doing and when it runs next. */
export function Agents() {
  const s = useStore(), rows = s.agents.map((a) => ({ a, status: statusOf(s, a) })).sort((x, y) => rank[x.status] - rank[y.status])
  const drafts = s.drafts.filter((d) => d.reason === 'new' && d.id !== 'practice')
  return (
    <Page wide>
      <PageHead title="Agents" hint="Everything that runs for you, and what is still being built." aside={<Button look="main" icon={Plus} onClick={act.newAgent}>New agent</Button>} />
      {rows.length || drafts.length ? (
        <Table label="Agents" head={['Name', 'Status', 'Schedule', 'Next run', 'Owner']}>
          {rows.map(({ a, status }) => (
            <tr key={a.id}>
              <td><a {...link('agent-' + a.id)} className={name}>{a.plan.name}</a></td>
              <td className="whitespace-nowrap"><span className="inline-flex items-center gap-2"><AgentMark status={status} named={false} />{statusWord[status]}</span></td>
              <td className="text-muted">{when(a.plan.schedule)}</td>
              <td className="text-muted">{status === 'stopped' ? 'Nothing was sent' : nextRun(s, a).replace(/^Next run /, '')}</td>
              <td className="whitespace-nowrap text-muted">{a.owner.name}</td>
            </tr>
          ))}
          {drafts.map((d) => (
            <tr key={d.id}>
              <td><a {...link('draft-' + d.id)} className={name}>{d.plan.name}</a></td>
              <td><Badge>Draft</Badge></td>
              <td className="text-muted">{when(d.plan.schedule)}</td>
              <td className="text-muted">Not turned on</td>
              <td className="whitespace-nowrap text-muted">{s.me.name}</td>
            </tr>
          ))}
        </Table>
      ) : <Empty icon={Bot} title="No agents yet" action={<Button look="main" onClick={act.newAgent}>New agent</Button>}>Describe a job in your own words{__LATER__ && ', or start from a template'}.</Empty>}
    </Page>
  )
}
