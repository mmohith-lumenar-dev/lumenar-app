import { ShieldCheck } from 'lucide-react'
import { ConnectionCard, type ConnectionCardProps } from '../../parts/ConnectionCard'
import { Button, Empty, Section } from '../../ui'

/** What this agent uses today. Looking is safe here; changing goes through the builder, so it is always tested again. */
export const AgentConnections = ({ cards, onChange }: { cards: ConnectionCardProps[]; onChange?: () => void }) => (
  <Section title="What this agent uses" aside={onChange && <Button size="sm" onClick={onChange}>Change what it may do</Button>}>
    <p className="text-muted">Changing a permission needs a new test before it goes live.</p>
    {cards.length ? <ul className="grid gap-3">{cards.map((c) => <ConnectionCard key={c.app.id} {...c} />)}</ul> : <Empty icon={ShieldCheck} title="It uses nothing">This agent isn't connected to anything.</Empty>}
  </Section>
)
