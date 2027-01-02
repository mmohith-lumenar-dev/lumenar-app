import { QueryClient, infiniteQueryOptions, queryOptions } from '@tanstack/react-query'
import { ApiError, type Schemas, api, ok } from './client'
import { askAgain } from '../model/assistant'
import { type Chat, isWorking, mergeChat } from '../model/chat'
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
const pages = <T, P extends Page<T> = Page<T>>(key: readonly unknown[], get: (cursor: string | undefined, signal: AbortSignal) => Promise<{ data?: P }>) =>
  infiniteQueryOptions({ queryKey: key, queryFn: ({ pageParam, signal }) => ok(get(pageParam, signal)), initialPageParam: undefined as string | undefined, getNextPageParam: (p: P) => p.next_cursor ?? undefined })

export const Q = {
  me: queryOptions({ queryKey: ['me'], queryFn: ({ signal }) => ok(api.GET('/me', { signal })), /* An ended session is noticed even when nothing else asks. */ refetchInterval: 60_000 }),
  chats: queryOptions({ queryKey: ['chats'], queryFn: ({ signal }) => list(api.GET('/chats', { signal })), refetchInterval: 60_000 }),
  /** Live events fill it in. Asking now and then as well finds out when something on the way holds those back. */
  chat: (id: string) => queryOptions<Chat>({
    queryKey: ['chat', id], staleTime: 5_000, refetchInterval: (q) => (q.state.data?.messages.some(isWorking) ? 5_000 : false),
    queryFn: async ({ signal }) => { const got = await ok(api.GET('/chats/{id}', { signal, params: { path: { id } } })); return mergeChat(client.getQueryData<Chat>(['chat', id]), got) },
  }),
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

  /* the person's own assistant. It works in the background, so opening a page always asks again. */
  brief: queryOptions({ queryKey: ['brief'], queryFn: ({ signal }) => ok(api.GET('/brief', { signal })), staleTime: 0 }),
  meetings: queryOptions({ queryKey: ['meetings'], queryFn: ({ signal }) => ok(api.GET('/meetings', { signal })), staleTime: 0, refetchInterval: 60_000 }),
  followUps: { ...pages<S['FollowUp']>(['follow-ups'], (cursor, signal) => api.GET('/follow-ups', { signal, params: { query: { cursor, limit: 50 } } })), staleTime: 0 },
  documents: { ...pages<S['Document'], Page<S['Document']> & { web_research_available: boolean }>(['documents'], (cursor, signal) => api.GET('/documents', { signal, params: { query: { cursor, limit: 25 } } })), staleTime: 0 },
  writingStyle: queryOptions({ queryKey: ['writing-style'], queryFn: ({ signal }) => ok(api.GET('/writing-style', { signal })), staleTime: 0 }),
  myRules: queryOptions({ queryKey: ['my-rules'], queryFn: ({ signal }) => ok(api.GET('/my-rules', { signal })) }),
  importantPeople: queryOptions({ queryKey: ['important-people'], queryFn: ({ signal }) => list(api.GET('/important-people', { signal })) }),
  /** Right after it was started it can still be missing, so that is asked again for a while. */
  task: (id: string, at: number) => queryOptions({ queryKey: ['task', id], queryFn: ({ signal }) => ok(api.GET('/tasks/{id}', { signal, params: { path: { id } } })), staleTime: 0, refetchInterval: (q) => askAgain(q.state.data, q.state.error, Date.now() - at) }),
}

export type Topic = 'me' | 'chats' | 'chat' | 'consent' | 'notice' | 'workspace' | 'agents' | 'drafts' | 'approvals' | 'channels' | 'people' | 'teams' | 'templates' | 'sources' | 'apps' | 'connections' | 'requests' | 'engines' | 'runs' | 'versions' | 'audit' | 'keys' | 'stats' | 'ledger' | 'brief' | 'meetings' | 'follow-ups' | 'documents' | 'writing-style' | 'my-rules' | 'important-people' | 'task'
/** Marks these as old. The ones on screen are fetched again now, the rest when someone opens them. */
export const refresh = (...topics: Topic[]) => Promise.all(topics.map((t) => client.invalidateQueries({ queryKey: [t] })))

/** Puts the server's answer straight into a list, so the page doesn't wait for a second request. */
export function put<T extends { id: string }>(key: readonly unknown[], item: T, atTop = false) {
  client.setQueryData<T[] | null>(key, (was) => { const all = was ?? []; return all.some((x) => x.id === item.id) ? all.map((x) => (x.id === item.id ? item : x)) : atTop ? [item, ...all] : [...all, item] })
}
export const drop = (key: readonly unknown[], id: string) => client.setQueryData<{ id: string }[] | null>(key, (all) => all?.filter((x) => x.id !== id))
