import type { Schemas } from '../api/client'

export type Schedule = Schemas['Schedule']
export type Day = Schedule['days'][number]
const NAMES: Record<Day, string> = { mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday', sun: 'Sunday' }
const WEEK = Object.keys(NAMES) as Day[]
export const WEEKDAYS: Day[] = WEEK.slice(0, 5)
/** Browsers still report some zones by the name they had long ago, which not every server knows. */
const RENAMED: Record<string, string> = {
  'Africa/Asmera': 'Africa/Asmara', 'America/Buenos_Aires': 'America/Argentina/Buenos_Aires', 'America/Catamarca': 'America/Argentina/Catamarca', 'America/Cordoba': 'America/Argentina/Cordoba', 'America/Jujuy': 'America/Argentina/Jujuy',
  'America/Mendoza': 'America/Argentina/Mendoza', 'America/Godthab': 'America/Nuuk', 'America/Indianapolis': 'America/Indiana/Indianapolis', 'America/Louisville': 'America/Kentucky/Louisville', 'Asia/Calcutta': 'Asia/Kolkata', 'Asia/Katmandu': 'Asia/Kathmandu',
  'Asia/Rangoon': 'Asia/Yangon', 'Asia/Saigon': 'Asia/Ho_Chi_Minh', 'Atlantic/Faeroe': 'Atlantic/Faroe', 'Europe/Kiev': 'Europe/Kyiv', 'Pacific/Enderbury': 'Pacific/Kanton', 'Pacific/Ponape': 'Pacific/Pohnpei', 'Pacific/Truk': 'Pacific/Chuuk',
}
export const zoneName = (z: string) => RENAMED[z] ?? z
export const ZONE = zoneName(Intl.DateTimeFormat().resolvedOptions().timeZone)
const list = (x: string[]) => (x.length < 2 ? x.join('') : `${x.slice(0, -1).join(', ')} and ${x.at(-1)}`)

/** "Monday", "weekday", "Monday and Thursday". Null while nobody has said which day. */
export function dayWords(days: Day[]): string | null {
  if (!days.length) return null
  const has = WEEK.filter((d) => days.includes(d))
  return has.length === 7 ? 'day' : has.join() === WEEKDAYS.join() ? 'weekday' : list(has.map((d) => NAMES[d]))
}
export const when = (s: Schedule) => { const d = dayWords(s.days); return d ? `Every ${d} at ${s.time}` : 'No day chosen yet' }

/** The calendar day and clock time in another zone. */
function local(timezone: string, now: Date) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: timezone, year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now).map((x) => [x.type, x.value]))
  return { day: Date.UTC(+p.year, +p.month - 1, +p.day), clock: `${p.hour}:${p.minute}` }
}
/** The next (dir 1) or previous (dir -1) days it runs, counted in the schedule's own zone, so a clock change can't shift them. */
export function runDays(s: Schedule, n: number, dir: 1 | -1, now = new Date()): Date[] {
  const { day, clock } = local(s.timezone, now), out: Date[] = []
  for (let k = (dir > 0 ? clock < s.time : clock > s.time) ? 0 : dir; out.length < n && Math.abs(k) < 60; k += dir) {
    const d = new Date(day + k * 864e5)
    if (s.days.includes(WEEK[(d.getUTCDay() + 6) % 7])) out.push(d)
  }
  return out
}
export const runDates = (s: Schedule, n: number, dir: 1 | -1, now?: Date) =>
  runDays(s, n, dir, now).map((d) => d.toLocaleDateString('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' }))
/** The exact moment of the next run. The backend does this for real; the mock and the tests use it. */
export function nextRunAt(s: Schedule, now = new Date()): string | null {
  const d = runDays(s, 1, 1, now)[0]
  if (!d) return null
  const [h, m] = s.time.split(':').map(Number), wall = d.getTime() + (h * 60 + m) * 6e4
  const shown = local(s.timezone, new Date(wall)), [sh, sm] = shown.clock.split(':').map(Number)
  return new Date(wall - (shown.day + (sh * 60 + sm) * 6e4 - wall)).toISOString()
}

/* ---------- reading days and times out of a sentence ---------- */
export function readDays(text: string): Day[] | null {
  const t = text.toLowerCase(), named = WEEK.filter((d) => t.includes(NAMES[d].toLowerCase()))
  return named.length ? named : /every (day|morning|weekday)|daily|weekday/.test(t) ? WEEKDAYS : null
}
export function readTime(text: string): string | null {
  const m = text.toLowerCase().match(/\bat (\d{1,2})(?::(\d\d))?\s*(am|pm)?/)
  if (!m) return null
  let h = +m[1]
  if (m[3] === 'pm' && h < 12) h += 12
  if (m[3] === 'am' && h === 12) h = 0
  if (!m[3] && h < 7) h += 12
  return h > 23 || +(m[2] || 0) > 59 ? null : `${String(h).padStart(2, '0')}:${m[2] || '00'}`
}
