/* The Markdown an answer is written in, as plain data. There is no HTML in it anywhere, so nothing in an answer, or in an email it
   quotes, can become part of the page. Images are never loaded, and every link says where it goes. */
export type Inline =
  | { k: 'text'; t: string } | { k: 'code'; t: string } | { k: 'br' } | { k: 'strong' | 'em' | 'del'; c: Inline[] }
  | { k: 'link'; c: Inline[]; href: string; /** The site or address it opens. Null when the words already say it. */ to: string | null }
export type Block =
  | { k: 'p'; c: Inline[] } | { k: 'h'; level: number; c: Inline[] } | { k: 'list'; from: number | null; items: Block[][] } | { k: 'quote'; c: Block[] }
  | { k: 'code'; t: string } | { k: 'table'; head: Inline[][]; rows: Inline[][][] } | { k: 'hr' }

/** Only normal web and email addresses. One with a name before the site (https://bank.example@other.example) is made to mislead. */
export function safeLink(url: string): { href: string; to: string } | null {
  let u: URL
  try { u = new URL(url.trim()) } catch { return null }
  if (u.protocol === 'mailto:') { const a = u.pathname; return /^[^\s?&]+@[^\s?&]+$/.test(a) ? { href: 'mailto:' + a, to: a } : null }
  return (u.protocol === 'https:' || u.protocol === 'http:') && u.host && !u.username && !u.password ? { href: u.href, to: u.host } : null
}
/** Marks that turn the reading direction around can make an address look like another one. */
const clean = (t: string) => t.replace(/[\u202a-\u202e\u2066-\u2069\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
const plainInline = (c: Inline[]): string => c.map((x) => (x.k === 'text' || x.k === 'code' ? x.t : x.k === 'br' ? '\n' : plainInline(x.c))).join('')
function link(words: Inline[], url: string): Inline[] {
  const safe = safeLink(url), said = plainInline(words).trim()
  if (!safe) return said && said !== url ? [...words, { k: 'text', t: ` (${url})` }] : [{ k: 'text', t: url }]
  const same = [safe.to, safe.href, url].some((x) => x.replace(/^(https?:\/\/|mailto:)|\/$/g, '') === said.replace(/^(https?:\/\/|mailto:)|\/$/g, ''))
  return [{ k: 'link', c: said ? words : [{ k: 'text', t: safe.to }], href: safe.href, to: same || !said ? null : safe.to }]
}

const PAIRS = [['**', 'strong'], ['__', 'strong'], ['~~', 'del'], ['*', 'em'], ['_', 'em']] as const
const wordy = (c: string | undefined) => !!c && /[\p{L}\p{N}]/u.test(c)
/** Looks at every letter about once: a mark without its end is remembered, so a long run of them can't make the page hang. */
export function inline(text: string, depth = 0, /** Words of a link hold no other link. */ links = true): Inline[] {
  const out: Inline[] = [], none = new Set<string>()
  let said = '', i = 0
  const say = () => { if (said) out.push({ k: 'text', t: said }); said = '' }
  const find = (mark: string, from: number) => { if (none.has(mark)) return -1; const n = text.indexOf(mark, from); if (n < 0) none.add(mark); return n }
  next: while (i < text.length) {
    const c = text[i]
    if (c === '\\' && /[\\`*_{}[\]()#+\-.!|<>~]/.test(text[i + 1] ?? '')) { said += text[i + 1]; i += 2; continue }
    if (c === '\n') { const hard = /(?: {2,}|\\)$/.test(said); said = said.replace(/(?: +|\\)$/, ''); if (hard) { say(); out.push({ k: 'br' }) } else said += ' '; i++; continue }
    if (c === '`') {
      const mark = /^`+/.exec(text.slice(i, i + 20))![0], end = find(mark, i + mark.length)
      if (end > 0) { say(); out.push({ k: 'code', t: text.slice(i + mark.length, end).replace(/\n/g, ' ') }); i = end + mark.length; continue }
      said += mark; i += mark.length; continue
    }
    const image = c === '!' && text[i + 1] === '['
    if (links && depth < 6 && (image || c === '[')) {
      const at = i + (image ? 2 : 1), m = /^([^[\]]{0,500})\]\(\s*<?([^\s()<>]{1,2000}(?:\([^\s()<>]{0,200}\)[^\s()<>]{0,500})?)>?(?:\s+"[^"]{0,300}")?\s*\)/.exec(text.slice(at, at + 3100))
      if (m) { say(); out.push(...link(image ? [{ k: 'text', t: m[1] || 'Image' }] : inline(m[1], depth + 1, false), m[2])); i = at + m[0].length; continue }
    }
    if (links && (c === 'h' || c === '<') && !wordy(text[i - 1])) {
      const m = /^<?(https?:\/\/[^\s<>"`]{1,2000})>?/.exec(text.slice(i, i + 2010))
      if (m) { const url = m[0][0] === '<' ? m[1] : m[1].replace(/[.,;:!?'*_)\]]+$/, ''); say(); out.push(...link([{ k: 'text', t: url }], url)); i += m[0][0] === '<' ? m[0].length : url.length; continue }
    }
    if (depth < 6) for (const [mark, k] of PAIRS) {
      if (!text.startsWith(mark, i)) continue
      const from = i + mark.length, before = text[i - 1]
      if (/\s/.test(text[from] ?? ' ') || (mark[0] === '_' && wordy(before))) break
      let end = find(mark, from + 1)
      // The end has to touch a word, and for a single star it may not be half of a double one.
      while (end > 0 && (/\s/.test(text[end - 1]) || (mark === '*' && text[end + 1] === '*' && text[end - 1] !== '*') || (mark[0] === '_' && wordy(text[end + mark.length])))) end = find(mark, end + (mark === '*' && text[end + 1] === '*' ? 2 : 1))
      if (end > 0) { say(); out.push({ k, c: inline(text.slice(from, end), depth + 1, links) }); i = end + mark.length; continue next }
      said += mark; i += mark.length; continue next
    }
    said += c; i++
  }
  say()
  return out
}

const ITEM = /^( {0,3})([-*+]|\d{1,9}[.)])(?: +(.*)|$)/, FENCE = /^ {0,3}(```+|~~~+)/, RULE = /^ {0,3}([-*_])(?: *\1){2,} *$/, HEAD = /^ {0,3}(#{1,6}) +(.*?) *#* *$/, BAR = /^ *\|?(?: *:?-+:? *\|)+ *:?-* *:? *$/
const cells = (line: string) => line.trim().replace(/^\||(?<!\\)\|$/g, '').split(/(?<!\\)\|/).map((x) => inline(x.trim()))
export function markdown(text: string, depth = 0): Block[] {
  const lines = (depth ? text : clean(text)).split(/\r\n|\n|\r/), out: Block[] = []
  let p: string[] = [], i = 0
  const end = () => { if (p.length) out.push({ k: 'p', c: inline(p.join('\n').trim()) }); p = [] }
  while (i < lines.length) {
    const line = lines[i], fence = FENCE.exec(line), head = HEAD.exec(line), item = ITEM.exec(line)
    if (!line.trim()) { end(); i++; continue }
    if (fence) {
      end()
      const body: string[] = []
      // Without an end it goes on to the last line, which is how it looks while it is still being written.
      for (i++; i < lines.length && !lines[i].trimStart().startsWith(fence[1]); i++) body.push(lines[i])
      out.push({ k: 'code', t: body.join('\n') }); i++; continue
    }
    if (head) { end(); out.push({ k: 'h', level: head[1].length, c: inline(head[2]) }); i++; continue }
    if (RULE.test(line)) { end(); out.push({ k: 'hr' }); i++; continue }
    if (/^ {0,3}>/.test(line) && depth < 5) {
      end()
      const body: string[] = []
      for (; i < lines.length && /^ {0,3}>/.test(lines[i]); i++) body.push(lines[i].replace(/^ {0,3}> ?/, ''))
      out.push({ k: 'quote', c: markdown(body.join('\n'), depth + 1) }); continue
    }
    if (item && depth < 5 && (!p.length || item[3])) {
      end()
      const number = /\d/.test(item[2]), items: string[][] = []
      for (; i < lines.length; i++) {
        const m = ITEM.exec(lines[i])
        if (m && /\d/.test(m[2]) === number && !RULE.test(lines[i])) { items.push([m[3] ?? '']); continue }
        const rest = lines.slice(i + 1).find((x) => x.trim())
        if (!lines[i].trim() ? !rest || !(/^ {2,}\S/.test(rest) || ITEM.test(rest)) : !/^ {2,}\S/.test(lines[i]) && (!lines[i - 1].trim() || !!m || HEAD.test(lines[i]) || FENCE.test(lines[i]))) break
        items.at(-1)!.push(lines[i].replace(/^ {1,4}/, ''))
      }
      out.push({ k: 'list', from: number ? parseInt(item[2]) : null, items: items.map((x) => markdown(x.join('\n'), depth + 1)) }); continue
    }
    if (line.includes('|') && BAR.test(lines[i + 1] ?? '') && !p.length) {
      const head = cells(line), rows: Inline[][][] = []
      for (i += 2; i < lines.length && lines[i].includes('|'); i++) { const r = cells(lines[i]); rows.push(head.map((_, n) => r[n] ?? [])) }
      out.push({ k: 'table', head, rows }); continue
    }
    p.push(line.replace(/^ {1,3}/, '')); i++
  }
  end()
  return out
}

const many = (x: string, y: string) => x.split(y).length - 1
/** Text that is still being written: half a link or an open mark is finished or held back, so its signs never flash by. */
export function settle(text: string): string {
  if (many(text, '```') % 2) return text
  const at = text.lastIndexOf('\n') + 1
  let last = text.slice(at).replace(/!?\[([^\][]*)(?:\]|\]\([^)]*)?$/, '$1').replace(/^ *[|#`~]+$/, '')
  const open = /[*_~`]+$/.exec(last)?.[0]
  if (open && many(last, open) % 2) last = last.slice(0, -open.length)
  if (many(last, '`') % 2) last += '`'
  else if (many(last, '**') % 2) last = last.trimEnd() + '**'
  return text.slice(0, at) + last
}

/** The words alone, to be read aloud. */
export function plain(blocks: Block[]): string {
  return blocks.map((b): string => b.k === 'hr' ? '' : b.k === 'code' ? b.t : b.k === 'list' ? b.items.map(plain).join('. ') : b.k === 'quote' ? plain(b.c) : b.k === 'table' ? [b.head, ...b.rows].map((r) => r.map(plainInline).join(', ')).join('. ') : plainInline(b.c)).filter(Boolean).join('\n')
}
