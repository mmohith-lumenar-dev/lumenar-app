import { CircleAlert } from 'lucide-react'
import { Button, Dialog, List } from '../ui'

/** Names every agent that stops, before anything is switched off. */
export const DisconnectDialog = ({ title, action, agents, hint, onClose, onGo }: { title: string; action: string; agents: string[]; /** When more stops than this person can see. */ hint?: string; onClose: () => void; onGo: () => unknown }) => (
  <Dialog open onClose={onClose} title={title} hint={hint ?? (agents.length ? `${agents.length} agent${agents.length > 1 ? 's' : ''} will stop. Nothing they were about to send will go.` : 'No agent uses this, so nothing stops.')} foot={<><Button size="lg" look="quiet" onClick={onClose}>Cancel</Button><Button size="lg" onClick={onGo}>{action}</Button></>}>
    {agents.length > 0 && <List>{agents.map((a) => <li key={a} className="flex items-center gap-3 px-4 py-3"><CircleAlert size={16} className="text-stop" aria-hidden />{a}</li>)}</List>}
  </Dialog>
)
