import { beforeEach, expect, test } from 'vitest'
import contract from '../../api/openapi.yaml?raw'
import { ApiError, type Schemas, api, ok, setTransport } from '../api/client'
import { runEvents } from '../api/stream'
import { HOLD, ROUTES, handle, mask, mock } from './server'

let t = 0
const later = (ms = HOLD + 1) => { t += ms }
beforeEach(() => { t = Date.parse('2026-12-23T12:00:00Z'); mock.start(() => t); setTransport(handle) })

const why = (p: Promise<unknown>) => p.then(() => 'it worked', (e: ApiError) => `${e.status} ${e.code}`)
const id = (x: string) => ({ params: { path: { id: x } } })
const once = () => ({ 'Idempotency-Key': crypto.randomUUID() })
const agent = (x: string) => ok(api.GET('/agents/{id}', id(x)))
const approvals = async (state: 'open' | 'decided' = 'open') => (await ok(api.GET('/approvals', { params: { query: { state, limit: 100 } } }))).data
const approval = async (x: string) => [...(await approvals()), ...(await approvals('decided'))].find((a) => a.id === x)!
const decide = async (x: string, body: Omit<Schemas['Decision'], 'revision' | 'action'> & Partial<Pick<Schemas['Decision'], 'revision' | 'action'>> = {}, key = once()) =>
  ok(api.POST('/approvals/{id}/decision', { params: { path: { id: x }, header: key }, body: { action: 'approve', revision: (await approval(x)).revision, ...body } }))
const undo = (x: string) => ok(api.POST('/approvals/{id}/undo', id(x)))
const rules = (body: Schemas['WorkspacePatch']) => ok(api.PATCH('/workspace', { body }))
const act = (x: string, action: 'pause' | 'resume') => ok(api.POST('/agents/{id}/{action}', { params: { path: { id: x, action } } }))
const runs = async (x: string) => (await ok(api.GET('/agents/{id}/runs', id(x)))).data
const run = (x: string) => ok(api.POST('/agents/{id}/runs', { params: { path: { id: x }, header: once() } }))
const draft = (request: string) => ok(api.POST('/drafts', { body: { request } }))
const edit = (x: string, body: Schemas['PlanPatch']) => ok(api.PATCH('/drafts/{id}', { ...id(x), body }))
const tryOut = async (x: string) => { await ok(api.POST('/drafts/{id}/test', id(x))); later(5000); return ok(api.GET('/drafts/{id}', id(x))) }
const publish = (x: string) => ok(api.POST('/drafts/{id}/publish', id(x)))
const IBAN = 'Pay to GB29 NWBK 6016 1331 9268 19 today', FULL = "Every Monday at 9, pull last week's sales, write a short summary and email it to the sales team."

/* ---------- the contract ---------- */
test('the mock answers exactly the routes in the contract', () => {
  const want: Record<string, string> = {}
  let path = '', method = ''
  for (const line of contract.split(/\r?\n/)) {
    const p = /^ {2}(\/\S*):/.exec(line), m = /^ {4}(get|post|put|patch|delete):/.exec(line), op = /^ {6}operationId: (\w+)/.exec(line)
    if (p) path = p[1]
    if (m) method = m[1].toUpperCase()
    if (op) want[op[1]] = `${method} ${path}`
  }
  const have = Object.fromEntries(Object.entries(ROUTES).map(([op, r]) => [op, r.split(' ').slice(0, 2).join(' ').replace(/:(\w+)/g, '{$1}')]))
  expect(have).toEqual(want)
})
test('a server that only knows who is signed in answers that, and nothing else', async () => {
  mock.cause('not_built')
  expect((await ok(api.GET('/me'))).name).toBe('Jordan Lee')
  expect(await why(api.GET('/workspace'))).toBe('404 not_found')
  expect(await why(api.PATCH('/me', { body: { job: 'Sales' } }))).toBe('404 not_found')
})
test('nothing answers without a session, and nothing changes without the app header', async () => {
  const raw = (path: string, init?: RequestInit) => handle(new Request('http://localhost/api/app' + path, init)).then((r) => r.status)
  expect(await raw('/workspace/pause', { method: 'DELETE' })).toBe(403)
  await ok(api.POST('/auth/logout'))
  expect(await raw('/agents')).toBe(401)
})

