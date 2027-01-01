import { expect, test } from 'vitest'
import { ApiError, type Schemas } from '../api/client'
import { askAgain, buildState, choicesFrom, dayWords, dueWords, fromBox, limitWords, limitsOf, readEmails, span, taskLine, toBox, webLink } from './assistant'

const task = (x: Partial<Schemas['Task']>): Schemas['Task'] => ({ id: 't', title: 'x', status: 'running', message: 'Started.', approval_id: null, practice: false, created_at: '', finished_at: null, ...x })
const lost = new ApiError(404, "This isn't here any more.", 'not_found'), down = new ApiError(503, 'Try again in a minute.', 'unavailable')

test('a task is done only when the server says so', () => {
  expect(taskLine(undefined, null, 0)).toMatchObject({ state: 'Started', text: 'Not done yet.', over: false })
  expect(taskLine(task({ status: 'done', message: 'Sent.' }), null, 0)).toMatchObject({ state: 'Done', over: true })
  expect(taskLine(task({ status: 'waiting', approval_id: 'a' }), null, 0)).toMatchObject({ state: 'Waiting for your yes', tone: 'wait', over: false })
  expect(taskLine(task({ status: 'waiting' }), null, 0)).toMatchObject({ state: 'Not done yet', tone: 'plain' })
  expect(taskLine(task({ status: 'failed' }), null, 0)).toMatchObject({ state: "Didn't work", tone: 'stop', over: true })
  expect(taskLine(task({ status: 'done', practice: true }), null, 0).text).toMatch(/Nothing real/)
  expect(taskLine(undefined, down, 0)).toMatchObject({ over: false, text: expect.stringContaining('Try again in a minute.') })
})
test('a task may be missing at first, but not for ever', () => {
  expect(taskLine(undefined, lost, 5000).over).toBe(false)
  expect(askAgain(undefined, lost, 5000)).toBe(2000)
  expect(taskLine(undefined, lost, 61_000)).toMatchObject({ state: 'Not found', over: true })
  expect(askAgain(undefined, lost, 61_000)).toBe(false)
  expect(askAgain(task({ status: 'declined' }), null, 0)).toBe(false)
  expect(askAgain(task({ status: 'paused' }), null, 0)).toBe(15_000)
})
test('a brief is new only when it is newer', () => {
  const b = (generated_at: string) => ({ generated_at }) as Schemas['Brief'], was = '2026-12-28T07:00:00Z', at = Date.parse('2026-12-28T09:00:00Z')
  expect(buildState(null, b(was), at)).toBe('no')
  expect(buildState({ was, at }, b(was), at + 1000)).toBe('building')
  expect(buildState({ was, at }, b('2026-12-28T09:01:00Z'), at + 1000)).toBe('ready')
  expect(buildState({ was: null, at }, null, at + 6 * 60_000)).toBe('late')
  expect(dayWords('2026-12-28')).toBe('Monday 28 December')
})
test('times, limits and links in words', () => {
  const now = new Date(2026, 11, 28, 9), iso = (h: number, d = 28) => new Date(2026, 11, d, h).toISOString()
  expect(span(iso(10), iso(11), now)).toBe('Today 10:00 to 11:00')
  expect([dueWords(null), dueWords(iso(17), now), dueWords(iso(8), now)]).toEqual(['No date', 'Due today 17:00', 'Was due today 08:00'])
  expect(limitWords({ max_meeting_minutes: null, working_hours_only: false, only_own_domains: false })).toBeNull()
  expect(limitWords({ max_meeting_minutes: 30, working_hours_only: true, only_own_domains: false })).toBe('Only for meetings up to 30 minutes, in your working hours. Otherwise it asks.')
  expect(limitsOf({ max_meeting_minutes: null, working_hours_only: true, only_own_domains: false })).toEqual({ working_hours_only: true })
  expect([toBox('24:00'), fromBox('00:00'), fromBox('18:00')]).toEqual(['00:00', '24:00', '18:00'])
  expect(choicesFrom('ask')).toEqual(['ask', 'block'])
  expect(readEmails('A@x.com, b@x.com;\n a@x.com')).toEqual(['a@x.com', 'b@x.com'])
  expect([webLink('https://files.example/1'), webLink('javascript:alert(1)'), webLink(null)]).toEqual(['https://files.example/1', null, null])
})
