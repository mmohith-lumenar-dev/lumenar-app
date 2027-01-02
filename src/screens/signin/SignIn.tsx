import { CircleAlert, FlaskConical, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api, ok } from '../../api/client'
import { demo } from '../../api/demo'
import { search } from '../../model/nav'
import { ZONE } from '../../model/schedule'
import { ROLES } from '../../model/settings'
import { type Provider, act, useUi } from '../../model/store'
import { Star3D, Wordmark } from '../../parts/Brand'
import { Button, ChoiceList, Field, Input, Notice } from '../../ui'

const Head = ({ title, text }: { title: string; text: string }) => <div><h1 className="text-title">{title}</h1><p className="mt-2 text-muted">{text}</p></div>
type Ways = { google: boolean; microsoft: boolean; email_code: boolean }
/** Until the server says what it can do, and when it can't say. */
const USUAL: Ways = { google: true, microsoft: false, email_code: false }
/** Only what the server can do. `mock` is its stand-in for a real account, for development. */
const providers = (w: Ways): [id: Provider, label: string][] => [
  ...(w.google ? [['google', 'Continue with Google'] as [Provider, string]] : []), ...(w.microsoft ? [['microsoft', 'Continue with Microsoft'] as [Provider, string]] : []),
  ...(__DEV_SERVER__ ? [['mock', 'Use the test sign-in'] as [Provider, string]] : []),
]
/** What the server puts in the address when a sign-in comes back without a session: `?signin=failed`, and `&why=` when it can say more. */
const WHY: Record<string, [title: string, text: string]> = {
  failed: ["That sign-in didn't work", 'Nothing changed. Try again, or use the way you signed in with the first time.'],
  'failed not_invited': ['This address has no access to Lumenar', 'Ask an admin to invite you, or use your work account.'],
}
/** A `why` this page doesn't know gets the usual words. */
const whyNot = () => { const q = search(), is = q.get('signin') ?? ''; return [`${is} ${q.get('why')}`, is].filter((k) => Object.hasOwn(WHY, k)).map((k) => WHY[k])[0] }
/** The address a code went to, for as long as the code works. Reading the email can make a phone load this page again, and the code has to fit somewhere then. */
const ASKED = 'lumenar-code'
const asked = (): string | null => { try { const x = JSON.parse(sessionStorage.getItem(ASKED) ?? 'null'); return x && x.until > Date.now() ? String(x.email) : null } catch { return null } }
const keep = (email: string | null) => { try { if (email) sessionStorage.setItem(ASKED, JSON.stringify({ email, until: Date.now() + 10 * 60_000 })); else sessionStorage.removeItem(ASKED) } catch { /* works without it */ } }
/** The address, then the 6 digits. It never says whether an address has an account: the server doesn't either. */
function EmailCode() {
  const [email, setEmail] = useState(() => asked() ?? ''), [code, setCode] = useState(''), [sent, setSent] = useState(() => asked() !== null), [busy, setBusy] = useState(false), [problem, setProblem] = useState<string | null>(null)
  const run = async (f: () => Promise<string | null>, then?: () => void) => { setBusy(true); setProblem(null); const no = await f(); setBusy(false); if (no) setProblem(no); else then?.() }
  const ask = () => run(() => act.askCode(email.trim()), () => { keep(email.trim()); setCode(''); setSent(true) })
  if (!sent) return (
    <form noValidate className="grid gap-3" onSubmit={(e) => { e.preventDefault(); if (email.trim() && !busy) void ask() }}>
      <Field label="Work email" error={problem ?? undefined}>{(p) => <Input {...p} type="email" autoComplete="email" className="h-10" value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>
      <Button type="submit" size="lg" look="plain" disabled={!email.trim() || busy}>{busy ? 'Sending…' : 'Email me a code'}</Button>
    </form>
  )
  return (
    <form noValidate className="grid gap-3" onSubmit={(e) => { e.preventDefault(); if (code.trim() && !busy) void run(async () => { const no = await act.checkCode(code); if (!no) keep(null); return no }) }}>
      <p role="status" className="text-muted">If {email.trim()} can use Lumenar, an email is on its way. Look in spam too. The code works for 10 minutes.</p>
      <Field label="6-digit code" error={problem ?? undefined}>{(p) => <Input {...p} autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={9} className="h-10" value={code} onChange={(e) => setCode(e.target.value)} />}</Field>
      <Button type="submit" size="lg" look="main" disabled={!code.trim() || busy}>{busy ? 'One moment…' : 'Sign in'}</Button>
      <div className="flex gap-2"><Button size="sm" disabled={busy} onClick={() => void ask()}>Send a new code</Button><Button size="sm" disabled={busy} onClick={() => { keep(null); setSent(false); setProblem(null) }}>Use another address</Button></div>
    </form>
  )
}
/** The same card serves people who are new. */
export const SignInCard = ({ onIn }: { onIn: (p: Provider) => void }) => {
  const [ways, setWays] = useState(USUAL)
  useEffect(() => { let here = true; if (!demo) ok(api.GET('/auth/ways')).then((w) => { if (here) setWays(w) }, () => {}); return () => { here = false } }, [])
  return <div className="grid w-full max-w-88 gap-8">
    <Head title="Sign in to Lumenar" text="Use the account whose email and calendar Lumenar should help with." />
    <div className="grid gap-2">{providers(ways).map(([id, label], i) => <Button key={id} size="lg" look={i ? 'plain' : 'main'} onClick={() => onIn(id)}>{label}</Button>)}</div>
    {ways.email_code && <div className="grid gap-6"><p className="text-center text-sm text-muted">or</p><EmailCode /></div>}
  </div>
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
/** The one question worth asking first, because it can't be changed once something was made or agreed to. No answer is the better one, so neither stands out. */
export function JoinCard({ domain, onJoin, onAlone }: { domain: string; onJoin: () => Promise<string | null>; onAlone: () => void }) {
  const [busy, setBusy] = useState(false), [no, setNo] = useState<string | null>(null)
  const run = async (f: () => Promise<string | null | unknown>) => { if (busy) return; setBusy(true); setNo(null); const x = await f(); setBusy(false); if (typeof x === 'string') setNo(x) }
  const way = (title: string, text: string, f: () => Promise<unknown>) => <button type="button" aria-disabled={busy || undefined} onClick={() => void run(f)} className="press grid gap-1 rounded-card border border-line2 bg-canvas px-4 py-4 text-left hover:border-control"><span className="font-medium">{title}</span><span className="text-sm text-muted">{text}</span></button>
  return (
    <div className="rise grid w-full max-w-88 gap-8">
      <Head title="Who will you work with?" text="You can still join later, until you have made something here." />
      <div className="grid gap-3">
        {way(`Join ${domain}`, 'You join as a member, with the same company rules as everyone who signs in from there. Your chats and your email stay yours.', onJoin)}
        {way('Use it on my own', 'Only you, with your own rules.', async () => onAlone())}
      </div>
      {no && <div role="alert"><Notice tone="stop" icon={CircleAlert} title={no} /></div>}
    </div>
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
type Welcome = { is: 'questions'; name: string; tour: boolean } | { is: 'join'; domain: string; onAlone: () => void }
export const SignIn = ({ welcome }: { welcome?: Welcome }) => { const { gone } = useUi(), why = whyNot(); return (
  <div className="flex h-dvh flex-col overflow-y-auto bg-canvas md:flex-row">
    <Panel />
    <main className="flex flex-1 flex-col items-center px-6 py-8 md:overflow-y-auto md:py-12"><div className="m-auto grid w-full max-w-88 gap-8 md:gap-12">
      {demo && <Notice icon={FlaskConical} title="This is a demo">Sample data only. Nothing real is signed in.</Notice>}
      {welcome === undefined && gone && <div role="status"><Notice icon={Trash2} title={gone} /></div>}
      {welcome === undefined && !gone && why && <div role="alert"><Notice tone="stop" icon={CircleAlert} title={why[0]}>{why[1]}</Notice></div>}
      {welcome === undefined
        ? <SignInCard onIn={act.signIn} />
        : welcome.is === 'join'
        ? <JoinCard domain={welcome.domain} onJoin={() => act.join(welcome.domain)} onAlone={welcome.onAlone} />
        : <WelcomeCard name={welcome.name} onDone={async (name, job) => { /* Welcomed from here on, also for someone who leaves during the tour: the daily brief waits for it. */ await act.updateMe({ name, job, onboarded: true, timezone: ZONE }); if (welcome.tour) act.tour(0) }} />}
    </div></main>
  </div>
) }
