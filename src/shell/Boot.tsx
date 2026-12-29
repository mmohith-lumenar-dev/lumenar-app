import { CloudOff, RotateCw, Unplug } from 'lucide-react'
import { Component, type ReactNode, useEffect, useState } from 'react'
import { PREFIX, notBuilt, report } from '../api/client'
import { words } from '../model/store'
import { Star } from '../parts/Brand'
import { Button, Empty } from '../ui'

/** Quiet for a moment, so a quick answer never flashes a loading screen. */
export function Loading({ full }: { full?: boolean }) {
  const [slow, setSlow] = useState(false)
  useEffect(() => { const t = setTimeout(() => setSlow(true), 400); return () => clearTimeout(t) }, [])
  return <div role="status" className={`flex flex-1 flex-col items-center justify-center gap-4 text-muted ${full ? 'h-dvh bg-canvas' : ''}`}>{slow ? <><span className="animate-pulse"><Star size={32} /></span>Loading</> : <span className="sr-only">Loading</span>}</div>
}
/** A route the server doesn't have yet is not a fault, so it is said differently and there is nothing to retry. */
export const NotBuilt = () => <div className="flex flex-1 flex-col items-center justify-center"><Empty icon={Unplug} title="This part isn't connected yet">It appears here as soon as your server offers it.</Empty></div>
export function Failed({ error, retry, full }: { error: unknown; retry: () => void; full?: boolean }) {
  const none = notBuilt(error)
  if (none && !full) return <NotBuilt />
  return (
    <div className={`flex flex-1 flex-col items-center justify-center ${full ? 'h-dvh bg-canvas' : ''}`}>
      <div role={none ? undefined : 'alert'}><Empty icon={none ? Unplug : CloudOff} title={none ? 'No server is connected yet' : "This didn't load"} action={!none && <Button icon={RotateCw} onClick={retry}>Try again</Button>}>{none ? `The app is ready. It needs a server that answers at ${PREFIX}.` : words(error)}</Empty></div>
    </div>
  )
}
/** The last safety net: a bug on one page never leaves a blank screen. A new `at` (another page) clears it. */
export class Crash extends Component<{ children: ReactNode; at?: string }, { broke: boolean; at?: string }> {
  state = { broke: false, at: this.props.at }
  static getDerivedStateFromError = () => ({ broke: true })
  componentDidCatch(e: unknown) { report(e) }
  static getDerivedStateFromProps = (p: { at?: string }, s: { broke: boolean; at?: string }) => (p.at === s.at ? null : { broke: false, at: p.at })
  render() {
    if (!this.state.broke) return this.props.children
    return <div role="alert" className="flex min-h-80 flex-1 items-center justify-center"><Empty icon={RotateCw} title="This page ran into a problem" action={<Button onClick={() => location.reload()}>Reload</Button>}>Your agents are not affected. They run on the server.</Empty></div>
  }
}
