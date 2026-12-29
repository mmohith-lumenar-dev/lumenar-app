import { useState } from 'react'
import { Button, Input } from '../../ui'

/** Say what's wrong with the plan and it is rewritten. */
export function ChangeBox({ onSay, hint }: { /** Answers why it didn't work, or null. */ onSay: (text: string) => Promise<string | null>; hint: string }) {
  const [t, setT] = useState(''), [miss, setMiss] = useState<string | null>(null), [busy, setBusy] = useState(false)
  return (
    <form className="mb-3 grid gap-2" onSubmit={async (e) => { e.preventDefault(); if (!t.trim() || busy) return; setBusy(true); const no = await onSay(t); setBusy(false); setMiss(no); if (!no) setT('') }}>
      <div className="flex gap-2">
        <Input value={t} onChange={(e) => { setT(e.target.value); setMiss(null) }} readOnly={busy} aria-label="Say what to change" placeholder={hint} className="h-9" />
        <Button type="submit" className="h-9" aria-busy={busy || undefined}>Change it</Button>
      </div>
      {busy && <p role="status" className="text-sm text-muted">Reading your change. It can take a minute.</p>}
      {miss && <p role="alert" className="text-sm text-stop">{miss}</p>}
    </form>
  )
}
