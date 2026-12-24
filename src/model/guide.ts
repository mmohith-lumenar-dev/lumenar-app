/** Where a stop or a "Show me" takes you, and which marked part of the page it points at (see data-tour in the screens). */
export type Place = { to: string; at: string; practice?: 'connect' | 'plan' | 'test' | 'ready' | 'advanced'; tab?: string; sel?: 'single' | 'group' }
/** `small` is for phones: another mark to point at, or other words, where the usual ones don't fit a small screen. */
export type Stop = { title: string; text: string; place: Place; small?: { at?: string; text?: string } }

const practice = (kind: Place['practice'], at: string): Place => ({ to: 'draft-practice', at, practice: kind })
/** Five stops, because long tours are abandoned. The Guide has the detail. */
export const TOUR: Stop[] = [
  { title: 'Say what should be done', text: "Type the job the way you'd ask a colleague, or tap a starting point and change the words. Nothing runs yet.", place: { to: 'home', at: 'composer' } },
  { title: 'Connect what it needs', text: 'This is a practice agent. You see which apps it needs, whose account it uses, and what it may do. Connect anything missing right here.', place: practice('connect', 'connect') },
  { title: 'See it tested', text: 'It runs on your last three weeks and one odd case. You read the exact messages. Nothing is sent until you turn it on.', place: practice('test', 'tests') },
  { title: 'Give your yes', text: 'Agents ask here before they send anything. Read what is unusual first, then decide. After you send, you have 20 seconds to undo.', place: { to: 'approvals', at: 'detail', sel: 'single' }, small: { at: 'decision' } },
  { title: 'Find your way back', text: 'The Guide explains every feature and takes you to it. Press Ctrl and K to search for anything.', place: { to: 'home', at: 'guide' }, small: { text: 'The Guide is in this menu. It explains every feature and takes you to it. Tap the magnifying glass to search for anything.' } },
]

