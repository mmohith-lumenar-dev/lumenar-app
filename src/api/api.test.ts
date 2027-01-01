import { afterEach, expect, test, vi } from 'vitest'
import { routeWords } from '../model/route'
import { ApiError, api, notBuilt, ok, onSignedOut, setTransport, toError } from './client'
import { runEvents, sse } from './stream'

const json = (body: unknown, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } })
const stream = (...parts: string[]) => new ReadableStream<Uint8Array>({ start(c) { for (const p of parts) c.enqueue(new TextEncoder().encode(p)); c.close() } })
const all = async <T>(g: AsyncGenerator<T>) => { const out: T[] = []; for await (const x of g) out.push(x); return out }
const caught = (p: Promise<unknown>) => p.then(() => { throw new Error('should have failed') }, (e) => e as ApiError)
afterEach(() => { setTransport((r) => fetch(r)); onSignedOut(() => {}) })

test('events survive being cut anywhere, with any line ending', async () => {
  const text = ': hello\r\n\r\ndata: {"a":"£1"}\r\n\r\ndata: one\ndata: two\n\nevent: x\rdata:three\r\rdata: never finished'
  const want = ['{"a":"£1"}', 'one\ntwo', 'three']
  expect(await all(sse(stream(text)))).toEqual(want)
  const bytes = new TextEncoder().encode(text)
  const oneByOne = new ReadableStream<Uint8Array>({ start(c) { for (const b of bytes) c.enqueue(new Uint8Array([b])); c.close() } })
  expect(await all(sse(oneByOne))).toEqual(want)
})

test('a run is followed through a dropped connection, and unknown events are skipped', async () => {
  const e = (x: unknown) => `data: ${JSON.stringify(x)}\n\n`
  const answers = [stream(e({ type: 'snapshot', output: '', status: 'queued' }), e({ type: 'from_the_future' }), 'data: {broken\n\n'), stream(e({ type: 'snapshot', output: 'Sa', status: 'running' }), e({ type: 'delta', text: 'les' }), e({ type: 'done', run: { id: 'r1' } }), e({ type: 'delta', text: 'late' }))]
  setTransport(async () => new Response(answers.shift()))
  expect((await all(runEvents('r1', new AbortController().signal, 1))).map((x) => x.type)).toEqual(['snapshot', 'snapshot', 'delta', 'done'])
})

test('a run nobody may see fails at once, and a dead server gives up with words', async () => {
  const send = vi.fn(async () => json({ error: { code: 'forbidden', message: 'Not yours.' } }, 403))
  setTransport(send)
  expect((await caught(all(runEvents('r1', new AbortController().signal, 1)))).status).toBe(403)
  expect(send).toHaveBeenCalledTimes(1)
  setTransport(async () => { throw new TypeError('Failed to fetch') })
  expect((await caught(all(runEvents('r1', new AbortController().signal, 1)))).code).toBe('offline')
})

test('every kind of error becomes one plain sentence', async () => {
  expect(await toError(json({ error: { code: 'already_decided', message: 'Priya already answered.' } }, 409))).toMatchObject({ status: 409, code: 'already_decided', message: 'Priya already answered.' })
  expect(await toError(json({ detail: 'No such agent' }, 404))).toMatchObject({ message: 'No such agent' })
  expect(await toError(json({ detail: [{ loc: ['body', 'email'], msg: 'not an email' }] }, 422))).toMatchObject({ fields: { email: 'not an email' }, message: "That didn't work. Check it and try again." })
  expect((await toError(new Response('<html>Bad gateway</html>', { status: 502 }))).message).not.toContain('<')
  expect(await toError(json({}, 429, { 'Retry-After': '12' }))).toMatchObject({ retryAfter: 12 })
})

test('only a missing route means "not connected yet"', () => {
  expect([404, 501, 0, 401, 403, 429, 500, 502].filter((status) => notBuilt(new ApiError(status, '')))).toEqual([404, 501])
  expect(notBuilt(new Error('404'))).toBe(false)
})

test('calls send the app header, never a key, and notice an ended session', async () => {
  const seen: Request[] = [], out = vi.fn()
  onSignedOut(out)
  setTransport(async (r) => { seen.push(r); return r.url.endsWith('/me') ? json({}, 401) : json({ data: [] }) })
  expect(await ok(api.GET('/agents'))).toEqual({ data: [] })
  await caught(api.PATCH('/me', { body: { job: 'Sales' } }))
  expect(seen.map((r) => [r.method, r.headers.get('X-Lumenar-App'), r.headers.get('Authorization')])).toEqual([['GET', null, null], ['PATCH', '1', null]])
  expect(out).toHaveBeenCalledTimes(1)
  setTransport(async () => { throw new TypeError('Failed to fetch') })
  expect(await caught(api.GET('/agents'))).toMatchObject({ status: 0, code: 'offline' })
})

test('routing reasons read as sentences, and unknown ones are left alone', () => {
  expect(routeWords('escalated:code')).toBe('Moved to the stronger model, because the job needs code')
  expect(routeWords('session_sticky:cheap')).toMatch(/same engine/)
  expect(routeWords('strong:context_upgrade')).toMatch(/more room/)
  expect(routeWords('policy:cost')).toMatch(/cheapest/)
  expect(routeWords('new_session:extract')).toMatch(/smaller model/)
  expect(routeWords('new_session:reason')).toMatch(/stronger model.*step-by-step/)
  expect(routeWords('something_new:x')).toBeNull()
})
