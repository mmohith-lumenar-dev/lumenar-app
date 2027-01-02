/* What the mock server keeps. Dates move with today, so the sample always looks recent. */
import type { Schemas } from '../api/client'
import { APPS, SOURCES, type SampleApp, TEAMS } from '../model/samples'
import { WEEKDAYS, ZONE } from '../model/schedule'
import { type Assistant, seedAssistant } from './assistant'
import { type StoredChat, seedChats } from './chat'

type S = Schemas
export type StoredAgent = Pick<S['Agent'], 'id' | 'owner' | 'status' | 'version' | 'plan' | 'style' | 'stopped' | 'shares'> & { was?: 'on' | 'stopped'; standing: { to: string; until: string } | null; edits: number }
export type StoredVersion = Omit<S['Version'], 'sample'>
export type StoredDraft = Pick<S['Draft'], 'id' | 'request' | 'agent_id' | 'reason' | 'plan' | 'guessed'> & { owner: string; test: { plan: string; runs: string[] } | null }
/** `pending` is a yes that can still be taken back. */
export type StoredApproval = Omit<S['Approval'], 'check' | 'agent_name'> & { pending?: { ids: string[] | null; body?: string; dropped: string[]; standing: boolean } }
export type Job = { run: string; starts: number; ends: number; text: string }
export type Db = {
  signedIn: boolean; me: S['Me']; /** The Slack member ID, and whether a Teams link is kept. */ channels?: { slack: string | null; teams: boolean }; people: S['Person'][]; workspace: S['Workspace']; apps: (SampleApp & { approved: string[] | null })[]
  connections: S['Connection'][]; signIns: Record<string, S['ConnectionStart']>; consent?: { region: string | null; on: string[] }; templates: S['Template'][]; requests: S['AdminRequest'][]
  agents: StoredAgent[]; versions: Record<string, StoredVersion[]>; drafts: StoredDraft[]; runs: S['Run'][]; jobs: Job[]; approvals: StoredApproval[]
  audit: S['AuditEntry'][]; keys: S['ApiKey'][]; ledger: S['GatewayCall'][]; done: Record<string, unknown>; nextId: number; assistant: Assistant; chats: StoredChat[]
}

const MIN = 6e4, HOUR = 60 * MIN, DAY = 24 * HOUR
const who = (id: string, name: string) => ({ id, name })
export const JORDAN = who('p-jordan', 'Jordan Lee')
const RAVI = who('p-ravi', 'Ravi Menon'), PRIYA = who('p-priya', 'Priya Nair'), SAM = who('p-sam', 'Sam Patel'), ANA = who('p-ana', 'Ana Costa')
const COMPANIES = ['Acorn Print', 'Beacon Dental', 'Birch & Co', 'Bright Foods', 'Calder Tools', 'Cedar Homes', 'Corner Bakery', 'Delta Freight', 'Elm Studio', 'Fern Travel', 'Glenmore', 'Harbour Cafe', 'Hill Farm', 'Indigo Media', 'Juniper Spa', 'Kestrel IT', 'Lakeside Gym', 'Maple Toys', 'Mill Lane', 'Oak Street', 'Orchard Vets', 'Pine Office', 'Quay Books', 'River Cycles', 'Stone Bros', 'Tide Surf', 'Vale Energy', 'Willow Care']

