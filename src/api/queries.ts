import { QueryClient, infiniteQueryOptions, queryOptions } from '@tanstack/react-query'
import { ApiError, type Schemas, api, ok } from './client'
import { moving } from '../model/format'
import { callFrom, enginesFrom, totalsFrom } from './inferstack'

type S = Schemas
export const client = new QueryClient({
  defaultOptions: {
    // Asking again only helps when the server had a problem, not when it said no.
    queries: { staleTime: 15_000, retry: (n, e) => n < 2 && !(e instanceof ApiError && e.status >= 400 && e.status < 500), retryDelay: (n) => 500 * 2 ** n },
  },
})

type Listed<T> = { data?: { data: T[] } }
const list = async <T>(call: Promise<Listed<T>>) => (await ok(call)).data
type Page<T> = { data: T[]; next_cursor: string | null }
const pages = <T>(key: readonly unknown[], get: (cursor: string | undefined, signal: AbortSignal) => Promise<{ data?: Page<T> }>) =>
  infiniteQueryOptions({ queryKey: key, queryFn: ({ pageParam, signal }) => ok(get(pageParam, signal)), initialPageParam: undefined as string | undefined, getNextPageParam: (p: Page<T>) => p.next_cursor ?? undefined })

export const Q = {
  me: queryOptions({ queryKey: ['me'], queryFn: ({ signal }) => ok(api.GET('/me', { signal })), /* An ended session is noticed even when nothing else asks. */ refetchInterval: 60_000 }),
  consent: queryOptions({ queryKey: ['consent'], queryFn: ({ signal }) => ok(api.GET('/consent', { signal })) }),
  notice: (region: string, lang: string) => queryOptions({ queryKey: ['notice', region, lang], queryFn: ({ signal }) => ok(api.GET('/consent/notice', { signal, params: { query: { region, lang } } })) }),
  workspace: queryOptions({ queryKey: ['workspace'], queryFn: ({ signal }) => ok(api.GET('/workspace', { signal })), refetchInterval: 60_000 }),
  agents: queryOptions({ queryKey: ['agents'], queryFn: ({ signal }) => list(api.GET('/agents', { signal })), refetchInterval: 30_000 }),
  drafts: queryOptions({ queryKey: ['drafts'], queryFn: ({ signal }) => list(api.GET('/drafts', { signal })), refetchInterval: (q) => (q.state.data?.some((d: S['Draft']) => d.test?.status === 'running') ? 1000 : false) }),
  approvals: queryOptions({ queryKey: ['approvals', 'open'], queryFn: ({ signal }) => list(api.GET('/approvals', { signal, params: { query: { state: 'open', limit: 100 } } })), refetchInterval: (q) => (q.state.data?.some((p: S['Approval']) => p.send_at || p.status === 'sending') ? 1000 : 15_000) }),
  decided: queryOptions({ queryKey: ['approvals', 'decided'], queryFn: ({ signal }) => list(api.GET('/approvals', { signal, params: { query: { state: 'decided', limit: 50 } } })) }),
  channels: queryOptions({ queryKey: ['channels'], queryFn: ({ signal }) => ok(api.GET('/me/notification-channels', { signal })) }),
  people: queryOptions({ queryKey: ['people'], queryFn: ({ signal }) => list(api.GET('/people', { signal })) }),
  teams: queryOptions({ queryKey: ['teams'], queryFn: ({ signal }) => list(api.GET('/teams', { signal })) }),
  templates: queryOptions({ queryKey: ['templates'], queryFn: ({ signal }) => list(api.GET('/templates', { signal })) }),
  sources: queryOptions({ queryKey: ['sources'], queryFn: ({ signal }) => list(api.GET('/sources', { signal })) }),
  apps: queryOptions({ queryKey: ['apps'], queryFn: ({ signal }) => list(api.GET('/apps', { signal })) }),
  connections: queryOptions({ queryKey: ['connections'], queryFn: ({ signal }) => list(api.GET('/connections', { signal })) }),
  requests: queryOptions({ queryKey: ['requests'], queryFn: ({ signal }) => list(api.GET('/requests', { signal })), refetchInterval: 60_000 }),
  engines: queryOptions({ queryKey: ['engines'], queryFn: async ({ signal }) => { const [h, m] = await Promise.all([ok(api.GET('/inferstack/health', { signal })), ok(api.GET('/inferstack/models', { signal }))]); return enginesFrom(h, m) }, refetchInterval: 30_000 }),

  /* one page at a time */
  runs: (id: string) => ({ ...pages<S['Run']>(['runs', id], (cursor, signal) => api.GET('/agents/{id}/runs', { signal, params: { path: { id }, query: { cursor, limit: 25 } } })), refetchInterval: (q: { state: { data?: { pages: Page<S['Run']>[] } } }) => (q.state.data?.pages.some((p) => p.data.some((r) => moving(r))) ? 1500 : 30_000) }),
  versions: (id: string) => queryOptions({ queryKey: ['versions', id], queryFn: ({ signal }) => list(api.GET('/agents/{id}/versions', { signal, params: { path: { id } } })) }),
  audit: (type: S['AuditType'] | undefined, q: string) => pages<S['AuditEntry']>(['audit', type, q], (cursor, signal) => api.GET('/audit', { signal, params: { query: { type, q: q || undefined, cursor, limit: 50 } } }) as Promise<{ data?: Page<S['AuditEntry']> }>),
  keys: queryOptions({ queryKey: ['keys'], queryFn: ({ signal }) => list(api.GET('/inferstack/keys', { signal })) }),
  stats: queryOptions({ queryKey: ['stats'], queryFn: async ({ signal }) => totalsFrom(await ok(api.GET('/inferstack/stats', { signal }))) }),
  ledger: (limit: number) => queryOptions({ queryKey: ['ledger', limit], queryFn: async ({ signal }) => (await list(api.GET('/inferstack/ledger', { signal, params: { query: { limit } } }))).map(callFrom) }),
}

export type Topic = 'me' | 'consent' | 'notice' | 'workspace' | 'agents' | 'drafts' | 'approvals' | 'channels' | 'people' | 'teams' | 'templates' | 'sources' | 'apps' | 'connections' | 'requests' | 'engines' | 'runs' | 'versions' | 'audit' | 'keys' | 'stats' | 'ledger'
/** Marks these as old. The ones on screen are fetched again now, the rest when someone opens them. */
export const refresh = (...topics: Topic[]) => Promise.all(topics.map((t) => client.invalidateQueries({ queryKey: [t] })))

/** Puts the server's answer straight into a list, so the page doesn't wait for a second request. */
export function put<T extends { id: string }>(key: readonly unknown[], item: T, atTop = false) {
  client.setQueryData<T[] | null>(key, (was) => { const all = was ?? []; return all.some((x) => x.id === item.id) ? all.map((x) => (x.id === item.id ? item : x)) : atTop ? [item, ...all] : [...all, item] })
}
export const drop = (key: readonly unknown[], id: string) => client.setQueryData<{ id: string }[] | null>(key, (all) => all?.filter((x) => x.id !== id))
