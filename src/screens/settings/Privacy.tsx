import { useQuery } from '@tanstack/react-query'
import { CircleAlert, Download, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import type { Schemas } from '../../api/client'
import { Q } from '../../api/queries'
import { act } from '../../model/store'
import { NoticeText, PurposeText, noticeFor } from '../../parts/Consent'
import { Failed, Loading } from '../../shell/Boot'
import { Badge, Button, Checkbox, Dialog, Empty, Fold, List, Notice, Section, Switch } from '../../ui'
import { SettingRow } from './rows'

function Agreed({ region }: { region: string }) {
  const n = useQuery(noticeFor(region))
  return n.data ? <NoticeText n={n.data} /> : n.error ? <Failed error={n.error} retry={() => void n.refetch()} /> : <Loading />
}
export function PrivacyChoices({ c, onChange }: { c: Schemas['Consent']; onChange: (purpose: string, on: boolean) => void }) {
  const region = c.regions.find((r) => r.id === c.region)
  if (c.needs_agreement || !region) return <Empty icon={ShieldCheck} title="You haven't agreed to anything yet" action={<Button look="main" onClick={act.openConsent}>Read the notice</Button>}>Lumenar asks before it reads your email or runs an agent for you.</Empty>
  return <>
    <Section title="What you allow"><List>{c.purposes.map((p) => <SettingRow key={p.id} title={p.title} hint={<PurposeText p={p} />}>{p.required && p.on ? <Badge>Needed to use Lumenar</Badge> : <Switch label={p.title} on={p.on} onChange={(on) => onChange(p.id, on)} />}</SettingRow>)}</List></Section>
    <Section title="Privacy notice"><p className="text-muted">For {region.name}. {region.law}.</p><Fold title="Read the notice"><Agreed region={region.id} /></Fold></Section>
  </>
}
const GOES = ['Your agents stop, and are deleted with their drafts, runs and results', 'Your accounts are disconnected, and what Lumenar read from them is deleted', 'A record of what Lumenar did is kept, without your name']
/** Both work without any agreement: the notice promises them to everyone. */
function YourData() {
  const [ask, setAsk] = useState(false), [sure, setSure] = useState(false), [busy, setBusy] = useState(false), [err, setErr] = useState<string | null>(null)
  const close = () => { if (!busy) setAsk(false) }
  const go = async () => { setBusy(true); setErr(null); setErr(await act.deleteMe()); setBusy(false) }
  return <>
    <Section title="Your data"><List>
      <SettingRow title="Download my data" hint="Everything Lumenar holds about you, in one file."><Button icon={Download} onClick={() => act.download('/me/export', `lumenar-my-data-${new Date().toISOString().slice(0, 10)}.json`, 'application/json')}>Download</Button></SettingRow>
      <SettingRow title="Delete everything" hint="Your data, your agents and your connected accounts."><Button onClick={() => { setSure(false); setErr(null); setAsk(true) }}>Delete everything</Button></SettingRow>
    </List></Section>
    <Dialog open={ask} onClose={close} title="Delete everything?" hint="This can't be undone. If you want to keep something, download your data first." foot={<><Button size="lg" look="quiet" disabled={busy} onClick={close}>Cancel</Button><Button size="lg" disabled={!sure} onClick={go}>Delete everything</Button></>}>
      <div className="grid gap-6">
        <List>{GOES.map((x) => <li key={x} className="px-4 py-3">{x}</li>)}</List>
        <label className="flex min-h-7 items-center gap-3"><Checkbox label="I understand that this can't be undone" on={sure} onChange={setSure} disabled={busy} />I understand that this can't be undone</label>
        {busy && <p role="status" className="text-muted">Deleting. This can take up to 2 minutes. You will be signed out.</p>}
        {err && <div role="alert"><Notice tone="stop" icon={CircleAlert} title={err} /></div>}
      </div>
    </Dialog>
  </>
}
export function Privacy() {
  const c = useQuery(Q.consent)
  return <>
    {c.data ? <PrivacyChoices c={c.data} onChange={(p, on) => void act.allow(p, on)} /> : c.error ? <Failed error={c.error} retry={() => void c.refetch()} /> : <Loading />}
    <YourData />
  </>
}
