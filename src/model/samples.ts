/* Sample data. Used by the mock server, and by the practice agent of the tour, which never touches a real workspace. */
import type { Schemas } from '../api/client'

type Tool = { name: string; does: 'look' | 'change'; policy?: 'send' | 'delete' | 'spend' }
export type SampleApp = Omit<Schemas['App'], 'tools' | 'approved_tools'> & { tools: Tool[] }
export type Past = { past: string[]; facts: string | null; empty: { name: string; question: string; options: string[] } }

const people = (...n: string[]) => n.map((name) => ({ name, email: `${name.toLowerCase().replace(' ', '.')}@company.com` }))
export const TEAMS: Schemas['Team'][] = [
  { id: 't-sales', name: 'Sales team', kind: 'team', members: people('Priya Nair', 'Sam Patel', 'Tom Reid', 'Lena Fischer', 'Omar Haddad', 'Grace Kim', 'Ben Wright', 'Marta Silva') },
  { id: 't-support', name: 'Support team', kind: 'team', members: people('Ana Costa', 'Joe Turner', 'Mina Cho', 'Luca Rossi', 'Ella Brown') },
  { id: 't-finance', name: 'Finance team', kind: 'team', members: people('Ravi Menon', 'Kate Doyle', 'Noah Weiss', 'Iris Lund') },
  { id: 't-ops', name: 'Operations team', kind: 'team', members: people('Dev Shah', 'Hugo Martin', 'Ruth Adams', 'Finn Moore', 'Zoe Clark', 'Ali Khan') },
  { id: 't-customers', name: 'Each customer', kind: 'customers', members: [] },
  { id: 't-me', name: 'Just me', kind: 'me', members: people('Jordan Lee') },
]

const cols = (free: string[], held: string[] = []) => [...free.map((name) => ({ name, held: false })), ...held.map((name) => ({ name, held: true }))]
export const SOURCES: Schemas['Source'][] = [
  { id: 's-sales', name: 'Sales 2026 sheet', app_id: 'drive', read_tool: 'Read sheets', topic: "last week's sales", columns: cols(['Region', 'Order'], ['Customer email']), rows: 214, held_rows: 2, rule: 'Personal data', total: 48200, sample: [['West', '£2,400'], ['North', '£860'], ['West', '£1,150']] },
  { id: 's-invoices', name: 'Invoices sheet', app_id: 'drive', read_tool: 'Read sheets', topic: 'invoices over 30 days late', columns: cols(['Invoice', 'Amount'], ['Bank account number']), rows: 96, held_rows: 1, rule: 'Financial account numbers', total: 61400, sample: [['INV-1043', '£2,400'], ['INV-1051', '£860'], ['INV-1058', '£860']] },
  { id: 's-tickets', name: 'Support tickets (2026)', app_id: 'drive', read_tool: 'Read sheets', topic: "yesterday's support tickets", columns: cols(['Ticket', 'Problem'], ['Customer phone']), rows: 48, held_rows: 3, rule: 'Personal data', sample: [['#8812', 'Login'], ['#8813', 'Late delivery'], ['#8815', 'Login']] },
  { id: 's-stock', name: 'Stock sheet', app_id: 'drive', read_tool: 'Read sheets', topic: 'items running low', columns: cols(['Item', 'In stock', 'Minimum']), rows: 310, held_rows: 0, rule: null, sample: [['A4 paper', '12', '40'], ['Black toner', '2', '6'], ['USB-C cables', '5', '20']] },
  { id: 's-hubspot', name: 'HubSpot', app_id: 'hubspot', read_tool: 'Read leads', topic: 'new leads', columns: cols(['Company', 'Size'], ['Personal phone']), rows: 37, held_rows: 4, rule: 'Personal data', sample: [['Acme Logistics', '1,200'], ['Bright Foods', '640'], ['Nova Co', '45']] },
  { id: 'follow-ups', name: 'Follow-ups', app_id: 'mail', read_tool: 'Read messages', topic: "last week's follow-ups", columns: cols(['Follow-up', 'Type', 'Due']), rows: 6, held_rows: 0, rule: null, sample: [['Send Priya the new price list', 'You promised', '18 Dec'], ['Contract from Acme Logistics', 'Waiting on others', '21 Dec'], ['Book the room for January', 'You promised', '']] },
  { id: 'inbox', name: 'Inbox', app_id: 'mail', read_tool: 'Read messages', topic: 'the inbox', columns: cols(['Subject', 'From', 'Sorted as']), rows: 41, held_rows: 0, rule: null, sample: [['Budget for January', 'Ravi Menon', 'Needs you'], ['Can we move Thursday?', 'Sam Patel', 'Needs you'], ['Your parcel is on its way', 'City Post', 'Can wait']] },
  { id: 'calendar', name: 'Calendar', app_id: 'calendar', read_tool: 'See events', topic: "the next 7 days' meetings", columns: cols(['Meeting', 'Starts', 'Where']), rows: 9, held_rows: 0, rule: null, sample: [['Budget review', '28 Dec, 10:00', 'Room 2'], ['Call with Acme Logistics', '29 Dec, 14:00', 'Online'], ['Team lunch', '30 Dec, 12:30', 'Canteen']] },
]
const nothing = (name: string, second = 'Tell me instead') => ({ name, question: 'There would be nothing to report. What should happen?', options: ['Send nothing', second] })
export const PAST: Record<string, Past> = {
  's-sales': { facts: '£48,200 this week, £45,470 last week', empty: nothing('A week with no sales'), past: ['Sales were up 6% on last week. The West region led again. Two big orders moved to next week.', 'Sales were up 3% on the week before. Two new customers in the West.', 'Sales were flat on the week before. The North had its best week since October.'] },
  's-invoices': { facts: '3 invoices over 30 days late, £4,120 in total', empty: { name: 'A customer with no email address', question: "The reminder can't be delivered. What should happen?", options: ['Skip them and tell me', 'Stop and ask me'] }, past: ['Hello, a quick reminder that invoice INV-1043 for £2,400 was due on Nov 15. Reply to this email if you have already paid. Thank you!', 'Hello, a quick reminder that invoice INV-1032 for £980 was due on Nov 11. Reply to this email if you have already paid. Thank you!', 'Hello, a quick reminder that invoice INV-1029 for £860 was due on Nov 2. Reply to this email if you have already paid. Thank you!'] },
  's-tickets': { facts: '48 tickets, 41 solved', empty: nothing('A day with no tickets'), past: ['48 tickets, 41 solved. Most common: login problems (12). Two customers have waited over 24 hours.', '47 tickets, 44 solved. Most common: password resets (9).', '52 tickets, 45 solved. Most common: late deliveries (14).'] },
  's-stock': { facts: '4 of 310 items are below minimum', empty: nothing('A week when nothing is low', 'Say everything is fine'), past: ['4 items are below minimum: A4 paper, black toner, USB-C cables and medium shipping boxes.', '2 items are below minimum: black toner and USB-C cables.', '1 item is below minimum: A4 paper.'] },
  's-hubspot': { facts: '12 new leads, 3 from large companies', empty: nothing('A day with no new leads'), past: ['12 new leads yesterday. 3 are from companies with over 500 people, and Acme Logistics asked for a demo.', '8 new leads. 1 asked for a call back.', '10 new leads. Most came from the autumn webinar.'] },
  'follow-ups': { facts: '6 follow-ups, 2 past their date', empty: nothing('A week with no follow-ups'), past: ['6 follow-ups. You promised Priya the new price list, and Acme Logistics still owes you the contract.', '4 follow-ups. Two wait for an answer from Ravi.', '5 follow-ups. All were closed by Friday.'] },
  inbox: { facts: '41 emails, 5 need you', empty: nothing('A day with no new email'), past: ['5 emails need you. Ravi asks about the January budget, and Sam wants to move Thursday.', '3 emails need you. The most urgent is from Acme Logistics.', '4 emails need you. Two are about the office move.'] },
  calendar: { facts: '9 meetings in the next 7 days', empty: nothing('A week with no meetings'), past: ['9 meetings. The first is the budget review on Monday at 10:00.', '7 meetings. Wednesday is free.', '11 meetings. Tuesday has four in a row.'] },
}

