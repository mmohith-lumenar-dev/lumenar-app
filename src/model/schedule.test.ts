import { expect, test } from 'vitest'
import { readHints } from './hints'
import { SOURCES, TEAMS } from './samples'
import { WEEKDAYS, nextRunAt, readDays, readTime, runDates, when, zoneName } from './schedule'

const at = (days: typeof WEEKDAYS, time: string, timezone = 'Europe/London') => ({ days, time, timezone })
const read = (t: string) => readHints(t, { sources: SOURCES, teams: TEAMS })

test('a schedule reads as a sentence', () => {
  expect(when(at(['mon'], '09:00'))).toBe('Every Monday at 09:00')
  expect(when(at(WEEKDAYS, '08:00'))).toBe('Every weekday at 08:00')
  expect(when(at(['thu', 'mon'], '10:30'))).toBe('Every Monday and Thursday at 10:30')
  expect(when(at([], '09:00'))).toBe('No day chosen yet')
})

test('days are counted in the zone of the schedule, not of the browser', () => {
  // 23:30 on Sunday in London is already Monday morning in Kolkata.
  const now = new Date('2026-12-20T23:30:00Z')
  expect(runDates(at(['mon'], '09:00'), 2, 1, now)).toEqual(['Mon 21 Dec', 'Mon 28 Dec'].map((x) => expect.stringContaining(x.slice(4))))
  expect(nextRunAt(at(['mon'], '09:00'), now)).toBe('2026-12-21T09:00:00.000Z')
  expect(nextRunAt(at(['mon'], '09:00', 'Asia/Kolkata'), now)).toBe('2026-12-21T03:30:00.000Z')
  expect(nextRunAt(at(['mon'], '05:00', 'Asia/Kolkata'), now)).toBe('2026-12-27T23:30:00.000Z')
  // The clocks change on 28 March 2027. Nine o'clock stays nine o'clock.
  expect(nextRunAt(at(['mon'], '09:00'), new Date('2027-03-27T12:00:00Z'))).toBe('2027-03-29T08:00:00.000Z')
  expect(runDates(at(['mon'], '09:00'), 1, -1, new Date('2026-12-21T08:00:00Z'))[0]).toContain('14 Dec')
})

test('days and times are read from words', () => {
  expect(readDays('Mondays and Thursdays')).toEqual(['mon', 'thu'])
  expect(readDays('every morning')).toEqual(WEEKDAYS)
  expect(readDays('sometimes')).toBeNull()
  expect(['at 9', 'at 3', 'at 9:30 pm', 'at 12 am', 'at 27', 'later'].map(readTime)).toEqual(['09:00', '15:00', '21:30', '00:00', null, null])
})

test('a request is matched to the company\'s own data and teams, and gaps stay gaps', () => {
  const a = read('Every Monday at 9, pull sales from the Sales 2026 sheet, write a short summary and email it to my team.')
  expect([a.schedule.days, a.schedule.time, a.source_id, a.recipients.team_id, a.guessed]).toEqual([['mon'], '09:00', 's-sales', null, ['write']])
  const b = read('Every weekday at 10, find invoices over 30 days overdue and email each customer a polite reminder.')
  // One message to each customer comes later, so for now the app asks who gets it.
  expect([b.source_id, b.recipients.team_id, b.guessed]).toEqual(['s-invoices', null, ['source_id', 'write']])
  const c = read('Every Friday at 3, list deals that moved stage this week from HubSpot and email it to the sales team.')
  expect([c.source_id, c.recipients.team_id]).toEqual(['s-hubspot', 't-sales'])
  const d = read('email me something')
  expect([d.schedule.days, d.source_id, d.recipients.team_id]).toEqual([[], null, 't-me'])
  expect(read('Every Monday, email the sales team').source_id).toBeNull()
  // The three things a first agent can read. How a text is sent is not one of them.
  expect(['list the emails that need me and email it to me', 'list my new emails that need me and email it to me', 'list my meetings for the week and email it to me', "email me a summary of last week's follow-ups", 'sum up my unread emails', 'write a poem and send it to my inbox', 'email me something new'].map((x) => read('Every Monday at 8, ' + x).source_id)).toEqual(['inbox', 'inbox', 'calendar', 'follow-ups', 'inbox', 'inbox', null])
})
test('zones go to the server by the name they have today', () => {
  expect(['Asia/Calcutta', 'Europe/Kiev', 'Europe/London', 'UTC'].map(zoneName)).toEqual(['Asia/Kolkata', 'Europe/Kyiv', 'Europe/London', 'UTC'])
})
