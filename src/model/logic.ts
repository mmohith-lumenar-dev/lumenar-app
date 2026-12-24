import { DAYS, GEN, SRC } from './data'
import type { Agent, Approval, Core, Draft, Key, OnlyIf, Source, State, Use } from './types'

/** Finds a source that was probably just renamed: same letters and digits, different punctuation. */
export function similarSource(lost: string | null, all: string[]) {
  const key = (x: string) => x.replace(/\W/g, '').toLowerCase()
  return lost ? (all.find((x) => x !== lost && key(x) === key(lost)) ?? null) : null
}
export const src = (s: string | null | undefined): Source => (s && (SRC[s] ?? SRC[similarSource(s, Object.keys(SRC)) ?? ''])) || GEN
export const stamp = () =>
  new Date().toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
const lower = (s: string) => s[0].toLowerCase() + s.slice(1)

/* ---------- schedules ---------- */
const WD = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
export const ZONE =
  new Intl.DateTimeFormat('en-GB', { timeZoneName: 'long' }).formatToParts(new Date()).find((x) => x.type === 'timeZoneName')?.value ?? ''
export const when = (d: Pick<Core, 'day' | 'time'>) =>
  !d.day ? 'No day chosen yet' : `${d.day === 'Every weekday' ? d.day : 'Every ' + d.day} at ${d.time}`

/** The next (dir 1) or previous (dir -1) n run dates. */
export function runDates(d: Pick<Core, 'day' | 'time'>, n: number, dir: 1 | -1, now = new Date()) {
  const [h, m] = (d.time || '09:00').split(':').map(Number)
  const x = new Date(now)
  const out: string[] = []
  x.setHours(h, m, 0, 0)
  if (dir > 0 ? x <= now : x >= now) x.setDate(x.getDate() + dir)
  for (let g = 0; out.length < n && g < 60; g++) {
    const w = x.getDay()
    if (d.day === 'Every weekday' ? w > 0 && w < 6 : WD[w] === d.day)
      out.push(x.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }))
    x.setDate(x.getDate() + dir)
  }
  return out
}

/* ---------- who gets it, and whether it may be sent ---------- */
type Audience = { team: string | null; extra: string[] }
export const COMPANY = 'company.com'
export const toText = (d: Audience) => [d.team, ...d.extra].filter(Boolean).join(' + ')
/** How many people one message reaches. Null when each customer gets their own. */
export function headcount(d: Audience) {
  if (!d.team || /customer/.test(d.team)) return null
  const m = /\((\d+)\)/.exec(d.team)
  return (m ? +m[1] : 1) + d.extra.length
}
export function audience(d: Audience) {
  const n = headcount(d)
  return n === null ? d.team || 'nobody yet' : n === 1 ? 'only me' : `${n} people`
}
export const sendLabel = (d: Audience) => (audience(d) === 'only me' ? 'Send to me' : `Send to ${audience(d)}`)
export const isOutside = (S: Pick<State, 'allowed'>, x: string) =>
  x.includes('@') && !x.toLowerCase().endsWith('@' + COMPANY) && !S.allowed.includes(x.toLowerCase())

const isExternal = (x: string) => x.includes('@') && !x.toLowerCase().endsWith('@' + COMPANY)
export const leavesCompany = (d: Audience) => /customer/.test(d.team || '') || d.extra.some(isExternal)

export type Check = { kind: 'allow' } | { kind: 'ask' } | { kind: 'block'; why: string; drop?: string[] }
/** The one place that decides whether something may leave. Every send goes through it, twice: when asked and when sent. */
export function sendCheck(
  S: Pick<State, 'allowed' | 'limits' | 'policies'>,
  d: Audience,
  always?: Agent['always'],
): Check {
  const bad = S.limits.outside ? d.extra.filter((x) => isOutside(S, x)) : []
  if (S.policies.send === 'Block') return { kind: 'block', why: 'Your company blocks agents from sending anything.' }
  if (bad.length)
    return {
      kind: 'block', drop: bad,
      why: `${bad.join(' and ')} ${bad.length > 1 ? 'are' : 'is'} outside your company, and nobody has added ${bad.length > 1 ? 'them' : 'it'} to the allowed list.`,
    }
  if (S.policies.share === 'Block' && leavesCompany(d))
    return { kind: 'block', why: 'Your company blocks agents from sending outside the company.' }
  const n = headcount(d) ?? 0
  if (n > S.limits.people) return { kind: 'block', why: `${n} people is over your company's limit of ${S.limits.people} per message.` }
  // Someone already said yes to exactly these people, the company still allows that, and it hasn't run out.
  if (S.policies.always && always?.to === toText(d) && (!always.ends || Date.now() < always.ends)) return { kind: 'allow' }
  return S.policies.send === 'Allow' && !(S.policies.share === 'Ask' && leavesCompany(d)) ? { kind: 'allow' } : { kind: 'ask' }
}
export const groupCount = (p: Approval) => ({
  odd: p.items?.filter((x) => x.odd) ?? [],
  same: p.items?.filter((x) => !x.odd) ?? [],
})

