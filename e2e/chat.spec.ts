import { type Page, expect, test } from '@playwright/test'
import axe from 'axe-core'

/* The chat, on sample data. */
const button = (p: Page, name: string | RegExp) => p.getByRole('button', { name, exact: typeof name === 'string' })
const box = (p: Page) => p.getByRole('textbox', { name: 'Message Lumenar' })
const thread = (p: Page) => p.getByRole('region', { name: 'Chat', exact: true })
const answers = (p: Page) => p.getByRole('article', { name: 'Lumenar' })
const cause = (page: Page, trouble: string) => page.evaluate((t) => (globalThis as unknown as { lumenar: { cause: (t: string) => void } }).lumenar.cause(t), trouble)
const visit = async (page: Page, path: string) => { await page.evaluate((p) => { history.pushState(null, '', p); dispatchEvent(new PopStateEvent('popstate')) }, path) }
async function start(page: Page) {
  const wrong: string[] = []
  page.on('console', (m) => m.type() === 'error' && wrong.push(m.text()))
  page.on('pageerror', (e) => wrong.push(String(e)))
  await page.goto('/')
  await button(page, 'Continue with Google').click()
  await expect(page.getByRole('heading', { name: 'What should be done?' })).toBeVisible()
  return wrong
}
const tell = async (page: Page, text: string) => { await box(page).fill(text); await box(page).press('Enter') }
/** The whole answer is there, and there is nothing left to stop. */
const answered = (page: Page) => expect(button(page, 'Send')).toBeVisible({ timeout: 20_000 })

test('someone new only sees a box to type in, and it is ready', async ({ page }) => {
  await start(page)
  await expect(box(page)).toBeFocused()
  await expect(page.getByRole('list', { name: 'Things to ask' }).getByRole('button')).toHaveCount(3)
  const seen = await page.evaluate(() => [...document.querySelectorAll('a[href],button,input,textarea,select')].filter((e) => e.checkVisibility({ visibilityProperty: true }) && !e.closest('[inert]')).length)
  expect(seen).toBeLessThanOrEqual(14)
})

test('a question shows its steps, then the answer, and stays after a reload', async ({ page }) => {
  const wrong = await start(page)
  await page.keyboard.type('What needs my answer')
  await page.keyboard.press('Shift+Enter')
  await page.keyboard.type('today?')
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/chats\//)
  await expect(page.getByRole('article', { name: 'You' })).toHaveText('What needs my answer\ntoday?', { useInnerText: true })
  await expect(button(page, 'Searched your email')).toBeVisible()
  await expect(box(page)).toBeFocused()
  await answered(page)
  await expect(answers(page).getByRole('listitem').filter({ hasText: 'Noor Aziz' })).toBeVisible()
  await button(page, '2 steps').click()
  await expect(page.getByRole('list', { name: 'Steps' }).getByRole('listitem')).toHaveCount(2)
  await expect(page.getByRole('status').filter({ hasText: 'Lumenar answered. Three emails' })).toHaveCount(1)
  await page.reload()
  await expect(answers(page).getByText('Three emails need an answer from you today.')).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: /What needs my answer/ })).toHaveAttribute('aria-current', 'page')
  expect(wrong).toEqual([])
})

test('an email is shown in the chat and only leaves after a yes, which can be taken back', async ({ page }) => {
  const wrong = await start(page)
  await tell(page, 'Email Noor that Friday works for us')
  const card = page.getByRole('region', { name: 'Send this email to Noor?' })
  await expect(card.getByText('noor@brightpaper.example', { exact: true })).toBeVisible({ timeout: 20_000 })
  await expect(card.getByText('Friday works for us.')).toBeVisible()
  // The chat can ask again for anything but this: it would ask twice.
  await expect(button(page, 'Ask again')).toHaveCount(0)
  await card.getByRole('button', { name: 'Edit first' }).click()
  await card.getByLabel('Edit the message').fill('Hello Noor, Friday at 10 works for us.')
  await card.getByRole('button', { name: 'Send my version to noor@brightpaper.example' }).click()
  await expect(card.getByText('Not sent yet:')).toBeVisible()
  await expect(page.getByText('Not sent yet:')).toHaveCount(1)
  await card.getByRole('button', { name: 'Undo' }).click()
  await card.getByRole('button', { name: 'Send to noor@brightpaper.example' }).click()
  // The bar follows to other pages, where the card isn't.
  await visit(page, '/agents')
  await expect(page.getByText('Not sent yet:')).toBeVisible()
  await page.goBack()
  await card.getByRole('button', { name: 'Send now' }).click()
  await expect(card.getByText(/^Sent by Jordan Lee/)).toBeVisible()
  expect(wrong).toEqual([])
})

