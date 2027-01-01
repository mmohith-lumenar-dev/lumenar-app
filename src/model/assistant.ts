/* What the person's own assistant is doing, in words. Only reads what the server said, and never calls something done before it does. */
import { ApiError, type Schemas } from '../api/client'
import { clock, count, moment } from './format'

type S = Schemas
export type What = 'answer' | 'new_times' | 'document' | 'share'
/** Something started from this browser. Only ids are kept, so nothing private stays on the device. */
export type Started = { id: string; what: What; /** The meeting or document it is about. */ about: string | null; at: number }
/** Why something wasn't done, with what the server said about each field. */
export type No = { text: string; code: string; status: number; fields: Record<string, string> }

/* ---------- tasks ---------- */
const FINAL: S['Task']['status'][] = ['done', 'blocked', 'declined', 'expired', 'failed']
export const isFinal = (t: Pick<S['Task'], 'status'> | undefined) => !!t && FINAL.includes(t.status)
/** A task that was only just started may not be there yet. */
const MINUTE = 60_000
const gone = (e: unknown, age: number) => e instanceof ApiError && e.status === 404 && age > MINUTE
/** How soon to ask again. False when there is nothing more to hear. */
export const askAgain = (t: S['Task'] | undefined, e: unknown, age: number): number | false =>
  isFinal(t) || gone(e, age) ? false : !t || t.status === 'running' ? (age < 5 * MINUTE ? 2000 : 10_000) : t.status === 'waiting' ? 4000 : 15_000

export type TaskLine = { state: string; tone: 'plain' | 'wait' | 'stop'; text: string | null; over: boolean }
const STATE: Record<S['Task']['status'], [string, TaskLine['tone']]> = {
  running: ['Working on it', 'plain'], waiting: ['Waiting for your yes', 'wait'], paused: ['Paused', 'plain'], done: ['Done', 'plain'],
  blocked: ['Stopped by a rule', 'stop'], declined: ['You said no', 'plain'], expired: ['Nobody answered', 'plain'], failed: ["Didn't work", 'stop'],
}
export function taskLine(t: S['Task'] | undefined, e: unknown, age: number): TaskLine {
  if (gone(e, age)) return { state: 'Not found', tone: 'stop', text: "Lumenar can't find this any more, so this page can't say how it went.", over: true }
  if (!t) return { state: 'Started', tone: 'plain', text: e instanceof ApiError && e.status !== 404 ? `We can't see how it is going. ${e.message}` : 'Not done yet.', over: false }
  // Answered, or out of time, and the server is still busy with that.
  const [state, tone] = t.status === 'waiting' && !t.approval_id ? (['Not done yet', 'plain'] as const) : STATE[t.status] ?? ['Not done yet', 'plain']
  return { state, tone, text: [t.message, t.practice ? 'This is practice. Nothing real is sent or changed.' : ''].filter(Boolean).join(' ') || null, over: isFinal(t) }
}

/* ---------- the brief ---------- */
export type Building = { /** When the brief on screen was made. A newer one is the one we wait for. */ was: string | null; at: number }
const LONG = 5 * MINUTE
/** `heard` is when the server last answered. Without an answer after the 5 minutes, nobody knows yet that it failed. */
export function buildState(b: Building | null, brief: S['Brief'] | null | undefined, heard: number): 'no' | 'building' | 'ready' | 'late' {
  if (!b) return 'no'
  if (brief && (b.was === null || Date.parse(brief.generated_at) > Date.parse(b.was))) return 'ready'
  return heard - b.at > LONG ? 'late' : 'building'
}
/** A day without a time, such as 2026-12-28. It is the same day everywhere. */
export const dayWords = (day: string) => new Date(day + 'T00:00:00Z').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
export const zoneWords = (z: string) => z.replaceAll('_', ' ')

/* ---------- meetings and follow-ups ---------- */
/** "Today 09:00 to 09:30". In the reader's own time. */
export function span(start: string, end: string, now = new Date()) {
  const a = new Date(start), b = new Date(end)
  return `${moment(start, now)} to ${a.toDateString() === b.toDateString() ? clock(b) : moment(end, now)}`
}
export const nameOf = (p: { email: string; name: string | null }) => p.name || p.email
export const RESPONSE: Record<S['Meeting']['my_response'], string> = { waiting: "You haven't answered", accepted: 'You accepted', declined: 'You declined', maybe: 'You said maybe', organizer: 'You organise this' }
export const ASKS: Record<NonNullable<S['Meeting']['question']>['asks'], string> = { accept: 'Accept this meeting?', decline: 'Decline this meeting?', new_times: 'Suggest new times?' }
/** A moment in the middle of a sentence. */
export const inside = (iso: string, now = new Date()) => moment(iso, now).replace(/^(Today|Yesterday|Tomorrow)/, (x) => x.toLowerCase())
export const dueWords = (due: string | null, now = new Date()) => (!due ? 'No date' : `${Date.parse(due) < now.getTime() ? 'Was due' : 'Due'} ${inside(due, now)}`)

/* ---------- documents ---------- */
export const KINDS: Record<S['DocumentKind'], string> = { one_pager: 'One-pager', brief: 'Brief', deck: 'Deck' }
export const many = (n: number, one: string, more = one + 's') => `${count(n)} ${n === 1 ? one : more}`
/** Addresses typed or pasted in one box, once each. */
export const readEmails = (text: string) => [...new Set(text.toLowerCase().split(/[\s,;]+/).filter(Boolean))]
export const isEmail = (x: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x)
/** The link comes from outside, so only a normal web address is ever opened. */
export const webLink = (url: string | null) => (url && /^https:\/\//i.test(url) ? url : null)

/* ---------- rules ---------- */
type Effect = S['PolicyChoice']
const ORDER: Effect[] = ['allow', 'ask', 'block']
/** Nothing looser than the lowest can be chosen. */
export const choicesFrom = (lowest: Effect) => ORDER.slice(ORDER.indexOf(lowest))
export const EFFECT: Record<Effect, string> = { allow: 'Allow', ask: 'Ask first', block: 'Never' }
export function limitWords(l: S['Limits']): string | null {
  const x = [l.max_meeting_minutes === null ? '' : `for meetings up to ${l.max_meeting_minutes} minutes`, l.working_hours_only ? 'in your working hours' : '', l.only_own_domains ? 'when everyone is from your company' : ''].filter(Boolean)
  return x.length ? `Only ${x.join(', ')}. Otherwise it asks.` : null
}
/** What goes to the server: only the limits that are set. */
export const limitsOf = (l: S['Limits']) => ({ ...(l.max_meeting_minutes === null ? {} : { max_meeting_minutes: l.max_meeting_minutes }), ...(l.working_hours_only ? { working_hours_only: true } : {}), ...(l.only_own_domains ? { only_own_domains: true } : {}) })
export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
/** A time box can't hold 24:00, so the end of the day is shown as midnight. */
export const toBox = (end: string) => (end === '24:00' ? '00:00' : end)
export const fromBox = (end: string) => (end === '00:00' ? '24:00' : end)
