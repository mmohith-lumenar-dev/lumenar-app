export type SettingsPage = { id: string; label: string; admin?: boolean }
export const SETTINGS: { group: string; pages: SettingsPage[] }[] = [
  { group: 'You', pages: [{ id: 'preferences', label: 'Preferences' }, { id: 'my-connections', label: 'My connections' }] },
  { group: 'Setup', pages: [{ id: 'setup', label: 'Checklist', admin: true }, { id: 'connections', label: 'Connections', admin: true }, { id: 'people', label: 'People and roles', admin: true }] },
  { group: 'Safety', pages: [{ id: 'policies', label: 'What agents may do', admin: true }, { id: 'rules', label: 'Data held back', admin: true }, { id: 'exceptions', label: 'Exceptions', admin: true }, { id: 'pause', label: 'Pause all', admin: true }, { id: 'audit', label: 'Audit log', admin: true }] },
  { group: 'Platform', pages: [{ id: 'engines', label: 'Engines', admin: true }, { id: 'usage', label: 'Usage and cost', admin: true }, { id: 'requests', label: 'Requests', admin: true }, { id: 'keys', label: 'API keys', admin: true }] },
]
const ids = SETTINGS.flatMap((g) => g.pages.map((p) => p.id))
export const isSettings = (r: string) => ids.includes(r)
export const ROLES = ['Sales', 'Finance', 'Support', 'Operations', 'Something else']