/* ---------- the gate ---------- */
test('a yes can be undone for 20 seconds, and the server sends without any page open', async () => {
  const p = await decide('a-sales')
  expect([p.status, Date.parse(p.send_at!) - t]).toEqual(['sending', HOLD])
  expect((await undo('a-sales')).status).toBe('waiting')
  later()
  expect((await approval('a-sales')).status).toBe('waiting')
  await decide('a-sales')
  later()
  expect((await runs('sales'))[0]).toMatchObject({ approval: { state: 'approved', by: { name: 'Jordan Lee' } }, delivery: { state: 'sent', people: 8 } })
  expect(await why(undo('a-sales'))).toBe('409 too_late')
})
test('two people cannot both answer, and a repeated click sends once', async () => {
  const key = once(), old = (await approval('a-sales')).revision
  const first = await decide('a-sales', {}, key)
  expect(await decide('a-sales', { revision: old }, key)).toEqual(first)
  expect(await why(decide('a-sales', { revision: old }))).toBe('409 already_decided')
})
test('nothing goes to an address nobody added, whichever way it is tried', async () => {
  for (const b of [{}, { standing: true }, { body: 'Hello' }]) expect(await why(decide('a-stock', b))).toBe('422 blocked_by_rule')
  expect((await approval('a-stock')).check).toMatchObject({ result: 'block', addresses: ['orders@northwind.example'] })
  expect((await decide('a-stock', { without: ['orders@northwind.example'] })).recipients.extra).toEqual([])
  expect((await undo('a-stock')).recipients.extra).toEqual(['orders@northwind.example'])
})
test('the rules are asked again at the moment of sending', async () => {
  await decide('a-sales')
  await rules({ max_people_per_message: 5 })
  later()
  expect((await approval('a-sales')).status).toBe('waiting')
  expect(await why(decide('a-sales'))).toBe('422 blocked_by_rule')
})
test('pausing takes back what is about to go, for one agent as well as for all', async () => {
  await decide('a-sales')
  await act('sales', 'pause')
  expect((await approval('a-sales')).status).toBe('waiting')
  expect(await why(decide('a-sales'))).toBe('422 blocked_by_rule')
  // Resuming within the 20 seconds must not let the old yes through.
  await act('sales', 'resume')
  later()
  expect((await approval('a-sales')).status).toBe('waiting')
  await decide('a-sales')
  await ok(api.PUT('/workspace/pause', { body: { reason: 'Checking something' } }))
  // What a person typed never goes in the log.
  expect(JSON.stringify(mock.peek().audit)).not.toContain('Checking something')
  later()
  expect((await approval('a-sales')).status).toBe('waiting')
})
test('held-back data never leaves: edited or not, alone or in a group', async () => {
  expect(await why(decide('a-sales', { body: IBAN }))).toBe('422 blocked_by_rule')
  const db = mock.peek()
  db.approvals.find((p) => p.id === 'a-sales')!.body = IBAN
  expect(await why(decide('a-sales'))).toBe('422 blocked_by_rule')
  const items = db.approvals.find((p) => p.id === 'a-inv')!.items!
  items[7].body = 'Ring me on +44 20 7946 0958'
  expect(await why(decide('a-inv', { item_ids: items.slice(2).map((i) => i.id) }))).toBe('422 blocked_by_rule')
  expect(await why(decide('a-inv', { item_ids: [items[8].id] }))).toBe('it worked')
})
test('an agent that may send on its own is held to the same rules', async () => {
  await rules({ policies: { send: 'allow' } })
  await run('sales'); later(2000)
  expect((await runs('sales'))[0].delivery.state).toBe('sent')
  await run('sales')
  mock.peek().jobs[0].text = IBAN
  later(2000)
  expect((await runs('sales'))[0]).toMatchObject({ approval: { state: 'blocked' }, delivery: { state: 'not_sent' } })
})
test('the real address of every customer is checked', async () => {
  const items = mock.peek().approvals.find((p) => p.id === 'a-inv')!.items!
  items[0].address = null
  expect(await why(decide('a-inv', { item_ids: ['i-acme'] }))).toBe('422 blocked_by_rule')
  await rules({ policies: { share_outside: 'block' } })
  expect(await why(decide('a-inv', { item_ids: ['i-nova'] }))).toBe('422 blocked_by_rule')
})
test('a group of 30 adds up', async () => {
  const items = (await approval('a-inv')).items!, routine = items.filter((i) => !i.notice).map((i) => i.id)
  expect(routine).toHaveLength(28)
  await decide('a-inv', { item_ids: routine }); later()
  await decide('a-inv', { action: 'reject', item_ids: ['i-acme'] })
  expect((await approval('a-inv')).status).toBe('waiting')
  await decide('a-inv', { item_ids: ['i-nova'], body: 'Hello Nova Co' }); later()
  const p = await approval('a-inv')
  expect([p.status, p.items!.filter((i) => i.status === 'sent').length, p.items!.find((i) => i.id === 'i-nova')!.body]).toEqual(['sent', 29, 'Hello Nova Co'])
})
test('a question nobody answers expires, and nothing is sent', async () => {
  later(25 * 36e5)
  expect((await approval('a-sales')).status).toBe('expired')
  expect((await runs('sales'))[0].delivery.state).toBe('not_sent')
})
test('text rules name the rule and never the value', () => {
  const parts = mask('Order 7 · jane@home.example · priya.nair@company.com · +44 20 7946 0958 · 4111 1111 1111 1111')
  expect(parts.filter((p) => p.rule)).toHaveLength(3)
  expect(JSON.stringify(parts)).not.toMatch(/jane|7946|4111/)
})
test('a protected column disappears from the sample rows too', async () => {
  await rules({ protected_columns: [{ column: 'order', source_id: null }] })
  const s = (await ok(api.GET('/sources'))).data.find((x) => x.id === 's-sales')!
  expect([s.columns.filter((c) => !c.held).map((c) => c.name), s.sample]).toEqual([['Region'], [['West'], ['North'], ['West']]])
})

