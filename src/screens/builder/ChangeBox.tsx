import { useState } from 'react'
import { Button, Input } from '../../ui'

/** Say what's wrong with the plan and it is rewritten. */
export function ChangeBox({ onSay, hint }: { onSay: (text: string) => Promise<boolean>; hint: string }) {
  const [t, setT] = useState(''), [miss, setMiss] = useState(false), [busy, setBusy] = useState(false)
  return (
    <form className="mb-3 grid gap-2" onSubmit={async (e) => { e.preventDefault(); if (!t.trim() || busy) return; setBusy(true); const got = await onSay(t); setBusy(false); setMiss(!got); if (got) setT('') }}>
      <div className="flex gap-2">
        <Input value={t} onChange={(e) => { setT(e.target.value); setMiss(false) }} aria-label="Say what to change" placeholder={hint} className="h-9" />
        <Button type="submit" className="h-9" aria-busy={busy || undefined}>Change it</Button>
      </div>
      {miss && <p role="alert" className="text-sm text-stop">I couldn't apply that. Try "make it Tuesdays", "at 10", "add Priya" or "call it Weekly brief".</p>}
    </form>
  )
}
