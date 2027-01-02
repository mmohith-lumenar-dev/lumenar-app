import { CircleAlert } from 'lucide-react'
import { useState } from 'react'
import type { No } from '../../model/assistant'
import { go } from '../../model/store'
import { Button, Dialog, List, Notice } from '../../ui'

const WHY: Record<string, string> = {
  last_admin: 'You are the only admin. Make someone else an admin first, then you can leave.',
  not_supported: "You can't leave from here. Your company decides who works in Lumenar, so ask whoever set it up for you.",
}
/** Leaving can't be taken back for nearly everyone, so all of it is said before the button. */
export function LeaveDialog({ open, company, onClose, onLeave }: { open: boolean; company: string; onClose: () => void; onLeave: () => Promise<No | null> }) {
  const [no, setNo] = useState<No | null>(null), shut = () => { setNo(null); onClose() }
  return (
    <Dialog open={open} onClose={shut} title={`Leave ${company}?`} foot={<>
      <Button size="lg" look="quiet" onClick={shut}>Cancel</Button>
      {no?.code === 'last_admin' ? <Button size="lg" look="main" onClick={() => { shut(); go('people') }}>Open People</Button>
        : <Button size="lg" look="main" onClick={async () => { const x = await onLeave(); if (x) setNo(x); else shut() }}>Leave {company}</Button>}
    </>}>
      <div className="grid gap-4">
        <List>
          <li className="px-4 py-3">You get a workspace of your own. Nobody else is in it.</li>
          <li className="px-4 py-3">You keep your account and everything you made, with the accounts you connected.</li>
          <li className="px-4 py-3">The rules of {company} stop applying to you. Its record of what happened there stays with it.</li>
          <li className="px-4 py-3 font-medium">You can't come back if you have made anything in Lumenar or agreed to the privacy notice. An invite doesn't change that.</li>
        </List>
        {no && <div role="alert"><Notice tone="stop" icon={CircleAlert} title="You haven't left">{WHY[no.code] ?? no.text}</Notice></div>}
      </div>
    </Dialog>
  )
}
