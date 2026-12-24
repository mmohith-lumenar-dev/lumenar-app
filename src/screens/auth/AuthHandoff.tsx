import { ArrowLeftRight, Check, FlaskConical, LoaderCircle, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { App } from '../../model/rules'
import { AppIcon } from '../../parts/AppIcon'
import { Star } from '../../parts/Brand'
import { Button } from '../../ui'

type P = { app: App; owner: 'company' | 'me'; tools: string[]; onDone: (how: 'ok' | 'cancelled' | 'failed') => void }
/** Stands in for the service's own sign-in page. It looks like nobody's real page and never asks for a password or key. */
export function AuthCard({ app, owner, tools, onDone }: P) {
  const [busy, setBusy] = useState(false), not = app.tools.filter((t) => !tools.includes(t.name)).map((t) => t.name)
  useEffect(() => { if (!busy) return; const t = setTimeout(() => onDone('ok'), 900); return () => clearTimeout(t) }, [busy])
  const list = (names: string[], ok: boolean) => <ul className="grid gap-2">{names.map((n) => <li key={n} className="flex items-center gap-3">{ok ? <Check size={16} aria-hidden /> : <X size={16} className="text-muted" aria-hidden />}{n}</li>)}</ul>
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <p className="flex items-center justify-center gap-2 border-b border-line bg-layer px-4 py-3 text-center text-muted"><FlaskConical size={16} className="shrink-0" aria-hidden />Sample sign-in. In the real product you'd be on {app.name}'s own page now.</p>
      <div className="m-auto w-full max-w-104 px-4 py-12">
        <div className="grid gap-6 rounded-panel border border-line bg-canvas p-6 shadow-float">
          <div className="flex items-center justify-center gap-4"><Star size={48} /><ArrowLeftRight size={16} className="text-faint" aria-hidden /><AppIcon app={app} large /></div>
          <div className="text-center"><h1 className="text-title">Let Lumenar use {owner === 'company' ? "the company's" : 'your'} {app.name}?</h1>{app.host && <p className="mt-1 text-sm text-muted">{app.host}</p>}</div>
          <div className="grid gap-4">
            <section className="grid gap-2"><h2 className="text-sm font-medium text-muted">Lumenar will be able to</h2>{list(tools, true)}</section>
            {not.length > 0 && <section className="grid gap-2"><h2 className="text-sm font-medium text-muted">It won't be able to</h2>{list(not, false)}</section>}
          </div>
          {busy ? <p role="status" className="flex h-10 items-center justify-center gap-2 text-muted"><LoaderCircle size={16} className="animate-spin" aria-hidden />Finishing. Taking you back.</p> : (
            <div className="grid gap-2">
              <Button look="main" size="lg" onClick={() => setBusy(true)}>{app.auth === 'key' ? 'Use the sample key' : 'Allow'}</Button>
              <Button size="lg" onClick={() => onDone('cancelled')}>Cancel</Button>
              <Button look="quiet" size="sm" onClick={() => onDone('failed')}>Show a failed sign-in</Button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
export const AuthHandoff = (p: P) => <main className="flex h-dvh flex-col overflow-y-auto bg-chrome"><AuthCard {...p} /></main>
