import type { Schemas } from '../api/client'

const MIN = 6e4, HOUR = 60 * MIN, DAY = 24 * HOUR
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`
/** "just now", "20 min", "3 h", "2 days". How long something has waited. */
export function since(iso: string, now = Date.now()) {
  const ms = Math.max(0, now - Date.parse(iso))
  return ms < MIN ? 'just now' : ms < HOUR ? `${Math.floor(ms / MIN)} min` : ms < DAY ? `${Math.floor(ms / HOUR)} h` : plural(Math.floor(ms / DAY), 'day')
}
export const clock = (d: Date) => d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
/** "Today 09:12", "Yesterday 10:00", "Mon 14 Dec 09:00". In the reader's own time. */
export function moment(iso: string, now = new Date()) {
  const d = new Date(iso), day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(), gap = Math.round((day(now) - day(d)) / DAY)
  const name = gap === 0 ? 'Today' : gap === 1 ? 'Yesterday' : gap === -1 ? 'Tomorrow' : d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', ...(d.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }) })
  return `${name} ${clock(d)}`
}
export const date = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: new Date(iso).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' })
/** Model calls cost fractions of a cent, so small amounts keep the digits that matter. */
export const usd = (n: number) => (n === 0 ? '$0' : Math.abs(n) >= 1 ? `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : `$${Number(n.toPrecision(2)).toFixed(Math.min(8, Math.max(2, 1 - Math.floor(Math.log10(Math.abs(n))))))}`)
export const percent = (x: number) => `${Math.round(x * 100)}%`
export const seconds = (ms: number) => (ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`)
export const count = (n: number) => n.toLocaleString('en-GB')
export const uptime = (s: number) => (s >= 86400 ? plural(Math.floor(s / 86400), 'day') : s >= 3600 ? plural(Math.floor(s / 3600), 'hour') : plural(Math.max(1, Math.floor(s / 60)), 'minute'))

/** Still at work, or done so recently that its question may not have been asked yet. */
export const moving = (r: Pick<Schemas['Run'], 'status' | 'delivery' | 'approval' | 'created_at'>, now = Date.now()) =>
  r.status === 'queued' || r.status === 'running' || (r.status === 'done' && r.delivery.state === 'pending' && r.approval.state === 'not_needed' && now - Date.parse(r.created_at) < 2 * MIN)
/** One run in a few words. Reads the record, never the wording of another sentence. */
export function runWords(r: Schemas['Run']): string {
  if (r.status === 'queued') return 'Waiting for a model'
  if (r.status === 'running') return r.attempts.length > 1 ? `Trying again, try ${r.attempts.length}` : 'Working'
  if (r.status === 'canceled') return 'Stopped by hand. Nothing was sent'
  if (r.status === 'failed') return r.attempts.length > 1 ? `Failed after ${r.attempts.length} tries` : 'Failed'
  const how = r.approval.state
  switch (r.delivery.state) {
    case 'test': return 'Test. Nothing was sent'
    case 'skipped': return "Skipped, because its condition wasn't true"
    case 'shown': return 'Shown in Lumenar'
    case 'sent': return how === 'edited' ? 'Sent with edits' : how === 'approved' ? 'Sent after approval' : 'Sent, already allowed'
    case 'pending': return how === 'waiting' ? 'Waiting for approval' : 'Not sent yet'
    default: return how === 'blocked' ? 'Not sent: blocked by a company rule' : how === 'expired' ? 'Nobody answered. Nothing was sent' : how === 'rejected' ? `${r.approval.by?.name ?? 'Someone'} chose not to send it` : r.delivery.state === 'not_sent' ? 'Not sent: sending failed' : 'Nothing was sent'
  }
}
export const sentWords = (r: Schemas['Run']) =>
  r.delivery.state === 'sent' ? (r.delivery.people ? `Sent to ${plural(r.delivery.people, 'person').replace('persons', 'people')}` : 'Sent') : r.delivery.state === 'shown' ? 'Shown in Lumenar' : r.delivery.state === 'pending' ? 'Not yet' : r.delivery.state === 'not_sent' && r.error ? r.error.message : 'Nothing was sent'