const look = (...n: string[]): Tool[] => n.map((name) => ({ name, does: 'look' }))
const change = (name: string, policy?: Tool['policy']): Tool => ({ name, does: 'change', policy })
export const APPS: SampleApp[] = [
  { id: 'drive', name: 'Company Drive', kind: 'app', description: 'Sheets and files your company shares', on_your_servers: true, auth: 'sign_in', host: null, tools: [...look('Find files', 'Read sheets'), change('Edit sheets'), change('Delete files', 'delete')] },
  { id: 'mail', name: 'Microsoft 365 email', kind: 'app', description: 'Sends messages, and reads them if you allow it', on_your_servers: false, auth: 'sign_in', host: null, tools: [...look('Read messages'), change('Send email', 'send')] },
  { id: 'calendar', name: 'Microsoft 365 calendar', kind: 'app', description: 'Meetings and free time', on_your_servers: false, auth: 'sign_in', host: null, tools: [...look('See events'), change('Create events', 'send')] },
  { id: 'hubspot', name: 'HubSpot', kind: 'app', description: 'Leads, deals and contacts', on_your_servers: false, auth: 'sign_in', host: null, tools: [...look('Read leads', 'Read deals'), change('Update records')] },
  { id: 'zendesk', name: 'Zendesk', kind: 'app', description: 'Support tickets', on_your_servers: false, auth: 'sign_in', host: null, tools: [...look('Read tickets'), change('Reply to tickets', 'send')] },
  { id: 'slack', name: 'Slack', kind: 'app', description: 'Channels and messages', on_your_servers: false, auth: 'sign_in', host: null, tools: [...look('Read channels'), change('Post messages', 'send')] },
  { id: 'pdf', name: 'PDF reader', kind: 'plugin', description: 'Lets an agent read PDF files', on_your_servers: true, auth: 'none', host: null, tools: look('Read PDFs') },
  { id: 'rates', name: 'Exchange rates', kind: 'plugin', description: 'Converts amounts between currencies', on_your_servers: true, auth: 'none', host: null, tools: look('Convert amounts') },
  { id: 'charts', name: 'Chart maker', kind: 'plugin', description: 'Adds a simple chart to a message', on_your_servers: true, auth: 'none', host: null, tools: look('Draw charts') },
  { id: 'orders', name: 'Order system', kind: 'mcp', description: "Your company's own orders and deliveries", on_your_servers: true, auth: 'key', host: 'orders.company.internal', tools: [...look('Look up orders', 'Check deliveries'), change('Create orders', 'spend'), change('Cancel orders', 'delete')] },
  { id: 'notion', name: 'Notion', kind: 'mcp', description: 'Pages and notes', on_your_servers: false, auth: 'sign_in', host: 'mcp.notion.com', tools: [...look('Search pages', 'Read pages'), change('Create pages')] },
]