/* ---------- building ---------- */
test('an agent only turns on after a test of exactly these steps, and the odd case', async () => {
  const d = await draft(FULL)
  expect([d.questions, d.blockers, d.guessed]).toEqual([[], [], ['name', 'source_id', 'write']])
  expect(await why(publish(d.id))).toBe('409 needs_test')
  const tested = await tryOut(d.id)
  expect([tested.test!.status, tested.test!.runs.every((r) => r.delivery.state === 'test')]).toEqual(['passed', true])
  expect(await why(publish(d.id))).toBe('409 needs_answer')
  await edit(d.id, { empty_case: 'Send nothing' })
  expect((await edit(d.id, { schedule: { ...d.plan.schedule, time: '10:00' } })).test).toBeNull()
  expect(await why(publish(d.id))).toBe('409 needs_test')
  await tryOut(d.id)
  expect(await publish(d.id)).toMatchObject({ status: 'on', version: 1, check: { result: 'ask' }, my_role: 'owner' })
})
test('unclear parts become questions, and words can change the plan', async () => {
  const d = await draft('email me something')
  expect(d.questions).toEqual(['schedule', 'source_id'])
  const e = await draft('Every Monday at 9, summarise sales from the Sales 2026 sheet and email it to my team')
  const said = await ok(api.POST('/drafts/{id}/say', { ...id(e.id), body: { text: 'make it Tuesdays at 10 and add Priya' } }))
  expect([said.plan.schedule.days, said.plan.schedule.time, said.plan.recipients.extra]).toEqual([['tue'], '10:00', ['priya.nair@company.com']])
  expect(await why(ok(api.POST('/drafts/{id}/say', { ...id(e.id), body: { text: 'hmm' } })))).toBe('422 not_understood')
})
test('fixing with a renamed sheet keeps a standing yes, other data ends it', async () => {
  const fix = async (source_id: string) => {
    const d = await ok(api.POST('/drafts', { body: { agent_id: 'sup', reason: 'fix' } }))
    await edit(d.id, { source_id }); await tryOut(d.id)
    return publish(d.id)
  }
  expect(await fix('s-tickets')).toMatchObject({ status: 'on', stopped: null, standing_yes: { until: expect.any(String) } })
  mock.start(() => t)
  expect((await fix('s-sales')).standing_yes).toBeNull()
})
test('going back is a new version and ends a standing yes', async () => {
  await decide('a-sales', { standing: true }); later()
  expect((await agent('sales')).standing_yes).not.toBeNull()
  expect(await ok(api.POST('/agents/{id}/versions/{version}/restore', { params: { path: { id: 'sales', version: 1 } } }))).toMatchObject({ version: 4, standing_yes: null, plan: { schedule: { time: '08:00' } } })
})
test('a run streams its words and ends with the whole run', async () => {
  mock.start()
  const r = await run('sales'), out: string[] = []
  let text = ''
  for await (const e of runEvents(r.id, new AbortController().signal)) { out.push(e.type); if (e.type === 'delta') text += e.text; if (e.type === 'done') expect(e.run).toMatchObject({ status: 'done', output: text, approval: { state: 'waiting' }, served: { engine: 'cheap' } }) }
  expect([out[0], out[1], out.at(-1)]).toEqual(['snapshot', 'status', 'done'])
})

