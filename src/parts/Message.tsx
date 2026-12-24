import { headcount, toText, wordDiff } from '../model/logic'
import { namesIn } from '../model/store'
import { Facts, Popover } from '../ui'

type To = { team: string | null; extra: string[] }
/** Exactly who gets it. Opens to every name and address. */
export function Recipients({ to }: { to: To }) {
  if (!to.team) return <span className="text-wait">Not chosen yet</span>
  const names = namesIn(to), n = headcount(to)
  if (n === null) return <span>{to.team === 'each customer' ? 'Each customer gets their own' : to.team}</span>
  if (names.length < 2) return <span>{to.team === 'Just me' ? 'Just you' : toText(to)}</span>
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2">
      <span>{toText(to)}</span>
      <Popover title={`${n} people get this`} trigger={<button type="button" className="tap rounded-in text-muted underline decoration-control underline-offset-3 hover:decoration-ink">See all {n}</button>}>
        <ul className="grid max-h-60 gap-2 overflow-auto text-sm">
          {names.map((x) => { const m = /^(.+) <(.+)>$/.exec(x); return <li key={x}>{m ? m[1] : x}{m && <span className="block text-muted">{m[2]}</span>}</li> })}
        </ul>
      </Popover>
    </span>
  )
}

/** The message as the person receiving it would see it. */
export function MessagePreview({ to, subject, body, sends = true, note, children }: { to: To; subject: string; body: string | null; sends?: boolean; note?: string; children?: React.ReactNode }) {
  return (
    <article className="overflow-hidden rounded-card border border-line bg-canvas shadow-raised">
      <div className="border-b border-line px-6 py-4">
        <Facts rows={sends ? [['To', <Recipients key="to" to={to} />], ['Subject', subject]] : [['Shown to', 'You, in Lumenar'], ['Title', subject]]} />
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
