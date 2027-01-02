/* Chats in the mock server. Every answer is a small script that runs along the clock, so it looks the same through live events, through asking again and in a test. */
import type { Schemas } from '../api/client'
import type { Db, StoredApproval } from './seed'
import type { Handlers } from './server'

type S = Schemas
type ScriptStep = { label: string; ms: number; fails?: boolean }
type After = { do: 'ask'; to: string; name: string; subject: string; body: string } | { do: 'draft'; request: string } | null
type Script = { steps: ScriptStep[]; text: string; after: After }
export type StoredMessage = S['Message'] & { client_id?: string; /** Still being made. */ plays?: Script & { from: number } }
export type StoredChat = S['Chat'] & { messages: StoredMessage[] }

const THINK = 500, LETTERS = 0.32, MIN = 6e4, DAY = 864e5
const step = (label: string, ms = 1100, fails = false): ScriptStep => ({ label, ms, fails })
const say = (text: string, steps: ScriptStep[] = [], after: After = null): Script => ({ steps, text, after })

const ANSWERS = `Three emails need an answer from you today.

1. **Noor Aziz, Bright Paper** asks whether the order for 40 boxes can wait until Friday.
2. **Priya Nair** needs your numbers for the budget review before 15:00.
3. **Sam Patel** wants to know if he can move Tuesday's call to 11:00.

Two more can wait: a newsletter, and a receipt from your travel booking. Shall I write the answer to Noor first?`
const FREE = `You have the most room on **Wednesday**.

| Day | Free |
| --- | --- |
| Tuesday | 14:00 to 16:00 |
| Wednesday | 09:00 to 12:30 |
| Friday | After 15:00 |

Monday and Thursday are full. The budget review on Thursday overlaps with the vendor demo, so you may want to move one of them.`
const FOUND = `I couldn't open your files, so I looked in your email instead. Noor Aziz sent the new price list on Monday.

- **A4 paper, 80 g**: £3.90 a pack, was £3.70
- **Black toner**: £52.00, no change
- **Shipping boxes, medium**: £0.84 each, was £0.91

The list is valid until the end of March.`
const LONG = `Here is what stood out this month, week by week.

**Week 1.** Most of the email was about the office move. The new address is confirmed, and the landlord still owes you the signed copy of the lease. Ravi Menon is waiting for your choice of desks.

**Week 2.** Three customers asked about delivery times. Bright Paper explained that one warehouse was closed for two days. Nobody has complained since.

**Week 3.** The budget review was moved twice. Priya Nair has all numbers except yours, and she asked for them again yesterday.

**Week 4.** Quiet. Two invoices came in, both already paid, and Ana Costa shared the first version of the team plan for next quarter.

What is still open: the lease, the desks and your numbers for the budget review.`
const HELLO = "Hello. Ask me about your email or calendar, or hand me a job, such as writing to someone or doing something every week."
const ELSE = `This is a sample, so I know only a few things here. You can try one of these:

- What needs my answer today?
- When am I free this week?
- Find the new price list
- Email Noor that Friday works for us
- Every Monday at 8, email me my meetings of the week`

const sentence = (t: string) => { const x = t.trim().replace(/[.!\s]+$/, ''); return x && x[0].toUpperCase() + x.slice(1) + '.' }
/** What this sample understands. Anything else gets an honest answer. */
function scriptFor(text: string, known: { name: string; email: string }[], mine: string, ready: string | null): Script {
  const t = text.toLowerCase(), regular = /\b(every|each) (day|weekday|week|morning|month|mon|tue|wed|thu|fri|sat|sun)|\b(daily|weekly)\b/.test(t)
  if (regular) return say("I made an agent for that. Look at what it will do, try it once, and turn it on when it's right.", [step('Worked out the steps', 1400)], { do: 'draft', request: text })
  if (/^\W*(hi|hello|hey|good (morning|afternoon|evening)|thanks|thank you)\b/.test(t)) return say(HELLO)
  if (ready) return say(ready)
  const writes = /\b(email|write|reply|answer|tell|send)\b.*?\b(to )?([a-z][\w.+-]*@[\w-]+(?:\.[\w-]+)+|[a-z]+)\b/.exec(t), to = writes && known.find((p) => new RegExp(`\\b${p.name.split(' ')[0]}\\b`, 'i').test(text) || t.includes(p.email))
  if (to) {
    const first = to.name.split(' ')[0], what = /\b(?:that|about|saying|to say|and say|to ask)\b:?\s+(.+)$/is.exec(text)?.[1] ?? 'thank you for your message. I will come back to you today'
    const about = /\babout\b/i.test(text) ? `I am writing about ${what.trim().replace(/[.!\s]+$/, '')}. Do you have a moment for it this week?` : sentence(what)
    return say(`Here is the email to ${first}. It goes only if you say yes.`, [step(`Looked up ${to.name}`, 900), step('Wrote the email', 1500)], { do: 'ask', to: to.email, name: first, subject: /friday/i.test(text) ? 'Friday' : 'A quick note', body: `Hello ${first},\n\n${about}\n\nBest regards,\n${mine}` })
  }
  if (/price list|contract|\bfiles?\b|document/.test(t)) return say(FOUND, [step('Searched your files', 1500, true), step('Searched your email', 1200), step('Read 2 emails', 900)])
  if (/\b(free|calendar|meetings?|busy|week look)\b/.test(t)) return say(FREE, [step('Looked at your calendar', 1200)])
  if (/\b(month|everything|all my emails?|long)\b/.test(t)) return say(LONG, [step('Searched your email', 2200), step('Read 64 emails', 3200), step('Looked at your calendar', 1400)])
  if (/\b(emails?|inbox|answer|reply|need|today|urgent)\b/.test(t)) return say(ANSWERS, [step('Searched your email', 1300), step('Read 5 emails', 1200)])
  return say(ELSE)
}

