import { type Page, expect, test } from '@playwright/test'

/* The app with LUMENAR_API set, through the development proxy. The stand-in only knows who is signed in. */
test.use({ baseURL: 'http://localhost:5293', timezoneId: 'Asia/Kolkata' })
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const missing = (p: Page) => p.getByText("This part isn't connected yet")
/** Signs in and answers the two questions. A missing route shows up in the console, but nothing may break. */
async function start(page: Page) {
  const wrong: string[] = []
  page.on('pageerror', (e) => wrong.push(String(e)))
  await page.goto('/')
  await button(page, 'Use the test sign-in').click()
  await expect(page.getByLabel('Your name')).toHaveValue('Test Person')
  await page.getByText('Finance', { exact: true }).click()
  await button(page, 'Start').click()
  await expect(page.getByRole('heading', { name: 'What should be done?' })).toBeVisible()
  return wrong
}
const account = (page: Page) => page.getByRole('link', { name: 'Settings, Test Person' })
const visit = (page: Page, path: string) => page.evaluate((p) => { history.pushState(null, '', p); dispatchEvent(new PopStateEvent('popstate')) }, path)

test('only the sign-ins the server has are offered', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('main').getByRole('button')).toHaveText(['Continue with Google', 'Use the test sign-in'])
  await expect(page.getByRole('textbox')).toHaveCount(0)
  await expect(page.getByText(/sample data/i)).toHaveCount(0)
})

test('someone who is not invited is told what to do, and other reasons get the usual words', async ({ page }) => {
  await page.goto('/?signin=failed&why=not_invited')
  await expect(page.getByRole('alert')).toContainText('This address has no access to Lumenar')
  await expect(page.getByRole('alert')).toContainText('Ask an admin to invite you')
  await expect(button(page, 'Continue with Google')).toBeVisible()
  for (const q of ['signin=failed', 'signin=failed&why=something_new']) {
    await page.goto(`/?${q}`)
    await expect(page.getByRole('alert')).toContainText("That sign-in didn't work")
  }
  await page.goto('/?why=not_invited')
  await expect(button(page, 'Continue with Google')).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('someone signs in with a code by email', async ({ page, context }) => {
  await context.addCookies([{ name: 'codes', value: 'on', url: 'http://localhost:5293' }])
  await page.goto('/settings/setup?signin=failed')
  await page.getByLabel('Work email').fill('sam')
  await button(page, 'Email me a code').click()
  await expect(page.getByRole('alert').filter({ hasText: 'Enter your work email' })).toBeVisible()
  await page.getByLabel('Work email').fill('sam@company.com')
  await page.getByLabel('Work email').press('Enter')
  await expect(page.getByRole('status')).toContainText('If sam@company.com can use Lumenar')
  await page.getByLabel('6-digit code').fill('000000')
  await button(page, 'Sign in').click()
  await expect(page.getByRole('alert').filter({ hasText: "That code isn't right" })).toBeVisible()
  await button(page, 'Use another address').click()
  await expect(page.getByLabel('Work email')).toHaveValue('sam@company.com')
  await button(page, 'Email me a code').click()
  // A phone may load the page again after a look in the mail app. The code that came still has a place.
  await expect(page.getByLabel('6-digit code')).toBeVisible()
  await page.reload()
  await expect(page.getByRole('status')).toContainText('If sam@company.com can use Lumenar')
  await page.getByLabel('6-digit code').fill('123 456')
  await button(page, 'Sign in').click()
  await expect(page.getByLabel('Your name')).toHaveValue('Test Person')
  await expect(page).toHaveURL(/\/settings\/setup$/)
  expect(await page.evaluate(() => JSON.stringify(sessionStorage))).not.toContain('sam@company.com')
})

test('someone signs in, sees their name and Home, reloads and signs out', async ({ page }) => {
  const wrong = await start(page)
  await expect(account(page)).toBeVisible()
  await expect(page.getByText(/sample data/i)).toHaveCount(0)
  await page.reload()
  await expect(account(page)).toBeVisible()
  await expect(page.getByRole('heading', { name: 'What should be done?' })).toBeVisible()
  await account(page).click()
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(button(page, 'Continue with Google')).toBeVisible()
  await expect(page.getByText('Test Person')).toHaveCount(0)
  await page.reload()
  await expect(button(page, 'Continue with Google')).toBeVisible()
  expect(wrong).toEqual([])
})

test('signing in comes back to the page that was asked for', async ({ page }) => {
  await page.goto('/settings/setup')
  await button(page, 'Use the test sign-in').click()
  await expect(page).toHaveURL(/\/settings\/setup$/)
})

test('an ended session goes back to sign-in and keeps nothing on the page', async ({ page, context }) => {
  await start(page)
  await visit(page, '/settings/setup')
  await expect(page).toHaveTitle(/^Checklist/)
  await context.clearCookies()
  await visit(page, '/audit')
  await expect(button(page, 'Continue with Google')).toBeVisible()
  await expect(page.getByText('Test Person')).toHaveCount(0)
  await expect(page).toHaveTitle('Sign in · Lumenar')
  expect(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))).not.toMatch(/Test Person|company\.com/)
})

test('an ended session is noticed on a page that asks for nothing', async ({ page, context }) => {
  await page.clock.install()
  await start(page)
  await context.clearCookies()
  await page.clock.runFor(61_000)
  await expect(button(page, 'Continue with Google')).toBeVisible()
  await expect(page.getByText('Test Person')).toHaveCount(0)
})