export const ENGINES = [
  { name: 'cheap', tier: 'cheap', model: 'Qwen2.5 7B Instruct', ctx: 8192, precision: 'FP8', hourly_cost_usd: 0.3 },
  { name: 'strong', tier: 'strong', model: 'Qwen2.5 14B Instruct', ctx: 32768, precision: 'FP8', hourly_cost_usd: 0.92 },
]
/** One model call, priced the way the gateway does: engine time times the hourly cost, next to a list price for the same tokens. */
export function call(engine: string, route: string, warm: boolean, n: number, out: number): S['EngineUse'] {
  const e = ENGINES.find((x) => x.name === engine) ?? ENGINES[0], prompt = 1400 + (n % 9) * 60, cache_n = warm ? Math.round(prompt * 0.96) : 0, prompt_n = prompt - cache_n
  const ttft_ms = Math.round(60 + prompt_n * 0.45 + (n % 7) * 9), latency_ms = Math.round(ttft_ms + out * (engine === 'strong' ? 24 : 13))
  return {
    engine: e.name, model: e.model, route, failover: [], prompt_n, cache_n, predicted_n: out, cache_hit_ratio: cache_n / prompt, ttft_ms, latency_ms,
    cost_usd: (latency_ms / 3.6e6) * e.hourly_cost_usd, reference_cost_usd: (prompt * 0.6 + out * 2.4) / 1e6,
  }
}
const AGENTS: [id: string, engine: string][] = [['sales', 'cheap'], ['inv', 'cheap'], ['stock', 'cheap'], ['sup', 'strong'], ['', 'strong']]
/** 90 days of calls. The same every time, so numbers on the usage page don't jump about. */
function history(now: number): S['GatewayCall'][] {
  return Array.from({ length: 420 }, (_, i) => {
    const [agent, usual] = AGENTS[(i * 7 + (i >> 2)) % AGENTS.length], first = i % 11 === 0, up = i % 13 === 0, broke = i % 97 === 5
    const engine = up ? 'strong' : usual, use = call(engine, '', !first && !up, i, broke ? 0 : 40 + (i * 17) % 160)
    const { prompt_n, cache_n, predicted_n, ttft_ms, latency_ms, cost_usd, reference_cost_usd } = use
    return { engine, prompt_n, cache_n, predicted_n, ttft_ms, latency_ms, cost_usd, reference_cost_usd, ts: Math.round((now - (i * 5.1 + (i % 5)) * HOUR - 20 * MIN) / 1000), session_id: agent ? `agent:${agent}` : `sess_${(9000 + (i >> 3)).toString(36)}`, task: agent ? 'summarize' : i % 3 ? 'chat' : 'code', policy: agent ? 'balanced' : i % 3 ? 'quality' : 'balanced', status: broke ? 'engine_error' : 'ok', failover: broke ? 'strong' : null }
  })
}

