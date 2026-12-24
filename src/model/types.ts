export type Source = {
  topic: string; about: string; held: string[]; rule: string; rows: number; skip: number; total?: number; facts: string
  past: string[]; odd: { n: string; q: string; o: string[] }; cols: string[]; data: string[][]
}
export type Template = { n: string; r: string; by?: string }
export type Tool = { n: string; does: 'look' | 'change'; rule?: 'send' | 'del' | 'spend' }
/** Something an agent can be connected to. `here` means it runs on the company's own servers. */
export type App = { id: string; n: string; kind: 'app' | 'plugin' | 'mcp'; what: string; here: boolean; auth: 'sign-in' | 'key' | 'none'; tools: Tool[]; host?: string }
/** One signed-in account. `owner` is the company, or the person whose account it is. */
export type Conn = { id: string; app: string; owner: string; tools: string[]; st: 'on' | 'off' }
/** What one agent may do with one account. Never more than the account itself allows. */
export type Use = { conn: string; app: string; n: string; owner: string; tools: string[]; extra?: boolean }
export type AppAsk = { id: string; app?: string; url?: string; who: string; why: string; st: 'waiting' | 'done' | 'declined' }
/** A sign-in that is under way, and where to come back to. */
export type Auth = { app: string; owner: string; tools: string[]; conn?: string; draft?: string; back: string }
export type OnlyIf = { f: 'rows' | 'total'; op: 'more than' | 'less than'; v: number }
export type Case = { n: string; e: string }
export type Core = {
  name: string; day: string | null; time: string; source: string | null; team: string | null; sends: boolean; write: string
  model: string; extra: string[]; onlyIf?: OnlyIf | null; instr?: string; cases?: Case[]; custom?: Record<string, string>; odd?: string; uses?: Use[]
}
export type Run = {
  when: string; ok: boolean; sum: string; read?: string; skip?: number; rule?: string; wrote?: string; appr?: string; sent?: string
  err?: string; tries?: string
}
export type Version = { v: number; when: string; note: string; by: string; core?: Core }
export type Agent = Core & {
  id: string; owner: string; status: 'live' | 'failed' | 'paused'; prev?: Agent['status']; v: number
  always: { to: string; until: string; ends?: number } | null; learn: 'offer' | 'none' | 'learning' | 'on'; edits: number
  versions: Version[]; share: { n: string; r: string }[]; runs: Run[]; fail?: { msg: string; tries: string; tech: string; conn?: string }
}
export type Key = 'day' | 'time' | 'source' | 'team' | 'write'
export type Draft = Core & {
  id: string; request: string; from: Partial<Record<Key, 'said' | 'guess'>>; editing?: string; fixing?: boolean; oddKnown?: boolean
  stage: 'connect' | 'plan' | 'test'; prog: number; open: Key | null; asks: Key[]; advanced?: boolean; app?: string; practice?: boolean
}
export type GroupItem = { n: string; amt: string; body: string; to?: string; odd?: string; late?: number; st?: string }
export type Approval = {
  id: string; ag: string; q: string; team: string; extra: string[]; body: string; facts?: string; odd?: string[]; wait: string
  st: 'waiting' | 'holding' | 'sent' | 'edited' | 'rejected' | 'expired'
  items?: GroupItem[]; bulk?: string; note?: string; by?: string; at?: string; reason?: string; pendAlways?: boolean; dropped?: string[]
}
export type Hold = { id: string; part: number | 'bulk' | null; how: 'sent' | 'edited'; extra?: string; label: string; until: number }
export type Policy = 'Allow' | 'Ask' | 'Block'
export type Exception = { id: string; who: string; ag: string; rule: string; why: string; st: string }
export type AuditRow = { t: string; who: string; type: string; text: string }
export type Theme = 'Light' | 'Dark' | 'System'
export type State = {
  signedIn: boolean; me: string; viewAs: 'admin' | 'member'; theme: Theme; side: boolean
  tabs: string[]; settings: string; agentTab: Record<string, string>; sel: string | null; decided: boolean; justOn: string | null
  hold: Hold | null; pausedAll: { by: string; at: string; why: string } | null
  limits: { people: number; outside: boolean }; allowed: string[]
  drafts: Draft[]; agents: Agent[]; approvals: Approval[]; results: { ag: string; when: string; text: string }[]
  people: { n: string; r: string; via: string }[]
  conns: Conn[]; mcp: App[]; approved: Record<string, string[]>; asks: AppAsk[]
  auth: Auth | null; authSaid: { app: string; how: 'cancelled' | 'failed' } | null
  role: string; tour: { seen: boolean; at: number | null; tip: string | null; done: string[] }
  rules: { n: string; d: string; on: boolean }[]; custom: { c: string; s: string }[]
  policies: {
    send: Policy; del: Policy; spend: Policy; share: Policy; advanced: boolean; always: boolean; remind: string; expire: string
    backup: string; personal: boolean
  }
  hw: string; models: { n: string; d: string; on: boolean }[]; gpu: { n: string; v: number }[]; autojoin: boolean
  exc: Exception[]; setup: { n: string; st: string; go: string }[]
  notify: Record<'appr' | 'fail' | 'res', Record<'email' | 'slack' | 'teams', boolean>> & { digest: boolean; from: string; to: string }
  teamT: Template[]; audit: AuditRow[]
}
