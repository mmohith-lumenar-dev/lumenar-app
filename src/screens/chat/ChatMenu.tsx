import { ChevronDown, Pencil, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { act } from '../../model/store'
import { Button, Dialog, Field, Input, Menu, MenuItem } from '../../ui'

/** The title of the open chat. What can be done with the whole chat is behind it. */
export function ChatMenu({ id, title }: { id: string; title: string }) {
  const [ask, setAsk] = useState<'name' | 'delete' | null>(null), [name, setName] = useState(title), shut = () => setAsk(null)
  return <>
    <Menu align="start" trigger={<button type="button" aria-label={`Chat: ${title}`} className="tap press flex h-8 min-w-0 items-center gap-1.5 rounded-ctl px-2 font-medium"><span className="truncate">{title}</span><ChevronDown size={14} className="shrink-0 text-faint" aria-hidden /></button>}>
      <MenuItem icon={Pencil} onClick={() => { setName(title); setAsk('name') }}>Rename</MenuItem>
      <MenuItem icon={Trash2} onClick={() => setAsk('delete')}>Delete chat</MenuItem>
    </Menu>
    <Dialog open={ask === 'name'} onClose={shut} title="Rename this chat">
      <form className="grid gap-4" onSubmit={async (e) => { e.preventDefault(); if (name.trim() && await act.renameChat(id, name.trim())) shut() }}>
        <Field label="Name">{(p) => <Input {...p} autoFocus maxLength={200} value={name} onChange={(e) => setName(e.target.value)} onFocus={(e) => e.target.select()} />}</Field>
        <div className="flex justify-end gap-2"><Button size="lg" look="quiet" onClick={shut}>Cancel</Button><Button size="lg" look="main" type="submit" disabled={!name.trim()}>Rename</Button></div>
      </form>
    </Dialog>
    <Dialog open={ask === 'delete'} onClose={shut} title="Delete this chat?" hint="The chat is gone for good. Emails that were sent, agents and documents stay." foot={<><Button size="lg" look="quiet" onClick={shut}>Cancel</Button><Button size="lg" onClick={async () => { if (await act.deleteChat(id)) shut() }}>Delete chat</Button></>}>
      <p className="font-medium break-words">{title}</p>
    </Dialog>
  </>
}