export function seed(now = Date.now()): Db {
  const ago = (ms: number) => new Date(now - ms).toISOString()
  /** The last time it was this weekday and hour. */
  const last = (day: number, h: number, weeks = 0) => { const d = new Date(now); d.setHours(h, 0, 0, 0); while (d.getDay() !== day || d.getTime() > now) d.setDate(d.getDate() - 1); return new Date(d.getTime() - weeks * 7 * DAY).toISOString() }
  const plan = (p: Partial<S['Plan']> & Pick<S['Plan'], 'name' | 'source_id'>): S['Plan'] => ({
    schedule: { days: ['mon'], time: '09:00', timezone: ZONE }, write: 'Write a short summary', sends: true, recipients: { team_id: 't-sales', extra: [] }, only_if: null, instructions: null, routing: 'balanced', engine: null, budget_usd: null, empty_case: 'Send nothing', cases: [],
    uses: [{ connection_id: 'c-drive', app_id: 'drive', tools: ['Read sheets'], extra: false }, { connection_id: 'c-mail', app_id: 'mail', tools: ['Send email'], extra: false }], customised_by: {}, ...p,
  })
  const at = (days: S['Schedule']['days'], time: string) => ({ days, time, timezone: ZONE })
  const sales = plan({ name: 'Monday sales brief', source_id: 's-sales' })
  const inv = plan({ name: 'Overdue invoice reminders', source_id: 's-invoices', schedule: at(WEEKDAYS, '10:00'), recipients: { team_id: 't-customers', extra: [] }, write: 'Write a polite reminder for each', budget_usd: 5 })
  const stock = plan({ name: 'Weekly stock check', source_id: 's-stock', schedule: at(['fri'], '15:00'), recipients: { team_id: 't-ops', extra: ['orders@northwind.example'] }, write: 'Write a short list', only_if: { field: 'rows', op: 'gt', value: 0 }, customised_by: { only_if: 'Ravi Menon' } })
  stock.uses.push({ connection_id: 'c-orders', app_id: 'orders', tools: ['Check deliveries'], extra: true })
  const sup = plan({ name: 'Daily support digest', source_id: 's-tickets-old', schedule: at(WEEKDAYS, '08:00'), recipients: { team_id: 't-support', extra: [] } })

  let r = 0
  const names: Record<string, string> = Object.fromEntries(SOURCES.map((s) => [s.id, s.name]))
  const run = (agent_id: string, created: string, source: string, rows: number, held: number, output: string, x: Partial<S['Run']>): S['Run'] => ({
    id: 'r-' + ++r, agent_id, trigger: 'schedule', status: 'done', created_at: created, finished_at: created, period: null, read: { source_id: source, source_name: names[source] ?? 'Support tickets 2026', rows },
    held_back: { rows: held, columns: SOURCES.find((s) => s.id === source)?.columns.filter((c) => c.held).map((c) => c.name) ?? [], rule: SOURCES.find((s) => s.id === source)?.rule ?? null }, output,
    approval: { state: 'not_needed', by: null, at: null }, delivery: { state: 'sent', people: null }, error: null, attempts: [created], served: call('cheap', 'session_sticky:cheap', true, r, 60), ...x,
  })
  const yes = (by: S['PersonRef'], state: 'approved' | 'edited', at: string) => ({ approval: { state, by, at } })
  const waiting = { trigger: 'manual' as const, approval: { state: 'waiting' as const, by: null, at: null }, delivery: { state: 'pending' as const, people: null } }
  const runs = [
    run('stock', ago(10 * MIN), 's-stock', 310, 0, '4 items are below minimum: A4 paper, black toner, USB-C cables and medium shipping boxes.', { ...waiting, approval: { state: 'blocked', by: null, at: null } }),
    run('sales', ago(20 * MIN), 's-sales', 214, 2, 'Sales were up 6% on last week. The West region led again. Two big orders moved to next week.', waiting),
    run('inv', ago(HOUR), 's-invoices', 96, 1, '30 reminders, including Acme Ltd and Nova Co', waiting),
    run('sales', last(1, 9), 's-sales', 209, 2, 'Sales were up 3% on last week. Two new customers in the West.', { ...yes(PRIYA, 'approved', last(1, 9)), delivery: { state: 'sent', people: 8 } }),
    run('sales', last(1, 9, 1), 's-sales', 201, 1, 'Sales were flat on last week.', { ...yes(JORDAN, 'edited', last(1, 9, 1)), delivery: { state: 'sent', people: 8 } }),
    run('inv', ago(DAY), 's-invoices', 95, 1, 'Reminders for INV-1032 and INV-1040', { ...yes(JORDAN, 'approved', ago(DAY - 20 * MIN)), delivery: { state: 'sent', people: 2 } }),
    run('sup', ago(3 * HOUR), 's-tickets-old', 0, 0, '', { status: 'failed', read: null, output: null, served: null, delivery: { state: 'none', people: null }, error: { code: 'source_missing', message: "Couldn't find the 'Support tickets 2026' sheet." }, attempts: [ago(3 * HOUR), ago(3 * HOUR - 5 * MIN), ago(3 * HOUR - 15 * MIN)] }),
    run('sup', ago(DAY + 3 * HOUR), 's-tickets-old', 47, 3, '47 tickets, 44 solved. Most common: password resets (9).', { approval: { state: 'standing', by: JORDAN, at: ago(20 * DAY) }, delivery: { state: 'sent', people: 5 } }),
  ]
  const version = (v: number, days: number, note: string, p: S['Plan']): StoredVersion => ({ version: v, created_at: ago(days * DAY), by: JORDAN, note, plan: p })
  const asked = (id: string, agent_id: string | null, run_id: string | null, ms: number, x: Partial<StoredApproval> & Pick<StoredApproval, 'question' | 'recipients' | 'people'>): StoredApproval => ({
    id, revision: 1, agent_id, run_id, subject: null, body: '', facts: null, notices: [], status: 'waiting', asked_at: ago(ms), expires_at: new Date(now - ms + DAY).toISOString(), send_at: null, decided_by: null, decided_at: null, edited: false, reason: null, items: null, ...x,
  })
  const reminder = (n: string, amt: string, rest: string) => `Hello ${n}, a quick reminder that ${rest.replace('%', amt)} Reply to this email if you have already paid. Thank you!`
  const items: S['ApprovalItem'][] = [
    { id: 'i-acme', name: 'Acme Ltd', amount: '£24,000', address: 'accounts@acme.example', notice: 'This amount is 10 times their usual invoice.', body: reminder('Acme Ltd', '£24,000', 'invoice INV-1051 for % was due on Nov 14.'), status: 'waiting' },
    { id: 'i-nova', name: 'Nova Co', amount: '£860', address: 'pay@nova-co.example', notice: 'Their email address changed yesterday.', body: reminder('Nova Co', '£860', 'invoice INV-1058 for % was due on Nov 16.'), status: 'waiting' },
    ...COMPANIES.map((name, i): S['ApprovalItem'] => { const amount = '£' + (180 + (i * 137) % 1900).toLocaleString('en-GB'); return { id: 'i-' + i, name, amount, address: `accounts@${name.toLowerCase().replace(/[^a-z]+/g, '-')}.example`, notice: null, body: reminder(name, amount, 'your invoice for % is overdue.'), status: 'waiting' } }),
  ]
  const log = (ms: number, w: string, type: S['AuditType'], text: string, i: number): S['AuditEntry'] => ({ id: 'l-' + i, at: ago(ms), who: w, type, text })
  return {
    signedIn: false, nextId: 1, assistant: seedAssistant(now), chats: seedChats(now), done: {}, signIns: {}, jobs: [], drafts: [], runs,
    me: { ...JORDAN, email: 'jordan.lee@company.com', role: 'admin', job: null, onboarded: false, company: { name: 'Sample company', domain: 'company.com' }, workspace: { id: 'w-1', name: 'Sample company', kind: 'company', domain: 'company.com' }, operator: true, may_join: null, notifications: { approval: ['email', 'slack'], stopped: ['email'], result: [], weekly_digest: true, quiet_from: '19:00', quiet_to: '08:00' } },
    people: [[JORDAN, 'admin', 'sso'], [RAVI, 'admin', 'sso'], [PRIYA, 'member', 'domain'], [SAM, 'member', 'domain'], [ANA, 'member', 'invite']].map(([p, role, joined]) => { const x = p as S['PersonRef']; return { ...x, email: x.name.toLowerCase().replace(' ', '.') + '@company.com', role: role as S['Role'], joined_through: joined as S['Person']['joined_through'], status: 'active' as const } }),
    workspace: {
      policies: { send: 'ask', share_outside: 'ask', delete: 'block', spend: 'ask', standing_yes: true, members_advanced: false, personal_accounts: true, remind_after_hours: 2, cancel_after_hours: 8, backup_approver_id: RAVI.id },
      max_people_per_message: 20, block_unknown_addresses: true, allowed_addresses: ['orders@brightpaper.example'], join_by_domain: true, routing: ['balanced', 'cost', 'quality'], paused: null,
      rules: [
        { id: 'personal', name: 'Personal data', description: 'Emails, phone numbers and home addresses linked to a person', covers: 'columns_and_text', on: true },
        { id: 'financial', name: 'Financial account numbers', description: 'Bank accounts, card numbers and IBANs', covers: 'columns_and_text', on: true },
        { id: 'hr', name: 'HR', description: 'Salaries, reviews and health notes', covers: 'columns', on: true },
      ],
      protected_columns: [{ column: 'Customer email', source_id: 's-sales' }, { column: 'Salary', source_id: null }],
      setup: [{ id: 'health', status: 'done' }, { id: 'people', status: 'done' }, { id: 'connections', status: 'done' }, { id: 'rules', status: 'safe_default' }, { id: 'policies', status: 'safe_default' }, { id: 'models', status: 'safe_default' }, { id: 'invites', status: 'not_started' }],
    },
    apps: APPS.map((a) => ({ ...a, approved: a.kind === 'app' ? null : a.id === 'pdf' ? ['Read PDFs'] : a.id === 'rates' ? ['Convert amounts'] : a.id === 'orders' ? ['Look up orders', 'Check deliveries', 'Create orders'] : null })),
    connections: [['c-drive', 'drive', ['Find files', 'Read sheets']], ['c-mail', 'mail', ['Send email']], ['c-zendesk', 'zendesk', ['Read tickets']], ['c-pdf', 'pdf', ['Read PDFs']], ['c-orders', 'orders', ['Look up orders', 'Check deliveries']]].map(([id, app_id, tools]) => ({ id: id as string, app_id: app_id as string, owner: null, tools: tools as string[], status: 'on' as const })),
    templates: [
      ['Weekly sales summary', "Every Monday at 9, pull last week's sales, write a short summary and email it to my team.", 'Sales'], ['New leads digest', 'Every weekday at 8, list new leads from HubSpot and send them to me.', 'Sales'],
      ['Chase overdue invoices', 'Every weekday at 10, find invoices over 30 days overdue and email each customer a polite reminder.', 'Finance'], ['Friday cash summary', 'Every Friday at 4, read the invoices sheet, write a short summary of what came in and email it to the finance team.', 'Finance'],
      ['Daily support digest', "Every weekday at 8, summarise yesterday's support tickets and email it to the support team.", 'Support'], ['Weekly stock check', 'Every Friday at 3, check the stock sheet for items below minimum and email the list to me.', 'Operations'],
    ].map(([name, request, job], i): S['Template'] => ({ id: 'tpl-' + i, name, request, job, by: null })).concat({ id: 'tpl-team', name: 'Weekly pipeline review', request: 'Every Friday at 3, list deals that moved stage this week from HubSpot and email it to the sales team.', job: null, by: PRIYA }),
    requests: [
      { id: 'q-hubspot', kind: 'app', by: PRIYA, title: 'HubSpot', app_id: 'hubspot', reason: 'a new leads digest', status: 'waiting', asked_at: ago(2 * DAY) },
      { id: 'q-payroll', kind: 'held_data', by: SAM, title: 'HR: Salary column', reason: 'I need totals per team for the budget review, not names.', status: 'waiting', asked_at: ago(5 * HOUR) },
    ],
    agents: [
      { id: 'sales', owner: JORDAN, status: 'on', version: 3, plan: sales, style: 'offered', edits: 3, standing: null, stopped: null, shares: [{ person: PRIYA, role: 'approver' }, { person: SAM, role: 'viewer' }] },
      { id: 'inv', owner: JORDAN, status: 'on', version: 1, plan: inv, style: 'none', edits: 2, standing: null, stopped: null, shares: [{ person: RAVI, role: 'approver' }] },
      { id: 'stock', owner: JORDAN, status: 'on', version: 1, plan: stock, style: 'none', edits: 0, standing: null, stopped: null, shares: [] },
      { id: 'sup', owner: JORDAN, status: 'stopped', version: 2, plan: sup, style: 'none', edits: 0, standing: { to: 'Support team (5)', until: new Date(now + 13 * DAY).toISOString() }, shares: [{ person: ANA, role: 'viewer' }], stopped: { code: 'source_missing', message: "Couldn't find the 'Support tickets 2026' sheet. It may have been renamed.", detail: 'sheet_not_found · source=Company Drive · path=/Support/Support tickets 2026', attempts: [ago(3 * HOUR), ago(3 * HOUR - 5 * MIN), ago(3 * HOUR - 15 * MIN)], connection_id: null, suggested_source_id: 's-tickets' } },
    ],
    versions: {
      sales: [version(3, 13, 'Now it will write a short summary', sales), version(2, 27, 'Moved to 09:00', { ...sales, write: 'Write one line' }), version(1, 52, 'First version', { ...sales, write: 'Write one line', schedule: at(['mon'], '08:00') })],
      inv: [version(1, 23, 'First version', inv)], stock: [version(1, 20, 'First version', stock)], sup: [version(2, 34, 'Now it will write a short summary', sup), version(1, 36, 'First version', { ...sup, write: 'Write bullet points' })],
    },
    approvals: [
      asked('a-stock', 'stock', 'r-1', 10 * MIN, { question: 'Email the stock list to 7 people?', recipients: stock.recipients, people: 7, body: runs[0].output!, facts: '4 of 310 items are below minimum' }),
      asked('a-sales', 'sales', 'r-2', 20 * MIN, { question: 'Email this summary to 8 people?', recipients: sales.recipients, people: 8, body: runs[1].output!, facts: '£48,200 this week, £45,470 last week', notices: ['Priya Nair and Sam Patel have never received this before.'] }),
      asked('a-inv', 'inv', 'r-3', HOUR, { question: 'Send 30 invoice reminders?', recipients: inv.recipients, people: 30, facts: '30 invoices over 30 days late', items }),
      asked('a-meet', null, 't-vendor', 2 * HOUR, { question: 'Decline "Vendor demo"?', subject: 'Vendor demo, Thursday 15:00', recipients: { team_id: null, extra: [] }, people: 0, body: 'You already have "Budget review" at that time. The organiser sees that you declined.' }),
      asked('a-old', 'inv', 'r-6', 6 * DAY, { question: 'Send 2 reminder emails to customers?', recipients: inv.recipients, people: 2, body: 'Hello, a quick reminder that invoice INV-1029 for £860 was due on Nov 2.', status: 'expired', decided_at: ago(5 * DAY) }),
    ],
    audit: [
      log(10 * MIN, 'Weekly stock check', 'approval', 'Blocked: tried to email orders@northwind.example', 1), log(20 * MIN, 'Monday sales brief', 'approval', 'Asked before emailing Sales team (8)', 2),
      log(HOUR, 'Overdue invoice reminders', 'approval', 'Asked before emailing 30 customers', 3), log(HOUR, 'Overdue invoice reminders', 'held_back', '1 row held back (Financial account numbers)', 4),
      log(3 * HOUR, 'Daily support digest', 'run', "Failed after 3 tries: sheet 'Support tickets 2026' not found", 5), log(2 * DAY, 'Priya Nair', 'agent_change', 'Asked an admin for HubSpot', 6),
      log(now - Date.parse(last(1, 9)), 'Priya Nair', 'approval', 'Approved: Monday sales brief to Sales team (8)', 7), log(5 * DAY, 'Overdue invoice reminders', 'approval', 'Expired with no answer. Nothing was sent.', 8),
      log(13 * DAY, 'Jordan Lee', 'agent_change', 'Monday sales brief version 3: Now it will write a short summary', 9),
    ].sort((a, b) => b.at.localeCompare(a.at)),
    keys: [
      { id: 'k-1', name: 'Website chat', hint: 'sk-lmn-…4f2a', created_at: ago(64 * DAY), last_used_at: ago(26 * MIN) },
      { id: 'k-2', name: 'Old test script', hint: 'sk-lmn-…9c01', created_at: ago(88 * DAY), last_used_at: ago(41 * DAY) },
    ],
    ledger: history(now),
  }
}
export { SOURCES, TEAMS }
