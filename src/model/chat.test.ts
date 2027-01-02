import { expect, test } from 'vitest'
import { type Chat, type Message, askedBefore, flow, mayAgain, mergeChat, newer, putMessages, stepWords } from './chat'

const msg = (x: Partial<Message> = {}): Message => ({ id: 'm2', role: 'lumenar', text: '', status: 'working', steps: [], approval_ids: [], draft_id: null, error: null, created_at: '2027-01-02T09:00:00Z', ...x })
const chat = (...messages: Message[]): Chat => ({ id: 'c', title: 'T', updated_at: '2027-01-02T09:00:00Z', messages })
const step = (status: 'running' | 'done' | 'failed') => ({ id: status, label: 'Searched your email', status })

test('an answer never goes backwards, whatever arrives late', () => {
  const half = msg({ text: 'Hello' }), more = msg({ text: 'Hello there' }), done = msg({ text: 'Hello there.', status: 'done' })
  expect(newer(half, more)).toBe(more)
  expect(newer(more, half)).toBe(more)
  expect(newer(done, more)).toBe(done)
  expect(newer(more, done)).toBe(done)
  expect(newer(msg({ steps: [step('running')] }), msg({ steps: [step('done')] })).steps[0].status).toBe('done')
  // The server may cut text that was already shown when it stops an answer. Its last word counts.
  expect(newer(more, msg({ text: 'Hello', status: 'stopped' })).text).toBe('Hello')
})
test('a list asked for too early loses nothing', () => {
  const said = msg({ id: 'm1', role: 'person', text: 'Hi', status: 'done' }), got = mergeChat(chat(said, msg({ text: 'Hel' })), chat(said))
  expect(got.messages.map((m) => m.id)).toEqual(['m1', 'm2'])
  expect(putMessages(got, msg({ text: 'Hello', status: 'done' })).messages[1].text).toBe('Hello')
  expect(putMessages(got, msg({ id: 'm3' })).messages).toHaveLength(3)
  // A long chat comes with its newest messages only. What is already on the page stays above them.
  const old = msg({ id: 'm0', role: 'person', status: 'done', created_at: '2027-01-02T08:00:00Z' }), late = msg({ id: 'm4', created_at: '2027-01-02T10:00:00Z' })
  expect(mergeChat(chat(old, said), chat(said, late)).messages.map((m) => m.id)).toEqual(['m0', 'm1', 'm4'])
})
test('steps in a few words', () => {
  expect(stepWords([step('done')])).toBe('1 step')
  expect(stepWords([step('done'), step('failed'), step('done')])).toBe("3 steps, 1 didn't work")
})
test('saying it again is only offered where it does nothing twice', () => {
  expect(mayAgain(msg({ status: 'stopped' }))).toBe(true)
  expect(mayAgain(msg())).toBe(false)
  expect(mayAgain(msg({ status: 'done', approval_ids: ['a'] }))).toBe(false)
  expect(mayAgain(msg({ status: 'done', draft_id: 'd' }))).toBe(false)
  expect(askedBefore(chat(msg({ id: 'm1', role: 'person', text: 'Hi' }), msg()), 'm2')).toBe('Hi')
})
test('text flows in whole words and always arrives', () => {
  const text = 'One two three four five six seven eight nine ten. '.repeat(20).trim()
  let at = 0, frames = 0
  while (at < text.length) { const n = flow(at, text, 16); expect(n).toBeGreaterThan(at); expect(n === text.length || /\s/.test(text[n])).toBe(true); at = n; expect(++frames).toBeLessThan(400) }
  expect(flow(5, 'Hi', 16)).toBe(2)
})
