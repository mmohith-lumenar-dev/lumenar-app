import { useState } from 'react'
import { Star3D, Wordmark } from '../../parts/Brand'
import { GateLine } from '../../parts/Gate'
import { Button, ChoiceList, Field, Input } from '../../ui'

type Up = { name: string; roles: string[]; taken: string[]; onUp: (name: string, role: string) => void }
const Head = ({ title, text }: { title: string; text: string }) => <div><h1 className="text-title">{title}</h1><p className="mt-2 text-muted">{text}</p></div>
/** Work account first, email link second. New people answer two short questions, then the tour starts. */
export function SignInCard({ onIn, up }: { onIn: () => void; up: Up }) {
  const [mode, setMode] = useState<'in' | 'up' | 'about'>('in'), [email, setEmail] = useState(''), [err, setErr] = useState(''), [sent, setSent] = useState(false), [name, setName] = useState(up.name), [role, setRole] = useState<string | null>(null)
  const pass = mode === 'up' ? () => { setSent(false); setMode('about') } : onIn, clash = up.taken.includes(name.trim())
  if (mode === 'about')
    return (
      <form noValidate className="grid w-full max-w-88 gap-8" onSubmit={(e) => { e.preventDefault(); if (name.trim() && !clash && role) up.onUp(name, role) }}>
        <Head title="Two quick questions" text="So the first page shows jobs that suit you." />
        <Field label="Your name" error={clash ? 'Someone in this workspace already has that name.' : undefined}>{(p) => <Input {...p} autoComplete="name" className="h-10" value={name} onChange={(e) => setName(e.target.value)} />}</Field>
        <div className="grid gap-2"><h2 className="text-sm font-medium">What do you do?</h2><ChoiceList label="What do you do?" value={role} onChange={setRole} options={up.roles.map((v) => ({ v, l: v }))} /></div>
        <Button type="submit" size="lg" look="main" disabled={!name.trim() || clash || !role}>Start</Button>
      </form>
    )
  const isUp = mode === 'up'
  return (
    <div className="grid w-full max-w-88 gap-8">
      <Head title={isUp ? 'Create your account' : 'Sign in to Lumenar'} text={isUp ? "Use your work account. If your company already has Lumenar, you'll join it." : "Use your work account. People on your company's domain join automatically."} />
      {sent ? (
        <div role="status" className="grid gap-3 rounded-panel border border-line bg-canvas p-4 text-center"><p><strong className="font-medium">Check your email.</strong> We sent a link to {email}.</p><Button size="lg" onClick={pass}>Open the link (demo)</Button><Button look="quiet" onClick={() => setSent(false)}>Use another address</Button></div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2">{['Microsoft', 'Google', 'Okta'].map((p, i) => <Button key={p} size="lg" look={i ? 'plain' : 'main'} className={i ? '' : 'col-span-2'} aria-label={`Continue with ${p}`} onClick={pass}>{i ? p : `Continue with ${p}`}</Button>)}</div>
          <div className="flex items-center gap-3 text-sm text-muted before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">or</div>
          <form noValidate className="grid gap-3" onSubmit={(e) => { e.preventDefault(); if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) setSent(true); else setErr('Enter your work email, for example you@company.com.') }}>
            <Field label="Work email" error={err}>{(p) => <Input {...p} type="email" autoComplete="email" value={email} onChange={(e) => { setEmail(e.target.value); setErr('') }} className="h-10" />}</Field>
            <Button type="submit" size="lg">Email me a link</Button>
          </form>
        </>
      )}
      <p className="text-muted">{isUp ? 'Already have an account?' : 'New here?'} <button type="button" className="tap rounded-ctl text-ink underline underline-offset-3" onClick={() => { setMode(isUp ? 'in' : 'up'); setSent(false); setErr('') }}>{isUp ? 'Sign in' : 'Create your account'}</button></p>
    </div>
  )
}
const JOB = { day: 'Monday', time: '09:00', source: 'Sales sheet', write: 'Write a short summary', team: 'Sales team', extra: [], sends: true }
/** Always graphite, in both themes. The promise in words, then drawn once. The big star stands exactly above the small one at the gate. */
const Panel = () => (
  <section data-theme="dark" aria-label="What Lumenar does" className="relative flex flex-col justify-between gap-12 overflow-hidden bg-chrome p-6 text-ink md:w-[54%] md:p-12">
    <div className="relative"><Wordmark height={16} /></div>
    <Star3D className="pointer-events-none absolute top-4 right-6 h-24 -translate-x-0 md:top-[10%] md:right-auto md:left-[calc(48px+(100%-96px)*0.6+10px)] md:h-[56%] md:-translate-x-1/2" />
    <div className="relative grid gap-12">
      <h2 className="text-[28px] leading-[34px] tracking-[-0.022em] md:text-[40px] md:leading-[48px]">Say the job once.<br />It waits for your yes.</h2>
      <div className="max-md:hidden"><GateLine play="arrive" d={JOB} gate={{ kind: 'waiting', note: 'Waiting for a yes' }} /></div>
    </div>
  </section>
)
export const SignIn = (p: { onIn: () => void; up: Up }) => (
  <div className="flex h-dvh flex-col overflow-y-auto bg-canvas md:flex-row">
    <Panel />
    <main className="flex flex-1 flex-col items-center px-6 py-12 md:overflow-y-auto"><div className="m-auto grid w-full max-w-88 gap-12"><SignInCard {...p} /><p className="border-t border-line pt-4 text-sm text-muted">Sample data only. Nothing real is signed in.</p></div></main>
  </div>
)