/* ---------- accounts ---------- */
test('signing an account out stops its agents, and signing in starts them again', async () => {
  await decide('a-sales')
  await ok(api.DELETE('/connections/{id}', id('c-mail')))
  later()
  expect((await agent('sales')).stopped).toMatchObject({ code: 'account_signed_out', connection_id: 'c-mail' })
  expect((await approval('a-sales')).status).toBe('waiting')
  const start = { app_id: 'mail', owner: 'company' as const, tools: ['Send email'], connection_id: 'c-mail', return_to: '/agents/sales' }
  expect(await why(ok(api.POST('/connections', { body: { ...start, return_to: '//evil.example' } })))).toBe('422 invalid')
  const state = (await ok(api.POST('/connections', { body: start }))).redirect_url!.split('/').pop()!
  expect(mock.finishConnection(state, 'ok')).toBe('/agents/sales?connected=ok&app=mail')
  expect((await agent('sales')).status).toBe('on')
})
test('two servers never share an approval, and an agent never gets more than the account allows', async () => {
  const look = async (url: string) => (await ok(api.POST('/apps', { body: { url } }))).id
  const a = await look('https://mcp-a.example.com/x'), b = await look('https://mcp.a.example.com/x')
  await ok(api.PUT('/apps/{id}/approval', { ...id(a), body: { tools: ['Search'] } }))
  const apps = (await ok(api.GET('/apps'))).data
  expect([a, b].map((x) => apps.find((y) => y.id === x)!.approved_tools)).toEqual([['Search'], null])
  for (const bad of ['nonsense', 'http://a.example.com', 'https://me:pw@a.example.com', 'https://127.0.0.1/x', 'https://localhost']) expect(await why(look(bad))).toBe('422 invalid')
  const d = await draft(FULL)
  expect((await edit(d.id, { uses: d.plan.uses.map((u) => (u.app_id === 'drive' ? { ...u, tools: ['Read sheets', 'Edit sheets', 'Delete files'] } : u)) })).plan.uses[0].tools).toEqual(['Read sheets'])
})