test('a job that comes back becomes a draft to check', async ({ page }) => {
  await start(page)
  await button(page, 'Every Monday, email me my meetings').click()
  await expect(page.getByText('Nothing runs until you turn it on.')).toBeVisible({ timeout: 20_000 })
  await button(page, 'Check it').click()
  await expect(page).toHaveURL(/\/drafts\//)
})

test('a step that fails is said, and the answer still comes', async ({ page }) => {
  await start(page)
  await tell(page, 'Find the new price list')
  await answered(page)
  await button(page, "3 steps, 1 didn't work").click()
  await expect(page.getByText("Searched your files. It didn't work")).toBeVisible()
  await expect(answers(page).getByText('so I looked in your email instead', { exact: false })).toBeVisible()
})

test('stop keeps what is there, and it can be asked again', async ({ page }) => {
  await start(page)
  await tell(page, 'Sum up my month')
  // Typing on is fine. Sending has to wait, and says so.
  await expect(button(page, 'Stop')).toBeVisible()
  await tell(page, 'And one more thing')
  await expect(page.getByText('Lumenar is still answering. Wait, or stop it first.')).toBeVisible()
  await expect(box(page)).toHaveValue('And one more thing')
  await expect(answers(page).getByText('Here is what stood out', { exact: false })).toBeVisible({ timeout: 20_000 })
  await button(page, 'Stop').click()
  await expect(answers(page).getByText('Stopped.')).toBeVisible()
  await expect(answers(page).getByText('What is still open', { exact: false })).toHaveCount(0)
  await button(page, 'Ask again').click()
  await expect(page.getByRole('article', { name: 'You' })).toHaveCount(2)
})

test('someone who scrolls up is left alone, and gets back with one press', async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 420 })
  await start(page)
  await tell(page, 'Sum up my month')
  await expect(answers(page).getByText('Three customers asked', { exact: false })).toBeVisible({ timeout: 20_000 })
  await thread(page).hover()
  await page.mouse.wheel(0, -2000)
  await expect.poll(() => thread(page).evaluate((e) => e.scrollTop)).toBe(0)
  await answered(page)
  expect(await thread(page).evaluate((e) => e.scrollTop)).toBe(0)
  await button(page, 'Go to the newest').click()
  await expect.poll(() => thread(page).evaluate((e) => e.scrollHeight - e.scrollTop - e.clientHeight)).toBeLessThan(8)
})

test('a message that could not go is kept and sent once', async ({ page }) => {
  await start(page)
  await cause(page, 'offline')
  await tell(page, 'When am I free this week?')
  await expect(page.getByText(/^Not sent\. Can't reach Lumenar/)).toBeVisible()
  await cause(page, 'none')
  await button(page, 'Try again').click()
  await answered(page)
  await expect(page.getByRole('article', { name: 'You' })).toHaveCount(1)
  await expect(answers(page).getByRole('table')).toBeVisible()
})

test('a lost connection is said, and the answer catches up by itself', async ({ page }) => {
  await start(page)
  await visit(page, '/chats/ch-week')
  await tell(page, 'Sum up my month')
  await expect(button(page, 'Searched your email')).toBeVisible()
  await page.context().setOffline(true)
  await expect(page.getByText('No connection. Lumenar carries on, and this page catches up by itself.')).toBeVisible()
  await page.context().setOffline(false)
  await answered(page)
  await expect(answers(page).last().getByText('What is still open', { exact: false })).toBeVisible()
})

test('whoever leaves is told when the answer is there, and what was typed waits', async ({ page }) => {
  await start(page)
  await tell(page, 'What needs my answer today?')
  await expect(button(page, 'Stop')).toBeVisible()
  await box(page).fill('Half a thought')
  await visit(page, '/agents')
  await expect(page.getByText('Lumenar answered in "What needs my answer today?".')).toBeVisible({ timeout: 20_000 })
  await page.goBack()
  await expect(box(page)).toHaveValue('Half a thought')
})

test('a chat is renamed and deleted', async ({ page }) => {
  await start(page)
  await visit(page, '/chats/ch-week')
  await button(page, 'Chat: Free time this week').click()
  await page.getByRole('menuitem', { name: 'Rename' }).click()
  await page.getByRole('textbox', { name: 'Name' }).fill('My week')
  await button(page, 'Rename').click()
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'My week' })).toBeVisible()
  await button(page, 'Chat: My week').click()
  await page.getByRole('menuitem', { name: 'Delete chat' }).click()
  await button(page, 'Delete chat').click()
  await expect(page.getByRole('heading', { name: 'What should be done?' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'My week' })).toHaveCount(0)
  await visit(page, '/chats/ch-week')
  await expect(page.getByText("This chat isn't here")).toBeVisible()
})

