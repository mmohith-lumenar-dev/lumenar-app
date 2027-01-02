import type { Message } from '../model/chat'
import { ApiError, BASE, type Schemas, request, toError } from './client'

export type RunEvent = Schemas['RunEvent']
const TYPES = ['snapshot', 'status', 'delta', 'done']

/** The data of each server-sent event. Copes with events cut in half, any line ending, comments and several data lines. */
export async function* sse(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const reader = body.getReader(), decoder = new TextDecoder()
  let rest = '', data: string[] = []
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) return
      // A \r at the very end may be half of a \r\n, so it waits for the next piece.
      const lines = (rest + decoder.decode(value, { stream: true })).split(/\r\n|\n|\r(?!$)/)
      rest = lines.pop()!
      for (const line of lines) {
        if (line.startsWith('data:')) data.push(line.slice(5).replace(/^ /, ''))
        else if (line === '' && data.length) { yield data.join('\n'); data = [] }
      }
    }
  } finally { await reader.cancel().catch(() => {}) }
}

/** Skips what it can't read or doesn't know, so a newer server never breaks an older page. */
function parse(text: string): RunEvent | null {
  try {
    const e = JSON.parse(text)
    return TYPES.includes(e?.type) ? e : null
  } catch { return null }
}
const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((done) => { const t = setTimeout(done, ms); signal.addEventListener('abort', () => { clearTimeout(t); done() }, { once: true }) })
/** Waits, but no longer than until the network is back. */
const calm = (ms: number, signal: AbortSignal) => {
  const back = new AbortController(), on = () => back.abort()
  globalThis.addEventListener?.('online', on)
  return sleep(ms, AbortSignal.any([signal, back.signal])).finally(() => globalThis.removeEventListener?.('online', on))
}

/** Follows one run to its end. A dropped connection is picked up again; the server then starts with a fresh snapshot. */
export async function* runEvents(id: string, signal: AbortSignal, wait = 500): AsyncGenerator<RunEvent> {
  for (let misses = 0; misses < 5; misses++) {
    if (misses) await sleep(wait * 2 ** misses, signal)
    if (signal.aborted) return
    try {
      const res = await request(new Request(`${BASE}/runs/${encodeURIComponent(id)}/events`, { headers: { Accept: 'text/event-stream' }, credentials: 'same-origin', signal }))
      if (!res.ok || !res.body) throw await toError(res)
      for await (const text of sse(res.body)) {
        if (text.trim() === '[DONE]') return
        const e = parse(text)
        if (!e) continue
        misses = 0
        yield e
        if (e.type === 'done') return
      }
    } catch (e) {
      if (signal.aborted) return
      // Trying again won't help when the answer is "no".
      if (e instanceof ApiError && e.status >= 400 && e.status < 500 && e.status !== 429) throw e
    }
  }
  throw new ApiError(0, 'Lost the connection to this run. It carries on without this page.', 'offline')
}

const aMessage = (text: string): Message | null => {
  try { const m = JSON.parse(text); return m && typeof m.id === 'string' && typeof m.text === 'string' && Array.isArray(m.steps) && Array.isArray(m.approval_ids) ? m : null } catch { return null }
}
/** Follows a chat for as long as someone listens. `open` comes after every new connection: what was missed has to be asked for then.
    It never gives up by itself, because the answer is made with or without this page. `lost` says whether the connection is away. */
export async function* chatEvents(id: string, signal: AbortSignal, lost: (is: boolean) => void, wait = 500): AsyncGenerator<Message | 'open'> {
  for (let misses = 0; !signal.aborted; misses++) {
    if (misses) await calm(Math.min(wait * 2 ** misses, 15_000), signal)
    if (signal.aborted) return
    try {
      const res = await request(new Request(`${BASE}/chats/${encodeURIComponent(id)}/events`, { headers: { Accept: 'text/event-stream' }, credentials: 'same-origin', signal }))
      if (!res.ok || !res.body) throw await toError(res)
      lost(false)
      yield 'open'
      for await (const text of sse(res.body)) { const m = aMessage(text); if (m) { misses = 0; yield m } }
    } catch (e) {
      if (signal.aborted) return
      // Too many pages follow something at once: the connection is fine, and asking now and then goes on.
      if (e instanceof ApiError && e.status === 429) continue
      if (e instanceof ApiError && e.status >= 400 && e.status < 500) throw e
      lost(true)
    }
  }
}
