import { beforeEach, expect, test } from 'vitest'
import { accessState, appOf, connOf, granted, missing, needs, readLink } from './access'
import { changesIn } from './logic'
import { HOLD, act, agentOf, apprOf, draftOf, get, set, tick } from './store'

beforeEach(() => { act.reset(); set((s) => { s.viewAs = 'admin'; s.drafts = [] }) })
const late = () => tick(Date.now() + HOLD + 1)
const draft = () => get().drafts.at(-1)!
const signIn = (app: string, owner: string, tools: string[], d?: string) => { act.signInTo({ app, owner, tools, draft: d }); act.signInDone('ok') }

test('an agent lists only what it needs, and gets the accounts that are there', () => {
  act.describe('Every weekday at 8, list new leads from HubSpot and send them to me.')
  expect(draft().stage).toBe('connect')
  expect(needs(draft()).map((n) => n.app)).toEqual(['hubspot', 'mail'])
  expect(missing(get(), draft())).toEqual(['hubspot'])
  signIn('hubspot', 'Jordan Lee', ['Read leads'], draft().id)
  expect(missing(get(), draft())).toEqual([])
  expect(draft().uses!.find((u) => u.app === 'hubspot')!.owner).toBe('Jordan Lee')
  act.answer(draft().id, { source: 'Sales 2026 sheet' })
  expect(draft().uses!.map((u) => u.app).sort()).toEqual(['drive', 'mail'])
})

test('a cancelled or failed sign-in connects nothing and says so', () => {
  const n = get().conns.length
  act.signInTo({ app: 'hubspot', owner: 'company', tools: ['Read leads'] }); act.signInDone('cancelled')
  expect(get().authSaid).toEqual({ app: 'hubspot', how: 'cancelled' })
  act.signInTo({ app: 'hubspot', owner: 'company', tools: ['Read leads'] }); act.signInDone('failed')
  expect([get().authSaid!.how, get().conns.length, get().auth]).toEqual(['failed', n, null])
})

test('an agent never gets more than its account, the approval and the company allow', () => {
  act.change('sales')
  const id = draft().id
  act.setTools(id, 'drive', ['Read sheets', 'Find files', 'Edit sheets', 'Delete files'])
  const u = () => draftOf(get(), id)!.uses!.find((x) => x.app === 'drive')!
  expect(u().tools.sort()).toEqual(['Find files', 'Read sheets'])
  set((s) => { connOf(s, 'c-drive')!.tools = ['Read sheets', 'Edit sheets', 'Delete files'] })
  act.setTools(id, 'drive', ['Read sheets', 'Edit sheets', 'Delete files'])
  expect(u().tools).toEqual(['Read sheets', 'Edit sheets'])
  expect(granted(get(), { ...u(), tools: ['Delete files', 'Find files'] })).toEqual([])
  act.setTools(id, 'drive', [])
  expect(u().tools).toEqual(['Read sheets'])
})

test('tools that make changes start off', () => {
  act.change('sales')
  set((s) => { connOf(s, 'c-orders')!.tools = ['Look up orders', 'Create orders'] })
  act.useAccount(draft().id, 'c-orders')
  expect(draft().uses!.find((u) => u.app === 'orders')).toMatchObject({ extra: true, tools: ['Look up orders'] })
  expect(changesIn(agentOf(get(), 'sales')!, draft()).join()).toContain('Now also uses Order system: look up orders')
})

test('a business user cannot add company accounts, plugins or MCP servers', () => {
  set((s) => { s.viewAs = 'member' })
  const before = JSON.stringify([get().conns, get().approved, get().mcp])
  signIn('hubspot', 'company', ['Read leads'])
  signIn('notion', 'Jordan Lee', ['Read pages'])
  act.approveApp(appOf(get(), 'charts')!, ['Draw charts'])
  act.approveApp(readLink('https://mcp.tools.example/x') as never, ['Search'])
  act.disconnect('c-mail'); act.unapprove('pdf'); act.personalAccounts(false)
  expect(JSON.stringify([get().conns, get().approved, get().mcp])).toBe(before)
  act.askFor({ url: 'https://mcp.tools.example/x' }, 'Weekly brief')
  expect(get().asks[0]).toMatchObject({ who: 'Jordan Lee', st: 'waiting' })
  signIn('hubspot', 'Jordan Lee', ['Read leads'])
  expect(get().conns.at(-1)).toMatchObject({ app: 'hubspot', owner: 'Jordan Lee' })
})

