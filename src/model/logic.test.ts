import { beforeEach, expect, test } from 'vitest'
import { applyChange, groupCount, makeDraft, mask, runDates, sendCheck, unanswered, wordDiff } from './logic'
import { HOLD, act, agentOf, apprOf, get, openTab, pageOf, set, tabOf, tick, tidy } from './store'

beforeEach(() => act.reset())
const late = () => tick(Date.now() + HOLD + 1)
const sentLog = () => get().audit.filter((r) => /^Approved/.test(r.text)).length

test('a request becomes a plan, and unclear parts become questions', () => {
  const d = makeDraft('Every Monday at 9, pull sales from the Sales 2026 sheet, write a short summary and email it to my team.')
  expect([d.day, d.time, d.source, d.team]).toEqual(['Monday', '09:00', 'Sales 2026 sheet', null])
  expect(unanswered(d)).toEqual(['team'])
  expect(unanswered(makeDraft('email me something'))).toEqual(['day', 'source'])
  expect(applyChange(d, 'make it Tuesdays at 10 and add Priya')).toBe(3)
  expect([d.day, d.time, d.extra]).toEqual(['Tuesday', '10:00', ['Priya']])
})

test('next run dates follow the schedule', () => {
  const mon = new Date(2026, 11, 21, 8, 0)
  expect(runDates({ day: 'Monday', time: '09:00' }, 2, 1, mon)).toEqual(['Mon 21 Dec', 'Mon 28 Dec'].map((x) => expect.stringContaining(x.slice(4))))
  expect(runDates({ day: 'Every weekday', time: '09:00' }, 3, 1, new Date(2026, 11, 25, 10, 0)).every((x) => !/Sat|Sun/.test(x))).toBe(true)
})

test('a held message can be undone, and is not logged as sent until the time is over', () => {
  const before = sentLog(), results = get().results.length
  act.approve('a1')
  expect(apprOf(get(), 'a1')!.st).toBe('holding')
  tick()
  expect([sentLog(), get().results.length]).toEqual([before, results])
  act.undo()
  late()
  expect([apprOf(get(), 'a1')!.st, sentLog(), get().results.length]).toEqual(['waiting', before, results])
  act.approve('a1')
  late()
  expect([apprOf(get(), 'a1')!.st, sentLog(), get().results.length]).toEqual(['sent', before + 1, results + 1])
})

test('nothing goes to a blocked address, whichever way it is tried', () => {
  act.approve('a3'); act.approve('a3', true); act.approveEdited('a3', 'Hello')
  expect(get().hold).toBeNull()
  act.runNow('stock')
  expect(agentOf(get(), 'stock')!.runs[0].sent).toBe('Nothing was sent')
  set((s) => { const a = agentOf(s, 'stock')!; a.always = { to: 'Operations team (6) + orders@northwind.example', until: 'x' }; s.policies.send = 'Allow' })
  act.runNow('stock')
  expect(agentOf(get(), 'stock')!.runs[0].sent).toBe('Nothing was sent')
  act.approveRest('a3', ['orders@northwind.example'])
  expect(get().hold!.label).toBe('email to Operations team (6)')
  act.undo()
  expect(apprOf(get(), 'a3')!.extra).toEqual(['orders@northwind.example'])
})

test('hard limits are checked again at the moment of sending', () => {
  act.approve('a1')
  set((s) => { s.limits.people = 5 })
  late()
  expect(apprOf(get(), 'a1')!.st).toBe('waiting')
  act.approve('a1')
  expect(get().hold).toBeNull()
})

test('pausing everything takes back a message that is about to go', () => {
  act.approve('a1')
  act.pauseAll('Checking something')
  late()
  expect(apprOf(get(), 'a1')!.st).toBe('waiting')
  act.approve('a1')
  expect(get().hold).toBeNull()
})

test('an edited message with a held-back value is not sent', () => {
  act.approveEdited('a1', 'Pay to GB29 NWBK 6016 1331 9268 19 today')
  expect(get().hold).toBeNull()
  const m = mask('Order 7 · jane@home.example · priya.nair@company.com · +44 20 7946 0958', get().rules)
  expect(m.filter((x) => x.rule)).toHaveLength(2)
  expect(JSON.stringify(m)).not.toContain('jane')
})

test('sending outside still asks when only inside sending is allowed', () => {
  const s = get()
  const p = { ...s, policies: { ...s.policies, send: 'Allow' as const } }
  expect(sendCheck(p, { team: 'Sales team (8)', extra: [] }).kind).toBe('allow')
  expect(sendCheck(p, { team: 'each customer', extra: [] }).kind).toBe('ask')
  expect(sendCheck(s, { team: 'Just me', extra: [] }, { to: 'Just me', until: '', ends: 1 }).kind).toBe('ask')
})

test('the group of 30 adds up', () => {
  const g = () => apprOf(get(), 'a2')!
  expect([groupCount(g()).odd.length, groupCount(g()).same.length]).toEqual([2, 28])
  act.bulk('a2', true); late()
  expect(g().st).toBe('waiting')
  act.item('a2', 0, 'no')
  act.item('a2', 1, 'sent'); late()
  expect(g().st).toBe('sent')
  expect(g().note).toContain('29 sent, 1 not sent')
})

test('an agent only turns on after its test and the odd case', () => {
  act.describe("Every Monday at 9, pull last week's sales, write a short summary and email it to the sales team.")
  const id = get().drafts[0].id, n = get().agents.length
  act.turnOn(id)
  expect(get().agents).toHaveLength(n)
  set((s) => { s.drafts[0].stage = 'test'; s.drafts[0].prog = 3 })
  act.turnOn(id)
  expect(get().agents).toHaveLength(n)
  act.oddAnswer(id, 'Send nothing')
  act.turnOn(id)
  expect(get().agents).toHaveLength(n + 1)
})

test('changing a tested plan needs a new test, and going back restores the old steps', () => {
  act.change('sales')
  const id = get().drafts[0].id
  set((s) => { s.drafts[0].stage = 'test'; s.drafts[0].prog = 3 })
  act.answer(id, { day: 'Tuesday' })
  expect(get().drafts[0].stage).toBe('plan')
  act.restore('sales', 1)
  expect([agentOf(get(), 'sales')!.time, agentOf(get(), 'sales')!.v]).toEqual(['08:00', 4])
})

test('the word compare keeps every word', () => {
  const d = wordDiff('Sales were up 6%.', 'Sales were flat today.')
  expect(d.filter((x) => x.k !== 'del').map((x) => x.t).join('')).toBe('Sales were flat today.')
  expect(d.filter((x) => x.k !== 'add').map((x) => x.t).join('')).toBe('Sales were up 6%.')
})

test('only agents and drafts open tabs, and pages still light up in the sidebar', () => {
  for (const r of ['home', 'approvals', 'templates', 'guide', 'policies', 'agent-sales', 'agent-sales', 'draft-x']) openTab(r)
  expect(get().tabs).toEqual(['agent-sales', 'draft-x'])
  expect(get().settings).toBe('policies')
  expect(['approvals', 'policies', 'home'].map(tabOf)).toEqual(['approvals', 'settings', null])
})

test('page tabs saved by an older version are cleaned up', () => {
  expect(tidy({ ...get(), tabs: ['approvals', 'agent-sales', 'create', 'settings', 'draft-x'] }).tabs).toEqual(['agent-sales', 'draft-x'])
})

test('a new agent starts on Home', () => {
  expect(['', 'create', 'home', 'guide'].map(pageOf)).toEqual(['home', 'home', 'home', 'guide'])
})
