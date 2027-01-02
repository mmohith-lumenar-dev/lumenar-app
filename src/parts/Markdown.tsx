import { memo, useMemo } from 'react'
import { type Block, type Inline, markdown, settle } from '../model/markdown'

const Words = ({ c }: { c: Inline[] }) => c.map((x, i) => {
  switch (x.k) {
    case 'text': return x.t
    case 'br': return <br key={i} />
    case 'code': return <code key={i} className="rounded-[4px] bg-layer px-1 py-0.5 font-mono text-[0.9em] break-words">{x.t}</code>
    case 'strong': return <strong key={i} className="font-semibold"><Words c={x.c} /></strong>
    case 'em': return <em key={i}><Words c={x.c} /></em>
    case 'del': return <del key={i}><Words c={x.c} /></del>
    // The words can claim anything, so where it really goes stands next to them.
    case 'link': return <span key={i}><a href={x.href} title={x.href} target="_blank" rel="noopener noreferrer nofollow" className="underline decoration-control underline-offset-3"><Words c={x.c} /></a>{x.to && <span className="text-muted"> ({x.to})</span>}</span>
  }
})
const Blocks = ({ b }: { b: Block[] }) => b.map((x, i) => {
  switch (x.k) {
    case 'p': return <p key={i}><Words c={x.c} /></p>
    // The page has its own headings above these.
    case 'h': return x.level < 3 ? <h4 key={i} className="mt-2 font-semibold first:mt-0"><Words c={x.c} /></h4> : <h5 key={i} className="mt-1 font-medium first:mt-0"><Words c={x.c} /></h5>
    case 'list': {
      const items = x.items.map((y, n) => <li key={n} className="pl-1 [&>p+*]:mt-1.5"><Blocks b={y} /></li>)
      return x.from === null ? <ul key={i} className="grid list-disc gap-1.5 pl-5 marker:text-faint">{items}</ul> : <ol key={i} start={x.from} className="grid list-decimal gap-1.5 pl-6 marker:text-muted">{items}</ol>
    }
    case 'quote': return <blockquote key={i} className="grid gap-3 border-l-2 border-line2 pl-4 text-muted"><Blocks b={x.c} /></blockquote>
    case 'code': return <pre key={i} tabIndex={0} className="overflow-x-auto rounded-card border border-line bg-layer px-4 py-3 font-mono text-sm -outline-offset-2"><code>{x.t}</code></pre>
    case 'table': return (
      <div key={i} role="region" aria-label="Table" tabIndex={0} className="overflow-x-auto rounded-card border border-line -outline-offset-2">
        <table className="w-full border-collapse text-left text-base [&_td]:px-3 [&_td]:py-2 [&_th]:px-3 [&_th]:py-2">
          <thead><tr>{x.head.map((c, n) => <th key={n} scope="col" className="text-sm font-medium text-muted"><Words c={c} /></th>)}</tr></thead>
          <tbody>{x.rows.map((r, n) => <tr key={n} className="border-t border-line">{r.map((c, m) => <td key={m} className="align-top"><Words c={c} /></td>)}</tr>)}</tbody>
        </table>
      </div>
    )
    case 'hr': return <hr key={i} className="border-line" />
  }
})
/** What Lumenar wrote. `live`: more of it is on its way, so an open mark is closed for now. */
export const Markdown = memo(({ text, live }: { text: string; live?: boolean }) => {
  const b = useMemo(() => markdown(live ? settle(text) : text), [text, live])
  return <div className="grid grid-cols-[minmax(0,1fr)] gap-3 text-read break-words"><Blocks b={b} /></div>
})
