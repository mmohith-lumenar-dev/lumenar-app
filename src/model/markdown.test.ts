import { expect, test } from 'vitest'
import { type Block, type Inline, inline, markdown, plain, safeLink, settle } from './markdown'

const links = (b: Block[]) => { const out: Extract<Inline, { k: 'link' }>[] = []; JSON.stringify(b, (_, v) => { if (v?.k === 'link') out.push(v); return v }); return out }

test('paragraphs, marks, lists, tables and code', () => {
  expect(markdown('One\ntwo\n\n**Three** and *four* and `five`')).toEqual([
    { k: 'p', c: [{ k: 'text', t: 'One two' }] },
    { k: 'p', c: [{ k: 'strong', c: [{ k: 'text', t: 'Three' }] }, { k: 'text', t: ' and ' }, { k: 'em', c: [{ k: 'text', t: 'four' }] }, { k: 'text', t: ' and ' }, { k: 'code', t: 'five' }] },
  ])
  const [list, after] = markdown('1. First\n   - inside\n2. Second\n\nAfter')
  expect(list).toMatchObject({ k: 'list', from: 1, items: [[{ k: 'p' }, { k: 'list', from: null }], [{ k: 'p' }]] })
  expect(after).toMatchObject({ k: 'p' })
  expect(markdown('| A | B |\n|---|---|\n| 1 | 2 |\n| 3 |')).toMatchObject([{ k: 'table', head: [[{ t: 'A' }], [{ t: 'B' }]], rows: [[[{ t: '1' }], [{ t: '2' }]], [[{ t: '3' }], []]] }])
  expect(markdown('```js\na < b\n```\n## Title\n---\n> said')).toMatchObject([{ k: 'code', t: 'a < b' }, { k: 'h', level: 2 }, { k: 'hr' }, { k: 'quote', c: [{ k: 'p' }] }])
})
test('ordinary writing is left alone', () => {
  for (const t of ['2 * 3 * 4', 'snake_case_name', 'a [note] (aside)', '5 < 6 & 7 > 6', 'C# and F#']) expect(plain(markdown(t))).toBe(t)
  expect(plain(markdown('\\*not bold\\*'))).toBe('*not bold*')
})
test('HTML stays text', () => {
  const t = '<img src=x onerror=alert(1)> <script>alert(1)</script>'
  expect(markdown(t)).toEqual([{ k: 'p', c: [{ k: 'text', t }] }])
})
test('a link says where it goes, and only web and email addresses become links', () => {
  expect(links(markdown('[Your bank](https://evil.example/x?y=1)'))).toMatchObject([{ href: 'https://evil.example/x?y=1', to: 'evil.example' }])
  expect(links(markdown('See https://a.example/b.'))).toMatchObject([{ href: 'https://a.example/b', to: null }])
  expect(links(markdown('[sam@a.example](mailto:sam@a.example?bcc=x@evil.example)'))).toMatchObject([{ href: 'mailto:sam@a.example', to: null }])
  for (const url of ['javascript:alert(1)', 'data:text/html,x', '/settings', 'https://bank.example@evil.example/', 'file:///etc/passwd']) {
    expect(safeLink(url), url).toBeNull()
    expect(links(markdown(`[click](${url})`)), url).toEqual([])
  }
  expect(links(markdown('[https://bank.example](https://evil.example)'))).toMatchObject([{ to: 'evil.example' }])
})
test('an image is never loaded: it is a link that says where it is', () => {
  expect(links(markdown('![logo](https://t.example/p.png?id=7)'))).toMatchObject([{ c: [{ t: 'logo' }], to: 't.example' }])
})
test('marks that turn the reading direction around are taken out', () => expect(plain(markdown('a\u202eb'))).toBe('ab'))
test('text that is still being written never shows half a mark', () => {
  expect(settle('Hello **wor')).toBe('Hello **wor**')
  expect(settle('Hello **')).toBe('Hello ')
  expect(settle('See [the plan](https://a.exa')).toBe('See the plan')
  expect(settle('See [the pl')).toBe('See the pl')
  expect(settle('Run `npm')).toBe('Run `npm`')
  expect(settle('- one\n- two')).toBe('- one\n- two')
  expect(settle('```\na **b')).toBe('```\na **b')
})
test('a text made to be slow is read quickly', () => {
  const from = performance.now()
  for (const t of ['*', '**a', '[', '![](', '`', '_a ', '> ', '- ', '|', '[a](']) markdown(t.repeat(20_000 / t.length))
  expect(performance.now() - from).toBeLessThan(1500)
  expect(inline('a')).toEqual([{ k: 'text', t: 'a' }])
})
