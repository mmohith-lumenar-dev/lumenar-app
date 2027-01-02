export type SettingsPage = { id: string; label: string; /** One line on the Settings page, so nobody has to open a page to learn what it is. */ hint: string; admin?: boolean; /** Needs colleagues. */ company?: boolean; /** What the whole server shares. */ operator?: boolean }
type Group = { group: string; pages: SettingsPage[] }
/** Everything that isn't the chat, its agents or a question that waits. One page lists it all, and search finds it by name. */
export const DIRECTORY: Group[] = [
  { group: 'You', pages: [
    { id: 'preferences', label: 'Preferences', hint: 'Your name, the theme and notifications' }, { id: 'my-connections', label: 'My connections', hint: 'The email, calendar and other accounts it may use' },
    { id: 'privacy', label: 'Privacy', hint: 'What it may use, and a copy of your data' }, { id: 'guide', label: 'Docs', hint: 'How each part works' },
  ] },
  { group: 'Your assistant', pages: [
    { id: 'brief', label: 'Morning brief', hint: 'What needs you today, on one page' }, { id: 'meetings', label: 'Meetings', hint: 'What comes next, and who waits for an answer' }, { id: 'follow-ups', label: 'Follow-ups', hint: 'What you promised, and what you still wait for' },
    { id: 'documents', label: 'Documents', hint: 'What it wrote for you' }, { id: 'my-rules', label: 'My rules', hint: 'What it may do alone, and when it asks' }, { id: 'writing-style', label: 'Writing style', hint: 'How your drafts sound' }, { id: 'important-people', label: 'Important people', hint: 'It always asks before anything that involves them' },
    { id: 'approvals', label: 'Needs you', hint: 'What waits for your yes, and what you decided' },
  ] },
  { group: 'Company', pages: [
    { id: 'people', label: 'People and roles', hint: 'Who can use Lumenar', admin: true, company: true }, { id: 'connections', label: 'Connections', hint: 'What the company has connected', admin: true, company: true }, { id: 'policies', label: 'Policies', hint: 'What every agent has to keep to', admin: true },
    { id: 'rules', label: 'Data rules', hint: 'What is held back from the AI', admin: true }, { id: 'audit', label: 'Audit log', hint: 'What agents and people did', admin: true }, { id: 'setup', label: 'Checklist', hint: 'What to look at once', admin: true, company: true },
  ] },
  { group: 'Platform', pages: [
    { id: 'engines', label: 'Engines', hint: 'The models, and whether they answer', admin: true, operator: true }, { id: 'usage', label: 'Usage', hint: 'What the models cost', admin: true, operator: true }, { id: 'requests', label: 'Requests', hint: 'Every call to a model', admin: true, operator: true }, { id: 'keys', label: 'API keys', hint: 'For your own software', admin: true, operator: true },
  ] },
]
export const pageOf = (id: string) => DIRECTORY.flatMap((g) => g.pages).find((p) => p.id === id)
const settings = ['preferences', 'my-connections', 'privacy', 'my-rules', 'writing-style', 'important-people', 'setup', 'people'], consoles = ['connections', 'policies', 'rules', 'audit', 'engines', 'usage', 'requests', 'keys']
/** Their address starts with /settings/. */
export const isSettings = (r: string) => settings.includes(r)
/** Admin pages with an address of their own. */
export const isConsole = (r: string) => consoles.includes(r)
export const ROLES = ['Sales', 'Finance', 'Support', 'Operations', 'Something else']
