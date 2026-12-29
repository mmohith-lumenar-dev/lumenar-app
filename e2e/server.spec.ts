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
