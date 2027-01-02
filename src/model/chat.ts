/* What is known about a chat, put together from three places that can be out of step: the answer to a send, the live events and the list asked for again. */
import type { Schemas } from '../api/client'

export type Chat = Schemas['ChatWithMessages']
export type Message = Schemas['Message']
export type Step = Schemas['Step']

export const isWorking = (m: Pick<Message, 'status'>) => m.status === 'working'
export const titleOf = (c: Pick<Chat, 'title'> | undefined) => c?.title.trim() || 'New chat'
const far = (m: Message) => [m.status === 'working' ? 0 : 1, m.steps.length, m.steps.filter((s) => s.status !== 'running').length, m.approval_ids.length, m.draft_id ? 1 : 0, m.text.length]
/** The one that is further along. An answer never goes back to an earlier state, whatever arrives late. */
export function newer(was: Message, got: Message): Message {
  if (!isWorking(got)) return got
  const a = far(was), b = far(got), i = a.findIndex((x, n) => x !== b[n])
  return i < 0 || b[i] > a[i] ? got : was
}
/** Where a message goes by its time. Two of the same moment keep the order they came in. */
const place = (to: Message[], m: Message) => { const t = Date.parse(m.created_at); let i = to.length; while (i && Date.parse(to[i - 1].created_at) > t) i--; to.splice(i, 0, m) }
/** Messages are never taken out of a chat, so one the server's list doesn't have is newer than that list, or older than the part it sends. */
export const mergeChat = (was: Chat | undefined, got: Chat): Chat => (was ? { ...got, messages: putMessages(was, ...got.messages).messages } : got)
export const putMessages = (chat: Chat, ...got: Message[]): Chat => {
  const messages = [...chat.messages]
  for (const m of got) { const i = messages.findIndex((x) => x.id === m.id); if (i < 0) place(messages, m); else messages[i] = newer(messages[i], m) }
  return { ...chat, messages }
}

/** One line for everything that was done. */
export function stepWords(steps: Step[]): string {
  const no = steps.filter((s) => s.status === 'failed').length, n = steps.length
  return `${n} step${n === 1 ? '' : 's'}${no ? `, ${no} didn't work` : ''}`
}
/** What someone said before this answer, to say it again. */
export const askedBefore = (c: Pick<Chat, 'messages'>, id: string) => c.messages.slice(0, c.messages.findIndex((m) => m.id === id)).findLast((m) => m.role === 'person')?.text
/** Saying it again after something was asked or drafted would ask or draft it twice. */
export const mayAgain = (m: Message) => !isWorking(m) && !m.approval_ids.length && !m.draft_id

/** How much of the text to show after `ms` more. It comes in pieces, and this turns them into an even flow: never slower than reading, faster the more there is to catch up. Only whole words. */
export function flow(shown: number, text: string, ms: number): number {
  const left = text.length - shown
  if (left <= 0) return text.length
  const to = shown + Math.ceil(Math.max(0.12, left / 350) * ms)
  if (to >= text.length) return text.length
  const gap = text.slice(to).search(/\s/)
  return gap < 0 ? text.length : to + gap
}
