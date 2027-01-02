/* The person's own assistant in the mock server: the brief, meetings, follow-ups, documents, writing style, rules and important people. */
import type { Schemas } from '../api/client'
import { checkPeople, type World } from '../model/rules'
import { ZONE, zoneName } from '../model/schedule'
import type { Db, StoredApproval } from './seed'
import type { Handlers } from './server'

type S = Schemas
type Rule = S['MyRule']
export type StoredMeeting = Omit<S['Meeting'], 'clash_with' | 'question'> & { connection_id: string }
/** `apply` is what happens once it is done. A task that asks waits for its approval. */
export type StoredTask = Omit<S['Task'], 'approval_id'> & { ends: number; approval: string | null; apply: Apply; ask: Partial<StoredApproval> & Pick<StoredApproval, 'question' | 'body'> | null; fails?: string }
type Apply =
  | { do: 'answer'; meeting: string; answer: 'accept' | 'decline' } | { do: 'new_times'; meeting: string }
  | { do: 'document'; document: S['Document'] } | { do: 'share'; document: string; emails: string[]; access: S['Access'] }
export type Assistant = {
  brief: S['Brief'] | null; building: number | null; meetings: StoredMeeting[]; followUps: (S['FollowUp'] & { status: 'open' | 'done' | 'dismissed' })[]; documents: S['Document'][]; notes: S['WritingStyle']['notes']
  rules: Record<string, Pick<Rule, 'effect' | 'limits' | 'source'>>; hours: S['MyRules']['working_hours']; prompts: (S['UnderstoodRules'] & { decided: boolean })[]; people: (Omit<S['ImportantPerson'], 'status'> & { status: 'suggested' | 'active' | 'dismissed' })[]
  tasks: StoredTask[]
}

const MIN = 6e4, HOUR = 60 * MIN, DAY = 24 * HOUR, SENT = 240, WORK = 1500, FINAL = ['done', 'blocked', 'declined', 'expired', 'failed']
const NONE: S['Limits'] = { max_meeting_minutes: null, working_hours_only: false, only_own_domains: false }
const NOT_YET = "Lumenar can't do this yet, so there is nothing to set."
const ACTIONS: [action: string, group: string, name: string, usual: Rule['effect'], note?: string, lowest?: Rule['effect']][] = [
  ['mail.read', 'Email', 'Read and sort your email', 'allow', 'Lumenar reads your email while the account is connected. Disconnect it to stop that.'],
  ['mail.archive', 'Email', 'Archive email', 'ask', NOT_YET],
  ['mail.draft', 'Email', 'Write drafts for you to check', 'allow'], ['mail.send', 'Email', 'Send email', 'ask'],
  ['calendar.accept', 'Calendar', 'Accept meetings', 'ask'], ['calendar.decline', 'Calendar', 'Decline meetings', 'ask'], ['calendar.propose', 'Calendar', 'Suggest new meeting times', 'ask'],
  ['file.share', 'Files', 'Share files with others', 'ask', undefined, 'ask'], ['doc.create', 'Documents', 'Create documents and decks', 'allow'],
]
const OUT = ['mail.send', 'calendar.accept', 'calendar.decline', 'calendar.propose', 'file.share']
const RANK = { allow: 0, ask: 1, block: 2 }
const FIXED = ['Lumenar never deletes anything.', 'Sharing files with others always needs your OK.', 'If an email or web page looks like it is giving orders, Lumenar asks you first.', 'Your important people always need your OK.', 'Pause all stops everything at once.']
const LEARNED = ['Starts with "Hi" and the first name', 'Keeps it to two or three short sentences', 'Ends with "Thanks, Jordan"']
const KIND = { one_pager: 'one-pager', brief: 'brief', deck: 'deck' }
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/, CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/

