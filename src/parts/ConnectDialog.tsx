import { useState } from 'react'
import type { App } from '../model/rules'
import { Button, ChoiceList, Dialog } from '../ui'

type P = { app: App; owners: ('me' | 'company')[]; need: string[]; max: string[]; canAsk: boolean; /** Why there is no admin to ask. */ none?: string | null; onClose: () => void; onGo: (owner: 'me' | 'company', tools: string[]) => void; onAsk: () => void }
/** Whose account, and what it may do. Starts at the least it needs. The sign-in page comes next. */
export function ConnectDialog({ app, owners, need, max, canAsk, none, onClose, onGo, onAsk }: P) {
  const looks = app.tools.filter((t) => t.does === 'look' && max.includes(t.name)).map((t) => t.name), want = need.filter((t) => max.includes(t))
  const levels = [
    ...(want.length ? [{ v: 'need', l: 'Only what this agent needs', d: want.join(', '), tools: want }] : []),
    ...(looks.length && looks.join() !== want.join() ? [{ v: 'look', l: 'Look things up', d: `${looks.join(', ')}. Agents can never change anything.`, tools: looks }] : []),
    ...(max.length > looks.length && max.join() !== want.join() ? [{ v: 'all', l: 'Look things up and make changes', d: `${max.join(', ')}. Changes always ask first.`, tools: max }] : []),
  ]
  const [owner, setOwner] = useState(owners[0]), [level, setLevel] = useState(levels[0]?.v ?? '')
  // A person's own sign-in asks for everything at once, so there is nothing to choose. An account the whole company shares always starts at the least.
  const simple = !__LATER__ && owner === 'me'
  const names = (o: 'me' | 'company') => (o === 'company' ? { v: o, l: "The company's account", d: 'Everyone can use it in their agents' } : { v: o, l: 'My own account', d: 'Only my agents can use it' })
  return (
    <Dialog
      open onClose={onClose} title={`Connect ${app.name}`} hint={owners.length ? 'You sign in on the next page, then come straight back here.' : `Only an admin can connect this one.${none ? ` ${none}` : ''}`}
      foot={owners.length ? <>{canAsk && <Button size="lg" look="quiet" onClick={onAsk}>Ask for a company account</Button>}<Button size="lg" look="quiet" onClick={onClose}>Cancel</Button><Button size="lg" look="main" onClick={() => onGo(owner, simple ? max : levels.find((x) => x.v === level)!.tools)}>{app.auth === 'none' ? 'Add it' : 'Go to sign-in'}</Button></> : <><Button size="lg" look="quiet" onClick={onClose}>Cancel</Button>{!none && <Button size="lg" look="main" onClick={onAsk}>Ask your admin</Button>}</>}
    >
      {owners.length > 0 && simple && (
        <div className="grid gap-2">
          <p>This is your own account. Only your agents can use it.{want.length > 0 && ` This one needs it to ${want.join(' and ').toLowerCase()}.`}</p>
          <p className="text-muted">The sign-in page lists everything Lumenar asks for. Each agent then gets only what you allow it.</p>
        </div>
      )}
      {owners.length > 0 && !simple && (
        <div className="grid gap-6">
          <div className="grid gap-2"><h3>Whose account?</h3><ChoiceList label="Whose account?" value={owner} onChange={setOwner} options={owners.map(names)} /></div>
          <div className="grid gap-2"><h3>What may it do?</h3><ChoiceList label="What may it do?" value={level} onChange={setLevel} options={levels} /></div>
          {!owners.includes('me') && <p className="text-sm text-muted">Your company doesn't allow personal accounts.</p>}
        </div>
      )}
    </Dialog>
  )
}
