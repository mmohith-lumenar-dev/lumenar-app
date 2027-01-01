import type { Schemas } from '../api/client'
import { type Schedule, ZONE, readDays, readTime } from './schedule'

type Known = { sources: Schemas['Source'][]; teams: Schemas['Team'][] }
export type Hints = {
  schedule: Schedule; source_id: string | null; recipients: Schemas['Recipients']; sends: boolean; write: string
  /** What was filled in without being said. */
  guessed: string[]
}
const DULL = new Set(['sheet', 'data', 'last', 'week', 'yesterday', 'from', 'over', 'days', 'late', 'items', 'running', 'team', 'with'])
const words = (t: string) => new Set((t.toLowerCase().match(/[a-z]{4,}/g) ?? []).filter((w) => !DULL.has(w)).map((w) => w.replace(/s$/, '')))

/**
 * What a sentence clearly says, using only the names this company already has. Good enough to draw the line while someone
 * types, without asking a model on every key. The backend reads the request properly once it is sent.
 */
export function readHints(text: string, { sources, teams }: Known): Hints {
  const t = text.toLowerCase(), days = readDays(t), time = readTime(t), sends = /email|send|share/.test(t)
  const team = !sends ? undefined
    : (__LATER__ && /customer/.test(t) ? teams.find((x) => x.kind === 'customers') : undefined)
      ?? teams.find((x) => x.kind === 'team' && t.includes(x.name.toLowerCase()))
      ?? (/\b(me|myself)\b/.test(t) && !/team/.test(t) ? teams.find((x) => x.kind === 'me') : undefined)
  // "Email the sales team" says who gets it, not what to read.
  const rest = teams.reduce((x, y) => x.replaceAll(y.name.toLowerCase(), ' '), t), said = words(rest)
  const named = sources.find((s) => rest.includes(s.name.toLowerCase()))
  const scored = sources.map((s) => ({ s, n: [...words(`${s.name} ${s.topic}`)].filter((w) => said.has(w)).length })).filter((x) => x.n).sort((a, b) => b.n - a.n)
  // "Email me" says how it is sent. "Emails that need me" says what to read.
  const mail = /\b(unread|new|my) e-?mails?\b|\be-?mails (that|which|from|i)\b|(?<!to )\bmy inbox\b/.test(t) ? sources.find((x) => x.id === 'inbox') : undefined
  const source = named ?? mail ?? scored[0]?.s
  return {
    schedule: { days: days ?? [], time: time ?? '09:00', timezone: ZONE }, source_id: source?.id ?? null, sends,
    recipients: { team_id: team?.id ?? null, extra: [] },
    write: /remind/.test(t) ? 'Write a polite reminder for each' : /\blist\b|check/.test(t) ? 'Make a short list' : 'Write a short summary',
    guessed: [...(time ? [] : ['time']), ...(source && !named ? ['source_id'] : []), 'write'],
  }
}