/* ---------- reading a request ---------- */
function readTime(t: string) {
  const m = t.match(/\bat (\d{1,2})(?::(\d\d))?\s*(am|pm)?/)
  if (!m) return null
  let h = +m[1]
  if (m[3] === 'pm' && h < 12) h += 12
  if (m[3] === 'am' && h === 12) h = 0
  if (!m[3] && h < 7) h += 12
  if (h > 23 || +(m[2] || 0) > 59) return null
  return `${String(h).padStart(2, '0')}:${m[2] || '00'}`
}
const readDay = (t: string) =>
  DAYS.find((x) => x.v !== 'Every weekday' && t.includes(x.v.toLowerCase()))?.v ??
  (/every (day|morning|weekday)|daily|weekday/.test(t) ? 'Every weekday' : null)

export const unanswered = (d: Core) => (['day', 'source', d.sends && 'team'] as (Key | false)[]).filter((k): k is Key => !!k && !d[k])

export function makeDraft(text: string, id = 'd' + Date.now().toString(36)): Draft {
  const t = text.toLowerCase()
  const day = readDay(t)
  const time = readTime(t)
  const source =
    /sales|deals/.test(t) && !/hubspot/.test(t) ? 'Sales 2026 sheet'
    : /invoice/.test(t) ? 'Invoices sheet'
    : /support|ticket/.test(t) ? 'Support tickets (2026)'
    : /hubspot|crm|lead/.test(t) ? 'HubSpot'
    : /stock/.test(t) ? 'Stock sheet'
    : null
  const sends = /email|send|share/.test(t)
  const team = !sends ? null
    : /customer/.test(t) ? 'each customer'
    : /sales team/.test(t) ? 'Sales team (8)'
    : /support team/.test(t) ? 'Support team (5)'
    : /finance team/.test(t) ? 'Finance team (4)'
    : /\b(me|myself)\b/.test(t) && !/team/.test(t) ? 'Just me'
    : null
  const write = /remind/.test(t) ? 'Write a polite reminder for each' : /\blist\b|check/.test(t) ? 'Make a short list' : 'Write a short summary'
  const lead = !day ? 'Weekly' : day === 'Every weekday' ? 'Daily' : day
  const d: Draft = {
    id, request: text, name: `${lead} ${src(source).topic}`, day, time: time ?? '09:00', source, team, sends, write,
    model: 'Automatic', extra: [], onlyIf: null, instr: '', cases: [], custom: {}, odd: '',
    from: {
      day: day ? 'said' : undefined, time: time ? 'said' : 'guess', team: team ? 'said' : undefined, write: 'guess',
      source: source ? (t.includes(source.toLowerCase()) ? 'said' : 'guess') : undefined,
    },
    stage: 'plan', prog: 0, open: null, asks: [],
  }
  d.asks = unanswered(d)
  d.open = d.asks[0] ?? null
  return d
}

