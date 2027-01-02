import { TriangleAlert } from 'lucide-react'
import type { ReactNode } from 'react'

/** Always above the message, so it is read before the decision. */
export const UnusualFacts = ({ facts }: { facts: string[] }) =>
  facts.length ? (
    <div className="rounded-card border border-waitline bg-waitbg px-4 py-3">
      <h3 className="flex items-center gap-3 font-medium text-wait"><TriangleAlert size={16} aria-hidden />Unusual this time</h3>
      <ul className="mt-1 grid gap-1 pl-7">{facts.map((f) => <li key={f}>{f}</li>)}</ul>
    </div>
  ) : null

/** A whole address on a button may need two lines. It is never cut short, because who gets it is the point. */
export const fits = 'h-auto! min-h-10 max-w-full shrink! py-2 whitespace-normal! wrap-anywhere'
/** Fixed at the bottom of a pane: where things stand on the left, what you can do on the right. */
export const DecisionBar = ({ status, children, above, className = '' }: { status?: ReactNode; children: ReactNode; above?: ReactNode; className?: string }) => (
  <div data-tour="decision" className={`shrink-0 border-t border-line bg-canvas px-4 pt-4 pb-[calc(16px+env(safe-area-inset-bottom))] in-[.card-frame]:overflow-hidden in-[.card-frame]:[scrollbar-gutter:stable] md:px-8 ${className}`}>
    <div className="in-[.card-frame]:mx-auto in-[.card-frame]:max-w-2xl">
    {above}
    <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-3">
      <p role="status" className="min-w-0 flex-1 basis-40 text-sm text-muted">{status}</p>
      <div className="flex flex-wrap items-center gap-2 max-md:w-full max-md:[&>button]:flex-1">{children}</div>
    </div>
    </div>
  </div>
)
