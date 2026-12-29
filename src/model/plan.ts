/* Saying a plan in words. Shared by the app and the mock server. */
import type { Schemas } from '../api/client'
import { type Plan, type World, appOf, audience, connOf, ownerWords, sourceOf, teamOf, toText } from './rules'
import { dayWords, when } from './schedule'

const lower = (s: string) => s[0].toLowerCase() + s.slice(1)
export const ROUTING: Record<Schemas['RoutingPolicy'], { name: string; hint: string }> = {
  balanced: { name: 'Automatic', hint: 'The cheapest model that does the job well' },
  cost: { name: 'Lowest cost', hint: 'Always the cheapest. For short, simple jobs' },
  quality: { name: 'Best quality', hint: 'Always the strongest. Costs more and takes longer' },
}
export const modelWords = (p: Pick<Plan, 'routing' | 'engine'>) => p.engine ?? ROUTING[p.routing].name

export const ifText = (o: Plan['only_if']) =>
  !o ? '' : o.field === 'rows' && o.op === 'gt' && !o.value ? 'There is something to report' : `The ${o.field === 'rows' ? 'number of rows' : 'total value'} is ${o.op === 'gt' ? 'more' : 'less'} than ${o.value.toLocaleString('en-GB')}`
export function ifNow(o: NonNullable<Plan['only_if']>, s: Pick<Schemas['Source'], 'rows' | 'total'>) {
  const v = o.field === 'rows' ? s.rows : (s.total ?? 0)
  return { v, ok: o.op === 'gt' ? v > o.value : v < o.value }
}
export const heldColumns = (s?: Schemas['Source']) => s?.columns.filter((c) => c.held).map((c) => c.name) ?? []
export const heldText = (s?: Schemas['Source']) => { const h = heldColumns(s); return h.length ? `${h.join(' and ')} held back` : '' }

/** What still has to be answered by a person. The server says the same in `questions`. */
export const openQuestions = (p: Plan): Schemas['Draft']['questions'] => [
  ...(p.schedule.days.length ? [] : ['schedule' as const]), ...(p.source_id ? [] : ['source_id' as const]), ...(p.sends && !p.recipients.team_id && !p.recipients.extra.length ? ['recipients' as const] : []),
]
export function outcomeLine(w: Pick<World, 'sources' | 'teams'>, p: Plan, asks: boolean) {
  const s = sourceOf(w, p.source_id)
  if (!s || openQuestions(p).length) return ''
  const x = p.write, what = /remind/i.test(x) ? `a reminder about ${s.topic}` : `${/list/i.test(x) ? 'a short list of' : /bullet/i.test(x) ? 'bullet points about' : /one line/i.test(x) ? 'one line about' : 'a short summary of'} ${s.topic}`
  const who = audience(w, p.recipients), to = !p.sends || who === 'only me' ? 'you get' : who === 'each customer' ? 'each customer gets' : `${who} get`
  return `${when(p.schedule)}, ${to} ${what}${p.sends && asks ? ', after you say yes' : ''}.`
}

/** The job as the gate line draws it, with names instead of ids. */
export type Job = { day: string | null; time: string; when: string; source: string | null; held: number; write: string; to: string | null; near: string | null; sends: boolean }
export function jobOf(w: Pick<World, 'sources' | 'teams'>, p: Pick<Plan, 'schedule' | 'source_id' | 'write' | 'recipients' | 'sends'>): Job {
  const s = sourceOf(w, p.source_id), d = dayWords(p.schedule.days), to = toText(w, p.recipients) || null, n = p.recipients.extra.length
  return {
    day: d && (d === 'weekday' ? 'Weekdays' : d === 'day' ? 'Every day' : d), time: p.schedule.time, when: when(p.schedule), source: s?.name ?? null, held: heldColumns(s).length,
    write: p.write, sends: p.sends, to, near: teamOf(w, p.recipients.team_id) && n ? `${toText(w, { ...p.recipients, extra: [] })} + ${n} more` : to,
  }
}