/** Applies a change said in words. Returns how many things changed. */
export function applyChange(d: Draft, txt: string) {
  const t = txt.toLowerCase()
  let n = 0
  const day = readDay(t), time = readTime(t)
  if (day) { d.day = day; d.from.day = 'said'; n++ }
  if (time) { d.time = time; d.from.time = 'said'; n++ }
  const names = [...txt.matchAll(/\badd ([\w.+-]+@[\w-]+(?:\.[\w-]+)+|[A-Za-z]+)/gi)]
    .map((x) => x[1])
    .filter((w) => !['the', 'a', 'an', 'it', 'me', 'my'].includes(w.toLowerCase()))
    .map((w) => (w.includes('@') ? w.toLowerCase() : w[0].toUpperCase() + w.slice(1)))
    .filter((w) => !d.extra.includes(w))
  if (names.length && d.sends) { d.extra = [...d.extra, ...names]; n += names.length }
  if (/\b(just|only) me\b/.test(t) && d.sends) { d.team = 'Just me'; d.extra = []; d.from.team = 'said'; n++ }
  const c = txt.match(/call it (.+)/i)?.[1].replace(/["'.]+$/, '').trim()
  if (c) { d.name = c; n++ }
  return n
}

/* ---------- saying it back ---------- */
export function writeOut(text: string, d: Pick<Core, 'write'>) {
  const parts = text.split(/(?<=[.!])\s+/)
  if (/bullet/i.test(d.write)) return parts.map((x) => '• ' + x).join('\n')
  if (/one line/i.test(d.write)) return parts[0]
  return text
}
export function outcomeLine(d: Core, asks: boolean) {
  if (unanswered(d).length) return ''
  const s = src(d.source)
  const what = /remind/i.test(d.write)
    ? `a reminder about ${s.about}`
    : `${/list/i.test(d.write) ? 'a short list of' : /bullet/i.test(d.write) ? 'bullet points about' : /one line/i.test(d.write) ? 'one line about' : 'a short summary of'} ${s.about}`
  const to = !d.sends || (d.team === 'Just me' && !d.extra.length) ? 'you get' : d.team === 'each customer' ? 'each customer gets' : `${audience(d)} get`
  return `${when(d)}, ${to} ${what}${d.sends && asks ? ', after you say yes' : ''}.`
}
const FLD = { rows: 'number of rows', total: 'total value' }
export const ifText = (o?: OnlyIf | null) =>
  !o ? '' : o.f === 'rows' && o.op === 'more than' && +o.v === 0 ? 'There is something to report' : `The ${FLD[o.f]} is ${o.op} ${Number(o.v).toLocaleString('en-GB')}`
export const ifNow = (o: OnlyIf, s: Source) => {
  const v = o.f === 'rows' ? s.rows : (s.total ?? 0)
  return { v, ok: o.op === 'more than' ? v > +o.v : v < +o.v }
}
const whose = (o: string) => (o === 'company' ? "the company's account" : `${o}'s account`)
/** Permission changes in plain words. Apps the job itself needs are left out, because "Reads X" already says it. */
function usesDiff(a: Use[], d: Use[]) {
  const c: string[] = []
  for (const u of d) {
    const o = a.find((x) => x.app === u.app)
    if (!o) { if (u.extra) c.push(`Now also uses ${u.n}: ${u.tools.join(', ').toLowerCase() || 'nothing yet'}`); continue }
    if (o.owner !== u.owner) c.push(`Uses ${whose(u.owner)} for ${u.n} instead of ${whose(o.owner)}`)
    const add = u.tools.filter((t) => !o.tools.includes(t)), del = o.tools.filter((t) => !u.tools.includes(t))
    if (add.length) c.push(`In ${u.n} it can now also: ${add.join(', ').toLowerCase()}`)
    if (del.length) c.push(`In ${u.n} it can no longer: ${del.join(', ').toLowerCase()}`)
  }
  for (const o of a) if (o.extra && !d.some((x) => x.app === o.app)) c.push(`No longer uses ${o.n}`)
  return c
}
export function changesIn(a: Core, d: Core) {
  const c: string[] = []
  if (a.name !== d.name) c.push(`Renamed to ${d.name}`)
  if (a.day !== d.day || a.time !== d.time) c.push(`Runs ${lower(when(d))} instead of ${lower(when(a))}`)
  if (a.source !== d.source) c.push(`Reads ${d.source} instead of ${a.source}`)
  if (a.write !== d.write) c.push(`Now it will ${lower(d.write)}`)
  if (a.team !== d.team) c.push(`Goes to ${d.team} instead of ${a.team}`)
  const add = d.extra.filter((x) => !a.extra.includes(x)), del = a.extra.filter((x) => !d.extra.includes(x))
  if (add.length) c.push(`Now also emails ${add.join(' and ')}`)
  if (del.length) c.push(`No longer emails ${del.join(' and ')}`)
  if (ifText(a.onlyIf) !== ifText(d.onlyIf)) c.push(d.onlyIf ? `Only runs if: ${lower(ifText(d.onlyIf))}` : 'Always runs, with no condition')
  if ((a.instr || '') !== (d.instr || '')) c.push('New instructions for the Write step')
  c.push(...usesDiff(a.uses ?? [], d.uses ?? []))
  if (a.model !== d.model) c.push(`Uses the ${d.model} model`)
  return c
}
export const VARS = ['last_week', 'region', 'owner_name']
export const badVars = (d: Core) => [...(d.instr || '').matchAll(/\{(\w*)\}/g)].map((x) => x[1]).filter((x) => !VARS.includes(x))
export const defInstr = (d: Core) =>
  `${d.write || 'Write a short summary'} of ${src(d.source).about}. Four sentences at most. Only use numbers from the data. Don't guess what happens next.`
export const heldText = (s: Source) => (s.held.length ? `${s.held.join(' and ')} held back` : '')

export function toCode(d: Core, send: string) {
  const s = src(d.source)
  const L = [
    `when:     ${d.day ? `${d.day === 'Every weekday' ? 'every weekday' : 'every ' + d.day.toLowerCase()} ${d.time}` : '(not chosen yet)'}`,
    `read:     ${d.source || '(not chosen yet)'}`,
  ]
  if (s.held.length) L.push(`          # ${s.held.join(', ')}: held back by company rule`)
  if (d.onlyIf) L.push(`only_if:  ${d.onlyIf.f} ${d.onlyIf.op === 'more than' ? '>' : '<'} ${d.onlyIf.v}`)
  L.push('write: |', ...(d.instr || defInstr(d)).split('\n').map((x) => '          ' + x), `model:    ${d.model.toLowerCase()}`)
  L.push(d.sends ? `send:     email to ${toText(d) || '(not chosen yet)'}` : 'show:     in Lumenar')
  if (d.sends) L.push(`          # ${send === 'Ask' ? 'approval required' : send === 'Block' ? 'blocked' : 'allowed'} by company rule, can't be changed here`)
  return L.join('\n')
}

/* ---------- tests ---------- */
export function triesFor(d: Draft) {
  const s = src(d.source), p = runDates(d, 3, -1)
  if (d.fixing) return [{ n: 'The run that failed', t: s.past[0] }, { n: p[0], t: s.past[1] }]
  return p.map((n, i) => ({ n, t: s.past[i] }))
}
export const tested = (d: Draft) => d.stage === 'test' && d.prog >= triesFor(d).length
export const needsOdd = (d: Draft) => !d.fixing && !d.oddKnown && !d.odd

/* ---------- a small word-level compare (longest common subsequence) ---------- */
// ponytail: O(n·m) over words. Fine for messages; use a real diff library for documents.
export function wordDiff(a: string, b: string) {
  const A = a.split(/(\s+)/), B = b.split(/(\s+)/)
  const L = Array.from({ length: A.length + 1 }, () => new Uint16Array(B.length + 1))
  for (let i = A.length - 1; i >= 0; i--)
    for (let j = B.length - 1; j >= 0; j--) L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1])
  const out: { t: string; k: 'same' | 'add' | 'del' }[] = []
  const push = (t: string, k: 'same' | 'add' | 'del') => {
    const last = out.at(-1)
    if (last?.k === k) last.t += t
    else out.push({ t, k })
  }
  let i = 0, j = 0
  while (i < A.length || j < B.length)
    if (i < A.length && j < B.length && A[i] === B[j]) { push(A[i], 'same'); i++; j++ }
    else if (j >= B.length || (i < A.length && L[i + 1][j] >= L[i][j + 1])) push(A[i++], 'del')
    else push(B[j++], 'add')
  return out
}

