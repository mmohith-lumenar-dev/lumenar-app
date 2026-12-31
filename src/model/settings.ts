export type SettingsPage = { id: string; label: string; admin?: boolean }
type Group = { group: string; pages: SettingsPage[] }
/** What is left behind the Settings entry of the user menu. */
export const SETTINGS: Group[] = [
  { group: 'You', pages: [{ id: 'preferences', label: 'Preferences' }, { id: 'my-connections', label: 'My connections' }, { id: 'privacy', label: 'Privacy' }] },
  { group: 'Your assistant', pages: [{ id: 'my-rules', label: 'My rules' }, { id: 'writing-style', label: 'Writing style' }, { id: 'important-people', label: 'Important people' }] },
  { group: 'Setup', pages: [{ id: 'setup', label: 'Checklist', admin: true }, /* Nobody can be invited or made an admin here yet. */ ...(__LATER__ ? [{ id: 'people', label: 'People and roles', admin: true }] : [])] },
]
/** Admin pages that sit in the sidebar, each with an address of its own. */
export const CONSOLE: Group[] = [
  { group: 'Governance', pages: [{ id: 'policies', label: 'Policies', admin: true }, { id: 'rules', label: 'Data rules', admin: true }, { id: 'audit', label: 'Audit log', admin: true }] },
  { group: 'Platform', pages: [{ id: 'engines', label: 'Engines', admin: true }, { id: 'usage', label: 'Usage', admin: true }, { id: 'requests', label: 'Requests', admin: true }, { id: 'keys', label: 'API keys', admin: true }] },
]
const idsOf = (g: Group[]) => g.flatMap((x) => x.pages.map((p) => p.id))
const settings = idsOf(SETTINGS), consoles = ['connections', ...idsOf(CONSOLE)]
export const isSettings = (r: string) => settings.includes(r)
export const isConsole = (r: string) => consoles.includes(r)
export const ROLES = ['Sales', 'Finance', 'Support', 'Operations', 'Something else']
