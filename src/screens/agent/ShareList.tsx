import { LibraryBig, X } from 'lucide-react'
import { useState } from 'react'
import type { Schemas } from '../../api/client'
import { Button, IconButton, List, Section, Select } from '../../ui'

type Role = Schemas['ShareRole']
type Person = Schemas['PersonRef']
const ROLES: { v: Role; l: string; d: string }[] = [{ v: 'viewer', l: 'Viewer', d: 'Sees the results' }, { v: 'editor', l: 'Editor', d: 'Can also change the steps' }, { v: 'approver', l: 'Approver', d: 'Can say yes to sending' }]
type P = { owner: string; runsAs: string; share: Schemas['Agent']['shares']; others: Person[]; mayEdit?: boolean; onAdd: (id: string, r: Role) => void; onRole: (id: string, r: Role) => void; onRemove: (id: string) => void; onTemplate?: () => void }
/** Private until shared. Each role says what it allows. */
export function ShareList({ owner, runsAs, share, others, mayEdit = true, onAdd, onRole, onRemove, onTemplate }: P) {
  const [who, setWho] = useState<string | null>(null), [role, setRole] = useState<Role>('approver'), pick = others.find((p) => p.id === who) ?? others[0]
  const face = (n: string) => <span aria-hidden className="flex size-7 shrink-0 items-center justify-center rounded-full bg-layer2 text-xs font-semibold">{n.split(' ').map((x) => x[0]).join('')}</span>
  return (
    <div className="grid gap-8">
      <Section title="People">
        {pick && mayEdit && <div className="flex flex-wrap gap-2"><Select label="Person" className="min-w-40 flex-1" value={pick.id} onChange={setWho} options={others.map((p) => ({ v: p.id, l: p.name }))} /><Select label="Role" value={role} onChange={setRole} options={ROLES} /><Button onClick={() => onAdd(pick.id, role)}>Share</Button></div>}
        <List>
          <li className="flex items-center gap-3 px-4 py-3">{face(owner)}<span className="flex-1 font-medium">{owner}</span><span className="text-muted">Owner</span></li>
          {share.map(({ person: p, role: r }) => <li key={p.id} className="flex items-center gap-3 px-4 py-3">{face(p.name)}<span className="min-w-0 flex-1 truncate font-medium">{p.name}</span>{mayEdit ? <><Select label={`Role for ${p.name}`} value={r} onChange={(x) => onRole(p.id, x)} options={ROLES} /><IconButton label={`Remove ${p.name}`} icon={X} onClick={() => onRemove(p.id)} /></> : <span className="text-muted">{ROLES.find((x) => x.v === r)?.l}</span>}</li>)}
        </List>
        <p className="text-muted">{runsAs}</p>
        {!share.length && <p className="text-muted">Only the owner and admins can see this agent.</p>}
      </Section>
      {onTemplate && <Section title="Let colleagues copy it">
        <p className="text-muted">They get their own version, and only answer what's personal to them.</p>
        <div><Button icon={LibraryBig} onClick={onTemplate}>Save to Templates</Button></div>
      </Section>}
    </div>
  )
}