/* ---------- finding values that must be held back ---------- */
const PATTERNS: [rule: string, re: RegExp][] = [
  ['Financial account numbers', /\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){3,7}(?: ?[A-Z0-9]{1,3})?\b/g],
  ['Personal data', /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g],
  ['Personal data', /\+?\d[\d\s()-]{8,}\d/g],
]
export type Masked = { t: string; rule?: string }[]
/** Splits text into what may pass and what a rule holds back. Held-back parts carry the rule's name, never the value. */
export function mask(text: string, rules: State['rules']): Masked {
  let parts: Masked = [{ t: text }]
  for (const [rule, re] of PATTERNS) {
    if (!rules.find((r) => r.n === rule)?.on) continue
    parts = parts.flatMap((p) => {
      if (p.rule) return [p]
      const out: Masked = []
      let at = 0
      for (const m of p.t.matchAll(re)) {
        if (rule === 'Personal data' && m[0].toLowerCase().endsWith('@' + COMPANY)) continue
        out.push({ t: p.t.slice(at, m.index) }, { t: '', rule })
        at = m.index + m[0].length
      }
      return [...out, { t: p.t.slice(at) }]
    })
  }
  return parts.filter((p) => p.t || p.rule)
}

/** The parts of an agent that a version remembers. */
export const coreOf = (a: Core): Core => ({
  name: a.name, day: a.day, time: a.time, source: a.source, team: a.team, sends: a.sends, write: a.write, model: a.model, extra: [...a.extra],
  onlyIf: a.onlyIf ? { ...a.onlyIf } : null, instr: a.instr || '', cases: [...(a.cases || [])], custom: { ...a.custom }, odd: a.odd || '',
  uses: (a.uses ?? []).map((u) => ({ ...u, tools: [...u.tools] })),
})
