import { ChevronRight, LibraryBig } from 'lucide-react'
import { useState } from 'react'
import type { Schemas } from '../../api/client'
import { type Hints, readHints } from '../../model/hints'
import { openQuestions, outcomeLine } from '../../model/plan'
import { type Plan, checkPeople, sourceOf } from '../../model/rules'
import { when } from '../../model/schedule'
import { type State, act, useStore } from '../../model/store'
import { Page, PageHead } from '../../parts/Page'
import { PlanList } from '../../parts/PlanList'
import { gateOfPlan } from '../../parts/status'
import { Button, Dialog, Empty, List, SearchBox, Section, Segmented } from '../../ui'

type Template = Schemas['Template']
const planFrom = (name: string, { guessed: _, ...h }: Hints): Plan => ({ name, only_if: null, instructions: null, routing: 'balanced', engine: null, budget_usd: null, empty_case: null, cases: [], uses: [], ...h })
/** Named by outcome, with the two things people check first: when it runs and what it reads. */
export const TemplateRow = ({ t, runs, source, onOpen }: { t: Template; runs: string; source?: string; onOpen: () => void }) => (
  <li>
    <button type="button" onClick={onOpen} className="press group grid w-full grid-cols-[minmax(0,1fr)_16px] items-center gap-x-4 px-4 py-3 -outline-offset-2 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_16px]">
      <span className="truncate font-medium" title={t.name}>{t.name}{t.by && <span className="font-normal text-muted"> by {t.by.name}</span>}</span>
      <span className="truncate text-sm text-muted max-md:col-start-1 max-md:row-start-2">{runs}<span className="md:hidden"> · {source ?? 'You choose the data'}</span></span>
      <span className="truncate text-sm text-muted max-md:hidden">{source ?? 'You choose the data'}</span>
      <ChevronRight size={16} className="text-faint transition-transform duration-150 group-hover:translate-x-0.5 max-md:row-span-2 max-md:row-start-1 max-md:col-start-2" aria-hidden />
    </button>
  </li>
)
/** The steps before you commit, and how much is left for you to answer. */
export function TemplatePreview({ t, onClose, onUse }: { t: Template | null; onClose: () => void; onUse: (request: string) => Promise<void> }) {
  const s = useStore(), hints = t && readHints(t.request, s), d = hints && planFrom(t!.name, hints), gate = d && gateOfPlan(d, checkPeople(s, d.recipients)), n = d ? openQuestions(d).length : 0
  return (
    <Dialog open={!!t} onClose={onClose} title={t?.name ?? ''} hint={t?.by ? `Made by ${t.by.name}. You get your own copy.` : 'You can change everything before it goes live.'} foot={<>
      <p className="flex-1 text-sm text-muted">{n ? `You'll answer ${n} question${n > 1 ? 's' : ''}.` : 'Nothing left to answer.'}</p>
      <Button look="main" size="lg" onClick={() => t && onUse(t.request)}>{t?.by ? 'Make my own copy' : 'Use this'}</Button>
    </>}>
      {d && gate && <div className="grid gap-6"><p className="text-read font-medium">{outcomeLine(s, d, gate.kind === 'asks') || t!.request}</p><PlanList w={s} plan={d} guessed={hints!.guessed} gate={gate} /></div>}
    </Dialog>
  )
}
const groupsOf = (s: State) => {
  const jobs = [...new Set(s.templates.filter((t) => !t.by).map((t) => t.job ?? 'Other'))], team = s.templates.filter((t) => t.by)
  return [...(team.length ? [{ role: 'Your team', items: team }] : []), ...jobs.map((j) => ({ role: j, items: s.templates.filter((t) => !t.by && (t.job ?? 'Other') === j) }))]
}
export function Library() {
  const s = useStore(), [role, setRole] = useState('All'), [q, setQ] = useState(''), [open, setOpen] = useState<Template | null>(null)
  const all = groupsOf(s), groups = all
    .filter((g) => role === 'All' || g.role === role)
    .map((g) => ({ ...g, items: g.items.filter((t) => `${t.name} ${t.request} ${t.by?.name ?? ''}`.toLowerCase().includes(q.toLowerCase().trim())) })).filter((g) => g.items.length)
  return (
    <Page>
      <PageHead title="Library" hint="Start from a job that already works. You can change everything before it goes live." />
      <div data-tour="library" className="-mt-6 flex flex-wrap items-center gap-3">
        <div className="max-w-full overflow-x-auto"><Segmented label="Show" value={role} onChange={setRole} options={['All', ...all.map((g) => g.role)].map((v) => ({ v, l: v }))} /></div>
        <SearchBox label="Search the Library" value={q} onChange={setQ} />
      </div>
      {groups.map((g) => <Section key={g.role} title={g.role}><List>{g.items.map((t) => { const h = readHints(t.request, s); return <TemplateRow key={t.id} t={t} runs={when(h.schedule)} source={sourceOf(s, h.source_id)?.name} onOpen={() => setOpen(t)} /> })}</List></Section>)}
      {!groups.length && <Empty icon={LibraryBig} title={q ? `Nothing matches "${q}"` : 'Nothing here yet'} action={q ? <Button onClick={() => act.describe(q)}>Describe it instead</Button> : undefined}>{q ? 'You can describe the job in your own words.' : 'Save any agent here from its Sharing tab.'}</Empty>}
      <TemplatePreview t={open} onClose={() => setOpen(null)} onUse={async (r) => { await act.describe(r); setOpen(null) }} />
    </Page>
  )
}
