import { Blocks, CalendarDays, Coins, FileText, Hash, Headset, Mail, PieChart, Table2, Unplug, Users, Waypoints } from 'lucide-react'
import type { App } from '../model/rules'

const icons = { drive: Table2, mail: Mail, calendar: CalendarDays, hubspot: Users, zendesk: Headset, slack: Hash, pdf: FileText, rates: Coins, charts: PieChart }
/** Plain icons by purpose. Other companies' logos aren't used. */
export function AppIcon({ app, large }: { app?: Pick<App, 'id' | 'kind'>; large?: boolean }) {
  const I = !app ? Unplug : (icons[app.id as keyof typeof icons] ?? (app.kind === 'mcp' ? Waypoints : Blocks))
  return <span aria-hidden className={`flex shrink-0 items-center justify-center rounded-ctl border border-line bg-chrome text-muted ${large ? 'size-12' : 'size-9'}`}><I size={large ? 20 : 16} /></span>
}
export const Where = ({ app }: { app: Pick<App, 'on_your_servers'> }) => <>{app.on_your_servers ? 'Runs on your servers' : 'Runs outside your servers'}</>
