import { useQuery } from '@tanstack/react-query'
import { CircleAlert, FileText } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { ApiError, type Schemas } from '../api/client'
import { Q, refresh } from '../api/queries'
import { act, words } from '../model/store'
import { Failed, Loading } from '../shell/Boot'
import { Button, Checkbox, ChoiceList, Dialog, Notice, Section } from '../ui'

type Purpose = Schemas['Consent']['purposes'][number]
const LANG = typeof navigator === 'undefined' ? 'en' : (navigator.language.split('-')[0].toLowerCase() || 'en')
export const noticeFor = (region: string) => Q.notice(region, LANG)

/** The exact text a person agrees to, in the server's own words. */
export const NoticeText = ({ n }: { n: Schemas['PrivacyNotice'] }) => (
  <div className="grid gap-3">
    {n.draft && <Notice icon={FileText}>This text is still a draft.</Notice>}
    <div role="region" aria-label="Privacy notice" tabIndex={0} lang={n.lang} className="max-h-72 overflow-y-auto rounded-card border border-line bg-chrome p-4 -outline-offset-2">
      <div className="grid gap-4">
        {n.sections.map((s) => (
          <section key={s.title} className="grid gap-1.5">
            <h4 className="font-medium">{s.title}</h4>
            {s.paragraphs.map((p) => <p key={p}>{p}</p>)}
            {s.bullets.length > 0 && <ul className="grid list-disc gap-1 pl-5">{s.bullets.map((b) => <li key={b}>{b}</li>)}</ul>}
          </section>
        ))}
      </div>
    </div>
  </div>
)
export const PurposeText = ({ p }: { p: Purpose }) => <>{p.description} <span className="block">Uses: {p.data}.</span></>

/** Asked once, at the moment something needs it. Nothing is ticked or chosen ahead, and closing it changes nothing. */
export function ConsentDialog({ c }: { c: Schemas['Consent'] }) {
  const [region, setRegion] = useState(c.region), [adult, setAdult] = useState(false), [busy, setBusy] = useState(false), [err, setErr] = useState('')
  const text = useQuery({ ...noticeFor(region ?? ''), enabled: !!region }), n = region ? text.data : undefined
  const at = useRef<HTMLDivElement>(null)
  // The notice opens below the list of countries. Without this only a grey "I agree" would be in view.
  useEffect(() => { if (n) at.current?.scrollIntoView({ block: 'start' }) }, [n])
  // What is needed, and what this person had allowed before. Anything new and optional stays off.
  const yes = c.purposes.filter((p) => p.required || p.on)
  const agree = async () => {
    if (!n || busy) return
    setBusy(true); setErr('')
    try { await act.agree({ region: n.region, lang: n.lang, notice_version: n.version, notice_sha256: n.sha256, age_confirmed: adult, purposes: yes.map((p) => p.id) }) } catch (e) {
      setErr(words(e)); setBusy(false)
      if (e instanceof ApiError && e.code === 'notice_changed') void refresh('notice')
    }
  }
  return (
    <Dialog
      open onClose={act.closeConsent} title="Before Lumenar works for you" hint="Read what it does with your data, and decide."
      foot={<><Button size="lg" look="quiet" onClick={act.closeConsent}>Not now</Button><Button size="lg" look="main" disabled={!n || !adult} aria-busy={busy || undefined} onClick={agree}>I agree</Button></>}
    >
      <div className="grid gap-6">
        <Section title="What you allow">
          <ul className="grid gap-3">{yes.map((p) => <li key={p.id}><p className="font-medium">{p.title}</p><p className="text-sm text-muted"><PurposeText p={p} /></p></li>)}</ul>
          <p className="text-sm text-muted">Nothing else is switched on. You can see and change your choices in Settings, under Privacy.</p>
        </Section>
        <Section title="Where do you live?"><ChoiceList label="Where do you live?" value={region} onChange={setRegion} options={c.regions.map((r) => ({ v: r.id, l: r.name, d: r.law }))} /></Section>
        {region && <div ref={at} className="scroll-mt-4"><Section title="Privacy notice">{n ? <NoticeText n={n} /> : text.error ? <Failed error={text.error} retry={() => void text.refetch()} /> : <Loading />}</Section></div>}
        <label className="flex min-h-7 items-center gap-3"><Checkbox label="I am 18 or older" on={adult} onChange={setAdult} />I am 18 or older</label>
        {err && <div role="alert"><Notice tone="stop" icon={CircleAlert} title={err} /></div>}
      </div>
    </Dialog>
  )
}
/** Shown on whatever page the person is on. */
export function Consent() {
  const { data } = useQuery({ ...Q.consent, enabled: false })
  return data ? <ConsentDialog c={data} /> : null
}