export function seedChats(now: number): StoredChat[] {
  const at = (ms: number) => new Date(now - ms).toISOString(), msg = (id: string, role: S['Message']['role'], ms: number, text: string, steps: string[] = []): StoredMessage => ({ id, role, text, status: 'done', steps: steps.map((label, i) => ({ id: `${id}-${i}`, label, status: 'done' })), approval_ids: [], draft_id: null, error: null, created_at: at(ms) })
  return [
    { id: 'ch-budget', title: 'Budget review notes', updated_at: at(3 * 60 * MIN), messages: [msg('cm-1', 'person', 3 * 60 * MIN + MIN, 'What did Priya say about the budget review?'), msg('cm-2', 'lumenar', 3 * 60 * MIN, 'Priya Nair moved the review to **Thursday at 15:00**. She still needs your travel numbers, and asked for them before the meeting.', ['Searched your email', 'Read 3 emails'])] },
    { id: 'ch-week', title: 'Free time this week', updated_at: at(DAY), messages: [msg('cm-3', 'person', DAY + MIN, 'When am I free this week?'), msg('cm-4', 'lumenar', DAY, FREE, ['Looked at your calendar'])] },
  ]
}

type Env = {
  db: () => Db; clock: () => number; iso: (t?: number) => string; uid: (p: string) => string; save: () => void; wake: () => void
  refuse: (status: number, code: string, message: string) => never; found: <T>(x: T | undefined | null) => T; needConsent: () => void; draft: (request: string) => string
}
type Ops = 'listChats' | 'createChat' | 'getChat' | 'renameChat' | 'deleteChat' | 'sendMessage' | 'stopReply' | 'followChat'
export function chats({ db, clock, iso, uid, save, wake, refuse, found, needConsent, draft }: Env) {
  const byId = (id: string) => found(db().chats.find((c) => c.id === id)), info = ({ id, title, updated_at }: StoredChat): S['Chat'] => ({ id, title, updated_at })
  const view = ({ client_id: _, plays: __, ...m }: StoredMessage): S['Message'] => m
  const people = () => [...db().people.filter((p) => p.id !== db().me.id && p.status === 'active'), ...db().assistant.people].flatMap(({ name, email }) => (name ? [{ name, email }] : []))
  /** Why it can't look at email now. */
  const notReady = () => { const c = db().connections.find((x) => x.app_id === 'mail'); return !c ? "I can't see your email yet. Connect your account first: open Settings, then My connections." : c.status !== 'on' ? 'Your email account is signed out. Connect it again: open Settings, then My connections.' : null }

  /** Brings one answer to where it should be by now. */
  function play(c: StoredChat, m: StoredMessage) {
    const p = m.plays
    if (!p) return
    let t = clock() - p.from - THINK
    m.steps = []
    for (const [i, s] of p.steps.entries()) {
      if (t < 0) return
      m.steps.push({ id: `${m.id}-${i}`, label: s.label, status: t < s.ms ? 'running' : s.fails ? 'failed' : 'done' })
      t -= s.ms
    }
    if (t < 0) return
    m.text = p.text.slice(0, Math.floor(t * LETTERS))
    if (t * LETTERS < p.text.length) return
    if (p.after?.do === 'ask') {
      const { to, name, subject, body } = p.after, outside = !to.endsWith('@' + db().me.company.domain)
      const q: StoredApproval = { id: uid('a'), revision: 1, agent_id: null, run_id: null, question: `Send this email to ${name}?`, recipients: { team_id: null, extra: [to] }, people: 1, subject, body, facts: null, notices: outside ? [`${to} is outside your company.`] : [], status: 'waiting', asked_at: iso(), expires_at: iso(clock() + db().workspace.policies.cancel_after_hours * 36e5), send_at: null, decided_by: null, decided_at: null, edited: false, reason: null, items: null }
      db().approvals.unshift(q); m.approval_ids = [q.id]
    }
    if (p.after?.do === 'draft') m.draft_id = draft(p.after.request)
    m.text = p.text; m.status = 'done'; c.updated_at = iso()
    delete m.plays
  }
  function halt(m: StoredMessage) { if (!m.plays) return; m.steps = m.steps.filter((s) => s.status !== 'running'); m.status = 'stopped'; delete m.plays }
  function advance() { for (const c of db().chats) for (const m of c.messages) { if (m.plays && db().workspace.paused) { halt(m); m.error = 'Stopped, because all agents were paused.' } else play(c, m) } }

  const on: Pick<Handlers, Ops> = {
    listChats: () => ({ data: [...db().chats].sort((a, b) => b.updated_at.localeCompare(a.updated_at)).map(info) }),
    createChat() { const c: StoredChat = { id: uid('ch'), title: '', updated_at: iso(), messages: [] }; db().chats.unshift(c); return info(c) },
    getChat: ({ p }) => { const c = byId(p.id); return { ...info(c), messages: c.messages.map(view) } },
    renameChat({ p, body }) { const c = byId(p.id), title = body.title.trim(); if (!title || title.length > 120) refuse(422, 'invalid', 'Give the chat a name of at most 120 letters.'); c.title = title; return info(c) },
    deleteChat({ p }) { const c = byId(p.id); db().chats = db().chats.filter((x) => x !== c); return null },
    sendMessage({ p, body }) {
      const c = byId(p.id), i = c.messages.findIndex((m) => m.client_id === body.client_id)
      if (i >= 0) return { message: view(c.messages[i]), reply: view(c.messages[i + 1]) }
      needConsent()
      if (db().workspace.paused) refuse(409, 'paused', 'Everything is paused, so Lumenar can\'t answer now.')
      if (!body.text.trim() || body.text.length > 20_000) refuse(422, 'invalid', 'Write something first, at most 20,000 letters.')
      if (c.messages.some((m) => m.plays)) refuse(409, 'busy', 'Lumenar is still answering. Wait, or stop it first.')
      const base = { steps: [], approval_ids: [], draft_id: null, error: null, created_at: iso() }
      const message: StoredMessage = { ...base, id: uid('cm'), role: 'person', text: body.text, status: 'done', client_id: body.client_id }
      const reply: StoredMessage = { ...base, id: uid('cm'), role: 'lumenar', text: '', status: 'working', plays: { ...scriptFor(body.text, people(), db().me.name.split(' ')[0], notReady()), from: clock() } }
      c.messages.push(message, reply); c.updated_at = iso()
      c.title ||= body.text.trim().replace(/\s+/g, ' ').slice(0, 60)
      return { message: view(message), reply: view(reply) }
    },
    stopReply({ p }) { byId(p.id).messages.forEach(halt); return null },
    followChat({ p, signal }) {
      byId(p.id)
      const enc = new TextEncoder(), wait = (ms: number) => new Promise((f) => setTimeout(f, ms))
      return new Response(new ReadableStream<Uint8Array>({
        async start(out) {
          const say = (m: StoredMessage) => out.enqueue(enc.encode(`event: message\ndata: ${JSON.stringify(view(m))}\n\n`))
          wake(); byId(p.id).messages.slice(-20, -1).forEach(say)
          // Then the newest message whenever it changed, and closes some time after nothing is being made any more.
          for (let was = '', quiet = 0; !signal.aborted && quiet < 20; quiet++) {
            wake(); save()
            const m = db().chats.find((c) => c.id === p.id)?.messages.at(-1)
            if (!m) break
            const now = JSON.stringify(view(m))
            if (now !== was) { say(m); was = now }
            if (m.plays) quiet = 0
            await wait(120)
          }
          out.close()
        },
      }), { headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' } })
    },
  }
  return { on, advance }
}