test('every page opens, and each missing part says so', async ({ page }) => {
  const wrong = await start(page)
  await expect(missing(page)).toHaveCount(2)
  for (const path of ['/approvals', '/agents', '/agents/a1', '/drafts/d1', '/brief', '/meetings', '/follow-ups', '/documents', '/settings/my-rules', '/settings/writing-style', '/settings/important-people', '/connections', '/settings/my-connections', '/settings/privacy', '/settings/setup', '/policies', '/rules', '/audit', '/engines', '/usage', '/requests', '/keys']) {
    await visit(page, path)
    await expect(missing(page), path).toHaveCount(1)
    await expect(page.getByText(/ran into a problem|didn't load|yet to|No agents yet|Nothing is waiting/), path).toHaveCount(0)
  }
  for (const [path, name] of [['/settings/preferences', 'Preferences'], ['/docs', 'Docs']]) {
    await visit(page, path)
    await expect(page.getByRole('heading', { name })).toBeVisible()
    await expect(page.getByRole('button', { name: /tour/i })).toHaveCount(0)
  }
  expect(wrong).toEqual([])
})

test('engines: partly up, one down, none up and no answer each say so', async ({ page }) => {
  const engine = (up: number, of: number, model: string) => ({ up: up > 0, model, tier: 'cheap', replicas: of, healthy_replicas: up })
  const health = (small: number, large: number) => { const engines = { small: engine(small, 2, 'Small model'), large: engine(large, 1, 'Large model') }, all = small > 0 && large > 0; return { status: all ? 200 : 503, json: { status: all ? 'ok' : 'degraded', engines } } }
  let now: object = health(1, 1)
  await page.route('**/api/app/inferstack/health', (r) => r.fulfill(now))
  await page.route('**/api/app/inferstack/models', (r) => r.fulfill({ json: { data: [] } }))
  await start(page)
  await visit(page, '/engines')
  const main = page.getByRole('main'), again = async (x: object) => { now = x; await page.reload(); await expect(main.getByRole('heading', { name: 'Engines', exact: true }).first()).toBeVisible() }
  await expect(main.getByText('Partly up')).toBeVisible()
  await expect(main.getByText(/1 of 2 copies answer/)).toBeVisible()
  await again(health(2, 0))
  await expect(main.getByText("Large model isn't answering")).toBeVisible()
  await expect(main.getByText('Ready', { exact: true })).toBeVisible()
  await again(health(0, 0))
  await expect(main.getByText('No engine is answering')).toBeVisible()
  await again({ status: 502, body: 'Bad gateway' })
  await expect(main.getByText("The engines can't be reached")).toBeVisible()
  await expect(main.getByText(/No engine is set up/)).toHaveCount(0)
})

/** One question that waits, on a server that has approvals and little else. */
const MEETING = {
  id: 'a1', revision: 1, agent_id: null, agent_name: 'Your assistant', run_id: null, question: 'Decline "Vendor demo"?', subject: null, recipients: { team_id: null, extra: [] }, people: 0, body: '', facts: null, notices: [],
  check: { result: 'ask', reason: null, addresses: [] }, status: 'waiting', asked_at: '2026-12-29T08:00:00Z', expires_at: '2030-01-01T00:00:00Z', send_at: null, decided_by: null, decided_at: null, edited: false, reason: null, items: null,
}
const lists = (page: Page, open: object[], decided: object[]) => page.route('**/api/app/approvals?*', (r) => r.fulfill({ json: { data: r.request().url().includes('state=decided') ? decided : open, next_cursor: null } }))

test('a list that keeps failing never takes away what someone is typing', async ({ page }) => {
  let asked = 0
  await lists(page, [MEETING], [])
  // The engines list is these two calls. Without this one the stand-in says 404, and a list that isn't built is never asked for again.
  await page.route('**/api/app/inferstack/models', (r) => r.fulfill({ json: { data: [] } }))
  // A refusal, because the app doesn't repeat those by itself, so the page opens at once. Later answers take a moment, as real ones do.
  await page.route('**/api/app/inferstack/health', async (r) => { if (asked++) await new Promise((f) => setTimeout(f, 300)); await r.fulfill({ status: 403, json: { error: { code: 'forbidden', message: 'Not for you.' } } }).catch(() => {}) })
  await start(page)
  await visit(page, '/approvals')
  await button(page, "Don't do it").click()
  await page.getByLabel(/^Why not/).fill('I want to go to this one')
  // Coming back to the tab asks again at once, the same way the timer does every 30 seconds.
  const answer = page.waitForResponse('**/api/app/inferstack/health')
  await page.evaluate(() => dispatchEvent(new Event('visibilitychange')))
  await answer
  await expect(page.getByLabel(/^Why not/)).toHaveValue('I want to go to this one')
})

test('when someone else answered first, their answer is shown', async ({ page }) => {
  await lists(page, [MEETING, { ...MEETING, id: 'a2', question: 'Accept "Budget review"?' }], [])
  await start(page)
  await visit(page, '/approvals')
  await expect(page.getByRole('heading', { name: 'Decline "Vendor demo"?' })).toBeVisible()
  await page.route('**/api/app/approvals/a1/decision', async (r) => {
    await lists(page, [{ ...MEETING, id: 'a2', question: 'Accept "Budget review"?' }], [{ ...MEETING, status: 'rejected', revision: 2, decided_by: { id: 'p2', name: 'Priya Nair' }, decided_at: '2026-12-29T08:05:00Z', reason: 'We should hear them out' }])
    await r.fulfill({ status: 409, json: { error: { code: 'already_decided', message: 'Priya Nair already answered this.' } } })
  })
  await button(page, 'Approve').click()
  await expect(page.getByText('Priya Nair already answered this.')).toBeVisible()
  await expect(page.getByText(/^Not done\. Priya Nair.*Reason: We should hear them out$/)).toBeVisible()
})

test('a message that can only go as it is offers no edit', async ({ page }) => {
  await lists(page, [{ ...MEETING, question: 'Suggest new times?', recipients: { team_id: null, extra: ['ana@company.com'] }, body: 'Could we meet on Friday?', editable: false }], [])
  await start(page)
  await visit(page, '/approvals')
  await expect(button(page, 'Send to ana@company.com')).toBeVisible()
  await expect(button(page, "Don't send")).toBeVisible()
  await expect(button(page, 'Edit first')).toHaveCount(0)
  // This server sends no reminder and has no backup approver, so neither is promised.
  await page.getByText('What happens if nobody answers?').click()
  await expect(page.getByText(/^Without an answer by .+, it's cancelled and nothing is sent\.$/)).toBeVisible()
})

test('an edit the server refuses is explained, and the words are kept', async ({ page }) => {
  await lists(page, [{ ...MEETING, question: 'Suggest Friday instead?', recipients: { team_id: null, extra: ['ana@company.com'] }, body: 'Could we meet on Friday?' }], [])
  await page.route('**/api/app/approvals/a1/decision', (r) => r.fulfill({ status: 422, json: { error: { code: 'not_supported', message: "This can't be edited here." } } }))
  await start(page)
  await visit(page, '/approvals')
  await button(page, 'Edit first').click()
  await page.getByLabel('Edit the message').fill('Could we meet on Friday at 10?')
  await button(page, 'Send my version to ana@company.com').click()
  await expect(page.getByText("This can't be edited here.")).toBeVisible()
  await visit(page, '/settings/preferences')
  await expect(page.getByRole('heading', { name: 'Preferences' })).toBeVisible()
  await visit(page, '/approvals')
  await expect(page.getByLabel('Edit the message')).toHaveValue('Could we meet on Friday at 10?')
})

test('a yes the server is still carrying out never reads as sent', async ({ page }) => {
  const mail = { ...MEETING, question: 'Send the reply?', recipients: { team_id: null, extra: ['ana@company.com'] }, body: 'See you then.' }, yes = { ...mail, status: 'sending', revision: 2, decided_by: { id: 'p1', name: 'Test Person' }, decided_at: '2026-12-29T08:05:00Z' }
  await lists(page, [mail], [])
  await page.route('**/api/app/approvals/a1/decision', async (r) => { await lists(page, [yes], []); await r.fulfill({ json: yes }) })
  await start(page)
  await visit(page, '/approvals')
  await button(page, 'Send to ana@company.com').click()
  await expect(page.getByText("Sending now. This page says when it's sent.")).toBeVisible()
  await expect(page.getByText(/^Sent/)).toHaveCount(0)
  await expect(button(page, 'Undo')).toHaveCount(0)
  await lists(page, [], [{ ...yes, status: 'sent' }])
  await expect(page.getByText(/^Sent by Test Person/)).toBeVisible()
  await expect(page.getByText('Sent: email to ana@company.com.')).toBeVisible()
})

/* ---------- building an agent ---------- */
const JOB = "Every Monday at 9, email me a summary of last week's follow-ups"
const PLAN = {
  name: 'Weekly follow-ups', schedule: { days: ['mon'], time: '09:00', timezone: 'Europe/London' }, source_id: 'follow-ups', write: 'Write a short summary', sends: true, recipients: { team_id: 'me', extra: [] as string[] }, only_if: null, instructions: null, routing: 'balanced',
  engine: null, budget_usd: null, empty_case: null as string | null, cases: [], uses: [{ connection_id: 'c1', app_id: 'mail', tools: ['Read email', 'Send email'], extra: false }], customised_by: {},
}
const ASK = { result: 'ask', reason: null, addresses: [] }
const DRAFT = { id: 'd1', request: JOB, agent_id: null, reason: 'new', plan: PLAN, guessed: ['name', 'write'], questions: [], blockers: [], check: ASK, changes: [], preview: null, test: null as object | null }
const day = (n: number, x: object = {}) => ({
  id: 't' + n, agent_id: null, trigger: 'test', status: 'done', created_at: '2026-12-29T08:00:00Z', finished_at: '2026-12-29T08:01:00Z', period: `2026-12-${28 - 7 * n}`, read: { source_id: 'follow-ups', source_name: 'Follow-ups', rows: n ? 0 : 4 }, held_back: { rows: 0, columns: [], rule: null },
  output: n ? 'No follow-ups in that week.' : 'Four people are waiting for you.', approval: { state: 'not_needed', by: null, at: null }, delivery: { state: 'test', people: null }, error: null, attempts: [], served: null, ...x,
})
const tested = (status: string, x: object = {}) => ({ status, runs: [day(0, x), day(1), day(2)], empty_case: { name: 'Nothing to report', question: 'What should it do when there is nothing to report?', options: ['Send nothing', 'Tell me instead'] } })
const AGENT = { id: 'ag1', owner: { id: 'p1', name: 'Test Person' }, my_role: 'owner', status: 'on', version: 1, plan: PLAN, next_run_at: null as string | null, check: ASK, waiting_approval_id: null, standing_yes: null, style: 'none', stopped: null as object | null, shares: [], spent_usd: 0, reference_spent_usd: 0 }
const refusal = (status: number, code: string, message: string) => ({ status, json: { error: { code, message } } })
/** What a builder needs from the server. `now.draft` is what the server holds; the answers to POST come from each test. */
async function builder(page: Page, agents: object[] = []) {
  const now = { draft: null as null | typeof DRAFT, agents }, api = (path: string) => '**/api/app' + path
  const W = { policies: { send: 'ask', share_outside: 'ask', delete: 'block', spend: 'ask', standing_yes: false, members_advanced: false, personal_accounts: true, remind_after_hours: 72, cancel_after_hours: 72, backup_approver_id: null }, max_people_per_message: 1000, block_unknown_addresses: false, allowed_addresses: [], join_by_domain: true, rules: [], protected_columns: [], routing: ['balanced'], setup: [], paused: null }
  const lists: Record<string, object[]> = {
    '/sources': [{ id: 'follow-ups', name: 'Follow-ups', app_id: 'mail', read_tool: 'Read email', topic: "last week's follow-ups", columns: [{ name: 'Follow-up', held: false }], rows: 4, held_rows: 0, rule: null, sample: [] }],
    '/apps': [{ id: 'mail', name: 'Email', kind: 'app', description: 'Your own account', on_your_servers: false, auth: 'sign_in', host: null, tools: [{ name: 'Read email', does: 'look', rule: 'free' }, { name: 'Send email', does: 'change', rule: 'ask' }], approved_tools: null }],
    '/connections': [{ id: 'c1', app_id: 'mail', owner: { id: 'p1', name: 'Test Person' }, tools: ['Read email', 'Send email'], status: 'on' }], '/teams': [{ id: 'me', name: 'Just me', kind: 'me', members: [{ name: 'Test Person', email: 'test.person@company.com' }] }],
  }
  await page.route(api('/workspace'), (r) => (r.request().method() === 'GET' ? r.fulfill({ json: W }) : r.fallback()))
  for (const [path, data] of Object.entries(lists)) await page.route(api(path), (r) => (r.request().method() === 'GET' ? r.fulfill({ json: { data } }) : r.fallback()))
  await page.route(api('/agents'), (r) => r.fulfill({ json: { data: now.agents } }))
  await page.route(api('/drafts'), (r) => (r.request().method() === 'GET' ? r.fulfill({ json: { data: now.draft ? [now.draft] : [] } }) : r.fallback()))
  return now
}
const describe = (page: Page, answer: Parameters<Page['route']>[1]) => page.route('**/api/app/drafts', (r, q) => (q.method() === 'POST' ? answer(r, q) : r.fallback()))
const box = (page: Page) => page.getByRole('textbox', { name: 'What should be done?' })

test('someone who leaves during the tour still counts as welcomed', async ({ page }) => {
  await builder(page)
  await page.route('**/api/app/approvals?*', (r) => r.fulfill({ json: { data: [], next_cursor: null } }))
  const saved = page.waitForRequest((r) => r.method() === 'PATCH' && r.url().endsWith('/api/app/me'))
  await page.goto('/')
  await button(page, 'Use the test sign-in').click()
  await page.getByText('Finance', { exact: true }).click()
  await button(page, 'Start').click()
  await expect(page.getByRole('heading', { name: 'Say what should be done' })).toBeVisible()
  expect((await saved).postDataJSON()).toMatchObject({ onboarded: true, timezone: 'Asia/Kolkata' })
})

test('a time zone the server does not know never costs someone their first step', async ({ page }) => {
  await builder(page)
  const sent: object[] = []
  await page.route('**/api/app/me', async (r) => {
    if (r.request().method() === 'GET') return r.fallback()
    const body = r.request().postDataJSON()
    sent.push(body)
    if (body.timezone) return r.fulfill({ status: 422, json: { error: { code: 'invalid', message: "Lumenar doesn't know that time zone.", fields: { timezone: "Lumenar doesn't know that time zone." } } } })
    const me = await (await r.fetch({ method: 'GET', postData: undefined })).json()
    return r.fulfill({ json: { ...me, ...body } })
  })
  const saved = page.waitForResponse((r) => r.url().endsWith('/api/app/me') && r.request().method() === 'PATCH' && r.ok())
  await start(page)
  await saved
  expect(sent).toEqual([{ name: 'Test Person', job: 'Finance', onboarded: true, timezone: 'Asia/Kolkata' }, { name: 'Test Person', job: 'Finance', onboarded: true }])
  await expect(page.getByText("doesn't know that time zone")).toHaveCount(0)
})

test('a sentence that takes long to read is kept, and whoever left is told when it is ready', async ({ page }) => {
  const now = await builder(page)
  let done = () => {}
  const read = new Promise<void>((f) => { done = f })
  let sent: object = {}
  await describe(page, async (r) => { sent = r.request().postDataJSON(); await read; now.draft = DRAFT; await r.fulfill({ status: 201, json: DRAFT }) })
  await start(page)
  await box(page).fill(JOB)
  await button(page, 'Show me the steps').click()
  await expect(page.getByText(/^Reading your request\. It can take a minute/)).toBeVisible()
  await visit(page, '/agents')
  await expect(page.getByRole('heading', { name: 'Agents' })).toBeVisible()
  await visit(page, '/')
  await expect(box(page)).toHaveValue(JOB)
  await visit(page, '/agents')
  done()
  await expect(page.getByText("Weekly follow-ups is ready to check. It's under Agents.")).toBeVisible()
  await expect(page).toHaveURL(/\/agents$/)
  await page.getByRole('link', { name: 'Weekly follow-ups' }).click()
  await expect(page.getByRole('heading', { name: 'All set' })).toBeVisible()
  await button(page, 'Continue').click()
  await expect(page.getByText('We named it "Weekly follow-ups".', { exact: false })).toBeVisible()
  // "At 9" is 9 o'clock where the person is, by the name the zone has today.
  expect(sent).toEqual({ request: JOB, timezone: 'Asia/Kolkata' })
})

test('a sentence the server refuses stays in the box, with what to do next', async ({ page }) => {
  await builder(page)
  let answer = refusal(503, 'unavailable', 'Lumenar could not read that right now. Try again in a minute.'), asked = 0
  await describe(page, (r) => { asked++; return r.fulfill(answer) })
  await start(page)
  await box(page).fill(JOB)
  await button(page, 'Show me the steps').click()
  const said = page.getByRole('main').getByRole('alert')
  await expect(said).toContainText('Lumenar could not read that right now.')
  await expect(box(page)).toHaveValue(JOB)
  answer = refusal(409, 'consent_required', 'Turn on "Run your assistant" first.')
  await button(page, 'Try again').click()
  await expect(said).toContainText('Turn on "Run your assistant" first.')
  // Asking again changes nothing here, so it isn't offered.
  await expect(button(page, 'Try again')).toHaveCount(0)
  await expect(box(page)).toHaveValue(JOB)
  expect(asked).toBe(2)
})

test('a test that fails or is refused says why, and nothing turns on before one has passed', async ({ page }) => {
  const now = await builder(page), at = '**/api/app/drafts/d1'
  now.draft = DRAFT
  let test: () => object = () => refusal(409, 'paused', 'Lumenar is paused. Resume it, then test again.')
  await page.route(at + '/test', (r) => r.fulfill(test()))
  await page.route(at + '/publish', (r) => { now.draft = { ...DRAFT, test: null }; return r.fulfill(refusal(409, 'needs_test', 'Test it first. The steps changed since the last test.')) })
  await page.route(at + '/say', (r) => r.fulfill(refusal(503, 'unavailable', 'Lumenar could not read that right now. Try again in a minute.')))
  await page.route(at, async (r) => { now.draft = { ...now.draft!, plan: { ...PLAN, ...r.request().postDataJSON() } }; await r.fulfill({ json: now.draft }) })
  await start(page)
  await visit(page, '/drafts/d1')
  await page.getByLabel('Say what to change').fill('make it Tuesdays')
  await button(page, 'Change it').click()
  await expect(page.getByText('Lumenar could not read that right now.', { exact: false })).toBeVisible()
  await expect(page.getByLabel('Say what to change')).toHaveValue('make it Tuesdays')

  const run = button(page, 'Test it safely').last()
  await run.click()
  await expect(page.getByText('Lumenar is paused. Resume it, then test again.')).toBeVisible()
  await expect(button(page, 'Turn it on')).toHaveCount(0)

  test = () => { now.draft = { ...DRAFT, test: tested('failed', { status: 'failed', output: null, error: { code: 'unavailable', message: "The model isn't answering right now. Try again in a few minutes." } }) }; return { status: 202, json: { ...DRAFT, test: tested('running', { status: 'running', output: null }) } } }
  await run.click()
  await expect(page.getByText("The model isn't answering right now.", { exact: false })).toBeVisible()
  await expect(page.getByText('Lumenar is paused.', { exact: false })).toHaveCount(0)
  await expect(button(page, 'Turn it on')).toHaveCount(0)

  test = () => { now.draft = { ...DRAFT, test: tested('passed') }; return { status: 202, json: now.draft } }
  await button(page, 'Test it again').click()
  await expect(page.getByText('Most recent · 4 rows')).toBeVisible()
  await expect(page.getByText('0 rows')).toHaveCount(2)
  await expect(button(page, 'Turn it on')).toBeDisabled()
  await page.getByText('Send nothing', { exact: true }).click()
  await button(page, 'Turn it on').click()
  await expect(page.getByText('Test it first. The steps changed since the last test.')).toBeVisible()
  await expect(button(page, 'Turn it on')).toHaveCount(0)
})

test('an agent promises a run only when the server has one planned', async ({ page }) => {
  const now = await builder(page, [AGENT])
  await page.route('**/api/app/agents/ag1/versions', (r) => r.fulfill({ json: { data: [] } }))
  await page.route('**/api/app/agents/ag1/runs?*', (r) => r.fulfill({ json: { data: [], next_cursor: null } }))
  await start(page)
  await visit(page, '/agents/ag1')
  await expect(page.getByText('No run is planned right now.')).toBeVisible()
  await expect(page.getByText(/Next runs?:? [A-Z]|First run/)).toHaveCount(0)
  await expect(page.getByRole('tab', { name: /Sharing/ })).toHaveCount(0)
  now.agents = [{ ...AGENT, next_run_at: '2030-01-07T09:00:00Z' }]
  await page.reload()
  await expect(page.getByText(/^First run: Mon,? 7 Jan 2030/)).toBeVisible()
  now.agents = [{ ...AGENT, status: 'stopped', plan: { ...PLAN, budget_usd: 1 }, stopped: { code: 'budget_reached', message: 'It has reached its cost limit. Raise it to go on.', detail: 'budget_reached', attempts: [], connection_id: null, suggested_source_id: null } }]
  await page.reload()
  await button(page, 'Raise the limit').click()
  await expect(page.getByLabel('Stop at, in US dollars')).toBeVisible()
})

test('an agent has no Sharing tab, also where people and roles answer', async ({ page }) => {
  await builder(page, [AGENT])
  await page.route('**/api/app/people', (r) => r.fulfill({ json: { data: [{ id: 'p1', name: 'Test Person', email: 'test.person@company.com', role: 'admin', status: 'active' }, { id: 'p2', name: 'Other Person', email: 'other.person@company.com', role: 'member', status: 'active' }] } }))
  await page.route('**/api/app/agents/ag1/versions', (r) => r.fulfill({ json: { data: [] } }))
  await page.route('**/api/app/agents/ag1/runs?*', (r) => r.fulfill({ json: { data: [], next_cursor: null } }))
  // Someone who had it open before finds the runs there, not an empty page.
  await page.addInitScript(() => localStorage.setItem('lumenar-ui-1', JSON.stringify({ agentTab: { ag1: 'sharing' } })))
  const people = page.waitForResponse('**/api/app/people')
  await start(page)
  await people
  await visit(page, '/agents/ag1')
  await expect(page.getByRole('tab', { name: 'Runs', selected: true })).toBeVisible()
  await expect(page.getByRole('tab', { name: /Sharing/ })).toHaveCount(0)
})

/* ---------- following a run ---------- */
const WORDS = 'Four people are waiting for you.'
const RUN = { ...day(0), id: 'r1', agent_id: 'ag1', trigger: 'manual', status: 'running', period: null, output: null as string | null, finished_at: null as string | null, delivery: { state: 'pending', people: null as number | null } }
const ENDED = { ...RUN, status: 'done', output: WORDS, finished_at: '2026-12-29T08:01:00Z', approval: { state: 'waiting', by: null, at: null }, delivery: { state: 'pending', people: 1 } }
const event = (...all: object[]) => all.map((e) => `data: ${JSON.stringify(e)}\n\n`).join('')
async function running(page: Page) {
  await builder(page, [{ ...AGENT, next_run_at: '2030-01-07T09:00:00Z' }])
  const now = { run: RUN as object }
  await page.route('**/api/app/agents/ag1/versions', (r) => r.fulfill({ json: { data: [] } }))
  await page.route('**/api/app/agents/ag1/runs?*', (r) => r.fulfill({ json: { data: [now.run], next_cursor: null } }))
  return now
}

test('a run that was already going is picked up after a reload and a dropped connection', async ({ page }) => {
  const now = await running(page)
  let asked = 0
  // The first two connections end early, as they do on a bad network. The next one brings the rest.
  await page.route('**/api/app/runs/r1/events', async (r) => { asked++; if (asked > 2) now.run = ENDED; await r.fulfill({ contentType: 'text/event-stream', body: asked > 2 ? event({ type: 'snapshot', output: WORDS, status: 'running' }, { type: 'done', run: ENDED }) : event({ type: 'snapshot', output: 'Four people', status: 'running' }) }) })
  await start(page)
  await visit(page, '/agents/ag1')
  await expect(page.getByText('Four people', { exact: true })).toBeVisible()
  await page.reload()
  await expect(page.getByText('Weekly follow-ups finished. Waiting for approval.')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Now' })).toHaveCount(0)
  await expect(page.getByText('Waiting for a yes').first()).toBeVisible()
})

test('a run that has to try again says so while it goes on', async ({ page }) => {
  const now = await running(page)
  now.run = { ...RUN, attempts: ['2026-12-29T08:00:00Z', '2026-12-29T08:00:30Z', '2026-12-29T08:01:30Z'] }
  await page.route('**/api/app/runs/r1/events', (r) => r.fulfill({ contentType: 'text/event-stream', body: event({ type: 'snapshot', output: '', status: 'running' }) }))
  await start(page)
  await visit(page, '/agents/ag1')
  await expect(page.getByText(/^Try 3\. The ones before it didn't work.*Nothing has been sent\.$/)).toBeVisible()
  await expect(page.getByText('Trying again, try 3')).toBeVisible()
})

test('a run still ends on the page when something on the way holds its words back', async ({ page }) => {
  const now = await running(page)
  await page.route('**/api/app/runs/r1/events', () => { /* never answers */ })
  await start(page)
  await visit(page, '/agents/ag1')
  await expect(page.getByRole('heading', { name: 'Now' })).toBeVisible()
  now.run = ENDED
  await expect(page.getByText('Weekly follow-ups finished. Waiting for approval.')).toHaveCount(1)
  await expect(page.getByRole('heading', { name: 'Now' })).toHaveCount(0)
  await expect(page.getByText(WORDS)).toBeVisible()
})

test('a run that failed, was stopped or may have left says so', async ({ page }) => {
  const now = await running(page), tell = async (run: object) => { now.run = run; await page.reload(); await page.getByRole('button', { name: /run by hand/ }).click(); return page.getByRole('dialog') }
  await start(page)
  await visit(page, '/agents/ag1')
  const over = { finished_at: '2026-12-29T08:01:00Z', delivery: { state: 'not_sent', people: null } }
  let d = await tell({ ...RUN, ...over, status: 'failed', error: { code: 'budget_reached', message: 'The agent has reached its cost limit. Raise it to go on.' } })
  await expect(d).toContainText('The agent has reached its cost limit. Raise it to go on.')
  await expect(d).toContainText('Nothing was sent.')
  d = await tell({ ...RUN, ...over, status: 'canceled' })
  await expect(d).toContainText('Stopped by hand')
  await expect(d).not.toContainText('Sending failed')
  d = await tell({ ...ENDED, delivery: { state: 'not_sent', people: 1 }, approval: { state: 'approved', by: { id: 'p1', name: 'Test Person' }, at: '2026-12-29T08:02:00Z' }, error: { code: 'not_sent', message: 'It was interrupted while sending. Check your Sent folder.' } })
  await expect(d).toContainText('Check your Sent folder.')
  await expect(d).not.toContainText('Nothing was sent')
  await expect(d).not.toContainText('Held back')
})

/* ---------- consent ---------- */
const PURPOSE = (id: string, title: string, required: boolean, on: boolean) => ({ id, title, description: `What ${title} means.`, data: 'Email messages', required, on })
const CONSENT = (agreed: boolean, voice = false) => ({ needs_agreement: !agreed, region: agreed ? 'IN' : null, lang: agreed ? 'en' : null, regions: [{ id: 'IN', name: 'India', law: 'DPDP Act' }, { id: 'EU', name: 'European Union', law: 'GDPR' }], purposes: [PURPOSE('run', 'Run your assistant', true, agreed), PURPOSE('voice', 'Learn your writing style', false, voice)] })
const TEXT = (version: number, region: string) => ({ region, lang: 'en', version, sha256: `sha-${version}`, draft: true, sections: [{ title: `Who we are, version ${version}`, paragraphs: ['Your company runs Lumenar.'], bullets: ['See your data'] }] })
/** A server that wants a yes before it reads a sentence. */
async function asking(page: Page) {
  const list = await builder(page), now = { agreed: false, version: 1, sent: [] as object[], reads: 0 }
  await page.route('**/api/app/consent', async (r) => {
    if (r.request().method() === 'GET') return r.fulfill({ json: CONSENT(now.agreed) })
    const body = r.request().postDataJSON()
    now.sent.push(body)
    if (body.notice_version !== now.version) return r.fulfill(refusal(409, 'notice_changed', 'The privacy notice changed. Read the new version first.'))
    now.agreed = true
    await r.fulfill({ json: CONSENT(true) })
  })
  await page.route('**/api/app/consent/notice?*', (r) => r.fulfill({ json: TEXT(now.version, new URL(r.request().url()).searchParams.get('region')!) }))
  await describe(page, (r) => { now.reads++; if (!now.agreed) return r.fulfill(refusal(409, 'consent_required', 'Allow "Run your assistant" first.')); list.draft = DRAFT; return r.fulfill({ status: 201, json: DRAFT }) })
  return now
}
const ask = (page: Page) => page.getByRole('dialog', { name: 'Before Lumenar works for you' })

test('someone new reads the notice, agrees, and carries on with what they asked for', async ({ page }) => {
  const now = await asking(page)
  await start(page)
  await box(page).fill(JOB)
  await button(page, 'Show me the steps').click()
  const d = ask(page), yes = button(page, 'I agree')
  await expect(d.getByText('Run your assistant', { exact: true })).toBeVisible()
  // What is optional isn't slipped in, and nothing is chosen ahead.
  await expect(d.getByText('Learn your writing style')).toHaveCount(0)
  await expect(d.getByRole('radio', { checked: true })).toHaveCount(0)
  await expect(d.getByRole('checkbox')).not.toBeChecked()
  await expect(yes).toBeDisabled()
  await d.getByText('India').click()
  await expect(d.getByRole('region', { name: 'Privacy notice' })).toContainText('Who we are, version 1')
  await expect(d.getByRole('heading', { name: 'Privacy notice' })).toBeInViewport()
  await expect(d.getByText('This text is still a draft.')).toBeVisible()
  await expect(yes).toBeDisabled()
  await d.getByText('I am 18 or older').click()
  // A newer notice has to be read before a yes counts.
  now.version = 2
  await yes.click()
  await expect(d.getByText('The privacy notice changed. Read the new version first.')).toBeVisible()
  await expect(d.getByRole('region', { name: 'Privacy notice' })).toContainText('Who we are, version 2')
  await yes.click()
  await expect(d).toHaveCount(0)
  await expect(page).toHaveURL(/\/drafts\/d1$/)
  expect(now.sent.at(-1)).toEqual({ region: 'IN', lang: 'en', notice_version: 2, notice_sha256: 'sha-2', age_confirmed: true, purposes: ['run'] })
  expect(now.reads).toBe(2)
})

test('saying "not now" changes nothing, and the way back stays', async ({ page }) => {
  const now = await asking(page)
  await start(page)
  await box(page).fill(JOB)
  await button(page, 'Show me the steps').click()
  await button(page, 'Not now').click()
  await expect(page.getByRole('main').getByRole('alert')).toContainText('Allow "Run your assistant" first.')
  await expect(box(page)).toHaveValue(JOB)
  expect(now.sent).toEqual([])
  await button(page, 'Read and allow').click()
  await expect(ask(page)).toBeVisible()
})

test('the Privacy page shows what was allowed and changes one choice', async ({ page }) => {
  const now = await asking(page)
  let put: object | null = null
  await page.route('**/api/app/consent/voice', (r) => { put = r.request().postDataJSON(); return r.fulfill({ json: CONSENT(true, true) }) })
  await start(page)
  await visit(page, '/settings/privacy')
  await expect(page.getByText("You haven't agreed to anything yet")).toBeVisible()
  await expect(button(page, 'Read the notice')).toBeVisible()
  now.agreed = true
  await page.reload()
  await expect(page.getByText('Needed to use Lumenar')).toBeVisible()
  const voice = page.getByRole('switch', { name: 'Learn your writing style' })
  await expect(voice).not.toBeChecked()
  await voice.click()
  await expect(voice).toBeChecked()
  expect(put).toEqual({ on: true })
  await page.getByText('Read the notice').click()
  await expect(page.getByRole('region', { name: 'Privacy notice' })).toContainText('Who we are')
})

test('coming back from a sign-in says what happened, on the step it started from', async ({ page }) => {
  const now = await builder(page)
  now.draft = { ...DRAFT, plan: { ...PLAN, uses: [] } }
  await page.route('**/api/app/connections', (r) => (r.request().method() === 'GET' ? r.fulfill({ json: { data: [] } }) : r.fulfill(refusal(409, 'not_set_up', 'Your IT team has not set up email accounts for Lumenar yet.'))))
  await start(page)
  await page.goto('/drafts/d1?connected=cancelled&app=mail')
  await expect(page.getByText('You cancelled the Email sign-in')).toBeVisible()
  await expect(page).toHaveURL(/\/drafts\/d1$/)
  await page.goto('/drafts/d1?connected=failed&app=mail')
  await expect(page.getByText("Email didn't connect")).toBeVisible()
  const asked = page.waitForRequest((r) => r.method() === 'POST' && r.url().endsWith('/connections'))
  await button(page, 'Connect Email').click()
  await expect(page.getByRole('dialog', { name: 'Connect Email' }).getByRole('radio')).toHaveCount(0)
  await button(page, 'Go to sign-in').click()
  expect((await asked).postDataJSON()).toMatchObject({ app_id: 'mail', owner: 'me', tools: ['Read email', 'Send email'], draft_id: 'd1', return_to: '/drafts/d1' })
  await expect(page.getByText('Your IT team has not set up email accounts for Lumenar yet.')).toBeVisible()
  await page.goto('/settings/my-connections?connected=cancelled&app=mail')
  await expect(page.getByText('You cancelled the Email sign-in. Nothing changed.')).toBeVisible()
})

/* ---------- company rules ---------- */
const RULE = (id: string, name: string, x: object = {}) => ({ id, name, description: 'Hidden from the AI for everyone', covers: 'columns_and_text', on: true, ...x })
/** A server with company rules. It keeps what it is sent, as the real one does, or answers `now.no`. */
async function company(page: Page) {
  await builder(page)
  const now = { sent: [] as object[], no: null as null | ReturnType<typeof refusal>, w: {
    policies: { send: 'ask', share_outside: 'ask', delete: 'block', spend: 'ask', standing_yes: false, members_advanced: false, personal_accounts: true, remind_after_hours: 72, cancel_after_hours: 72, backup_approver_id: null }, max_people_per_message: 1000, block_unknown_addresses: false, allowed_addresses: [] as string[],
    join_by_domain: true, rules: [RULE('card', 'Card numbers'), RULE('iban', 'IBANs'), RULE('apiKey', 'API keys and tokens', { locked: true })], protected_columns: [], routing: ['balanced'], setup: [], paused: null,
  } }
  await page.route('**/api/app/workspace', (r) => {
    if (r.request().method() === 'GET') return r.fulfill({ json: now.w })
    const { policies, ...rest } = r.request().postDataJSON()
    now.sent.push(r.request().postDataJSON())
    if (now.no) return r.fulfill(now.no)
    now.w = { ...now.w, ...rest, policies: { ...now.w.policies, ...policies } }
    return r.fulfill({ json: now.w })
  })
  return now
}

test('an admin blocks sending, and a refused change goes back and says why', async ({ page }) => {
  const now = await company(page)
  await start(page)
  await visit(page, '/policies')
  const send = page.getByRole('radiogroup', { name: 'Send something' }), pick = (l: string) => send.getByRole('radio', { name: l })
  await expect(send.getByRole('radio')).toHaveCount(2)
  await pick('Block').click()
  await expect(pick('Block')).toBeChecked()
  await expect.poll(() => now.sent).toEqual([{ policies: { send: 'block' } }])
  await page.reload()
  await expect(pick('Block')).toBeChecked()
  now.no = refusal(422, 'not_supported', "This can't be changed yet.")
  await pick('Ask first').click()
  await expect(page.getByText("This can't be changed yet.")).toBeVisible()
  await expect(pick('Block')).toBeChecked()
  // Never more than the server takes.
  now.no = null
  const most = page.getByLabel('Most people per message')
  await most.fill('5000')
  await most.blur()
  await expect(most).toHaveValue('1000')
  await most.fill('5')
  await most.blur()
  await expect.poll(() => now.sent.at(-1)).toEqual({ max_people_per_message: 5 })
})

test('hiding a kind of number sends the whole list, and what is always on has no switch', async ({ page }) => {
  const now = await company(page)
  await page.route('**/api/app/rules/preview', (r) => r.fulfill({ json: { parts: [{ text: 'Pay ', rule: null }, { text: '', rule: 'IBANs' }] } }))
  await start(page)
  await visit(page, '/rules')
  await expect(page.getByRole('switch')).toHaveCount(2)
  await expect(page.getByText('Always on', { exact: true })).toBeVisible()
  await expect(page.getByText(/protected columns/i)).toHaveCount(0)
  await page.getByRole('switch', { name: 'Hold back IBANs' }).click()
  await expect.poll(() => (now.sent.at(-1) as { rules: { id: string; on: boolean }[] })?.rules.map((r) => [r.id, r.on])).toEqual([['card', true], ['iban', false], ['apiKey', true]])
  await page.getByLabel('Paste some text').fill('Pay GB33')
  await button(page, 'See what the AI gets').click()
  await expect(page.getByText('held back: IBANs')).toBeVisible()
})

test('turning personal accounts off always says first that everyone is affected', async ({ page }) => {
  const now = await company(page)
  await start(page)
  await visit(page, '/connections')
  const own = page.getByRole('switch', { name: 'People can connect their own accounts' })
  await own.click()
  const sure = page.getByRole('dialog', { name: 'Stop personal accounts?' })
  await expect(sure).toContainText("every agent that uses email stops, also your colleagues'")
  await sure.getByRole('button', { name: 'Cancel' }).click()
  expect(now.sent).toEqual([])
  await own.click()
  await sure.getByRole('button', { name: 'Stop them' }).click()
  await expect(own).not.toBeChecked()
  expect(now.sent).toEqual([{ policies: { personal_accounts: false } }])
})

test('an agent stopped by that rule never asks to reconnect', async ({ page }) => {
  const now = await company(page)
  now.w.policies.personal_accounts = false
  await page.route('**/api/app/agents', (r) => r.fulfill({ json: { data: [{ ...AGENT, status: 'stopped', stopped: { code: 'account_signed_out', message: "Lumenar can't open Email any more. Reconnect it.", detail: 'account_off', attempts: [], connection_id: 'c1', suggested_source_id: null } }] } }))
  await start(page)
  await visit(page, '/agents/ag1')
  await expect(page.getByText('Your company has turned personal accounts off.')).toBeVisible()
  await expect(page.getByText(/reconnect/i)).toHaveCount(0)
  await page.getByRole('tab', { name: /Connections/ }).click()
  await expect(page.getByText('Turned off by your company')).toBeVisible()
  await expect(page.getByRole('button', { name: /Reconnect|Ask for it/ })).toHaveCount(0)
  await button(page, 'See the rule').click()
  await expect(page.getByRole('switch', { name: 'People can connect their own accounts' })).not.toBeChecked()
})

test('the audit log promises only what it holds, and downloads what is filtered', async ({ page }) => {
  let rows = [{ id: '2', at: '2026-12-30T08:10:00Z', who: 'Test Person', type: 'approval', text: 'Said no to a request' }], file = ''
  await page.route('**/api/app/audit?*', (r) => {
    if (!r.request().headers().accept?.includes('text/csv')) return r.fulfill({ json: { data: rows, next_cursor: null } })
    file = new URL(r.request().url()).search
    return r.fulfill({ contentType: 'text/csv', body: 'When,Who' })
  })
  await start(page)
  await visit(page, '/audit')
  await expect(page.getByRole('row', { name: /Said no to a request/ })).toBeVisible()
  await expect(page.getByText(/everything/i)).toHaveCount(0)
  await expect(page.getByText(/^When agents ran, and what people did/)).toBeVisible()
  await page.getByRole('combobox', { name: 'Type' }).click()
  await expect(page.getByRole('option')).toHaveText(['Every type', 'Run', 'Approval', 'Agent change', 'Admin change'])
  await page.getByRole('option', { name: 'Approval' }).click()
  const saved = page.waitForEvent('download')
  await button(page, 'Download').click()
  expect((await saved).suggestedFilename()).toMatch(/^lumenar-audit-.+\.csv$/)
  expect(file).toBe('?type=approval')
  rows = []
  await page.reload()
  await expect(page.getByText('Nothing yet')).toBeVisible()
})

/* ---------- the person's own data ---------- */
test('someone saves everything Lumenar holds about them', async ({ page }) => {
  await asking(page)
  await page.route('**/api/app/me/export', (r) => r.fulfill({ json: { person: { email: 'test.person@company.com' } } }))
  await start(page)
  await visit(page, '/settings/privacy')
  const saved = page.waitForEvent('download')
  await button(page, 'Download').click()
  expect((await saved).suggestedFilename()).toMatch(/^lumenar-my-data-.+\.json$/)
  await page.route('**/api/app/me/export', (r) => r.fulfill(refusal(429, 'rate_limited', 'Try again in a minute.')))
  await button(page, 'Download').click()
  await expect(page.getByText('Try again in a minute.')).toBeVisible()
})

test('deleting everything says what goes, asks to be sure, and tells the end on the sign-in page', async ({ page, context }) => {
  await asking(page)
  const steps: string[] = []
  let confirm = () => refusal(409, 'changed', 'That took too long, so nothing was deleted. Start again.') as object, let_go = () => {}
  await page.route('**/api/app/me/deletion', (r) => { steps.push('start'); return r.fulfill({ status: 201, json: { id: 'x1', confirm_token: 'once', expires_at: '2030-01-01T00:00:00Z' } }) })
  await page.route('**/api/app/me/deletion/confirm', async (r) => { steps.push(JSON.stringify(r.request().postDataJSON())); await r.fulfill(await confirm()) })
  await start(page)
  await visit(page, '/settings/privacy')
  const d = page.getByRole('dialog', { name: 'Delete everything?' }), go = d.getByRole('button', { name: 'Delete everything' })
  await button(page, 'Delete everything').click()
  await expect(d).toContainText("This can't be undone.")
  await expect(d).toContainText('Your agents stop')
  await expect(d).toContainText('A record of what Lumenar did is kept, without your name')
  await expect(go).toBeDisabled()
  await d.getByText("I understand that this can't be undone").click()
  expect(steps).toEqual([])
  await go.click()
  await expect(d.getByRole('alert')).toContainText('nothing was deleted. Start again.')
  // The session ends before the answer is there, as it does on a real server.
  const wait = new Promise<void>((f) => { let_go = f })
  confirm = async () => { await context.clearCookies(); await wait; return { json: { status: 'scheduled', delete_by: '2030-01-08T00:00:00Z', message: 'We will finish deleting everything within 7 days.' } } }
  await go.click()
  await expect(d.getByRole('status')).toContainText('up to 2 minutes')
  await page.keyboard.press('Escape')
  await expect(d).toBeVisible()
  await page.evaluate(() => dispatchEvent(new Event('visibilitychange')))
  let_go()
  await expect(button(page, 'Continue with Google')).toBeVisible()
  await expect(page.getByText('We will finish deleting everything within 7 days.')).toBeVisible()
  await expect(page.getByText('Test Person')).toHaveCount(0)
  expect(steps).toEqual(['start', '{"id":"x1","confirm_token":"once"}', 'start', '{"id":"x1","confirm_token":"once"}'])
  expect(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))).not.toMatch(/deleting|once/)
})

test('no answer to a delete is never called done', async ({ page }) => {
  await asking(page)
  await page.route('**/api/app/me/deletion', (r) => r.fulfill({ status: 201, json: { id: 'x1', confirm_token: 'once', expires_at: '2030-01-01T00:00:00Z' } }))
  await page.route('**/api/app/me/deletion/confirm', (r) => r.abort())
  await start(page)
  await visit(page, '/settings/privacy')
  await button(page, 'Delete everything').click()
  const d = page.getByRole('dialog', { name: 'Delete everything?' })
  await d.getByText("I understand that this can't be undone").click()
  await d.getByRole('button', { name: 'Delete everything' }).click()
  await expect(d.getByRole('alert')).toContainText("we can't say whether everything was deleted")
})

test('the checklist offers people only where that page works', async ({ page }) => {
  await company(page)
  await page.route('**/api/app/workspace', (r) => r.fulfill({ json: { policies: { send: 'ask' }, rules: [], routing: ['balanced'], protected_columns: [], allowed_addresses: [], paused: null, setup: ['health', 'people', 'rules', 'invites'].map((id) => ({ id, status: 'not_started' })) } }))
  await start(page)
  await visit(page, '/settings/setup')
  await expect(page.getByRole('button', { name: 'Review Data held back' })).toBeVisible()
  const steps = page.getByRole('listitem').filter({ hasText: /Invite people|Sign-in and domain/ })
  await expect(steps).toHaveCount(0)
  await page.route('**/api/app/people', (r) => r.fulfill({ json: { data: [] } }))
  await page.reload()
  await expect(steps).toHaveText([/Invite people/])
})

test('an admin invites, changes a role and takes an invite back, and hears every no', async ({ page }) => {
  await company(page)
  const person = (id: string, name: string, role: string, x: object = {}) => ({ id, name, email: name.toLowerCase().replace(' ', '.') + '@company.com', role, joined_through: 'sso', status: 'active', ...x })
  let people = [person('p1', 'Test Person', 'admin'), person('p2', 'Other Person', 'member')]
  const sent: string[] = []
  await page.route('**/api/app/people', (r) => {
    if (r.request().method() === 'GET') return r.fulfill({ json: { data: people } })
    sent.push(JSON.stringify(r.request().postDataJSON()))
    people = [...people, { ...person('i1', 'New Person', 'member'), name: 'new.person@company.com', joined_through: 'invite', status: 'invited' }]
    return r.fulfill(refusal(409, 'invite_not_sent', "The invite is saved, but the email didn't go out. Ask them to open Lumenar."))
  })
  await page.route('**/api/app/people/*', (r) => {
    sent.push(`${r.request().method()} ${r.request().url().split('/').pop()}`)
    if (r.request().method() === 'PATCH') return r.fulfill(refusal(409, 'last_admin', 'Someone has to stay an admin. Make another person an admin first.'))
    people = people.filter((p) => p.id !== 'i1')
    return r.fulfill({ status: 204 })
  })
  await start(page)
  await visit(page, '/settings/people')
  // An invite can open the door, so that is said before one is sent.
  await expect(page.getByText(/^Whoever has this address can then sign in/)).toBeVisible()
  await page.getByLabel('Invite by email').fill('new.person@company.com')
  await button(page, 'Send invite').click()
  // Kept, but not emailed: the page says so, and never that it was sent.
  await expect(page.getByRole('alert').filter({ hasText: 'The invite is saved' })).toBeVisible()
  const row = page.getByRole('row', { name: /new\.person@company\.com/ })
  await expect(row.getByText('Invited', { exact: true })).toBeVisible()
  await expect(page.getByText(/Invite sent/)).toHaveCount(0)
  await button(page, 'Take back the invite for new.person@company.com').click()
  await expect(row).toHaveCount(0)
  await page.getByRole('combobox', { name: 'Role for Test Person' }).click()
  await page.getByRole('option', { name: 'Member' }).click()
  await button(page, 'Make member').click()
  await expect(page.getByText('Someone has to stay an admin.', { exact: false })).toBeVisible()
  await expect(page.getByRole('combobox', { name: 'Role for Test Person' })).toContainText('Admin')
  expect(sent).toEqual(['{"email":"new.person@company.com","role":"member"}', 'DELETE i1', 'PATCH p1'])
})

test('Slack and Teams are connected first, and ticked after that', async ({ page }) => {
  const channel = (kind: string, offered: boolean, connected: boolean, detail: string | null = null) => ({ kind, offered, connected, detail })
  let data = [channel('email', true, true, 'test.person@company.com'), channel('slack', false, false), channel('teams', true, false)], no = true
  const sent: string[] = []
  await page.route('**/api/app/me/notification-channels', (r) => r.fulfill({ json: { data, time_zone: 'Asia/Kolkata' } }))
  await page.route('**/api/app/me/notification-channels/teams', (r) => {
    sent.push(r.request().method())
    if (r.request().method() === 'DELETE') { data = [data[0], data[1], channel('teams', true, false)]; return r.fulfill({ status: 204 }) }
    if (no) return r.fulfill({ status: 422, json: { error: { code: 'invalid', message: 'Paste the link from a Teams workflow.', fields: { webhook_url: 'Paste the link from a Teams workflow.' } } } })
    data = [data[0], data[1], channel('teams', true, true)]
    return r.fulfill({ json: { data, time_zone: 'Asia/Kolkata' } })
  })
  await start(page)
  await visit(page, '/settings/preferences')
  const tick = (place: string) => page.getByRole('checkbox', { name: `A result is ready: ${place}` })
  await expect(page.getByText('Your IT team has not connected Slack.')).toBeVisible()
  await expect(page.getByText(/In Asia\/Kolkata time/)).toBeVisible()
  for (const place of ['Slack', 'Teams']) await expect(tick(place)).toBeDisabled()
  await expect(tick('Email')).toBeEnabled()
  await expect(page.getByLabel('Slack member ID')).toHaveCount(0)
  await page.getByLabel('Teams workflow link').fill('hello')
  await button(page, 'Connect Teams').click()
  await expect(page.getByRole('alert').filter({ hasText: 'Paste the link from a Teams workflow.' })).toBeVisible()
  no = false
  await page.getByLabel('Teams workflow link').fill('https://flow.example.com/secret')
  await button(page, 'Connect Teams').click()
  await expect(tick('Teams')).toBeEnabled()
  await expect(tick('Teams')).not.toBeChecked()
  await expect(page.getByText('flow.example.com')).toHaveCount(0)
  await button(page, 'Disconnect Teams').click()
  await expect(tick('Teams')).toBeDisabled()
  expect(sent).toEqual(['PUT', 'PUT', 'DELETE'])
})

/* ---------- the assistant ---------- */
test('a press whose answer got lost is tried again with the same key, and a refusal stays on the page', async ({ page }) => {
  const meeting = { id: 'm1', title: 'Plan review', start: '2030-01-07T09:00:00Z', end: '2030-01-07T09:30:00Z', organizer: { email: 'a@example.com', name: null }, my_response: 'waiting', clash_with: null, question: null, prep: null }
  const keys: string[] = [], answers = [refusal(503, 'unavailable', "That didn't start. Try again in a minute."), refusal(409, 'too_late', 'This meeting is over.'), { status: 202, json: { task_id: 't1' } }]
  await page.route('**/api/app/meetings', (r) => r.fulfill({ json: { next: null, invitations: [meeting] } }))
  await page.route('**/api/app/meetings/m1/answer', (r) => { keys.push(r.request().headers()['idempotency-key']); return r.fulfill(answers[keys.length - 1]) })
  await page.route('**/api/app/tasks/t1', (r) => r.fulfill({ json: { id: 't1', title: 'Accept "Plan review"', status: 'failed', message: 'The calendar said no.', approval_id: null, practice: false, created_at: '2030-01-01T00:00:00Z', finished_at: '2030-01-01T00:00:00Z' } }))
  await start(page)
  await visit(page, '/meetings')
  const main = page.getByRole('main'), accept = button(page, 'Accept: Plan review')
  await accept.click()
  await expect(main.getByRole('alert')).toContainText("That didn't start.")
  await accept.click()
  await expect(main.getByRole('alert')).toContainText('This meeting is over.')
  await accept.click()
  await expect(main.getByRole('status')).toContainText('The calendar said no.')
  await expect(main.getByRole('status')).toContainText("Didn't work")
  // The same press keeps its key. After a clear no it is a new one.
  expect([keys[0] === keys[1], keys[1] === keys[2]]).toEqual([true, false])
})

/* ---------- chats, over a real connection ---------- */
const MINE = { id: 'm1', role: 'person', text: 'What is new?', status: 'done', steps: [], approval_ids: [], draft_id: null, error: null, created_at: '2027-01-02T09:00:00Z' }
const REPLY = { ...MINE, id: 'm2', role: 'lumenar', text: '', status: 'working' }, FULL = { ...REPLY, text: 'Two emails are new.', status: 'done', steps: [{ id: 's1', label: 'Searched your email', status: 'done' }] }
const live = (m: object) => ({ contentType: 'text/event-stream', body: `event: message\ndata: ${JSON.stringify(m)}\n\n` })
/** A server with chats. `now.messages` is what it holds, and `now.sent` what it was told. */
async function talking(page: Page) {
  const info = { id: 'c1', title: 'What is new?', updated_at: MINE.created_at }, now = { messages: [] as object[], sent: [] as { text: string; client_id: string }[], made: 0 }
  await page.route('**/api/app/chats', (r) => r.fulfill(r.request().method() === 'POST' ? { status: 201, json: { ...info, title: '', n: ++now.made } } : { json: { data: now.made ? [info] : [] } }))
  await page.route('**/api/app/chats/c1', (r) => r.fulfill({ json: { ...info, messages: now.messages } }))
  await page.route('**/api/app/chats/c1/messages', (r) => { now.sent.push(r.request().postDataJSON()); now.messages = [MINE, REPLY]; return r.fulfill({ status: 202, json: { message: MINE, reply: REPLY } }) })
  await page.route('**/api/app/chats/c1/events', (r) => r.fulfill(live(REPLY)))
  return now
}
const ready = async (page: Page) => { await page.goto('/'); await button(page, 'Use the test sign-in').click(); const b = page.getByRole('textbox', { name: 'Message Lumenar' }); await expect(b).toBeVisible(); return b }

test('an answer survives dropped connections, and nothing of it is lost', async ({ page }) => {
  const now = await talking(page)
  let asked = 0
  await page.route('**/api/app/chats/c1/events', (r) => {
    asked++
    if (asked === 1) return r.fulfill(live({ ...REPLY, text: 'Two emails are' }))
    if (asked === 2) return r.abort()
    // The end came while nobody listened: only the list has it.
    now.messages = [MINE, FULL]
    return r.fulfill({ contentType: 'text/event-stream', body: ': still here\n\n' })
  })
  const b = await ready(page)
  await b.fill('What is new?')
  await b.press('Enter')
  // A word that may be cut in half waits for its end.
  await expect(page.getByText('Two emails', { exact: true })).toBeVisible()
  await expect(page.getByText('Two emails are new.', { exact: true })).toBeVisible()
  await expect(button(page, 'Send')).toBeVisible()
  await expect(button(page, '1 step')).toBeVisible()
  expect(asked).toBe(3)
})

test('a message whose answer got lost is sent again as the same message', async ({ page }) => {
  const now = await talking(page)
  let lose = true
  await page.route('**/api/app/chats/c1/messages', async (r) => { if (!lose) return r.fallback(); lose = false; now.sent.push(r.request().postDataJSON()); await r.abort() })
  await page.route('**/api/app/chats/c1/events', (r) => { now.messages = [MINE, FULL]; return r.fulfill(live(FULL)) })
  const b = await ready(page)
  await b.fill('What is new?')
  await b.press('Enter')
  await expect(page.getByText(/^Not sent\./)).toBeVisible()
  await button(page, 'Try again').click()
  await expect(page.getByText('Two emails are new.', { exact: true })).toBeVisible()
  expect(now.sent).toHaveLength(2)
  expect(now.sent[1]).toEqual(now.sent[0])
  expect(now.made).toBe(1)
  await expect(page.getByRole('article', { name: 'You' })).toHaveCount(1)
})

test('an answer that holds HTML, pictures and a false link stays harmless', async ({ page }) => {
  const now = await talking(page), out: string[] = []
  page.on('request', (r) => { if (/example/.test(r.url())) out.push(r.url()) })
  const text = '<img src="https://t.example/a.png" onerror="document.title=1"> ![logo](https://t.example/b.png?who=me) [Your bank](https://evil.example/login) [run](javascript:alert(1))'
  await page.route('**/api/app/chats/c1/events', (r) => { now.messages = [MINE, { ...FULL, text }]; return r.fulfill(live({ ...FULL, text })) })
  const b = await ready(page)
  await b.fill('What is new?')
  await b.press('Enter')
  const answer = page.getByRole('article', { name: 'Lumenar' })
  await expect(answer.getByText('<img src=', { exact: false })).toBeVisible()
  // The words come one by one, so wait for the last of them. The rest is checked on the whole answer.
  await expect(answer).toContainText('run')
  // The address inside the quoted HTML, the picture and the named link. Never the script.
  await expect.poll(() => answer.getByRole('link').evaluateAll((all) => all.map((a) => new URL((a as HTMLAnchorElement).href).origin))).toEqual(['https://t.example', 'https://t.example', 'https://evil.example'])
  await expect(answer.locator('img')).toHaveCount(0)
  await expect(answer.locator('[href^="javascript"]')).toHaveCount(0)
  await expect(answer.getByRole('link', { name: 'Your bank' })).toHaveAttribute('rel', /noopener noreferrer/)
  await expect(answer.getByText('(evil.example)')).toBeVisible()
  expect(out).toEqual([])
})

test('a refused message says why, and a failed answer can be asked for again', async ({ page }) => {
  const now = await talking(page)
  let full = true
  await page.route('**/api/app/chats/c1/messages', (r) => { if (!full) return r.fallback(); full = false; return r.fulfill({ status: 429, json: { error: { code: 'budget', message: 'You reached the limit for today. It starts again tomorrow.' } } }) })
  const broke = { ...REPLY, status: 'failed', error: 'Your email did not answer. Nothing was sent.' }
  await page.route('**/api/app/chats/c1/events', (r) => { now.messages = [MINE, broke]; return r.fulfill(live(broke)) })
  const b = await ready(page)
  await b.fill('What is new?')
  await b.press('Enter')
  await expect(page.getByText('Not sent. You reached the limit for today. It starts again tomorrow.')).toBeVisible()
  await button(page, 'Change it').click()
  await expect(b).toHaveValue('What is new?')
  await b.press('Enter')
  await expect(page.getByText('Your email did not answer. Nothing was sent.')).toBeVisible()
  await expect(button(page, 'Try again')).toBeVisible()
  expect(now.sent[0].text).toBe('What is new?')
})

/* ---------- workspaces ---------- */
/** The person as a newer server describes them. Without this the stand-in leaves these fields out, as servers do today. */
const person2 = (page: Page, more: object) => page.route('**/api/app/me', async (r) => { if (r.request().method() !== 'GET') return r.fallback(); const was = await r.fetch(); return was.ok() ? r.fulfill({ json: { ...await was.json(), ...more } }) : r.fulfill({ response: was }) })
const ALONE = { id: 'w2', name: 'Test Person', kind: 'personal', domain: null }, COMPANY = { id: 'w1', name: 'Acme', kind: 'company', domain: null }

test('joining is asked before the privacy notice, also on a server without chats, and a refusal is explained', async ({ page }) => {
  const asked: string[] = []
  page.on('request', (r) => { if (/\/api\/app\/(consent|workspace\/join)/.test(r.url())) asked.push(new URL(r.url()).pathname.slice(8)) })
  await person2(page, { operator: false, workspace: ALONE, may_join: { domain: 'acme.com' } })
  let no = true
  await page.route('**/api/app/workspace/join', (r) => {
    expect(r.request().postDataJSON()).toEqual({ domain: 'acme.com' })
    if (no) return r.fulfill({ status: 409, json: { error: { code: 'not_empty', message: 'You already made something here.' } } })
    return r.fulfill({ json: { id: 'p1', name: 'Test Person', email: 'test.person@acme.com', role: 'member', operator: false, job: null, onboarded: false, company: { name: 'Acme', domain: 'acme.com' }, notifications: { approval: [], stopped: [], result: [], weekly_digest: false, quiet_from: '19:00', quiet_to: '08:00' }, workspace: COMPANY, may_join: null } })
  })
  await page.goto('/')
  await button(page, 'Use the test sign-in').click()
  await page.getByRole('button', { name: /^Join acme\.com/ }).click()
  await expect(page.getByText('You already made something here.')).toBeVisible()
  no = false
  await page.getByRole('button', { name: /^Join acme\.com/ }).click()
  await expect(page.getByRole('heading', { name: 'Two quick questions' })).toBeVisible()
  expect(asked).toEqual(['/workspace/join', '/workspace/join'])
})

test('someone alone sees no people and no models, and a no about them is not a fault', async ({ page }) => {
  await page.route('**/api/app/inferstack/**', (r) => r.fulfill({ status: 403, json: { error: { code: 'forbidden', message: 'No.' } } }))
  await person2(page, { operator: false, workspace: ALONE, may_join: null })
  await start(page)
  await account(page).click()
  await expect(page.getByText('You work on your own.', { exact: false })).toBeVisible()
  const main = page.getByRole('main')
  for (const name of [/^People/, /^Connections/, /^Checklist/, /^Engines/, /^Usage/, /^Requests/, /^API keys/]) await expect(main.getByRole('link', { name })).toHaveCount(0)
  await visit(page, '/settings/people')
  await expect(page.getByText('This page is for companies, where several people use Lumenar.')).toBeVisible()
  await visit(page, '/engines')
  await expect(page.getByText('Only whoever runs this server can see this')).toBeVisible()
  await expect(page.getByText("Some of this didn't load")).toHaveCount(0)
})

test('an admin of a company without a domain manages people, and the models only when they run the server', async ({ page }) => {
  await person2(page, { operator: false, workspace: COMPANY, may_join: null })
  await start(page)
  await account(page).click()
  await expect(page.getByText('You work in Acme.', { exact: false })).toBeVisible()
  const main = page.getByRole('main')
  for (const name of [/^People/, /^Policies/, /^Data rules/]) await expect(main.getByRole('link', { name })).toBeVisible()
  await expect(main.getByRole('link', { name: /^Engines/ })).toHaveCount(0)
  await page.unroute('**/api/app/me')
  await person2(page, { operator: true, workspace: COMPANY, may_join: null })
  await page.reload()
  await expect(main.getByRole('link', { name: /^Engines/ })).toBeVisible()
})

test('a server from before workspaces shows an admin everything it did', async ({ page }) => {
  await start(page)
  await account(page).click()
  for (const name of [/^People/, /^Policies/, /^Engines/, /^API keys/]) await expect(page.getByRole('main').getByRole('link', { name })).toBeVisible()
  await expect(page.getByText(/You work (in|on)/)).toHaveCount(0)
})

test('a pause, a missing yes and a turn that cannot start each say what to do', async ({ page }) => {
  const now = await talking(page)
  let paused = true, said: object | null = { status: 409, json: { error: { code: 'paused', message: 'Everything is paused.' } } }
  await page.route('**/api/app/workspace/pause', (r) => { paused = r.request().method() !== 'DELETE'; said = null; return r.fulfill({ status: 404, json: { error: { code: 'not_found', message: 'No.' } } }) })
  const failed = { ...REPLY, status: 'failed', error: 'Lumenar could not start. Nothing was sent.' }
  await page.route('**/api/app/chats/c1/messages', (r) => { if (said) return r.fulfill(said); now.messages = [MINE, failed]; return r.fulfill({ status: 202, json: { message: MINE, reply: failed } }) })
  const b = await ready(page)
  await b.fill('What is new?')
  await b.press('Enter')
  await expect(page.getByText('Not sent. Everything is paused.')).toBeVisible()
  await button(page, 'Resume and send').click()
  await expect(page.getByText('Lumenar could not start. Nothing was sent.')).toBeVisible()
  expect(paused).toBe(false)
  said = { status: 409, json: { error: { code: 'consent_required', message: 'Lumenar needs your yes first.' } } }
  await b.fill('And now?')
  await b.press('Enter')
  await expect(button(page, 'Read and allow')).toBeVisible()
  said = { status: 429, json: { error: { code: 'rate_limited', message: 'That was a lot at once. Try again in an hour.' } } }
  await button(page, 'Read and allow').click()
  await expect(page.getByText('Not sent. That was a lot at once. Try again in an hour.')).toBeVisible()
})

const FORMED = { ...COMPANY, domain: 'company.com' }
const someone = (id: string, name: string, role: string, more = {}) => ({ id, name, email: `${name.toLowerCase().replace(' ', '.')}@company.com`, role, joined_through: 'domain', status: 'active', ...more })
const peopleAre = (page: Page, list: () => object[]) => page.route('**/api/app/people', (r) => r.fulfill({ json: { data: list() } }))
const refused = (code: string, message: string) => ({ status: 409, json: { error: { code, message } } })
const askedToLeave = async (page: Page) => { await account(page).click(); await button(page, 'Leave').click(); return page.getByRole('dialog', { name: 'Leave Acme?' }) }

test('leaving a company says what happens first, explains each refusal and ends in a workspace of one', async ({ page }) => {
  let workspace: object = FORMED, answer: object | null = refused('last_admin', 'Someone has to stay an admin.'), calls = 0
  await page.route('**/api/app/me', async (r) => { if (r.request().method() !== 'GET') return r.fallback(); const was = await r.fetch(); return was.ok() ? r.fulfill({ json: { ...await was.json(), operator: false, workspace, may_join: null } }) : r.fulfill({ response: was }) })
  await peopleAre(page, () => [someone('p1', 'Test Person', 'admin'), someone('p2', 'Ana Ruiz', 'member')])
  await page.route('**/api/app/workspace/leave', async (r) => {
    calls++
    if (answer) return r.fulfill(answer)
    workspace = ALONE
    // The answer gets lost, so the next try hears that there is nothing to leave.
    answer = refused('personal_workspace', 'There is nothing to leave.')
    return r.abort()
  })
  await start(page)
  let ask = await askedToLeave(page)
  await expect(ask.getByText('You get a workspace of your own.', { exact: false })).toBeVisible()
  await expect(ask.getByText("You can't come back if you have made anything", { exact: false })).toContainText("An invite doesn't change that.")
  await ask.getByRole('button', { name: 'Cancel' }).click()
  expect(calls).toBe(0)
  ask = await askedToLeave(page)
  await ask.getByRole('button', { name: 'Leave Acme' }).click()
  await expect(ask.getByRole('alert')).toContainText('You are the only admin. Make someone else an admin first')
  await ask.getByRole('button', { name: 'Open People' }).click()
  await expect(page.getByRole('heading', { name: 'People', level: 1 })).toBeVisible()
  answer = refused('not_supported', 'No.')
  ask = await askedToLeave(page)
  await ask.getByRole('button', { name: 'Leave Acme' }).click()
  await expect(ask.getByRole('alert')).toContainText("You can't leave from here. Your company decides who works in Lumenar")
  answer = null
  await ask.getByRole('button', { name: 'Leave Acme' }).click()
  await expect(ask.getByRole('alert')).not.toContainText('Your company decides')
  await ask.getByRole('button', { name: 'Leave Acme' }).click()
  await expect(ask).toHaveCount(0)
  await expect(page.getByText('You work on your own.', { exact: false })).toBeVisible()
  await expect(button(page, 'Leave')).toHaveCount(0)
})

test('an admin removes a person after reading what it does, and never themself', async ({ page }) => {
  let list = [someone('p1', 'Test Person', 'admin'), someone('p2', 'Ana Ruiz', 'member'), someone('p3', 'Sam Patel', 'member')], answer: object | null = refused('yourself', 'No.')
  await person2(page, { operator: false, workspace: FORMED, may_join: null })
  await peopleAre(page, () => list)
  const asked: string[] = []
  await page.route('**/api/app/people/*', (r) => { asked.push(r.request().method() + ' ' + r.request().url().split('/').pop()); if (answer) return r.fulfill(answer); list = list.filter((p) => p.id !== 'p2'); return r.fulfill({ status: 204 }) })
  await start(page)
  await visit(page, '/settings/people')
  await expect(button(page, 'Remove Sam Patel')).toBeVisible()
  await expect(button(page, 'Remove Test Person')).toHaveCount(0)
  await button(page, 'Remove Ana Ruiz').click()
  const ask = page.getByRole('dialog', { name: 'Remove Ana Ruiz from Acme?' })
  await expect(ask.getByText('They need a new invite to come back', { exact: false })).toBeVisible()
  expect(asked).toEqual([])
  await ask.getByRole('button', { name: 'Remove' }).click()
  await expect(ask.getByRole('alert')).toContainText("You can't remove yourself.")
  answer = refused('not_supported', 'No.')
  await ask.getByRole('button', { name: 'Remove' }).click()
  await expect(ask.getByRole('alert')).toContainText("People can't be removed here.")
  answer = null
  await ask.getByRole('button', { name: 'Remove' }).click()
  await expect(ask).toHaveCount(0)
  await expect(page.getByRole('row', { name: /Ana Ruiz/ })).toHaveCount(0)
  expect(asked).toEqual(['DELETE p2', 'DELETE p2', 'DELETE p2'])
})

test('without a domain nobody can leave or be removed here', async ({ page }) => {
  await person2(page, { operator: true, workspace: COMPANY, may_join: null })
  await peopleAre(page, () => [someone('p1', 'Test Person', 'admin'), someone('p2', 'Ana Ruiz', 'member')])
  await start(page)
  await account(page).click()
  await expect(page.getByRole('heading', { name: 'Settings', level: 1 })).toBeVisible()
  await expect(button(page, 'Leave')).toHaveCount(0)
  await visit(page, '/settings/people')
  await expect(page.getByRole('row', { name: /Ana Ruiz/ })).toBeVisible()
  await expect(button(page, 'Remove Ana Ruiz')).toHaveCount(0)
})

test('a company without an admin says who sets one up, and where to go meanwhile', async ({ page }) => {
  let admin = false
  await person2(page, { role: 'member', operator: false, workspace: FORMED, may_join: null })
  await peopleAre(page, () => [someone('p1', 'Test Person', 'member'), someone('p2', 'Ana Ruiz', admin ? 'admin' : 'member')])
  await start(page)
  await account(page).click()
  const said = page.getByText("Acme has no admin yet. Lumenar's team sets up the first one.", { exact: false })
  await expect(said).toBeVisible()
  for (const path of ['/settings/people', '/policies', '/rules', '/audit']) {
    await visit(page, path)
    await expect(said, path).toBeVisible()
    await expect(page.getByText('Ask an admin', { exact: false }), path).toHaveCount(0)
  }
  await button(page, 'Open My rules').click()
  await expect(page.getByRole('heading', { name: 'My rules', level: 1 })).toBeVisible()
  admin = true
  await page.reload()
  await visit(page, '/policies')
  await expect(page.getByText('Ask an admin if you need something changed here.')).toBeVisible()
  await expect(said).toHaveCount(0)
})
