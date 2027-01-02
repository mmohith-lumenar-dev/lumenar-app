import { beforeEach, expect, test } from 'vitest'
import { ApiError, api, ok, setTransport } from '../api/client'
import { chatEvents } from '../api/stream'
import { handle, mock } from './server'

let t = 0
beforeEach(() => { t = Date.parse('2027-01-04T09:00:00Z'); mock.start(() => t); setTransport(handle) })
const why = (p: Promise<unknown>) => p.then(() => 'it worked', (e: ApiError) => `${e.status} ${e.code}`)
const id = (x: string) => ({ params: { path: { id: x } } })
const make = async () => (await ok(api.POST('/chats'))).id
const tell = (c: string, text: string, client_id: string = crypto.randomUUID()) => ok(api.POST('/chats/{id}/messages', { ...id(c), body: { text, client_id } }))
const see = async (c: string) => (await ok(api.GET('/chats/{id}', id(c)))).messages.at(-1)!
/** Says something in a new chat and waits for the end. */
const answer = async (text: string) => { const c = await make(); await tell(c, text); t += 60_000; return see(c) }

test('a question is answered step by step, and the chat gets a name', async () => {
  const c = await make(), { message, reply } = await tell(c, 'What needs my answer today?')
  expect([message.status, reply.status, reply.steps]).toEqual(['done', 'working', []])
  t += 1000
  expect((await see(c)).steps).toMatchObject([{ label: 'Searched your email', status: 'running' }])
  t += 2500
  const half = await see(c)
  expect(half.steps.map((s) => s.status)).toEqual(['done', 'done'])
  expect(half.text.length).toBeGreaterThan(0)
  t += 60_000
  const end = await see(c)
  expect(end).toMatchObject({ status: 'done', error: null, approval_ids: [], draft_id: null })
  expect(end.text.startsWith(half.text)).toBe(true)
  expect((await ok(api.GET('/chats'))).data[0]).toMatchObject({ id: c, title: 'What needs my answer today?' })
})
test('the same message twice is one message, and a second one waits its turn', async () => {
  const c = await make(), once = crypto.randomUUID(), a = await tell(c, 'Hello', once), b = await tell(c, 'Hello', once)
  expect([b.message.id, b.reply.id]).toEqual([a.message.id, a.reply.id])
  expect(await why(tell(c, 'And this'))).toBe('409 busy')
})
test('an email is only ever asked for, and the question is there before the answer names it', async () => {
  const m = await answer('Email Noor that Friday works for us')
  expect(m.approval_ids).toHaveLength(1)
  const p = (await ok(api.GET('/approvals', { params: { query: { state: 'open', limit: 100 } } }))).data.find((x) => x.id === m.approval_ids[0])!
  expect(p).toMatchObject({ status: 'waiting', agent_id: null, recipients: { extra: ['noor@brightpaper.example'] }, notices: ['noor@brightpaper.example is outside your company.'] })
  expect(p.body).toContain('Friday works for us.')
})
test('a job that comes back becomes a draft, and nothing runs', async () => {
  const before = (await ok(api.GET('/agents'))).data.length, m = await answer('Every Monday at 8, email me my meetings of the week')
  expect((await ok(api.GET('/drafts'))).data.map((d) => d.id)).toContain(m.draft_id)
  expect((await ok(api.GET('/agents'))).data).toHaveLength(before)
})
test('a step that fails is shown, and the answer still comes', async () => {
  const m = await answer('Find the new price list')
  expect([m.status, m.steps.map((s) => s.status)]).toEqual(['done', ['failed', 'done', 'done']])
})
test('stop keeps what is there, and pausing everything stops answers too', async () => {
  const c = await make()
  await tell(c, 'Sum up my month'); t += 8200
  const had = (await see(c)).text
  await ok(api.POST('/chats/{id}/stop', id(c)))
  t += 60_000
  expect(await see(c)).toMatchObject({ status: 'stopped', text: had })
  await tell(c, 'Sum up my month'); t += 1000
  await ok(api.PUT('/workspace/pause', { body: { reason: 'Test' } }))
  expect((await see(c)).status).toBe('stopped')
  expect(await why(tell(c, 'Hello'))).toBe('409 paused')
})
test('without an agreement nothing is read', async () => {
  const c = await make()
  mock.cause('no_consent')
  expect(await why(tell(c, 'What needs my answer today?'))).toBe('409 consent_required')
  expect((await ok(api.GET('/chats/{id}', id(c)))).messages).toEqual([])
})
test('live events carry whole messages and say when the connection is away', async () => {
  const c = await make(), lost: boolean[] = [], got: string[] = [], stop = new AbortController()
  await tell(c, 'Hello')
  let down = true
  setTransport((r) => { if (down && r.url.endsWith('/events')) { down = false; return Promise.reject(new TypeError('offline')) } return handle(r) })
  for await (const e of chatEvents(c, stop.signal, (x) => lost.push(x), 1)) {
    got.push(e === 'open' ? 'open' : e.status)
    if (e !== 'open' && e.status === 'done') break
    t += 60_000
  }
  stop.abort()
  expect(lost).toEqual([true, false])
  expect([got[0], got.at(-1)]).toEqual(['open', 'done'])
})
test('someone new joins the company of their address, until they made something', async () => {
  const join = (domain: string) => ok(api.POST('/workspace/join', { body: { domain } }))
  expect(await why(join('company.com'))).toBe('403 forbidden')
  mock.cause('may_join')
  expect(await why(join('other.example'))).toBe('403 forbidden')
  expect(await join('company.com')).toMatchObject({ role: 'member', workspace: { kind: 'company', domain: 'company.com' }, may_join: null })
  mock.cause('may_join')
  await make()
  expect(await why(join('company.com'))).toBe('409 not_empty')
})
test('joining is refused once the notice was agreed to, and someone alone adds nobody', async () => {
  mock.cause('may_join')
  expect(await why(api.POST('/people', { body: { email: 'sam@other.example', role: 'member' } }).then((r) => ok(Promise.resolve(r))))).toBe('409 personal_workspace')
  expect(await why(ok(api.GET('/inferstack/keys')))).toBe('403 forbidden')
  mock.cause('no_consent')
  const notice = await ok(api.GET('/consent/notice', { params: { query: { region: 'UK' } } }))
  await ok(api.POST('/consent', { body: { region: 'UK', lang: 'en', notice_version: 1, notice_sha256: notice.sha256, age_confirmed: true, purposes: ['run'] } }))
  expect(await why(ok(api.POST('/workspace/join', { body: { domain: 'company.com' } })))).toBe('409 not_empty')
})
test('leaving and removing are for a company that formed by its domain, and each refusal has its reason', async () => {
  const leave = () => ok(api.POST('/workspace/leave')), remove = (x: string) => ok(api.DELETE('/people/{id}', { params: { path: { id: x } } }))
  const people = async () => (await ok(api.GET('/people'))).data, me = await ok(api.GET('/me'))
  const all = await people(), other = all.find((p) => p.role === 'admin' && p.id !== me.id)!, member = all.find((p) => p.role === 'member')!
  expect(await why(leave())).toBe('409 not_supported')
  expect(await why(remove(member.id))).toBe('409 not_supported')
  mock.cause('in_company')
  expect(await why(remove(me.id))).toBe('409 yourself')
  await remove(member.id)
  await remove(other.id)
  expect((await people()).map((p) => p.id)).not.toContain(member.id)
  expect(await why(leave())).toBe('409 last_admin')
  await make()
  await ok(api.PATCH('/people/{id}', { params: { path: { id: (await people()).find((p) => p.id !== me.id)!.id } }, body: { role: 'admin' } }))
  expect(await leave()).toMatchObject({ role: 'admin', operator: false, workspace: { kind: 'personal', domain: null }, may_join: null })
  expect((await ok(api.GET('/chats'))).data.length).toBeGreaterThan(0)
  expect(await why(leave())).toBe('409 personal_workspace')
  expect(await why(remove(member.id))).toBe('409 personal_workspace')
})