test('approving a link gives only the ticked tools and closes the request', () => {
  const app = readLink('https://mcp.tools.example/x')
  if (typeof app === 'string') throw new Error(app)
  act.askFor({ url: 'https://mcp.tools.example/x' }, 'Weekly brief')
  act.approveApp(app, ['Search', 'Made up'])
  expect([get().approved[app.id], get().asks[0].st]).toEqual([['Search'], 'done'])
  signIn(app.id, 'company', ['Search', 'Delete items'])
  expect(get().conns.at(-1)!.tools).toEqual(['Search'])
  for (const bad of ['http://mcp.tools.example', 'nonsense', 'https://user:pw@x.example', 'https://localhost']) expect(typeof readLink(bad)).toBe('string')
})

test('disconnecting stops the right agents, takes back a held message, and reconnecting starts them again', () => {
  act.approve('a1')
  expect(get().hold).not.toBeNull()
  act.disconnect('c-mail')
  late()
  expect([get().hold, apprOf(get(), 'a1')!.st]).toEqual([null, 'waiting'])
  expect(agentOf(get(), 'sales')!).toMatchObject({ status: 'failed', fail: { conn: 'c-mail' } })
  act.approve('a1')
  expect(get().hold).toBeNull()
  act.reconnect('c-mail'); act.signInDone('ok')
  expect([agentOf(get(), 'sales')!.status, agentOf(get(), 'sup')!.status]).toEqual(['live', 'failed'])
  act.approve('a1'); late()
  expect(apprOf(get(), 'a1')!.st).toBe('sent')
})

test('switching personal accounts off stops agents that use one', () => {
  act.change('sales')
  signIn('mail', 'Jordan Lee', ['Send email'], draft().id)
  set((s) => { const d = s.drafts.at(-1)!; d.stage = 'test'; d.prog = 3 })
  act.turnOn(draft().id)
  expect(agentOf(get(), 'sales')!.uses!.find((u) => u.app === 'mail')!.owner).toBe('Jordan Lee')
  act.personalAccounts(false)
  expect([agentOf(get(), 'sales')!.status, agentOf(get(), 'inv')!.status]).toEqual(['failed', 'live'])
})

test('going back to an old version brings its permissions back', () => {
  act.change('sales')
  act.setTools(draft().id, 'drive', ['Read sheets', 'Find files'])
  act.useAccount(draft().id, 'c-orders')
  set((s) => { const d = s.drafts.at(-1)!; d.stage = 'test'; d.prog = 3 })
  act.turnOn(draft().id)
  const a = () => agentOf(get(), 'sales')!
  expect(a().uses!.map((u) => u.app).sort()).toEqual(['drive', 'mail', 'orders'])
  act.restore('sales', 3)
  expect(a().uses!.map((u) => [u.app, u.tools])).toEqual([['drive', ['Read sheets']], ['mail', ['Send email']]])
  expect(a().always).toBeNull()
})

test('the practice agent is never turned on and leaves nothing behind', () => {
  const n = get().agents.length
  act.showMe('turn-on')
  act.turnOn('practice')
  expect(get().agents).toHaveLength(n)
  act.tipDone(true)
  expect(get().drafts.some((d) => d.practice)).toBe(false)
  expect(get().tour.done).toContain('turn-on')
  act.tour(1); act.tour(5)
  expect([get().tour.at, get().tour.seen, get().drafts.length]).toEqual([null, true, 0])
})

test('every need of every sample agent is met at the start', () => {
  for (const a of get().agents) expect(a.uses!.every((u) => accessState(get(), u) === 'ok')).toBe(true)
})