const named = (w: World, u: Plan['uses'][number]) => appOf(w, u.app_id)?.name ?? u.app_id
const whose = (w: World, u: Plan['uses'][number]) => { const c = connOf(w, u.connection_id); return c ? lower(ownerWords(w, c)).replace(/^company/, "the company's") : 'another account' }
/** Every difference as a sentence, permissions included. Apps the job itself needs are left out, because "Reads X" already says it. */
export function planChanges(w: World, a: Plan, d: Plan): string[] {
  const c: string[] = [], src = (p: Plan) => sourceOf(w, p.source_id)?.name ?? 'other data', team = (p: Plan) => toText(w, { ...p.recipients, extra: [] }) || 'nobody'
  if (a.name !== d.name) c.push(`Renamed to ${d.name}`)
  if (when(a.schedule) !== when(d.schedule)) c.push(`Runs ${lower(when(d.schedule))} instead of ${lower(when(a.schedule))}`)
  if (a.source_id !== d.source_id) c.push(`Reads ${src(d)} instead of ${src(a)}`)
  if (a.write !== d.write) c.push(`Now it will ${lower(d.write)}`)
  if (a.recipients.team_id !== d.recipients.team_id) c.push(`Goes to ${team(d)} instead of ${team(a)}`)
  const add = d.recipients.extra.filter((x) => !a.recipients.extra.includes(x)), del = a.recipients.extra.filter((x) => !d.recipients.extra.includes(x))
  if (add.length) c.push(`Now also emails ${add.join(' and ')}`)
  if (del.length) c.push(`No longer emails ${del.join(' and ')}`)
  if (ifText(a.only_if) !== ifText(d.only_if)) c.push(d.only_if ? `Only runs if: ${lower(ifText(d.only_if))}` : 'Always runs, with no condition')
  if ((a.instructions ?? '') !== (d.instructions ?? '')) c.push('New instructions for the Write step')
  for (const u of d.uses) {
    const o = a.uses.find((x) => x.app_id === u.app_id)
    if (!o) { if (u.extra) c.push(`Now also uses ${named(w, u)}: ${u.tools.join(', ').toLowerCase() || 'nothing yet'}`); continue }
    if (o.connection_id !== u.connection_id) c.push(`Uses ${whose(w, u)} for ${named(w, u)} instead of ${whose(w, o)}`)
    const more = u.tools.filter((t) => !o.tools.includes(t)), less = o.tools.filter((t) => !u.tools.includes(t))
    if (more.length) c.push(`In ${named(w, u)} it can now also: ${more.join(', ').toLowerCase()}`)
    if (less.length) c.push(`In ${named(w, u)} it can no longer: ${less.join(', ').toLowerCase()}`)
  }
  for (const o of a.uses) if (o.extra && !d.uses.some((x) => x.app_id === o.app_id)) c.push(`No longer uses ${named(w, o)}`)
  if (modelWords(a) !== modelWords(d)) c.push(`Model: ${modelWords(d)} instead of ${modelWords(a)}`)
  if (a.budget_usd !== d.budget_usd) c.push(d.budget_usd ? `Stops after $${d.budget_usd} of model cost` : 'Has no cost limit')
  return c
}

/** Details that change every run. They go into the task input, never into the instructions, so the cached part stays the same. */
export const VARS = ['last_week', ...(__LATER__ ? ['region'] : []), 'owner_name']
export const badVars = (text: string | null) => [...(text ?? '').matchAll(/\{(\w*)\}/g)].map((x) => x[1]).filter((x) => !VARS.includes(x))
export const standardInstructions = (w: Pick<World, 'sources'>, p: Pick<Plan, 'write' | 'source_id'>) =>
  `${p.write} of ${sourceOf(w, p.source_id)?.topic ?? 'your data'}. Four sentences at most. Only use numbers from the data. Don't guess what happens next.`

/** The whole plan as text, for people who want to read it that way. */
export function planText(w: World, p: Plan): string {
  const s = sourceOf(w, p.source_id), held = heldColumns(s), d = dayWords(p.schedule.days), send = w.workspace.policies.send
  return [
    `when:     ${d ? `every ${d.toLowerCase()} ${p.schedule.time} (${p.schedule.timezone})` : '(not chosen yet)'}`, `read:     ${s?.name ?? '(not chosen yet)'}`,
    ...(held.length ? [`          # ${held.join(', ')}: held back by company rule`] : []), ...(p.only_if ? [`only_if:  ${p.only_if.field} ${p.only_if.op === 'gt' ? '>' : '<'} ${p.only_if.value}`] : []),
    'write: |', ...(p.instructions || standardInstructions(w, p)).split('\n').map((x) => '          ' + x), `model:    ${p.engine ?? `auto (${p.routing})`}`, ...(p.budget_usd ? [`stop_at:  $${p.budget_usd}`] : []),
    ...(p.sends ? [`send:     email to ${toText(w, p.recipients) || '(not chosen yet)'}`, `          # ${send === 'ask' ? 'approval required' : send === 'block' ? 'blocked' : 'allowed'} by company rule, can't be changed here`] : ['show:     in Lumenar']),
  ].join('\n')
}