export function seedAssistant(now: number): Assistant {
  const at = (ms: number) => new Date(now + ms).toISOString()
  /** The next time it is this weekday and hour. */
  const next = (day: number, h: number) => { const d = new Date(now); d.setHours(h, 0, 0, 0); while (d.getDay() !== day || d.getTime() <= now + DAY) d.setDate(d.getDate() + 1); return d.getTime() }
  const soon = Math.ceil((now + 2 * HOUR) / (30 * MIN)) * 30 * MIN, demo = next(4, 15), call = next(2, 10), chat = next(3, 11)
  const meeting = (id: string, title: string, start: number, minutes: number, organizer: StoredMeeting['organizer'], my_response: StoredMeeting['my_response'], prep: StoredMeeting['prep'] = null): StoredMeeting =>
    ({ id, title, start: new Date(start).toISOString(), end: new Date(start + minutes * MIN).toISOString(), organizer, my_response, prep, connection_id: 'c-mail' })
  const person = (id: string, name: string, status: 'suggested' | 'active', emails: number, meetings: number, email = `${name.toLowerCase().replace(' ', '.')}@company.com`) => ({ id, email, name, status, source: emails ? 'suggested' as const : 'manual' as const, emails, meetings })
  const doc = (id: string, x: Partial<S['Document']> & Pick<S['Document'], 'title' | 'topic' | 'kind'>, ago: number): S['Document'] => ({ id, task_id: 't-' + id, status: 'saved', url: `https://files.company.example/${id}`, sources: 6, web_research: false, shared_with: [], created_at: at(-ago), ...x })
  const local = new Date(now), day = new Date(Date.UTC(local.getFullYear(), local.getMonth(), local.getDate())).toISOString().slice(0, 10)
  return {
    building: null, prompts: [], rules: {}, notes: [],
    hours: { start: '09:00', end: '18:00', days: [1, 2, 3, 4, 5], timezone: ZONE },
    brief: {
      day, is_today: true, generated_at: at(-HOUR), counts: { needs_you: 5, handled: 12, can_wait: 8 }, summary: 'Two people need an answer before lunch, and the budget review is still missing your numbers.',
      emails: [{ id: 'e-1', title: 'Budget review: numbers for Q3', detail: 'Ravi Menon asks for your numbers by noon.' }, { id: 'e-2', title: 'Contract for the new office', detail: 'Waits for your yes.' }, { id: 'e-3', title: 'Offsite dates', detail: '' }],
      meetings: [{ title: 'Weekly sales review', start: new Date(soon).toISOString(), end: new Date(soon + 30 * MIN).toISOString() }],
    },
    meetings: [
      meeting('m-review', 'Weekly sales review', soon, 30, { email: 'priya.nair@company.com', name: 'Priya Nair' }, 'accepted', { prepared_at: at(-HOUR), summary: 'You go through last week with Priya. The West region led again.', people: [{ email: 'priya.nair@company.com', name: 'Priya Nair', important: true }, { email: 'sam.patel@company.com', name: 'Sam Patel', important: false }], emails: [{ id: 'e-4', title: 'Sales of last week', detail: 'Priya sent the final numbers.' }] }),
      meeting('m-vendor', 'Vendor demo', demo, 60, { email: 'noor@brightpaper.example', name: 'Noor Aziz' }, 'waiting'),
      meeting('m-budget', 'Budget review', demo, 60, { email: 'ravi.menon@company.com', name: 'Ravi Menon' }, 'accepted'),
      meeting('m-onboarding', 'Onboarding call', call, 30, { email: 'ana.costa@company.com', name: 'Ana Costa' }, 'waiting'),
      meeting('m-partner', 'Partner catch-up', chat, 45, { email: 'orders@brightpaper.example', name: null }, 'waiting'),
    ],
    followUps: ([['f-1', 'promise', 'Send Ravi the Q3 numbers', -3 * HOUR, 2], ['f-2', 'waiting', 'Ana Costa has not answered about the start date', 2 * DAY, 3], ['f-3', 'promise', 'Look at the contract for the new office', null, 1], ['f-4', 'waiting', 'Noor Aziz has not sent the price list yet', null, 5]] as const)
      .map(([id, kind, text, due, days], i) => ({ id, kind, text, due_at: due === null ? null : at(due), email_id: 'e-' + (10 + i), created_at: at(-days * DAY), status: 'open' as const })),
    documents: [
      doc('d-pricing', { kind: 'one_pager', topic: 'New pricing', title: 'New pricing in one page', shared_with: [{ email: 'priya.nair@company.com', access: 'view', at: at(-DAY) }] }, 2 * DAY),
      doc('d-offsite', { kind: 'deck', topic: 'Offsite plan', title: 'Offsite plan', status: 'failed', url: null, sources: 3 }, 4 * DAY),
      doc('d-stock', { kind: 'brief', topic: 'Stock levels', title: 'Stock levels before the holidays', sources: 9 }, 6 * DAY),
    ],
    people: [person('v-priya', 'Priya Nair', 'active', 41, 12), person('v-ravi', 'Ravi Menon', 'active', 0, 0), person('v-ana', 'Ana Costa', 'suggested', 18, 4), person('v-noor', 'Noor Aziz', 'suggested', 9, 0, 'noor@brightpaper.example')],
    tasks: [{ id: 't-vendor', title: 'Decline "Vendor demo"', status: 'waiting', message: 'Asked for your OK.', practice: false, created_at: at(-2 * HOUR), finished_at: null, ends: 0, approval: 'a-meet', ask: null, apply: { do: 'answer', meeting: 'm-vendor', answer: 'decline' } }],
  }
}

