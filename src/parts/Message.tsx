import type { ReactNode } from 'react'
import { wordDiff } from '../model/diff'
import { type Recipients as To, type World, headcount, teamOf, toText } from '../model/rules'
import { Facts, Popover } from '../ui'

type W = Pick<World, 'teams'>
/** Exactly who gets it. Opens to every name and address. */
export function Recipients({ w, to }: { w: W; to: To }) {
  const team = teamOf(w, to.team_id), n = headcount(w, to), text = toText(w, to)
  if (!text) return <span className="text-wait">Not chosen yet</span>
  if (n === null) return <span>Each customer gets their own</span>
  if (n < 2) return <span>{team?.kind === 'me' ? 'Just you' : text}</span>
  const names = [...(team?.members ?? []), ...to.extra.map((email) => ({ name: email, email: '' }))]
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2">
      <span>{text}</span>
      <Popover title={`${n} people get this`} trigger={<button type="button" className="tap rounded-in text-muted underline decoration-control underline-offset-3 hover:decoration-ink">See all {n}</button>}>
        <ul className="grid max-h-60 gap-2 overflow-auto text-sm">{names.map((x) => <li key={x.name + x.email}>{x.name}{x.email && <span className="block text-muted">{x.email}</span>}</li>)}</ul>
      </Popover>
    </span>
  )
}

/** The message as the person receiving it would see it. `to` is null when it isn't a message. */
export function MessagePreview({ w, to, subject, body, sends = true, note, children }: { w: W; to: To | null; subject: string; body: string | null; sends?: boolean; note?: string; children?: ReactNode }) {
  return (
    <article className="overflow-hidden rounded-card border border-line bg-canvas shadow-raised">
      <div className="border-b border-line px-6 py-4">
        <Facts rows={!to ? [['About', subject]] : sends ? [['To', <Recipients key="to" w={w} to={to} />], ['Subject', subject]] : [['Shown to', 'You, in Lumenar'], ['Title', subject]]} />
      </div>
      <div className="px-6 py-6">
        {children || (body
          ? <p className="text-read whitespace-pre-wrap">{body}</p>
          : <div aria-hidden className="grid gap-3 py-1"><span className="h-3 w-11/12 rounded-full bg-layer" /><span className="h-3 w-4/5 rounded-full bg-layer" /><span className="h-3 w-3/5 rounded-full bg-layer" /></div>)}
      </div>
      {note && <p className="border-t border-line px-6 py-3 text-sm text-muted">{note}</p>}
    </article>
  )
}

/** What changed, word by word. Added words are underlined, removed ones struck through, so colour isn't needed. */
export const WordDiff = ({ before, after }: { before: string; after: string }) => (
  <p className="text-read whitespace-pre-wrap">
    {wordDiff(before, after).map((x, i) =>
      x.k === 'same' ? <span key={i}>{x.t}</span>
        : x.k === 'add' ? <ins key={i} className="ml-0.5 rounded-[3px] bg-layer2 font-medium decoration-2 underline-offset-3">{x.t}</ins>
          : <del key={i} className="text-muted">{x.t}</del>)}
  </p>
)
