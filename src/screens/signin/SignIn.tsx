import { CircleAlert } from 'lucide-react'
import { useState } from 'react'
import { demo } from '../../api/demo'
import { search } from '../../model/nav'
import { ROLES } from '../../model/settings'
import { act, words } from '../../model/store'
import { Star3D, Wordmark } from '../../parts/Brand'
import { Button, ChoiceList, Field, Input, Notice } from '../../ui'

const Head = ({ title, text }: { title: string; text: string }) => <div><h1 className="text-title">{title}</h1><p className="mt-2 text-muted">{text}</p></div>
const PROVIDERS = [['microsoft', 'Microsoft'], ['google', 'Google'], ['okta', 'Okta']] as const
type Provider = (typeof PROVIDERS)[number][0]
/** What the server puts in the address when a sign-in comes back without a session: `?signin=failed` or `?signin=no_company`. */
const WHY: Record<string, [title: string, text: string]> = {
  failed: ["That sign-in didn't work", 'Nothing changed. Try again, or use the email link below.'],
  no_company: ["Your company isn't on Lumenar yet", 'That account is fine, but no company here uses it. Ask your admin for an invite, or try another account.'],
}
/** Work account first, email link second. The same buttons serve people who are new. */
export function SignInCard({ onIn, onEmail, onOpenLink }: { onIn: (p: Provider) => void; onEmail: (email: string) => Promise<unknown>; onOpenLink?: () => void }) {
  const [email, setEmail] = useState(''), [err, setErr] = useState(''), [sent, setSent] = useState(false), [busy, setBusy] = useState(false)
  const send = async () => {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return setErr('Enter your work email, for example you@company.com.')
    setBusy(true)
    try { await onEmail(email); setSent(true) } catch (e) { setErr(words(e)) }
    setBusy(false)
  }
  return (
    <div className="grid w-full max-w-88 gap-8">
      <Head title="Sign in to Lumenar" text="Use your work account. If you're new and your company has Lumenar, you join it by signing in." />
      {sent ? (
        <div role="status" className="grid gap-3 rounded-panel border border-line bg-canvas p-4 text-center"><p><strong className="font-medium">Check your email.</strong> If {email} can sign in, a link is on its way.</p>{onOpenLink && <Button size="lg" onClick={onOpenLink}>Open the link (demo)</Button>}<Button look="quiet" onClick={() => setSent(false)}>Use another address</Button></div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2">{PROVIDERS.map(([id, p], i) => <Button key={id} size="lg" look={i ? 'plain' : 'main'} className={i ? '' : 'col-span-2'} aria-label={`Continue with ${p}`} onClick={() => onIn(id)}>{i ? p : `Continue with ${p}`}</Button>)}</div>
          <div className="flex items-center gap-3 text-sm text-muted before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">or</div>
          <form noValidate className="grid gap-3" onSubmit={(e) => { e.preventDefault(); void send() }}>
            <Field label="Work email" error={err}>{(p) => <Input {...p} type="email" autoComplete="email" value={email} onChange={(e) => { setEmail(e.target.value); setErr('') }} className="h-10" />}</Field>
            <Button type="submit" size="lg" aria-busy={busy || undefined}>Email me a link</Button>
          </form>
        </>
      )}
    </div>
  )
}
/** Asked once, right after the first sign-in. Then the tour starts. */
export function WelcomeCard({ name: known, onDone }: { name: string; onDone: (name: string, job: string) => void }) {
  const [name, setName] = useState(known), [job, setJob] = useState<string | null>(null)
  return (
    <form noValidate className="rise grid w-full max-w-88 gap-8" onSubmit={(e) => { e.preventDefault(); if (name.trim() && job) onDone(name.trim(), job) }}>
      <Head title="Two quick questions" text="So the first page shows jobs that suit you." />
      <Field label="Your name">{(p) => <Input {...p} autoComplete="name" className="h-10" value={name} onChange={(e) => setName(e.target.value)} />}</Field>
      <div className="grid gap-2"><h2 className="text-sm font-medium">What do you do?</h2><ChoiceList label="What do you do?" value={job} onChange={setJob} options={ROLES.map((v) => ({ v, l: v }))} /></div>
      <Button type="submit" size="lg" look="main" disabled={!name.trim() || !job}>Start</Button>
    </form>
  )
}
/** Always graphite, in both themes. The wordmark, the star and the promise in words. Each line of the promise rises from behind its own edge; the padding keeps the tails of p and y inside the clip. */
const Panel = () => (
  <section data-theme="dark" aria-label="What Lumenar does" className="relative flex shrink-0 flex-col justify-between gap-6 overflow-hidden bg-chrome p-6 text-ink md:w-[54%] md:gap-12 md:p-12">
    <div className="relative"><Wordmark height={16} /></div>
    <Star3D className="star-float pointer-events-none absolute top-4 right-6 h-24 -translate-x-0 md:top-[10%] md:right-auto md:left-[calc(48px+(100%-96px)*0.6+10px)] md:h-[56%] md:-translate-x-1/2" />
    <h2 className="relative text-[24px] leading-[28px] tracking-[-0.03em] md:text-[clamp(30px,3.05vw,52px)] md:leading-[1.08] md:tracking-[-0.035em]">
      {['Put work on autopilot.', 'Stay the pilot.'].map((t, i) => (
        <span key={t} className="-mb-[0.14em] block overflow-hidden pb-[0.14em]"><span className="line-rise block" style={{ animationDelay: `${150 + i * 120}ms` }}>{t} </span></span>
      ))}
    </h2>
  </section>
)
export const SignIn = ({ welcome }: { welcome?: string }) => { const key = search().get('signin') ?? '', why = Object.hasOwn(WHY, key) ? WHY[key] : undefined; return (
  <div className="flex h-dvh flex-col overflow-y-auto bg-canvas md:flex-row">
    <Panel />
    <main className="flex flex-1 flex-col items-center px-6 py-8 md:overflow-y-auto md:py-12"><div className="m-auto grid w-full max-w-88 gap-8 md:gap-12">
      {welcome === undefined && why && <div role="alert"><Notice tone="stop" icon={CircleAlert} title={why[0]}>{why[1]}</Notice></div>}
      {welcome === undefined
        ? <SignInCard onIn={act.signIn} onEmail={act.emailLink} onOpenLink={demo ? () => act.signIn('microsoft') : undefined} />
        : <WelcomeCard name={welcome} onDone={async (name, job) => { await act.updateMe({ name, job }); act.tour(0) }} />}
      {demo && <p className="border-t border-line pt-4 text-sm text-muted">Sample data only. Nothing real is signed in.</p>}
    </div></main>
  </div>
) }
