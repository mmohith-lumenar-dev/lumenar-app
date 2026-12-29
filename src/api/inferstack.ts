/* Inferstack's own answers, read as they are and turned into what the pages show. If the gateway changes, only this file does. */
import type { Schemas } from './client'

type G = { health: Schemas['GatewayHealth']; models: Schemas['GatewayModels']; call: Schemas['GatewayCall']; stats: Schemas['GatewayStats'] }
const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : 0)
const text = (x: unknown) => (typeof x === 'string' && x ? x : null)

export type Engine = { name: string; model: string; tier: string; up: boolean; /** The same model can run on several machines. Null when the gateway doesn't say. */ copies: { up: number; of: number } | null; error: string | null; context: number | null; precision: string | null; hourly_cost_usd: number | null; sha256: string | null; score: string | null }
export type Engines = { status: string; version: string; uptime_s: number; policy: string | null; data: Engine[] }
/** Health says which engines answer, the model list says what they are. Together they make one row each. */
export function enginesFrom(h: G['health'], m: G['models']): Engines {
  const about = new Map(m.data.flatMap((x) => (x.inferstack?.engine ? [[x.inferstack.engine, x.inferstack] as const] : [])))
  const data = Object.entries(h.engines ?? {}).map(([name, e]): Engine => {
    const a = about.get(name)
    return { name, model: text(e.model) ?? name, tier: text(e.tier) ?? text(a?.tier) ?? '', up: e.up === true, copies: num(e.replicas) > 0 ? { up: num(e.healthy_replicas), of: num(e.replicas) } : null, error: text(e.error), context: a?.ctx ?? null, precision: text(a?.precision), hourly_cost_usd: a?.hourly_cost_usd ?? null, sha256: text(a?.model_sha256), score: a?.eval ? `${num(a.eval.score)} of ${num(a.eval.total)} on ${a.eval.suite}` : null }
  })
  return { status: h.status, version: h.version ?? '', uptime_s: num(h.uptime_s), policy: text(m.data.find((x) => x.inferstack?.kind === 'session_aware_router')?.inferstack?.default_policy), data }
}

/** It answers, but some of its machines don't, so there is less room for work. */
export const partlyUp = (e: Engine) => e.up && !!e.copies && e.copies.up < e.copies.of
/** With one engine down the gateway answers 503, with the same full list in it. That list is what people need just then. */
export const isHealth = (body: unknown) => typeof (body as Partial<G['health']> | null)?.engines === 'object'

/** One row of the ledger. */
export type Call = { at: string; session: string; engine: string; task: string | null; policy: string | null; ok: boolean; status: string; route: string | null; failover: string | null; read: number; cached: number; wrote: number; hit: number; first_ms: number; ms: number; cost: number; reference: number }
export function callFrom(r: G['call']): Call {
  const fresh = num(r.prompt_n), cached = num(r.cache_n)
  return {
    at: new Date(num(r.ts) * 1000).toISOString(), session: r.session_id ?? '', engine: r.engine ?? '', task: text(r.task), policy: text(r.policy), ok: r.status === 'ok', status: r.status ?? '', route: text(r.route), failover: text(r.failover),
    read: fresh + cached, cached, wrote: num(r.predicted_n), hit: fresh + cached ? cached / (fresh + cached) : 0, first_ms: num(r.ttft_ms), ms: num(r.latency_ms), cost: num(r.cost_usd), reference: num(r.reference_cost_usd),
  }
}
/** The agent a session belongs to. The gateway names those sessions agent:<id>. */
export const agentIn = (session: string) => /^agent:(.+)$/.exec(session)?.[1] ?? null

export type Totals = { requests: number; sessions: number; cost: number; reference: number; saved: number; hit: number; ms: number; errors: number }
export const totalsFrom = ({ totals: t }: G['stats']): Totals => ({ requests: num(t.requests), sessions: num(t.sessions), cost: num(t.cost_usd), reference: num(t.reference_cost_usd), saved: num(t.savings_usd), hit: num(t.cache_hit_ratio), ms: num(t.avg_latency_ms), errors: num(t.errors) })
