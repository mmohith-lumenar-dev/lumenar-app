import { beforeEach, expect, test } from 'vitest'
import { makeDraft } from '../model/logic'
import { HOLD, act, agentOf, apprOf, get, set, tick } from '../model/store'
import { gateOf, gateOfApproval, gateOfRun } from './status'

beforeEach(() => act.reset())
const agent = (id: string) => gateOf(get(), agentOf(get(), id)!).kind
const appr = (id: string) => gateOfApproval(get(), apprOf(get(), id)!).kind
const lastRun = (id: string) => gateOfRun(agentOf(get(), id)!.runs[0]).kind

test('the gate shows where each agent stands', () => {
  expect(['sales', 'stock', 'sup'].map(agent)).toEqual(['waiting', 'blocked', 'stopped'])
  act.pause('sales')
  expect(agent('sales')).toBe('paused')
})

test('a plan asks unless the company or a person already said yes to exactly these people', () => {
  const d = makeDraft('Every Monday at 9 email a summary of sales to the sales team', 'x')
  expect(gateOf(get(), d).kind).toBe('asks')
  const always = { to: 'Sales team (8)', until: '3 Jan' }
  expect(gateOf(get(), { ...d, always })).toEqual({ kind: 'allowed', note: 'Already allowed until 3 Jan' })
  expect(gateOf(get(), { ...d, always, extra: ['Priya'] }).kind).toBe('asks')
  set((s) => { s.policies.send = 'Block' })
  expect(gateOf(get(), { ...d, always }).kind).toBe('blocked')
  expect(gateOf(get(), { ...d, sends: false }).kind).toBe('none')
})

test('a yes opens the gate, undo shuts it, and it only counts as sent when the undo time is over', () => {
  act.approve('a1')
  expect([appr('a1'), agent('sales'), lastRun('sales')]).toEqual(['opening', 'opening', 'waiting'])
  act.undo()
  expect(appr('a1')).toBe('waiting')
  act.approve('a1')
  tick(Date.now() + HOLD + 1)
  expect([appr('a1'), agent('sales'), lastRun('sales')]).toEqual(['sent', 'asks', 'sent'])
})

test('a no keeps it inside', () => {
  act.reject('a1')
  expect([appr('a1'), lastRun('sales')]).toEqual(['unsent', 'unsent'])
})

test('past runs never look sent when they were not', () => {
  const r = { when: '', ok: true, sum: '' }
  expect(gateOfRun({ ...r, appr: 'Test, so nothing needed your yes', sent: 'Nothing (test)' }).kind).toBe('test')
  expect(gateOfRun({ ...r, appr: 'Not needed', sent: 'Shown in Lumenar' }).kind).toBe('none')
  expect(gateOfRun({ ...r, appr: 'Decided by Jordan Lee', sent: 'Sent to 0 customers' }).kind).toBe('unsent')
  expect(gateOfRun({ ...r, appr: 'Not needed: already allowed', sent: 'Sent to Support team (5)' }).kind).toBe('sent')
  expect(gateOfRun({ ...r, sum: 'Skipped: "x" wasn\'t true', appr: 'Not needed', sent: 'Nothing' }).kind).toBe('unsent')
  expect(gateOfRun({ ...r, ok: false }).kind).toBe('stopped')
  expect(lastRun('stock')).toBe('blocked')
})
