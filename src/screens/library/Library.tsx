import { ChevronRight, LibraryBig } from 'lucide-react'
import { useState } from 'react'
import { TPL } from '../../model/data'
import { makeDraft, outcomeLine, when } from '../../model/logic'
import { act, useStore } from '../../model/store'
import type { Draft, Template } from '../../model/types'
import { Page, PageHead } from '../../parts/Page'
import { PlanList } from '../../parts/PlanList'
import { gateOf } from '../../parts/status'
import { Button, Dialog, Empty, List, SearchBox, Section, Segmented } from '../../ui'

/** Named by outcome, with the two things people check first: when it runs and what it reads. */
export const TemplateRow = ({ t, d, onOpen }: { t: Template; d: Draft; onOpen: () => void }) => (
  <li>
    <button type="button" onClick={onOpen} className="press group grid w-full grid-cols-[minmax(0,1fr)_16px] items-center gap-x-4 px-4 py-3 -outline-offset-2 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_16px]">
      <span className="truncate font-medium" title={t.n}>{t.n}{t.by && <span className="font-normal text-muted"> by {t.by}</span>}</span>
      <span className="truncate text-sm text-muted max-md:col-start-1 max-md:row-start-2">{when(d)}<span className="md:hidden"> · {d.source ?? 'You choose the data'}</span></span>
      <span className="truncate text-sm text-muted max-md:hidden">{d.source ?? 'You choose the data'}</span>
      <ChevronRight size={16} className="text-faint transition-transform duration-150 group-hover:translate-x-0.5 max-md:row-span-2 max-md:row-start-1 max-md:col-start-2" aria-hidden />
    </button>
  </li>
)
/** The steps before you commit, and how much is left for you to answer. */
export function TemplatePreview({ t, onClose, onUse }: { t: Template | null; onClose: () => void; onUse: (request: string) => void }) {
  const s = useStore(), d = t && makeDraft(t.r, 'preview'), gate = d && gateOf(s, d), n = d?.asks.length ?? 0
  return (
    <Dialog open={!!t} onClose={onClose} title={t?.n ?? ''} hint={t?.by ? `Made by ${t.by}. You get your own copy.` : 'You can change everything before it goes live.'} foot={<>
      <p className="flex-1 text-sm text-muted">{n ? `You'll answer ${n} question${n > 1 ? 's' : ''}.` : 'Nothing left to answer.'}</p>
      <Button look="main" size="lg" onClick={() => t && onUse(t.r)}>{t?.by ? 'Make my own copy' : 'Use this'}</Button>
    </>}>
      {d && gate && <div className="grid gap-6"><p className="text-read font-medium">{outcomeLine(d, gate.kind === 'asks') || t!.r}</p><PlanList d={d} gate={gate} /></div>}
    </Dialog>
  )
}
export function Library() {
  const s = useStore(), [role, setRole] = useState('All'), [q, setQ] = useState(''), [open, setOpen] = useState<Template | null>(null)
  const groups = [...(s.teamT.length ? [{ role: 'Your team', items: s.teamT }] : []), ...TPL]
    .filter((g) => role === 'All' || g.role === role)
    .map((g) => ({ ...g, items: g.items.filter((t) => `${t.n} ${t.r} ${t.by ?? ''}`.toLowerCase().includes(q.toLowerCase().trim())) })).filter((g) => g.items.length)
  return (
    <Page>
      <PageHead title="Library" hint="Start from a job that already works. You can change everything before it goes live." />
      <div data-tour="library" className="-mt-6 flex flex-wrap items-center gap-3">
        <div className="max-w-full overflow-x-auto"><Segmented label="Show" value={role} onChange={setRole} options={['All', 'Your team', ...TPL.map((g) => g.role)].map((v) => ({ v, l: v }))} /></div>
        <SearchBox label="Search the Library" value={q} onChange={setQ} />
      </div>
      {groups.map((g) => <Section key={g.role} title={g.role}><List>{g.items.map((t, i) => <TemplateRow key={t.n + i} t={t} d={makeDraft(t.r, 'x')} onOpen={() => setOpen(t)} />)}</List></Section>)}
      {!groups.length && <Empty icon={LibraryBig} title={q ? `Nothing matches "${q}"` : 'Nothing here yet'} action={q ? <Button onClick={() => act.describe(q)}>Describe it instead</Button> : undefined}>{q ? 'You can describe the job in your own words.' : 'Save any agent here from its Sharing tab.'}</Empty>}
      <TemplatePreview t={open} onClose={() => setOpen(null)} onUse={(r) => { setOpen(null); act.describe(r) }} />
    </Page>
  )
}
