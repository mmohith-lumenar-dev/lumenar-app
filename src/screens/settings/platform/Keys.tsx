import { useQuery } from '@tanstack/react-query'
import { Check, Copy, KeyRound, Plus } from 'lucide-react'
import { useState } from 'react'
import { ApiError, type Schemas } from '../../../api/client'
import { Q } from '../../../api/queries'
import { date, moment } from '../../../model/format'
import { act, words } from '../../../model/store'
import { Failed, Loading } from '../../../shell/Boot'
import { Button, Dialog, Empty, Field, Input, List, Notice, Section, Table } from '../../../ui'

type Key = Schemas['ApiKey']

export const KeyTable = ({ keys, onRevoke }: { keys: Key[]; onRevoke: (k: Key) => void }) => (
  <Table label="API keys" head={['Name', 'Key', 'Last used', '']}>
    {keys.map((k) => (
      <tr key={k.id}>
        <td><span className="block font-medium">{k.name}</span><span className="block text-sm text-muted">Made {date(k.created_at)}</span></td><td className="font-mono text-sm whitespace-nowrap">{k.hint}</td>
        <td className="whitespace-nowrap text-muted">{k.last_used_at ? moment(k.last_used_at) : 'Never'}</td>
        <td className="text-right"><Button size="sm" aria-label={`Revoke ${k.name}`} onClick={() => onRevoke(k)}>Revoke</Button></td>
      </tr>
    ))}
  </Table>
)
/** The only moment the key can be read. It lives in this window and is gone when it closes. */
export function SecretBox({ secret }: { secret: string }) {
  const [said, setSaid] = useState('')
  return (
    <div className="grid gap-4">
      <Notice tone="wait" icon={KeyRound} title="Copy it now">You won't be able to see this key again. If you lose it, revoke it and make a new one.</Notice>
      <div className="flex items-center gap-2"><Input readOnly aria-label="Your new API key" className="font-mono text-sm" value={secret} onFocus={(e) => e.currentTarget.select()} /><Button icon={said === 'Copied.' ? Check : Copy} onClick={() => navigator.clipboard?.writeText(secret).then(() => setSaid('Copied.'), () => setSaid("Couldn't copy here. Select the key instead."))}>Copy</Button></div>
      <p role="status" className="text-sm text-muted">{said || 'Keep it in a secrets manager, never in code or a chat.'}</p>
    </div>
  )
}
function NewKey({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState(''), [err, setErr] = useState(''), [secret, setSecret] = useState<string | null>(null)
  const make = async () => {
    if (!name.trim()) return setErr('Give the key a name, so you know later what uses it.')
    try { setSecret((await act.createKey(name.trim())).secret) } catch (e) { setErr((e instanceof ApiError && e.fields.name) || words(e)) }
  }
  if (secret) return <Dialog open onClose={onClose} title="Your new key" foot={<Button size="lg" look="main" onClick={onClose}>I've saved it</Button>}><SecretBox secret={secret} /></Dialog>
  return (
    <Dialog open onClose={onClose} title="New API key" hint="It can call every model your company runs, and its cost counts as yours." foot={<><Button size="lg" look="quiet" onClick={onClose}>Cancel</Button><Button size="lg" look="main" onClick={make}>Make the key</Button></>}>
      <div className="grid gap-4">
        <Field label="What is it for?" error={err}>{(p) => <Input {...p} autoFocus maxLength={80} value={name} onChange={(e) => { setName(e.target.value); setErr('') }} placeholder="For example, website chat" />}</Field>
        <p className="text-sm text-muted">It works until you revoke it.</p>
      </div>
    </Dialog>
  )
}
export function Keys() {
  const keys = useQuery(Q.keys), [make, setMake] = useState(false), [end, setEnd] = useState<Key | null>(null)
  return <>
    <Section title="Keys" aside={keys.data && <Button size="sm" icon={Plus} onClick={() => setMake(true)}>New key</Button>}>
      {keys.isPending ? <Loading /> : keys.error ? <Failed error={keys.error} retry={() => void keys.refetch()} /> : keys.data.length ? <KeyTable keys={keys.data} onRevoke={setEnd} /> : <Empty icon={KeyRound} title="No keys yet">Make one when your own software needs to call the models.</Empty>}
    </Section>
    {make && <NewKey onClose={() => setMake(false)} />}
    <Dialog open={!!end} onClose={() => setEnd(null)} title={end ? `Revoke ${end.name}?` : ''} hint="This can't be undone." foot={<><Button size="lg" look="quiet" onClick={() => setEnd(null)}>Cancel</Button><Button size="lg" onClick={async () => { await act.revokeKey(end!.id); setEnd(null) }}>Revoke it</Button></>}>
      <List>{['Anything that uses this key stops working at once', 'Agents in Lumenar are not affected', 'The key leaves this list'].map((x) => <li key={x} className="px-4 py-3">{x}</li>)}</List>
    </Dialog>
  </>
}
