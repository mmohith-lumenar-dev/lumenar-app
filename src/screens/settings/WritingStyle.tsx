import { useQuery } from '@tanstack/react-query'
import { PenLine } from 'lucide-react'
import { useState } from 'react'
import { Q } from '../../api/queries'
import { type No, many } from '../../model/assistant'
import { date } from '../../model/format'
import { act, useStore } from '../../model/store'
import { ReadyNotice, Refused, useReady } from '../../parts/Ready'
import { Failed, Loading } from '../../shell/Boot'
import { Button, Dialog, Empty, List, Section, Switch } from '../../ui'
import { SettingRow } from './rows'

export function WritingStyle() {
  const s = useStore(), q = useQuery(Q.writingStyle), ready = useReady(), [off, setOff] = useState(false), [no, setNo] = useState<No | null>(null), w = q.data
  if (q.isPending) return <Loading />
  if (!w) return <Failed error={q.error} retry={() => void q.refetch()} />
  return <>
    <div className="grid gap-3">
      <ReadyNotice why={ready.why} />
      <Refused no={no} account={false} />
      <List>
        <SettingRow title="Learn your writing style" hint="Lumenar studies email you already sent, so drafts sound like you."><Switch label="Learn your writing style" on={w.on} onChange={async (on) => { if (!on) return setOff(true); setNo(await act.learnStyle(true)) }} /></SettingRow>
        {w.on && <SettingRow title="Learn from your sent email" hint={s.learning ? 'Learning. This can take up to 5 minutes. You can leave this page.' : w.sent_emails ? `There ${w.sent_emails === 1 ? 'is' : 'are'} ${many(w.sent_emails, 'sent email')} to learn from. What it learned before is replaced.` : 'Lumenar has not read any email you sent yet.'}>
          <Button disabled={s.learning || ready.stuck || !w.sent_emails} onClick={async () => setNo(await act.learnNow())}>{s.learning ? 'Learning' : w.notes.length ? 'Learn again' : 'Learn now'}</Button>
        </SettingRow>}
      </List>
    </div>
    <Section title="What it knows">
      {w.notes.length ? <List>{w.notes.map((n) => <SettingRow key={n.id} title={n.text} hint={`${n.source === 'edit' ? 'From a change you made to a draft' : 'From email you sent'}, ${date(n.created_at)}`}><Button size="sm" aria-label={`Forget: ${n.text}`} onClick={async () => setNo(await act.forgetNote(n.id))}>Forget</Button></SettingRow>)}</List>
        : <Empty icon={PenLine} title="Nothing learned yet">{w.on ? 'What Lumenar learns is listed here, and you can take away any of it.' : 'Turn it on first. Nothing is learned while it is off.'}</Empty>}
    </Section>
    <Dialog open={off} onClose={() => setOff(false)} title="Stop learning your writing style?" hint="Everything on this page that it learned is deleted. This can't be undone." foot={<><Button size="lg" look="quiet" onClick={() => setOff(false)}>Cancel</Button><Button size="lg" onClick={async () => { setNo(await act.learnStyle(false)); setOff(false) }}>Turn off and delete</Button></>}>
      <p className="text-muted">Drafts are still written, but no longer in your style.</p>
    </Dialog>
  </>
}
