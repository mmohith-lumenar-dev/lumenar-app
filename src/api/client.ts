import createClient from 'openapi-fetch'
import { isHealth } from './inferstack'
import type { components, paths } from './schema'

export type Schemas = components['schemas']

/** Requests need a full address outside a web page (tests) and in the one-file demo, where the origin is "null". */
const origin = typeof location !== 'undefined' && location.origin.startsWith('http') ? location.origin : 'http://localhost'
export const PREFIX = '/api/app'
export const BASE = origin + PREFIX

type Send = (req: Request) => Promise<Response>
let send: Send = (req) => fetch(req)
/** The mock server plugs in here. Everything above this line is the same with a real one. */
export const setTransport = (f: Send) => { send = f }
export const request: Send = (req) => send(req)

let signedOut = () => {}
/** Called when the session has ended, wherever that was noticed. */
export const onSignedOut = (f: () => void) => { signedOut = f }

/** What went wrong, in one sentence that can be shown as it is. Status 0 means the server was never reached. */
export class ApiError extends Error {
  constructor(
    readonly status: number, message: string, readonly code = 'unknown',
    readonly fields: Record<string, string> = {}, readonly retryAfter: number | null = null,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}
const WORDS: Record<number, string> = {
  401: 'You were signed out. Sign in to carry on.',
  403: "You don't have access to this.",
  404: "This isn't here any more, or you can't see it.",
  409: 'This changed while you were looking at it. Check it and try again.',
  429: 'Too many requests at once. Try again in a moment.',
}
const words = (status: number) => WORDS[status] ?? (status >= 500 ? 'Something went wrong on the server. Try again in a moment.' : "That didn't work. Check it and try again.")

/** The server has no such route yet. Nothing is broken, and asking again won't help. */
export const notBuilt = (e: unknown) => e instanceof ApiError && (e.status === 404 || e.status === 501)

/** Reads our error shape, and the two the gateway uses: `{error:{message}}` and FastAPI's `{detail}`. Never shows raw HTML. */
export async function toError(res: Response): Promise<ApiError> {
  const body = await res.json().catch(() => null) as { error?: { code?: unknown; message?: unknown; fields?: unknown }; detail?: unknown } | null
  const said = body?.error?.message ?? body?.detail, fields: Record<string, string> = {}
  if (body?.error?.fields && typeof body.error.fields === 'object') Object.assign(fields, body.error.fields)
  // FastAPI lists each wrong field as { loc: ['body', 'email'], msg: '...' }.
  if (Array.isArray(body?.detail)) for (const d of body.detail) if (Array.isArray(d?.loc)) fields[String(d.loc.at(-1))] = String(d.msg)
  const after = Number(res.headers.get('Retry-After') ?? NaN)
  return new ApiError(res.status, typeof said === 'string' && said ? said : words(res.status), String(body?.error?.code ?? 'unknown'), fields, Number.isFinite(after) ? after : null)
}

export const api = createClient<paths>({ baseUrl: BASE, credentials: 'same-origin', fetch: request })
api.use({
  onRequest({ request: r }) {
    // Another site can't set this header, so it can't act with this person's cookie.
    if (r.method !== 'GET') r.headers.set('X-Lumenar-App', '1')
    return r
  },
  async onResponse({ response, schemaPath }) {
    if (response.ok) return
    if (response.status === 503 && schemaPath === '/inferstack/health') { const body: unknown = await response.clone().json().catch(() => null); if (isHealth(body)) return Response.json(body) }
    if (response.status === 401) signedOut()
    throw await toError(response)
  },
  onError: ({ error }) =>
    error instanceof ApiError || (error instanceof Error && error.name === 'AbortError') ? error : new ApiError(0, "Can't reach Lumenar. Check your connection and try again.", 'offline'),
})

/** Tells the server about a bug on this page, so it isn't only the person in front of it who knows. Refusals from the server are not bugs.
    ponytail: ten per page load and no grouping. Swap in a real error tracker when there is one. */
let reports = 0
export function report(e: unknown) {
  if (__MOCK__ || e instanceof ApiError || (e instanceof Error && e.name === 'AbortError') || ++reports > 10) return
  const message = String(e instanceof Error ? (e.stack ?? e.message) : e).slice(0, 2000)
  void api.POST('/client-errors', { body: { message, path: location.pathname }, keepalive: true }).catch(() => {})
}

/** The answer itself. A failed call has already thrown an ApiError. */
export const ok = async <T>(call: Promise<{ data?: T }>): Promise<T> => (await call).data as T
