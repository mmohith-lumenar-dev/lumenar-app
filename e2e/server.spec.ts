import { type Page, expect, test } from '@playwright/test'

/* The app with LUMENAR_API set, through the development proxy. The stand-in only knows who is signed in. */
test.use({ baseURL: 'http://localhost:5293' })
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
const account = (page: Page) => page.getByRole('button', { name: /Test Person/ })
const visit = (page: Page, path: string) => page.evaluate((p) => { history.pushState(null, '', p); dispatchEvent(new PopStateEvent('popstate')) }, path)

test('only the sign-ins the server has are offered', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('main').getByRole('button')).toHaveText(['Continue with Microsoft', 'Continue with Google', 'Use the test sign-in'])
  await expect(page.getByRole('textbox')).toHaveCount(0)
  await expect(page.getByText(/sample data/i)).toHaveCount(0)
})

test('someone signs in, sees their name and Home, reloads and signs out', async ({ page }) => {
  const wrong = await start(page)
  await expect(account(page)).toBeVisible()
  await expect(page.getByText(/sample data/i)).toHaveCount(0)
  await page.reload()
  await expect(account(page)).toBeVisible()
  await expect(page.getByRole('heading', { name: 'What should be done?' })).toBeVisible()
  await account(page).click()
  await page.getByRole('menuitem', { name: 'Sign out' }).click()
  await expect(button(page, 'Continue with Microsoft')).toBeVisible()
  await expect(page.getByText('Test Person')).toHaveCount(0)
  await page.reload()
  await expect(button(page, 'Continue with Microsoft')).toBeVisible()
  expect(wrong).toEqual([])
})

test('signing in comes back to the page that was asked for', async ({ page }) => {
  await page.goto('/settings/people')
  await button(page, 'Use the test sign-in').click()
  await expect(page).toHaveURL(/\/settings\/people$/)
})

test('an ended session goes back to sign-in and keeps nothing on the page', async ({ page, context }) => {
  await start(page)
  await visit(page, '/settings/people')
  await expect(page).toHaveTitle(/^Settings/)
  await context.clearCookies()
  await visit(page, '/audit')
  await expect(button(page, 'Continue with Microsoft')).toBeVisible()
  await expect(page.getByText('Test Person')).toHaveCount(0)
  await expect(page).toHaveTitle('Sign in · Lumenar')
  expect(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))).not.toMatch(/Test Person|company\.com/)
})

test('an ended session is noticed on a page that asks for nothing', async ({ page, context }) => {
  await page.clock.install()
  await start(page)
  await context.clearCookies()
  await page.clock.runFor(61_000)
  await expect(button(page, 'Continue with Microsoft')).toBeVisible()
  await expect(page.getByText('Test Person')).toHaveCount(0)
})

test('every page opens, and each missing part says so', async ({ page }) => {
  const wrong = await start(page)
  await expect(missing(page)).toHaveCount(2)
  for (const path of ['/approvals', '/agents', '/agents/a1', '/drafts/d1', '/connections', '/settings/my-connections', '/settings/setup', '/settings/people', '/policies', '/rules', '/audit', '/engines', '/usage', '/requests', '/keys']) {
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
