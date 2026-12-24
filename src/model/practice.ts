/* The practice agent of the tour. It lives only in this page, on sample data, whatever the real workspace holds. */
import type { Schemas } from '../api/client'
import type { Place } from './guide'
import { APPS, PAST, SOURCES, TEAMS } from './samples'
import { ZONE, runDays } from './schedule'

export const PRACTICE = 'practice'
type Kind = NonNullable<Place['practice']>
type World = { sources: Schemas['Source'][]; teams: Schemas['Team'][]; apps: Schemas['App'][]; connections: Schemas['Connection'][] }

export const practiceWorld = (kind: Kind): World => ({
  sources: SOURCES, teams: TEAMS,
  apps: APPS.map(({ tools, ...a }) => ({ ...a, approved_tools: null, tools: tools.map((t) => ({ name: t.name, does: t.does, rule: t.does === 'look' ? 'free' as const : t.policy === 'delete' ? 'block' as const : 'ask' as const })) })),
  // On the Connect stop one app is missing on purpose, to show what connecting looks like.
  connections: [{ id: 'p-mail', app_id: 'mail', owner: null, tools: ['Send email'], status: 'on' }, ...(kind === 'connect' ? [] : [{ id: 'p-drive', app_id: 'drive', owner: null, tools: ['Find files', 'Read sheets'], status: 'on' as const }])],
})
export function practiceDraft(kind: Kind): Schemas['Draft'] {
  const connect = kind === 'connect', source = connect ? 's-hubspot' : 's-sales', past = PAST[source], asks = kind === 'plan', tested = kind === 'test' || kind === 'ready'
  const plan: Schemas['Plan'] = {
    name: 'Practice agent', schedule: { days: ['mon'], time: '09:00', timezone: ZONE }, source_id: source, write: 'Write a short summary', sends: true, recipients: { team_id: asks ? null : connect ? 't-me' : 't-sales', extra: [] }, only_if: null, instructions: null,
    routing: 'balanced', engine: null, budget_usd: null, empty_case: kind === 'ready' ? past.empty.options[0] : null, cases: [], customised_by: {},
    uses: [...(connect ? [] : [{ connection_id: 'p-drive', app_id: 'drive', tools: ['Read sheets'], extra: false }]), { connection_id: 'p-mail', app_id: 'mail', tools: ['Send email'], extra: false }],
  }
  const now = new Date().toISOString(), s = SOURCES.find((x) => x.id === source)!
  const run = (day: Date, i: number): Schemas['Run'] => ({
    id: 'practice-' + i, agent_id: null, trigger: 'test', status: 'done', created_at: now, finished_at: now, period: day.toISOString().slice(0, 10), read: { source_id: s.id, source_name: s.name, rows: s.rows }, held_back: { rows: s.held_rows, columns: ['Customer email'], rule: s.rule },
    output: past.past[i], approval: { state: 'not_needed', by: null, at: null }, delivery: { state: 'test', people: null }, error: null, attempts: [now], served: null,
  })
  return {
    id: PRACTICE, request: connect ? 'Every Monday at 9, list new leads from HubSpot and send them to me.' : "Every Monday at 9, pull last week's sales, write a short summary and email it to my team.", agent_id: null, reason: 'new', plan, guessed: ['source_id', 'write'],
    questions: asks ? ['recipients'] : [], blockers: asks ? ['1 question left'] : connect ? ["HubSpot isn't connected yet"] : [], check: { result: 'ask', reason: null, addresses: [] }, changes: [], preview: past.past[0],
    test: tested ? { status: 'passed', runs: runDays(plan.schedule, 3, -1).map(run), empty_case: past.empty } : null,
  }
}