export type Topic = { id: string; group: 'Build' | 'Decide' | 'Look after' | 'Advanced' | 'Admin'; title: string; how: [string, string, string]; place: Place; only?: 'admin' | 'advanced' }
export const GUIDE: Topic[] = [
  { id: 'describe', group: 'Build', title: 'Describe a job', how: ['Open Home, or choose the plus beside Agents.', "Type what should be done, the way you'd ask a colleague.", 'Choose "Show me the steps". Nothing runs yet.'], place: { to: 'home', at: 'composer' } },
  { id: 'connect', group: 'Build', title: 'Connect apps', how: ['The second step lists what this agent needs.', 'Choose Connect, pick whose account, and sign in.', 'You come straight back to the same agent.'], place: practice('connect', 'connect') },
  { id: 'permissions', group: 'Build', title: 'Choose what it may do', how: ['Open Permissions on any connected app.', 'Switch single tools on or off for this agent.', 'Anything that makes changes starts off, and always asks first.'], place: practice('connect', 'permissions') },
  { id: 'answer', group: 'Build', title: 'Answer and change the plan', how: ['Answer the questions at the bottom, one at a time.', 'Tap any marked word in the plan to change it.', 'Or say it in words, like "make it Tuesdays".'], place: practice('plan', 'plan') },
  { id: 'test', group: 'Build', title: 'Test it safely', how: ['Choose "Test it safely".', 'Read what it would have sent in past weeks.', 'Answer the odd case at the end.'], place: practice('test', 'tests') },
  { id: 'turn-on', group: 'Build', title: 'Turn it on', how: ['The button works once the test and the odd case are done.', 'You see the date of the first run.', 'Pause or change it at any time.'], place: practice('ready', 'decision') },
  { id: 'yes', group: 'Decide', title: 'Give your yes', how: ['Open the Inbox and pick a question.', 'Read what is unusual, then the message and who gets it.', 'Send it, or choose "Don\'t send" and say why.'], place: { to: 'approvals', at: 'detail', sel: 'single' } },
  { id: 'edit', group: 'Decide', title: 'Edit before it goes', how: ['Choose "Edit first" on any question.', 'Change the words. Your changes are marked.', 'Send your version instead of the draft.'], place: { to: 'approvals', at: 'decision', sel: 'single' } },
  { id: 'group', group: 'Decide', title: 'Review many at once', how: ['Look at the unusual ones first. Each is decided alone.', 'Check the example for the routine ones.', 'Send the routine ones together. The button shows how many.'], place: { to: 'approvals', at: 'detail', sel: 'group' } },
  { id: 'undo', group: 'Decide', title: 'Undo a send', how: ['After you send, a bar appears at the bottom of every page.', 'Choose Undo within 20 seconds.', 'The question goes back to your Inbox. Nothing was sent.'], place: { to: 'approvals', at: 'decision', sel: 'single' } },
  { id: 'runs', group: 'Look after', title: 'Results and runs', how: ['Open an agent from the sidebar.', 'Results shows what it wrote. Runs shows every time it ran.', 'Open a run to see each step and who said yes.'], place: { to: 'agent-any', at: 'agent-tabs', tab: 'runs' } },
  { id: 'saw', group: 'Look after', title: 'See what the AI saw', how: ['Choose "What the AI saw" on a question, a test or a run.', 'The table shows the rows the AI received.', 'Held-back columns are named, but never shown.'], place: { to: 'approvals', at: 'saw', sel: 'single' } },
  { id: 'fix', group: 'Look after', title: 'Fix a stopped agent', how: ['A red mark means it stopped. Nothing was sent.', 'Choose Fix and check the suggested answer.', 'Test it again and turn it back on.'], place: { to: 'agent-stopped', at: 'agent-actions' } },
  { id: 'versions', group: 'Look after', title: 'Go back to an earlier version', how: ["Open the agent's Versions tab.", 'Compare shows what would change in the message.', 'Go back saves a new version, so nothing is lost.'], place: { to: 'agent-any', at: 'agent-tabs', tab: 'versions' } },
  { id: 'share', group: 'Look after', title: 'Share an agent', how: ["Open the agent's Sharing tab.", 'Choose a person and what they may do.', 'Or save it to the Library, so others can make their own copy.'], place: { to: 'agent-any', at: 'agent-tabs', tab: 'sharing' } },
  { id: 'library', group: 'Look after', title: 'Start from the Library', how: ['Open the Library and pick a job that already works.', 'Read its steps first.', 'Make your own copy and answer only what is yours.'], place: { to: 'templates', at: 'library' } },
  { id: 'advanced', group: 'Advanced', title: 'Open the details', how: ['Choose Advanced while you build or change an agent.', 'Edit instructions, conditions, tests and the model.', 'Every change needs a new test.'], place: practice('advanced', 'advanced'), only: 'advanced' },
  { id: 'checklist', group: 'Admin', title: 'Set Lumenar up', how: ['Open the Checklist in Settings.', 'Review the steps in any order.', 'Skipped steps keep their safe defaults.'], place: { to: 'setup', at: 'page' }, only: 'admin' },
  { id: 'policies', group: 'Admin', title: 'Decide what agents may do', how: ['Choose allow, ask first or block for each kind of action.', 'Set limits no approval can get past.', 'Add outside addresses that may be emailed.'], place: { to: 'policies', at: 'page' }, only: 'admin' },
  { id: 'rules', group: 'Admin', title: 'Hold data back from the AI', how: ['Switch on the kinds of data to protect.', 'Add single columns, like Salary.', 'Paste some text to try the rules.'], place: { to: 'rules', at: 'page' }, only: 'admin' },
  { id: 'plugins', group: 'Admin', title: 'Approve plugins and MCP servers', how: ['Open Connections in Settings.', 'Paste a link or pick a plugin, and read its tools.', 'Tick only what people may use, then approve.'], place: { to: 'connections', at: 'page' }, only: 'admin' },
  { id: 'people', group: 'Admin', title: 'Add people and roles', how: ['Invite someone by email.', 'Choose Admin or Member.', 'You see what a change means before you confirm.'], place: { to: 'people', at: 'page' }, only: 'admin' },
  { id: 'pause', group: 'Admin', title: 'Stop everything', how: ['Open Pause all and give a reason.', 'Every agent stops, and nothing waiting to go is sent.', 'Resume when you are ready.'], place: { to: 'pause', at: 'page' }, only: 'admin' },
  { id: 'audit', group: 'Admin', title: 'Read the audit log', how: ['Search, or filter by type.', 'Open an entry for the detail.', 'Copy the list as CSV.'], place: { to: 'audit', at: 'page' }, only: 'admin' },
]
