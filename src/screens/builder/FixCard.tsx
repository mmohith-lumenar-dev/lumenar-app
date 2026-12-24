import { CircleAlert } from 'lucide-react'
import { ChoiceList, Fold, Notice } from '../../ui'

/** What happened, whether anything was sent, and the likely answer. */
export function FixCard({ msg, tries, tech, suggested, sources, value, onChoose }: { msg: string; tries: string; tech: string; suggested: string | null; sources: { v: string; l: string; d: string }[]; value: string | null; onChoose: (v: string) => unknown }) {
  const first = sources.filter((x) => x.v === suggested), rest = sources.filter((x) => x.v !== suggested)
  return (
    <div className="grid gap-4">
      <Notice tone="stop" icon={CircleAlert} title={msg}>Nothing was sent. The schedule is still on.</Notice>
      <div className="grid gap-2">
        <h2 className="text-read font-semibold">{suggested ? 'Is it this one?' : 'Which data should it read?'}</h2>
        {suggested && <ChoiceList label="Suggested data" value={value} onChange={onChoose} options={first} />}
        {suggested ? <Fold title="No, it's something else"><ChoiceList label="Other data" value={value} onChange={onChoose} options={rest} /></Fold> : <ChoiceList label="Data" value={value} onChange={onChoose} options={rest} />}
      </div>
      <Fold title="Details for your admin"><p className="text-sm text-muted">{tries}</p><code className="mt-1 block font-mono text-sm break-words">{tech}</code></Fold>
    </div>
  )
}