/* ---------- people and the platform ---------- */
test('members can neither change rules nor read keys, cost or the log', async () => {
  mock.viewAs('member')
  const tries = [rules({ max_people_per_message: 99 }), ok(api.GET('/inferstack/keys')), ok(api.GET('/inferstack/stats')), ok(api.GET('/inferstack/ledger')), ok(api.GET('/audit')), ok(api.PUT('/apps/{id}/approval', { ...id('notion'), body: { tools: [] } }))]
  expect(await Promise.all(tries.map(why))).toEqual(tries.map(() => '403 forbidden'))
  expect(await why(ok(api.GET('/inferstack/health')))).toBe('it worked')
})
test('someone always stays an admin', async () => {
  const to = (x: string) => ok(api.PATCH('/people/{id}', { ...id(x), body: { role: 'member' } }))
  await to('p-ravi')
  expect(await why(to('p-jordan'))).toBe('409 last_admin')
})
test('an unknown time zone is refused, and nothing of that call is saved', async () => {
  const save = (timezone: string) => ok(api.PATCH('/me', { body: { job: 'Sales', timezone } }))
  expect(await why(save('Mars/Olympus'))).toBe('422 invalid')
  expect((await ok(api.GET('/me'))).job).toBeNull()
  expect(await save('Asia/Kolkata')).toMatchObject({ job: 'Sales' })
})
test('only an invite can be taken back', async () => {
  const away = (x: string) => ok(api.DELETE('/people/{id}', id(x))), sam = await ok(api.POST('/people', { body: { email: 'New.Person@company.com', role: 'member' } }))
  expect(sam).toMatchObject({ status: 'invited', email: 'new.person@company.com' })
  expect(await why(away('p-priya'))).toBe('409 not_supported')
  await away(sam.id)
  expect((await ok(api.GET('/people'))).data.some((p) => p.id === sam.id)).toBe(false)
  mock.viewAs('member')
  expect(await why(away('p-priya'))).toBe('403 forbidden')
})
test('a channel is connected before anything is sent there, and forgets its ticks', async () => {
  const n = (await ok(api.GET('/me'))).notifications, tell = (x: object) => ok(api.PATCH('/me', { body: { notifications: { ...n, ...x } } }))
  expect(await why(tell({ result: ['teams'] }))).toBe('422 invalid')
  expect(await why(ok(api.PUT('/me/notification-channels/teams', { body: { webhook_url: 'nonsense' } })))).toBe('422 invalid')
  const c = await ok(api.PUT('/me/notification-channels/teams', { body: { webhook_url: 'https://flow.example.com/secret' } }))
  expect(c.data.map((x) => [x.kind, x.connected])).toEqual([['email', true], ['slack', true], ['teams', true]])
  expect(JSON.stringify(c)).not.toContain('secret')
  expect((await tell({ result: ['teams'] })).notifications.result).toEqual(['teams'])
  await ok(api.DELETE('/me/notification-channels/teams'))
  expect((await ok(api.GET('/me'))).notifications.result).toEqual([])
})
test('a yes that could not be sent is decided, and says why', async () => {
  await decide('a-sales'); mock.cause('send_fails'); later()
  const p = await approval('a-sales')
  expect(p).toMatchObject({ status: 'not_sent', send_at: null, reason: expect.stringContaining('nobody got it') })
  expect((await approvals()).some((x) => x.id === 'a-sales')).toBe(false)
  expect((await runs('sales')).find((r) => r.id === p.run_id)!.delivery.state).toBe('not_sent')
})
test('a meeting is answered once, can be undone, and cannot be edited', async () => {
  expect(await approval('a-meet')).toMatchObject({ agent_id: null, agent_name: 'Your assistant', check: { result: 'ask' }, recipients: { team_id: null, extra: [] } })
  expect(await why(decide('a-meet', { body: 'Hello' }))).toBe('422 invalid')
  await decide('a-meet')
  expect((await undo('a-meet')).status).toBe('waiting')
  await decide('a-meet'); later()
  expect(await approval('a-meet')).toMatchObject({ status: 'sent', send_at: null })
  expect(await why(decide('a-meet'))).toBe('409 already_decided')
})
test('the secret of a key is shown once and never again', async () => {
  const { key, secret } = await ok(api.POST('/inferstack/keys', { body: { name: 'Chat' } }))
  const list = await ok(api.GET('/inferstack/keys'))
  expect([list.data[0].id, secret.endsWith(key.hint.slice(-4)), JSON.stringify(list).includes(secret), JSON.stringify(mock.peek()).includes(secret)]).toEqual([key.id, true, false, false])
  await ok(api.DELETE('/inferstack/keys/{id}', id(key.id)))
  expect((await ok(api.GET('/inferstack/keys'))).data.map((k) => k.id)).not.toContain(key.id)
  expect(await why(ok(api.POST('/inferstack/keys', { body: { name: ' ' } })))).toBe('422 invalid')
})