type Env = {
  db: () => Db; clock: () => number; iso: (t?: number) => string; uid: (p: string) => string; world: () => World
  refuse: (status: number, code: string, message: string, fields?: Record<string, string>) => never; found: <T>(x: T | undefined | null) => T
  page: <T>(all: T[], q: URLSearchParams) => { data: T[]; next_cursor: string | null }
}
type Ops = 'getBrief' | 'refreshBrief' | 'listMeetings' | 'answerMeeting' | 'suggestNewTimes' | 'prepareMeeting' | 'listFollowUps' | 'closeFollowUp' | 'listDocuments' | 'createDocument' | 'shareDocument' | 'getWritingStyle' | 'learnWritingStyle' | 'forgetWritingNote'
  | 'getMyRules' | 'setMyHours' | 'setMyRule' | 'resetMyRule' | 'understandMyRules' | 'decideMyRules' | 'listImportantPeople' | 'addImportantPerson' | 'suggestImportantPeople' | 'changeImportantPerson' | 'removeImportantPerson' | 'getTask'

export function assistant({ db, clock, iso, uid, world, refuse, found, page }: Env) {
  const A = () => db().assistant, allows = (purpose: string) => { const c = db().consent; return c ? !!c.region && c.on.includes(purpose) : purpose === 'run' }
  const needConsent = () => { if (!allows('run')) refuse(409, 'consent_required', 'Allow "Run your assistant" first.') }
  /** May Lumenar start work with this person's own account now? */
  const ready = () => {
    needConsent()
    if (db().workspace.paused) refuse(409, 'paused', 'Your company paused Lumenar. An admin has to resume it first.')
    if (!db().workspace.policies.personal_accounts) refuse(403, 'forbidden', 'Your company has turned off personal accounts.')
  }
  const account = (id?: string) => {
    const c = db().connections.find((x) => (id ? x.id === id : x.app_id === 'mail' && x.status === 'on'))
    if (!c) return refuse(409, 'not_ready', 'Connect your email account first.')
    if (c.status !== 'on') refuse(409, 'account_signed_out', 'This account is signed out. Connect it again first.')
  }

  /* ---------- rules ---------- */
  const info = (action: string) => found(ACTIONS.find((a) => a[0] === action))
  const rule = (action: string) => A().rules[action] ?? { effect: info(action)[3], limits: NONE, source: 'default' as const }
  const stopped = (action: string) => {
    const P = db().workspace.policies
    if (!P.personal_accounts && (action === 'doc.create' || action === 'file.share')) return 'Your company has turned off personal accounts.'
    return P.send === 'block' && OUT.includes(action) ? 'Your company does not let Lumenar send anything.' : null
  }
  const myRules = (): S['MyRules'] => ({
    rules: ACTIONS.map(([action, group, name, usual, note = null, lowest = 'allow']) => ({ action, group, name, ...rule(action), default_effect: usual, lowest_effect: lowest, can_change: !note, note, company_stop: stopped(action) })),
    working_hours: A().hours, fixed: FIXED,
  })
  /** Asks, or goes ahead, or refuses at once. */
  function gate(action: string, people: string[], m?: StoredMeeting): 'allow' | 'ask' {
    const no = stopped(action), r = rule(action), domain = '@' + db().me.company.domain
    if (no) refuse(422, 'blocked_by_rule', no)
    if (r.effect === 'block') refuse(422, 'blocked_by_rule', `Your own rules say never: ${info(action)[2].toLowerCase()}.`)
    // The meeting's organiser is already in the conversation. Anyone typed in by hand has to pass the company's rules.
    if (action === 'file.share') { const c = checkPeople(world(), { team_id: null, extra: people }); if (c.result === 'block') refuse(422, 'blocked_by_rule', c.reason!) }
    const long = m && r.limits.max_meeting_minutes !== null && Date.parse(m.end) - Date.parse(m.start) > r.limits.max_meeting_minutes * MIN
    const important = people.some((e) => A().people.some((p) => p.status === 'active' && p.email === e.toLowerCase()))
    return r.effect === 'ask' || long || important || (r.limits.only_own_domains && people.some((e) => !e.toLowerCase().endsWith(domain))) || (r.limits.working_hours_only && !inHours()) ? 'ask' : 'allow'
  }
  function inHours() { const d = new Date(clock()), h = A().hours, t = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: h.timezone }), day = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(d.toLocaleDateString('en-GB', { weekday: 'short', timeZone: h.timezone })) + 1; return h.days.includes(day) && t >= h.start && t < h.end }

  /* ---------- tasks ---------- */
  function start(title: string, apply: Apply, ask: StoredTask['ask'], fails?: string) {
    const t: StoredTask = { id: uid('t'), title: title.slice(0, 200), status: 'running', message: 'Started.', practice: false, created_at: iso(), finished_at: null, ends: clock() + WORK, approval: null, apply, ask, fails }
    A().tasks.push(t)
    return { task_id: t.id }
  }
  const end = (t: StoredTask, status: StoredTask['status'], message: string) => { Object.assign(t, { status, message, finished_at: iso() }) }
  const docOf = (id: string) => A().documents.find((d) => d.id === id)
  function apply(t: StoredTask) {
    const x = t.apply, m = 'meeting' in x ? A().meetings.find((y) => y.id === x.meeting) : undefined
    if (x.do === 'answer') { if (m) m.my_response = x.answer === 'accept' ? 'accepted' : 'declined'; return end(t, 'done', x.answer === 'accept' ? 'Accepted. The organiser was told.' : 'Declined. The organiser was told.') }
    if (x.do === 'new_times') return end(t, 'done', 'Sent the organiser the times you can make.')
    if (x.do === 'document') { A().documents.unshift({ ...x.document, created_at: iso() }); return end(t, 'done', 'Saved in your own files. Nobody else can see it.') }
    docOf(x.document)?.shared_with.push(...x.emails.map((email) => ({ email, access: x.access, at: iso() })))
    end(t, 'done', `Shared with ${x.emails.join(', ')}.`)
  }
  /** Whatever the assistant should have finished by now. While everything is paused, nothing moves. */
  function advance() {
    const a = A()
    if (a.brief) a.brief.is_today = new Date(a.brief.generated_at).toDateString() === new Date(clock()).toDateString()
    if (db().workspace.paused) return
    if (a.building !== null && a.building <= clock()) {
      const fresh = seedAssistant(clock()).brief!
      a.building = null; a.brief = { ...fresh, generated_at: iso() }
    }
    for (const t of a.tasks) {
      if (t.status === 'running' && t.ends <= clock()) {
        if (t.fails) end(t, 'failed', t.fails)
        else if (!t.ask) apply(t)
        else {
          t.approval = uid('a'); t.status = 'waiting'; t.message = 'Asked for your OK.'
          db().approvals.unshift({ id: t.approval, revision: 1, agent_id: null, run_id: t.id, recipients: { team_id: null, extra: [] }, people: 0, subject: null, facts: null, notices: [], status: 'waiting', asked_at: iso(), expires_at: iso(clock() + DAY), send_at: null, decided_by: null, decided_at: null, edited: false, reason: null, items: null, ...t.ask })
        }
      }
      const q = t.status === 'waiting' && db().approvals.find((p) => p.id === t.approval)
      if (!q || q.status === 'waiting' || q.status === 'sending') continue
      if (q.status === 'sent') apply(t)
      else if (q.status === 'not_sent') end(t, 'failed', q.reason ?? "It didn't work, so nothing was done.")
      else end(t, q.status === 'expired' ? 'expired' : 'declined', q.status === 'expired' ? 'Nobody answered in time. Nothing was done.' : 'You said no. Nothing was done.')
    }
  }

  /* ---------- meetings ---------- */
  const openTask = (id: string) => A().tasks.find((t) => t.status === 'waiting' && 'meeting' in t.apply && t.apply.meeting === id && db().approvals.some((p) => p.id === t.approval && p.status === 'waiting'))
  function meetingView({ connection_id: _, ...m }: StoredMeeting): S['Meeting'] {
    const t = openTask(m.id), clash = A().meetings.find((o) => o.id !== m.id && ['accepted', 'organizer'].includes(o.my_response) && o.start < m.end && o.end > m.start)
    return { ...m, clash_with: clash?.title ?? null, question: t ? { approval_id: t.approval!, asks: t.apply.do === 'answer' ? t.apply.answer : 'new_times' } : null }
  }
  const meetingOf = (id: string) => found(A().meetings.find((m) => m.id === id))
  const over = (m: StoredMeeting) => { if (Date.parse(m.end) <= clock()) refuse(409, 'too_late', 'This meeting is over.') }
  function open(m: StoredMeeting) {
    ready(); over(m)
    if (m.my_response === 'organizer') refuse(422, 'not_supported', 'You organise this meeting, so there is no invitation to answer.')
    if (openTask(m.id)) refuse(409, 'busy', 'Lumenar already asked you about this meeting. Answer that question first.')
  }
  const when = (m: StoredMeeting) => new Date(m.start).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
  const minutes = (t: string) => +t.slice(0, 2) * 60 + +t.slice(3)
  const style = (): S['WritingStyle'] => ({ on: allows('voice'), notes: A().notes, sent_emails: SENT })
  const people = () => A().people.filter((p) => p.status !== 'dismissed').sort((a, b) => +(b.status === 'active') - +(a.status === 'active') || b.emails + 2 * b.meetings - a.emails - 2 * a.meetings || a.email.localeCompare(b.email)) as S['ImportantPerson'][]

  const on: Pick<Handlers, Ops> = {
    getBrief: () => ({ daily_at: db().me.onboarded && allows('run') && !db().workspace.paused ? '07:00' : null, timezone: A().hours.timezone, brief: A().brief }),
    refreshBrief() { ready(); account(); if (A().building !== null) return { status: 'already_running' }; A().building = clock() + WORK; return { status: 'started' } },

    listMeetings() {
      const now = clock(), all = [...A().meetings].sort((a, b) => a.start.localeCompare(b.start)), next = all.find((m) => ['accepted', 'organizer', 'maybe'].includes(m.my_response) && Date.parse(m.end) > now && Date.parse(m.start) < now + DAY)
      return { next: next ? meetingView(next) : null, invitations: all.filter((m) => m.my_response === 'waiting' && Date.parse(m.start) > now && Date.parse(m.start) < now + 30 * DAY).slice(0, 20).map(meetingView) }
    },
    answerMeeting({ p, body }) {
      const m = meetingOf(p.id), yes = body?.answer === 'accept'
      if (body?.answer !== 'accept' && body?.answer !== 'decline') refuse(422, 'invalid', 'Say accept or decline.', { answer: 'Say accept or decline.' })
      open(m)
      if (m.my_response === (yes ? 'accepted' : 'declined')) refuse(409, 'already_decided', `You already ${m.my_response} this meeting.`)
      account(m.connection_id)
      const asks = gate(yes ? 'calendar.accept' : 'calendar.decline', m.organizer ? [m.organizer.email] : [], m) === 'ask', title = `${yes ? 'Accept' : 'Decline'} "${m.title}"`
      return start(title, { do: 'answer', meeting: m.id, answer: body.answer }, asks ? { question: title, body: [`Meeting: ${m.title}`, `When: ${when(m)}`, ...(m.organizer ? [`Organiser: ${m.organizer.email}`] : [])].join('\n') } : null)
    },
    suggestNewTimes({ p }) {
      const m = meetingOf(p.id), h = A().hours
      open(m)
      if (!m.organizer) return refuse(422, 'not_supported', 'This meeting has no organiser to write to.')
      account(m.connection_id)
      const asks = gate('calendar.propose', [m.organizer.email]) === 'ask', room = (minutes(h.end) - minutes(h.start)) * MIN >= Date.parse(m.end) - Date.parse(m.start), first = m.organizer.name?.split(' ')[0]
      return start(`Suggest new times for "${m.title}"`, { do: 'new_times', meeting: m.id }, asks ? {
        question: `Suggest new times for "${m.title}"`, subject: `New time for: ${m.title}`, recipients: { team_id: null, extra: [m.organizer.email] }, people: 1, editable: false,
        body: `Hi${first ? ` ${first}` : ''},\n\nI can't make "${m.title}" at the current time. Would one of these work instead?\n- The next working day at ${h.start}\n- The day after that at ${h.start}\n\nThanks,\n${db().me.name}`,
      } : null, room ? undefined : 'No free time in your working hours over the next two weeks, so nothing was sent.')
    },
    prepareMeeting({ p }) {
      const m = meetingOf(p.id)
      ready(); over(m)
      m.prep = { prepared_at: iso(), summary: `What you need for "${m.title}", from your email.`, people: m.organizer ? [{ ...m.organizer, important: A().people.some((x) => x.status === 'active' && x.email === m.organizer!.email) }] : [], emails: m.prep?.emails ?? [] }
      return meetingView(m)
    },
    listFollowUps({ q }) {
      const open = A().followUps.filter((f) => f.status === 'open').sort((a, b) => (a.due_at && b.due_at ? a.due_at.localeCompare(b.due_at) : a.due_at ? -1 : b.due_at ? 1 : b.created_at.localeCompare(a.created_at)))
      return page(open.map(({ status: _, ...f }) => f), q)
    },
    closeFollowUp({ p, body }) {
      const f = found(A().followUps.find((x) => x.id === p.id))
      if (f.status !== 'open' && f.status !== body.status) refuse(409, 'already_decided', 'This one is already closed.')
      f.status = body.status; return null
    },

    listDocuments: ({ q }) => ({ ...page(A().documents, q), web_research_available: true }),
    createDocument({ body }) {
      const topic = body?.topic?.trim() ?? '', say = 'Say what it should be about, in 2 to 300 characters.'
      if (topic.length < 2 || topic.length > 300) refuse(422, 'invalid', say, { topic: say })
      ready(); account()
      const asks = gate('doc.create', []) === 'ask', title = topic[0].toUpperCase() + topic.slice(1), id = uid('d')
      const t = start(`Write a ${KIND[body.kind]}: ${topic}`, { do: 'document', document: { id, task_id: '', kind: body.kind, topic, title, status: 'saved', url: `https://files.company.example/${id}`, sources: 4, web_research: !!body.web_research, shared_with: [], created_at: iso() } }, asks ? { question: `Write a ${KIND[body.kind]}: ${topic}`, body: `Title: ${title}\nFrom: 4 emails` } : null)
      const x = A().tasks.at(-1)!.apply
      if (x.do === 'document') x.document.task_id = t.task_id
      return t
    },
    shareDocument({ p, body }) {
      const d = found(docOf(p.id)), emails = [...new Set((body?.emails ?? []).map((e) => e.trim().toLowerCase()))], access = body?.access ?? 'view'
      if (!emails.length || emails.length > 20 || emails.some((e) => !EMAIL.test(e))) refuse(422, 'invalid', 'Enter 1 to 20 email addresses.', { emails: 'Enter 1 to 20 email addresses.' })
      ready()
      if (d.status !== 'saved') refuse(409, 'not_ready', "This document isn't saved, so it can't be shared.")
      account(); gate('file.share', emails)
      return start(`Share "${d.title}"`, { do: 'share', document: d.id, emails, access }, { question: `Share "${d.title}"`, body: `File: ${d.title}\nWith: ${emails.join(', ')}\nAccess: ${access === 'edit' ? 'Can edit' : 'Can view'}` })
    },

    getWritingStyle: style,
    learnWritingStyle() {
      ready()
      if (!allows('voice')) refuse(409, 'writing_style_off', 'Turn on "Learn your writing style" first.')
      A().notes = [...LEARNED.map((text) => ({ id: uid('n'), text, source: 'learned' as const, created_at: iso() })), ...A().notes.filter((n) => n.source === 'edit')]
      return style()
    },
    forgetWritingNote({ p }) { const n = found(A().notes.find((x) => x.id === p.id)); A().notes = A().notes.filter((x) => x !== n); return null },

    getMyRules: myRules,
    setMyHours({ body }) {
      const no = (field: string, m: string) => refuse(422, 'invalid', m, { [field]: m }), zone = body.timezone === undefined ? A().hours.timezone : zoneName(body.timezone)
      if (!CLOCK.test(body.start)) no('start', 'Write the start as 09:00.')
      if (!CLOCK.test(body.end) && body.end !== '24:00') no('end', 'Write the end as 18:00.')
      if (!body.days.length) no('days', 'Choose at least one day, from 1 for Monday to 7 for Sunday.')
      if (body.end <= body.start) no('end', 'Working hours must end after they start.')
      try { new Intl.DateTimeFormat('en-GB', { timeZone: zone }) } catch { no('timezone', "Lumenar doesn't know that time zone.") }
      A().hours = { start: body.start, end: body.end, days: [...new Set(body.days)].sort(), timezone: zone }
      return myRules()
    },
    setMyRule({ p, body }) {
      const [action, , name, , note, lowest = 'allow'] = info(p.action), l = body.limits ?? {}, limited = l.max_meeting_minutes !== undefined || !!l.working_hours_only || !!l.only_own_domains
      if (note) refuse(422, 'not_supported', note, { effect: note })
      if (RANK[body.effect] < RANK[lowest]) refuse(422, 'blocked_by_rule', `${name} always needs your OK.`, { effect: `${name} always needs your OK.` })
      if (limited && body.effect !== 'allow') refuse(422, 'invalid', 'Limits only go with "allow". Everything else already waits for you.', { limits: 'Limits only go with "allow".' })
      if (l.max_meeting_minutes !== undefined && (!/accept|decline/.test(action) || l.max_meeting_minutes < 5 || l.max_meeting_minutes > 600)) refuse(422, 'invalid', 'Check the limits. A meeting can be 5 to 600 minutes.', { limits: 'Check the limits. A meeting can be 5 to 600 minutes.' })
      A().rules[action] = { effect: body.effect, limits: { ...NONE, ...l }, source: 'you' }
      return myRules()
    },
    resetMyRule({ p }) { delete A().rules[info(p.action)[0]]; return myRules() },
    /** A few words are enough for the sample. A real server asks a model. */
    understandMyRules({ body }) {
      const t = body?.text?.toLowerCase() ?? '', max = /(?:under|up to|shorter than) (\d+) min/.exec(t), h = /(\d{1,2}) to (\d{1,2})/.exec(t)
      needConsent()
      const rules: S['UnderstoodRules']['rules'] = [], add = (action: string, effect: Rule['effect'], text: string, limits = NONE) => rules.push({ action, name: info(action)[2], effect, limits: { ...limits }, text })
      if (/accept/.test(t)) add('calendar.accept', 'allow', max ? `Accept meetings of up to ${max[1]} minutes without asking.` : 'Accept meetings without asking.', { ...NONE, max_meeting_minutes: max ? +max[1] : null })
      if (/never decline|don't decline/.test(t)) add('calendar.decline', 'block', 'Never decline a meeting.')
      if (/ask.*(send|email)/.test(t)) add('mail.send', 'ask', 'Always ask before sending email.')
      const pad = (x: number) => String(x).padStart(2, '0') + ':00', end = h && +h[2] <= +h[1] ? +h[2] + 12 : h ? +h[2] : 0
      const hours = h && +h[1] < 24 && end <= 24 && end > +h[1] ? { start: pad(+h[1]), end: pad(end), days: A().hours.days, text: `Work from ${pad(+h[1])} to ${pad(end)}.` } : null
      if (!rules.length && !hours) refuse(422, 'not_understood', 'Lumenar found no rule it can follow in that. Nothing was changed. Try naming one thing, such as "Always ask me before sending email".')
      const u: S['UnderstoodRules'] = { id: uid('pr'), rules, working_hours: hours, notes: /delete/.test(t) ? ['Lumenar never deletes anything, so there is no rule for that.'] : [] }
      A().prompts.push({ ...u, decided: false })
      return u
    },
    decideMyRules({ p, body }) {
      const u = found(A().prompts.find((x) => x.id === p.id))
      if (u.decided) refuse(409, 'already_decided', 'This was already answered.')
      u.decided = true
      if (body.action === 'confirm') { u.rules.forEach((r) => { A().rules[r.action] = { effect: r.effect, limits: r.limits, source: 'prompt' } }); if (u.working_hours) { const { text: _, ...h } = u.working_hours; A().hours = { ...A().hours, ...h } } }
      return myRules()
    },

    listImportantPeople: () => ({ data: people() }),
    addImportantPerson({ body }) {
      const email = body?.email?.trim().toLowerCase() ?? '', name = body?.name?.trim(), had = A().people.find((x) => x.email === email)
      if (!EMAIL.test(email)) refuse(422, 'invalid', 'Enter a valid email address.', { email: 'Enter a valid email address.' })
      if (had) Object.assign(had, { status: 'active', name: name || had.name }); else A().people.push({ id: uid('v'), email, name: name || null, status: 'active', source: 'manual', emails: 0, meetings: 0 })
      return { data: people() }
    },
    suggestImportantPeople() {
      needConsent()
      const fresh = [{ email: 'sam.patel@company.com', name: 'Sam Patel', emails: 14, meetings: 6 }].filter((x) => !A().people.some((y) => y.email === x.email))
      A().people.push(...fresh.map((x) => ({ ...x, id: uid('v'), status: 'suggested' as const, source: 'suggested' as const })))
      return { added: fresh.length, data: people() }
    },
    changeImportantPerson({ p, body }) { found(A().people.find((x) => x.id === p.id)).status = body.status; return { data: people() } },
    removeImportantPerson({ p }) { const x = found(A().people.find((y) => y.id === p.id)); A().people = A().people.filter((y) => y !== x); return null },

    getTask({ p }) {
      const { ends: _, approval, ask: __, apply: ___, fails: ____, ...t } = found(A().tasks.find((x) => x.id === p.id)), asked = db().approvals.some((x) => x.id === approval && x.status === 'waiting')
      return { ...t, status: db().workspace.paused && !FINAL.includes(t.status) ? 'paused' : t.status, approval_id: asked ? approval : null }
    },
  }
  return { on, advance, needConsent }
}
