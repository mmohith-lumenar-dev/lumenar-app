import { useQuery } from '@tanstack/react-query'
import { ShieldCheck } from 'lucide-react'
import type { Schemas } from '../../api/client'
import { Q } from '../../api/queries'
import { act } from '../../model/store'
import { NoticeText, PurposeText, noticeFor } from '../../parts/Consent'
import { Failed, Loading } from '../../shell/Boot'
import { Badge, Button, Empty, Fold, List, Section, Switch } from '../../ui'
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
export function Privacy() {
  const c = useQuery(Q.consent)
  return c.data ? <PrivacyChoices c={c.data} onChange={(p, on) => void act.allow(p, on)} /> : c.error ? <Failed error={c.error} retry={() => void c.refetch()} /> : <Loading />
}
