import { LibraryBig, X } from 'lucide-react'
import { useState } from 'react'
import { Button, IconButton, List, Section, Select } from '../../ui'

const ROLES = [{ v: 'Viewer', l: 'Viewer', d: 'Sees the results' }, { v: 'Editor', l: 'Editor', d: 'Can also change the steps' }, { v: 'Approver', l: 'Approver', d: 'Can say yes to sending' }]
type P = { owner: string; runsAs: string; share: { n: string; r: string }[]; others: string[]; onAdd: (n: string, r: string) => void; onRole: (n: string, r: string) => void; onRemove: (n: string) => void; onTemplate: () => void }
/** Private until shared. Each role says what it allows. */
export function ShareList({ owner, runsAs, share, others, onAdd, onRole, onRemove, onTemplate }: P) {
  const [who, setWho] = useState<string | null>(null), [role, setRole] = useState('Approver'), pick = who && others.includes(who) ? who : others[0]
  const face = (n: string) => <span aria-hidden className="flex size-7 shrink-0 items-center justify-center rounded-full bg-layer2 text-xs font-semibold">{n.split(' ').map((x) => x[0]).join('')}</span>
  return (
    <div className="grid gap-8">
      <Section title="People">
        {pick && <div className="flex flex-wrap gap-2"><Select label="Person" className="min-w-40 flex-1" value={pick} onChange={setWho} options={others} /><Select label="Role" value={role} onChange={setRole} options={ROLES} /><Button onClick={() => onAdd(pick, role)}>Share</Button></div>}
        <List>
          <li className="flex items-center gap-3 px-4 py-3">{face(owner)}<span className="flex-1 font-medium">{owner}</span><span className="text-muted">Owner</span></li>
          {share.map((p) => <li key={p.n} className="flex items-center gap-3 px-4 py-3">{face(p.n)}<span className="min-w-0 flex-1 truncate font-medium">{p.n}</span><Select label={`Role for ${p.n}`} value={p.r} onChange={(r) => onRole(p.n, r)} options={ROLES} /><IconButton label={`Remove ${p.n}`} icon={X} onClick={() => onRemove(p.n)} /></li>)}
        </List>
        <p className="text-muted">{runsAs}</p>
        {!share.length && <p className="text-muted">Only the owner can see this agent.</p>}
      </Section>
      <Section title="Let colleagues copy it">
        <p className="text-muted">They get their own version, and only answer what's personal to them.</p>
        <div><Button icon={LibraryBig} onClick={onTemplate}>Save to the Library</Button></div>
      </Section>
    </div>
  )
}
