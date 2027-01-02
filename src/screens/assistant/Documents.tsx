import { useInfiniteQuery } from '@tanstack/react-query'
import { ExternalLink, FileText, Share2 } from 'lucide-react'
import { type FormEvent, useState } from 'react'
import type { Schemas } from '../../api/client'
import { Q } from '../../api/queries'
import { KINDS, type No, inside, isEmail, many, readEmails, webLink } from '../../model/assistant'
import { act } from '../../model/store'
import { Page, PageHead } from '../../parts/Page'
import { ReadyNotice, Refused, StartedHere, useReady } from '../../parts/Ready'
import { Failed, Loading } from '../../shell/Boot'
import { Button, Checkbox, Dialog, Empty, Field, List, Section, Segmented, Textarea } from '../../ui'

type Doc = Schemas['Document']
const STATUS: Record<Doc['status'], string | null> = { saved: null, written: 'Not in your files yet.', failed: "It was written, but couldn't be saved in your files." }

function Write({ web, stuck }: { web: boolean; stuck: boolean }) {
  const [kind, setKind] = useState<Schemas['DocumentKind']>('one_pager'), [topic, setTopic] = useState(''), [look, setLook] = useState(false), [no, setNo] = useState<No | null>(null), [busy, setBusy] = useState(false)
  const go = async (e: FormEvent) => {
    e.preventDefault()
    const about = topic.trim()
    if (busy) return
    if (about.length < 2) return setNo({ text: '', code: 'invalid', status: 422, fields: { topic: 'Say what it should be about, in 2 to 300 characters.' } })
    setBusy(true)
    const out = await act.writeDocument({ kind, topic: about, web_research: web && look })
    setBusy(false); setNo(out)
    if (!out) setTopic('')
  }
  return (
    <Section title="Write a new one">
      <form noValidate className="grid gap-4 rounded-card border border-line bg-canvas p-4" onSubmit={go}>
        <Segmented className="justify-self-start" label="What kind" value={kind} onChange={setKind} options={(Object.keys(KINDS) as Schemas['DocumentKind'][]).map((v) => ({ v, l: KINDS[v] }))} />
        <Field label="What is it about?" error={no?.fields.topic} hint={`Written from your own email${web && look ? ' and the web' : ''}, and saved in your own files. Nobody else sees it until you share it.`}>{(p) => <Textarea {...p} rows={2} maxLength={300} value={topic} onChange={(e) => { setTopic(e.target.value); setNo(null) }} />}</Field>
        {web && <label className="flex min-h-7 items-center gap-3"><Checkbox label="Also look things up on the web" on={look} onChange={setLook} />Also look things up on the web</label>}
        {!no?.fields.topic && <Refused no={no} />}
        <Button type="submit" look="main" className="justify-self-start" disabled={stuck || busy}>{busy ? 'Starting' : 'Write it'}</Button>
      </form>
    </Section>
  )
}
function Share({ d, onClose }: { d: Doc; onClose: () => void }) {
  const [text, setText] = useState(''), [access, setAccess] = useState<Schemas['Access']>('view'), [err, setErr] = useState(''), [no, setNo] = useState<No | null>(null)
  const send = async () => {
    const emails = readEmails(text), odd = emails.find((x) => !isEmail(x))
    if (!emails.length || emails.length > 20) return setErr('Enter 1 to 20 email addresses.')
    if (odd) return setErr(`"${odd}" is not a full email address.`)
    const out = await act.shareDocument(d.id, { emails, access })
    if (!out) return onClose()
    setErr(out.fields.emails ?? ''); setNo(out)
  }
  return (
    <Dialog open onClose={onClose} title={`Share "${d.title}"`} hint="Lumenar asks you once more under Needs you before anyone gets it." foot={<><Button size="lg" look="quiet" onClick={onClose}>Cancel</Button><Button size="lg" look="main" onClick={send}>Ask to share</Button></>}>
      <div className="grid gap-4">
        <Field label="Email addresses" error={err} hint="Up to 20, with a comma or a space between them.">{(p) => <Textarea {...p} rows={2} value={text} onChange={(e) => { setText(e.target.value); setErr(''); setNo(null) }} />}</Field>
        <Segmented className="justify-self-start" label="What they may do" value={access} onChange={setAccess} options={[{ v: 'view', l: 'Can view' }, { v: 'edit', l: 'Can edit' }]} />
        {!err && <Refused no={no} />}
      </div>
    </Dialog>
  )
}
export function DocumentRow({ d, stuck, onShare }: { d: Doc; stuck: boolean; onShare: () => void }) {
  const url = d.status === 'saved' ? webLink(d.url) : null, problem = STATUS[d.status]
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3">
      <div className="min-w-0 flex-1 basis-56">
        <p className="font-medium break-words">{d.title}</p>
        <p className="text-sm text-muted">{KINDS[d.kind]}, {inside(d.created_at)}. Written from {many(d.sources, 'email')}{d.web_research && ' and web pages'}.</p>
        {problem && <p className={`text-sm ${d.status === 'failed' ? 'text-stop' : 'text-muted'}`}>{problem}</p>}
        {d.shared_with.length > 0 && <p className="text-sm break-words text-muted">Shared with {d.shared_with.map((x) => `${x.email} (can ${x.access})`).join(', ')}.</p>}
      </div>
      {url && <a href={url} target="_blank" rel="noopener noreferrer" aria-label={`Open: ${d.title} (new tab)`} className="tap inline-flex h-7 items-center gap-1.5 rounded-ctl border border-line2 bg-canvas px-3 text-sm font-medium shadow-raised hover:border-control/70 hover:bg-layer">Open<ExternalLink size={14} aria-hidden /></a>}
      {d.status === 'saved' && <Button size="sm" icon={Share2} aria-label={`Share: ${d.title}`} disabled={stuck} onClick={onShare}>Share</Button>}
    </li>
  )
}
export function Documents() {
  const q = useInfiniteQuery(Q.documents), rows = q.data?.pages.flatMap((p) => p.data) ?? [], ready = useReady(), [share, setShare] = useState<Doc | null>(null)
  return (
    <Page>
      <PageHead title="Documents" hint="What Lumenar wrote for you, from your own email." />
      {q.isPending ? <Loading /> : q.error && !q.data ? <Failed error={q.error} retry={() => void q.refetch()} /> : <>
        {ready.why && <ReadyNotice why={ready.why} />}
        <Write web={!!q.data?.pages[0]?.web_research_available} stuck={ready.stuck} />
        <StartedHere what={['document', 'share']} />
        <Section title="Written so far">
          {rows.length ? <List>{rows.map((d) => <DocumentRow key={d.id} d={d} stuck={ready.stuck} onShare={() => setShare(d)} />)}</List> : <Empty icon={FileText} title="No documents yet">Say above what the first one should be about.</Empty>}
          {q.hasNextPage && <Button className="justify-self-center" onClick={() => q.fetchNextPage()}>Show older documents</Button>}
        </Section>
      </>}
      {share && <Share d={share} onClose={() => setShare(null)} />}
    </Page>
  )
}