for (const [how, press, says] of [['joins the company', /^Join company\.com/, 'You work in Sample company.'], ['stays alone', /^Use it on my own/, 'You work on your own.']] as const)
  test(`someone with a company address ${how}, and is not asked again`, async ({ page }) => {
    await page.goto('/')
    await expect(button(page, 'Continue with Google')).toBeVisible()
    await cause(page, 'may_join')
    await button(page, 'Continue with Google').click()
    await expect(page.getByRole('heading', { name: 'Who will you work with?' })).toBeVisible()
    await button(page, press).click()
    await expect(box(page)).toBeVisible()
    await page.reload()
    await expect(box(page)).toBeVisible()
    await page.getByRole('link', { name: 'Settings, Jordan Lee' }).click()
    await expect(page.getByText(says, { exact: false })).toBeVisible()
  })

test('a server without chats gets the page it can serve', async ({ page }) => {
  await page.goto('/')
  await expect(button(page, 'Continue with Google')).toBeVisible()
  await cause(page, 'no_chats')
  await button(page, 'Continue with Google').click()
  await expect(page.getByRole('heading', { name: 'Two quick questions' })).toBeVisible()
  await page.getByText('Finance', { exact: true }).click()
  await button(page, 'Start').click()
  await button(page, 'Skip the tour').click()
  await expect(page.getByRole('textbox', { name: 'What should be done?' })).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'New agent' })).toBeVisible()
  await expect(page.getByText(/chat/i)).toHaveCount(0)
})

test('every page can be reached from Settings or by its old address', async ({ page }) => {
  await start(page)
  await page.getByRole('link', { name: 'Settings, Jordan Lee' }).click()
  const links = await page.getByRole('main').getByRole('link').evaluateAll((all) => all.map((a) => new URL((a as HTMLAnchorElement).href).pathname))
  for (const path of ['/settings/preferences', '/settings/my-connections', '/settings/privacy', '/docs', '/brief', '/meetings', '/follow-ups', '/documents', '/settings/my-rules', '/settings/writing-style', '/settings/important-people', '/approvals', '/settings/people', '/connections', '/policies', '/rules', '/audit', '/settings/setup', '/engines', '/usage', '/requests', '/keys']) expect(links).toContain(path)
  for (const [path, title] of [['/inbox', 'Needs you'], ['/guide', 'Docs'], ['/settings/keys', 'API keys'], ['/settings/audit', 'Audit log']]) {
    await visit(page, path)
    await expect(page.getByRole('heading', { name: title, level: 1 })).toBeVisible()
  }
  await page.getByRole('link', { name: 'Settings', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Settings', level: 1 })).toBeVisible()
})

for (const [look, width, height, colorScheme] of [['desktop', 1280, 860, 'light'], ['dark', 1280, 860, 'dark'], ['phone', 375, 812, 'light']] as const)
  test.describe(look, () => {
    test.use({ hasTouch: look === 'phone' })
    test(`a chat can be read and used by everyone: ${look}`, async ({ page }) => {
      test.setTimeout(90_000)
      await page.setViewportSize({ width, height })
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
      const wrong = await start(page), bad: string[] = []
      await page.evaluate(axe.source)
      const check = async (at: string) => {
        await page.waitForTimeout(250)
        const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
        if (wide > 1) bad.push(`${at}: ${wide}px too wide`)
        bad.push(...(await page.evaluate(async () => (await (globalThis as unknown as { axe: typeof axe }).axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'] })).violations.map((v) => `${v.id} (${v.nodes.length}): ${v.nodes[0].target.join(' ')}`))).map((x) => `${at}: ${x}`))
        if (look === 'phone') bad.push(...(await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('main button, main a[href]')].filter((e) => e.checkVisibility({ visibilityProperty: true })).filter((e) => { const r = e.getBoundingClientRect(); return r.height < 44 || r.width < 44 }).map((e) => `${e.getAttribute('aria-label') ?? e.innerText} ${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`))).map((x) => `${at}: too small to tap, ${x}`))
      }
      await check('home')
      await tell(page, 'When am I free this week?')
      if (look === 'phone') await button(page, 'Send').click()
      await expect(button(page, 'Stop')).toBeVisible()
      await check('working')
      await answered(page)
      await check('answer')
      for (const [text, wait] of [['Email Noor that Friday works for us', 'Edit first'], ['Every Monday, email me my meetings', 'Check it']]) {
        await box(page).fill(text)
        await button(page, 'Send').click()
        await expect(button(page, wait)).toBeVisible({ timeout: 20_000 })
        await check(text)
      }
      expect(bad).toEqual([])
      expect(wrong).toEqual([])
    })
  })
