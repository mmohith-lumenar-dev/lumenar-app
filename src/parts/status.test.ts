import { expect, test } from 'vitest'
import type { Schemas } from '../api/client'
import { runWords, sentWords, usd } from '../model/format'
import { wordDiff } from '../model/diff'
import { keyOf, pathOf } from '../model/nav'
import { practiceDraft } from '../model/practice'
import { type State, notSentWords } from '../model/store'
import { gateOf, gateOfApproval, gateOfPlan, gateOfRun, statusOf } from './status'

const { plan } = practiceDraft('ready'), ask = { result: 'ask' as const, reason: null, addresses: [] }, jordan = { id: 'p', name: 'Jordan Lee' }
const agent = (x: Partial<Schemas['Agent']> = {}): Schemas['Agent'] => ({ id: 'a', owner: jordan, my_role: 'owner', status: 'on', version: 1, plan, next_run_at: null, check: ask, waiting_approval_id: null, standing_yes: null, style: 'none', stopped: null, shares: [], spent_usd: 0, reference_spent_usd: 0, ...x })
const world = (x: object = {}) => ({ workspace: { paused: null }, live: {}, approvals: [], ...x }) as unknown as State
const run = (delivery: Schemas['Run']['delivery']['state'], approval: Schemas['Run']['approval']['state'], x: Partial<Schemas['Run']> = {}) => ({ ...practiceDraft('test').test!.runs[0], trigger: 'schedule' as const, delivery: { state: delivery, people: 8 }, approval: { state: approval, by: jordan, at: null }, ...x })

test('the gate shows where an agent stands', () => {
  const kind = (x: Partial<Schemas['Agent']>, w = world()) => gateOf(w, agent(x)).kind
  expect(kind({})).toBe('asks')
  expect(kind({ waiting_approval_id: 'x' })).toBe('waiting')
  expect(kind({ status: 'paused' })).toBe('paused')
  expect(kind({ status: 'stopped' })).toBe('stopped')
  expect(kind({}, world({ workspace: { paused: { by: jordan } } }))).toBe('paused')
  expect(kind({ check: { result: 'block', reason: 'x', addresses: [] } })).toBe('blocked')
  expect(kind({ plan: { ...plan, sends: false } })).toBe('none')
  expect(kind({}, world({ approvals: [{ agent_id: 'a', send_at: '2026-01-01T00:00:00Z' }] }))).toBe('opening')
  expect(gateOf(world(), agent({ check: { ...ask, result: 'allow' }, standing_yes: { until: '2027-01-03T10:00:00Z' } })).note).toMatch(/until 3 Jan/)
  expect(gateOfPlan(plan, { ...ask, result: 'allow' }).kind).toBe('allowed')
  expect(statusOf(world({ live: { r: { agent: 'a' } } }), agent())).toBe('working')
})
test('a question never looks sent before it is', () => {
  const gate = (x: object) => gateOfApproval(world(), { status: 'waiting', send_at: null, check: ask, recipients: { team_id: 't-sales', extra: [] }, ...x } as unknown as Schemas['Approval']), p = (x: object) => gate(x).kind
  expect([p({}), p({ status: 'sending', send_at: 'x' }), p({ status: 'sent' }), p({ status: 'rejected' }), p({ status: 'expired' }), p({ status: 'not_sent' }), p({ check: { result: 'block' } })]).toEqual(['waiting', 'opening', 'sent', 'unsent', 'unsent', 'unsent', 'blocked'])
  // Past the undo time the server is still at work: not waiting any more, and not sent yet.
  expect(gate({ status: 'sending' })).toEqual({ kind: 'opening', note: 'Sending now' })
  const recipients = { team_id: null, extra: [] }
  expect(notSentWords({ reason: null, recipients: { team_id: null, extra: ['a@b.example'] } })).toMatch(/^Not sent/)
  // A meeting is never sent, so no word about it may say so.
  expect(notSentWords({ reason: null, recipients })).toMatch(/^Not done/)
  for (const x of [{ send_at: 'x' }, { status: 'sent' }, { status: 'rejected' }, { status: 'expired' }, { status: 'not_sent' }]) expect(gate({ ...x, recipients }).note).not.toMatch(/sen[dt]/i)
})
test('past runs never look sent when they were not', () => {
  const both = (r: Schemas['Run']) => [gateOfRun(r).kind, runWords(r)]
  expect(both(run('test', 'not_needed', { trigger: 'test' }))).toEqual(['test', 'Test. Nothing was sent'])
  expect(both(run('shown', 'not_needed'))).toEqual(['none', 'Shown in Lumenar'])
  expect(both(run('sent', 'edited'))).toEqual(['sent', 'Sent with edits'])
  expect(both(run('sent', 'standing'))).toEqual(['sent', 'Sent, already allowed'])
  expect(both(run('not_sent', 'blocked'))).toEqual(['blocked', 'Not sent: blocked by a company rule'])
  expect(both(run('not_sent', 'approved'))).toEqual(['unsent', 'Not sent: sending failed'])
  expect(both(run('not_sent', 'rejected'))).toEqual(['unsent', 'Jordan Lee chose not to send it'])
  expect(both(run('not_sent', 'expired'))).toEqual(['unsent', 'Nobody answered. Nothing was sent'])
  expect(both(run('skipped', 'not_needed'))).toEqual(['unsent', "Skipped, because its condition wasn't true"])
  expect(both(run('none', 'not_needed', { status: 'failed', attempts: ['a', 'b', 'c'] }))).toEqual(['stopped', 'Failed after 3 tries'])
  // Stopped by a person is not a failure, and a message that may have left never reads as "nothing was sent".
  expect(gateOfRun(run('not_sent', 'not_needed', { status: 'canceled' })).note).toBe('Stopped by hand')
  expect(sentWords(run('not_sent', 'approved', { error: { code: 'not_sent', message: 'Check your Sent folder.' } }))).toBe('Check your Sent folder.')
  expect(runWords(run('pending', 'not_needed', { status: 'queued' }))).toBe('Waiting for a model')
})
test('addresses and pages match both ways, and odd ones are not found', () => {
  for (const r of ['home', 'settings', 'new-agent', 'chat-c1', 'approvals', 'agents', 'guide', 'agent-a b/c', 'draft-d1', 'keys', 'policies', 'connections', 'preferences']) expect(keyOf(pathOf(r))).toBe(r)
  expect(['/settings', '/settings/nope', '/agents', '/x', '/agents/%', '/inbox/?a=1', '/library', '/settings/keys', '/settings/pause'].map(keyOf)).toEqual(['settings', 'lost', 'agents', 'lost', 'lost', 'approvals', 'lost', 'keys', 'lost'])
})
test('tiny amounts keep the digits that matter', () => {
  expect([0, 0.000086, 0.0123, 0.5, 12.3, 1234.5].map(usd)).toEqual(['$0', '$0.000086', '$0.012', '$0.50', '$12.30', '$1,234.50'])
})
test('the word compare keeps every word', () => {
  const d = wordDiff('Two big orders moved.', 'One big order moved.')
  expect(d.filter((x) => x.k !== 'add').map((x) => x.t).join('')).toBe('Two big orders moved.')
  expect(d.filter((x) => x.k !== 'del').map((x) => x.t).join('')).toBe('One big order moved.')
})
