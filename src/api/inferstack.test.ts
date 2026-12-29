import { expect, test } from 'vitest'
import { api, ok, setTransport } from './client'
import { agentIn, callFrom, enginesFrom, partlyUp, totalsFrom } from './inferstack'

/* Shapes as the published Lumenar Console reads them. */
test('health and the model list become one row per engine', () => {
  // The gateway also sends each engine's address. The app has to ignore it.
  const health = { status: 'ok', version: '0.4.1', uptime_s: 3600, engines: { cheap: { up: true, url: 'http://10.0.0.5:8000', model: 'qwen-7b', tier: 'cheap' }, strong: { up: false, model: 'qwen-14b', tier: 'strong', error: 'connection refused' } } }
  const e = enginesFrom(
    health,
    { data: [{ id: 'auto', inferstack: { kind: 'session_aware_router', default_policy: 'balanced' } }, { id: 'cheap', inferstack: { engine: 'cheap', ctx: 8192, precision: 'FP8', hourly_cost_usd: 0.3, eval: { suite: 'core', score: 18, total: 20 } } }] },
  )
  expect(e.policy).toBe('balanced')
  expect(e.data).toMatchObject([{ name: 'cheap', up: true, context: 8192, score: '18 of 20 on core' }, { name: 'strong', up: false, error: 'connection refused', context: null }])
  // An address inside the company network has no business on the page.
  expect(JSON.stringify(e)).not.toContain('10.0.0.5')
})
test('an engine with some machines down is partly up, and an older gateway is not guessed about', () => {
  const at = (x: object) => enginesFrom({ status: 'ok', engines: { cheap: { up: true, ...x } } }, { data: [] }).data[0]
  expect([at({ replicas: 2, healthy_replicas: 1 }), at({ replicas: 2, healthy_replicas: 2 }), at({}), at({ up: false, replicas: 2, healthy_replicas: 0 })].map(partlyUp)).toEqual([true, false, false, false])
})
test('with an engine down the gateway answers 503, and the list in it still counts', async () => {
  const says = (body: object) => setTransport(async () => Response.json(body, { status: 503 }))
  says({ status: 'degraded', engines: { cheap: { up: true }, strong: { up: false } } })
  expect(await ok(api.GET('/inferstack/health'))).toMatchObject({ status: 'degraded', engines: { strong: { up: false } } })
  says({ error: { code: 'engine_unavailable', message: 'Not now.' } })
  await expect(ok(api.GET('/inferstack/health'))).rejects.toMatchObject({ status: 503, message: 'Not now.' })
})
test('a ledger row keeps its numbers, and missing ones never show as NaN', () => {
  expect(callFrom({ ts: 1798106400, session_id: 'agent:sales', engine: 'cheap', task: 'summarize', policy: 'balanced', status: 'ok', prompt_n: 24, cache_n: 1376, predicted_n: 60, ttft_ms: 90, latency_ms: 800, cost_usd: 0.000086, reference_cost_usd: 0.000666, failover: '' })).toMatchObject({ at: new Date(1798106400_000).toISOString(), read: 1400, ok: true, failover: null, cost: 0.000086 })
  expect(callFrom({}).hit).toBe(0)
  expect(Object.values(callFrom({})).some((x) => typeof x === 'number' && Number.isNaN(x))).toBe(false)
  expect([agentIn('agent:sales'), agentIn('sess_x')]).toEqual(['sales', null])
})
test('totals cope with a gateway that has seen nothing yet', () => {
  expect(totalsFrom({ totals: {} })).toEqual({ requests: 0, sessions: 0, cost: 0, reference: 0, saved: 0, hit: 0, ms: 0, errors: 0 })
})
