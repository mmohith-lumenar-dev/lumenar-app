import type { App, Source, State, Template } from './types'

export const DAYS=[{v:'Monday',l:'Every Monday'},{v:'Tuesday',l:'Every Tuesday'},{v:'Wednesday',l:'Every Wednesday'},{v:'Thursday',l:'Every Thursday'},{v:'Friday',l:'Every Friday'},{v:'Every weekday',l:'Every weekday'}];
export const SOURCES=['Sales 2026 sheet','Invoices sheet','Support tickets (2026)','Stock sheet','HubSpot'];
export const TEAMS=['Sales team (8)','Support team (5)','Finance team (4)','each customer','Just me'];
export const SRC: Record<string, Source>={
 'Sales 2026 sheet':{topic:'sales brief',about:"last week's sales",held:['Customer email'],rule:'Personal data',rows:214,skip:2,total:48200,facts:'£48,200 this week, £45,470 last week',
  past:['Sales were up 6% on last week. The West region led again. Two big orders moved to next week.','Sales were up 3% on the week before. Two new customers in the West.','Sales were flat on the week before. The North had its best week since October.'],
  odd:{n:'A week with no sales',q:'There would be nothing to report. What should happen?',o:['Send nothing','Tell me instead']},cols:['Region','Order','Customer email'],data:[['West','£2,400'],['North','£860'],['West','£1,150']]},
 'Invoices sheet':{topic:'invoice reminders',about:'invoices over 30 days late',held:['Bank account number'],rule:'Financial account numbers',rows:96,skip:1,total:61400,facts:'3 invoices over 30 days late, £4,120 in total',
  past:['Hello, a quick reminder that invoice INV-1043 for £2,400 was due on Nov 15. Reply to this email if you have already paid. Thank you!','Hello, a quick reminder that invoice INV-1032 for £980 was due on Nov 11. Reply to this email if you have already paid. Thank you!','Hello, a quick reminder that invoice INV-1029 for £860 was due on Nov 2. Reply to this email if you have already paid. Thank you!'],
  odd:{n:'A customer with no email address',q:"The reminder can't be delivered. What should happen?",o:['Skip them and tell me','Stop and ask me']},cols:['Invoice','Amount','Bank account number'],data:[['INV-1043','£2,400'],['INV-1051','£860'],['INV-1058','£860']]},
 'Support tickets (2026)':{topic:'support digest',about:"yesterday's support tickets",held:['Customer phone'],rule:'Personal data',rows:48,skip:3,facts:'48 tickets, 41 solved',
  past:['48 tickets, 41 solved. Most common: login problems (12). Two customers have waited over 24 hours.','47 tickets, 44 solved. Most common: password resets (9).','52 tickets, 45 solved. Most common: late deliveries (14).'],
  odd:{n:'A day with no tickets',q:'There would be nothing to report. What should happen?',o:['Send nothing','Tell me instead']},cols:['Ticket','Problem','Customer phone'],data:[['#8812','Login'],['#8813','Late delivery'],['#8815','Login']]},
 'Stock sheet':{topic:'stock check',about:'items running low',held:[],rule:'',rows:310,skip:0,facts:'4 of 310 items are below minimum',
  past:['4 items are below minimum: A4 paper, black toner, USB-C cables and medium shipping boxes.','2 items are below minimum: black toner and USB-C cables.','1 item is below minimum: A4 paper.'],
  odd:{n:'A week when nothing is low',q:'There would be nothing to list. What should happen?',o:['Send nothing','Say everything is fine']},cols:['Item','In stock','Minimum'],data:[['A4 paper','12','40'],['Black toner','2','6'],['USB-C cables','5','20']]},
 'HubSpot':{topic:'leads digest',about:'new leads',held:['Personal phone'],rule:'Personal data',rows:37,skip:4,facts:'12 new leads, 3 from large companies',
  past:['12 new leads yesterday. 3 are from companies with over 500 people, and Acme Logistics asked for a demo.','8 new leads. 1 asked for a call back.','10 new leads. Most came from the autumn webinar.'],
  odd:{n:'A day with no new leads',q:'There would be nothing to report. What should happen?',o:['Send nothing','Tell me instead']},cols:['Company','Size','Personal phone'],data:[['Acme Logistics','1,200'],['Bright Foods','640'],['Nova Co','45']]}
};
export const GEN: Source={topic:'numbers brief',about:'your numbers',held:[],rule:'',rows:120,skip:0,facts:'',past:['Here is the summary of last week.','Here is the summary of the week before.','Here is an earlier summary.'],odd:{n:'A week with no data',q:'What should happen?',o:['Send nothing','Tell me instead']},cols:['Item','Value'],data:[]};
export const COS=['Acorn Print','Beacon Dental','Birch & Co','Bright Foods','Calder Tools','Cedar Homes','Corner Bakery','Delta Freight','Elm Studio','Fern Travel','Glenmore','Harbour Cafe','Hill Farm','Indigo Media','Juniper Spa','Kestrel IT','Lakeside Gym','Maple Toys','Mill Lane','Oak Street','Orchard Vets','Pine Office','Quay Books','River Cycles','Stone Bros','Tide Surf','Vale Energy','Willow Care'];
export const SUG="Every Monday at 9, pull last week's sales from the Sales 2026 sheet, write a short summary and email it to my team.";
export const TPL: {role:string;items:Template[]}[]=[
 {role:'Sales',items:[{n:'Weekly sales summary',r:"Every Monday at 9, pull last week's sales, write a short summary and email it to my team."},{n:'New leads digest',r:'Every weekday at 8, list new leads from HubSpot and send them to me.'}]},
 {role:'Finance',items:[{n:'Chase overdue invoices',r:'Every weekday at 10, find invoices over 30 days overdue and email each customer a polite reminder.'},{n:'Friday cash summary',r:'Every Friday at 4, read the invoices sheet, write a short summary of what came in and email it to the finance team.'}]},
 {role:'Support',items:[{n:'Daily support digest',r:"Every weekday at 8, summarise yesterday's support tickets and email it to the support team."}]},
 {role:'Operations',items:[{n:'Weekly stock check',r:'Every Friday at 3, check the stock sheet for items below minimum and email the list to me.'}]}
];
/** Starting points, with the kind of work each suits. The first four are shown to everyone else. */
export const STARTS: [title: string, request: string, role: string][] = [
  ['Send a weekly sales summary', SUG, 'Sales'],
  ['Chase late invoices', 'Every weekday at 10, find invoices over 30 days overdue and email each customer a polite reminder.', 'Finance'],
  ['Sum up support tickets', "Every weekday at 8, summarise yesterday's support tickets and send it to me.", 'Support'],
  ['List new leads each morning', 'Every weekday at 8, list new leads from HubSpot and send them to me.', 'Sales'],
  ['Warn me when stock is low', 'Every Friday at 3, check the stock sheet for items below minimum and email the list to me.', 'Operations'],
]
export const ROLES = ['Sales', 'Finance', 'Support', 'Operations', 'Something else']
/* Sample history is dated from today, so "Today", the log and the run list always agree. */
const fmt = (d: Date) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
const day = (n: number) => fmt(new Date(Date.now() + n * 864e5))
const ago = (min: number) => new Date(Date.now() - min * 6e4).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
const monday = (n: number) => { const d = new Date(); d.setDate(d.getDate() - (((d.getDay() + 6) % 7) || 7) - 7 * n); return fmt(d) }

export const seed = (): State => ({
 signedIn:false,me:'Jordan Lee',viewAs:'admin',theme:'System',side:true,
 tabs:[],settings:'preferences',agentTab:{},sel:null,decided:false,justOn:null,hold:null,pausedAll:null,
 limits:{people:20,outside:true},allowed:['orders@brightpaper.example'],drafts:[],
 agents:[
  {id:'sales',name:'Monday sales brief',owner:'Jordan Lee',status:'live',day:'Monday',time:'09:00',source:'Sales 2026 sheet',team:'Sales team (8)',sends:true,write:'Write a short summary',odd:'Send nothing',model:'Automatic',extra:[],always:null,learn:'offer',edits:3,v:3,
   versions:[{v:3,when:'Dec 11, 16:02',note:'Added the West region breakdown',by:'Jordan Lee'},{v:2,when:'Nov 27, 11:40',note:'Moved to 09:00',by:'Jordan Lee'},{v:1,when:'Nov 2, 10:15',note:'First version',by:'Jordan Lee'}],
   share:[{n:'Priya Nair',r:'Approver'},{n:'Sam Patel',r:'Viewer'}],
   runs:[{when:`Today ${ago(20)}, run by hand`,ok:true,sum:'Waiting for approval',read:'Read 214 rows from Sales 2026 sheet',skip:2,rule:'Personal data',wrote:'Sales were up 6% on last week. The West region led again.',appr:'Waiting',sent:'Not yet'},
    {when:`Mon ${monday(0)}, 09:00`,ok:true,sum:'Sent after approval',read:'Read 209 rows from Sales 2026 sheet',skip:2,rule:'Personal data',wrote:'Sales were up 3% on last week. Two new customers in the West.',appr:'Approved by Priya Nair at 09:12',sent:'Sent to Sales team (8)'},
    {when:`Mon ${monday(1)}, 09:00`,ok:true,sum:'Sent with edits',read:'Read 201 rows from Sales 2026 sheet',skip:1,rule:'Personal data',wrote:'Sales were flat on last week.',appr:'Approved by Jordan Lee with edits',sent:'Sent to Sales team (8)'}]},
  {id:'inv',name:'Overdue invoice reminders',owner:'Jordan Lee',status:'live',day:'Every weekday',time:'10:00',source:'Invoices sheet',team:'each customer',sends:true,write:'Write a polite reminder for each',odd:'Send nothing',model:'Automatic',extra:[],always:null,learn:'none',edits:2,v:1,
   versions:[{v:1,when:'Dec 1, 09:30',note:'First version',by:'Jordan Lee'}],share:[{n:'Ravi Menon',r:'Approver'}],
   runs:[{when:`Today ${ago(60)}, run by hand`,ok:true,sum:'Waiting for approval',read:'Read 96 rows from Invoices sheet',skip:1,rule:'Financial account numbers',wrote:'30 reminders, including Acme Ltd and Nova Co',appr:'Waiting',sent:'Not yet'},
    {when:'Yesterday 10:00',ok:true,sum:'Sent after approval',read:'Read 95 rows from Invoices sheet',skip:1,rule:'Financial account numbers',wrote:'Reminders for INV-1032 and INV-1040',appr:'Approved by Jordan Lee at 10:20',sent:'Sent to 2 customers'}]},
  {id:'stock',name:'Weekly stock check',owner:'Jordan Lee',status:'live',day:'Friday',time:'15:00',source:'Stock sheet',team:'Operations team (6)',sends:true,write:'Write a short list',odd:'Send nothing',model:'Automatic',extra:['orders@northwind.example'],always:null,learn:'none',edits:0,v:1,onlyIf:{f:'rows',op:'more than',v:0},custom:{onlyIf:'Ravi Menon'},
   versions:[{v:1,when:'Dec 4, 11:05',note:'First version',by:'Jordan Lee'}],share:[],
   runs:[{when:`Today ${ago(10)}, run by hand`,ok:true,sum:'Not sent: blocked by a company rule',read:'Read 310 rows from Stock sheet',skip:0,rule:'',wrote:'4 items are below minimum: A4 paper, black toner, USB-C cables and medium shipping boxes.',appr:'Waiting',sent:'Not yet'}]},
  {id:'sup',name:'Daily support digest',owner:'Jordan Lee',status:'failed',day:'Every weekday',time:'08:00',source:'Support tickets 2026',team:'Support team (5)',sends:true,write:'Write a short summary',odd:'Send nothing',model:'Automatic',extra:[],always:{to:'Support team (5)',until:day(13)},learn:'none',edits:0,v:2,
   fail:{msg:"Couldn't find the 'Support tickets 2026' sheet. It may have been renamed.",tries:'Tried 3 times today: 08:00, 08:05 and 08:15',tech:'sheet_not_found · source=Company Drive · path=/Support/Support tickets 2026'},
   versions:[{v:2,when:'Nov 20, 15:10',note:`Allowed to send to the Support team until ${day(13)}`,by:'Jordan Lee'},{v:1,when:'Nov 18, 09:00',note:'First version',by:'Jordan Lee'}],share:[{n:'Ana Costa',r:'Viewer'}],
   runs:[{when:'Today 08:00',ok:false,sum:'Failed after 3 tries',err:"Couldn't find the 'Support tickets 2026' sheet.",tries:'08:00, 08:05, 08:15'},
    {when:'Yesterday 08:00',ok:true,sum:'Sent, already allowed',read:'Read 47 rows from Support tickets 2026',skip:3,rule:'Personal data',wrote:'47 tickets, 44 solved. Most common: password resets (9).',appr:'Not needed: already allowed',sent:'Sent to Support team (5)'}]}
 ],
 approvals:[
  {id:'a1',ag:'sales',q:'Email this summary to 8 people?',team:'Sales team (8)',extra:[],body:SRC['Sales 2026 sheet'].past[0],facts:'£48,200 this week, £45,470 last week',odd:['Priya Nair and Sam Patel have never received this before.'],wait:'20 min',st:'waiting'},
  {id:'a2',ag:'inv',q:'Send 30 invoice reminders?',team:'30 customers',extra:[],body:'',wait:'1 h',st:'waiting',items:[
   {n:'Acme Ltd',amt:'£24,000',to:'accounts@acme.example',odd:'This amount is 10 times their usual invoice.',body:'Hello Acme Ltd, a quick reminder that invoice INV-1051 for £24,000 was due on Nov 14. Reply to this email if you have already paid. Thank you!'},
   {n:'Nova Co',amt:'£860',to:'pay@nova-co.example',odd:'Their email address changed yesterday.',body:'Hello Nova Co, a quick reminder that invoice INV-1058 for £860 was due on Nov 16. Reply to this email if you have already paid. Thank you!'},
   ...COS.map((n,i)=>{const amt='£'+(180+i*137%1900).toLocaleString('en-GB');return {n,amt,late:31+i*7%25,body:`Hello ${n}, a quick reminder that your invoice for ${amt} is overdue. Reply to this email if you have already paid. Thank you!`}})]},
  {id:'a3',ag:'stock',q:'Email the stock list to 7 people?',team:'Operations team (6)',extra:['orders@northwind.example'],body:SRC['Stock sheet'].past[0],wait:'10 min',st:'waiting'},
  {id:'a0',ag:'inv',q:'Send 2 reminder emails to customers?',team:'2 customers',extra:[],body:'Hello, a quick reminder that invoice INV-1029 for £860 was due on Nov 2.',wait:'',st:'expired',note:`Expired ${day(-6)} at 13:00 with no answer. Nothing was sent.`}
 ],
 results:[{ag:'inv',when:'Yesterday 10:20',text:'2 reminders sent after your approval.'},{ag:'sales',when:'Mon 09:12',text:'Sales were up 3% on last week. Two new customers in the West.'},{ag:'sup',when:'Yesterday 08:02',text:'47 tickets, 44 solved. Most common: password resets (9).'}],
 people:[{n:'Jordan Lee',r:'Admin',via:'Single sign-on'},{n:'Ravi Menon',r:'Admin',via:'Single sign-on'},{n:'Priya Nair',r:'Member',via:'Domain auto-join'},{n:'Sam Patel',r:'Member',via:'Domain auto-join'},{n:'Ana Costa',r:'Member',via:'Invite'}],
 conns:[
  {id:'c-drive',app:'drive',owner:'company',tools:['Find files','Read sheets'],st:'on'},
  {id:'c-mail',app:'mail',owner:'company',tools:['Send email'],st:'on'},
  {id:'c-zendesk',app:'zendesk',owner:'company',tools:['Read tickets'],st:'on'},
  {id:'c-pdf',app:'pdf',owner:'company',tools:['Read PDFs'],st:'on'},
  {id:'c-orders',app:'orders',owner:'company',tools:['Look up orders','Check deliveries'],st:'on'},
 ],
 mcp:[],approved:{pdf:['Read PDFs'],rates:['Convert amounts'],orders:['Look up orders','Check deliveries','Create orders']},
 asks:[{id:'q1',app:'hubspot',who:'Priya Nair',why:'a new leads digest',st:'waiting'}],
 auth:null,authSaid:null,role:'',tour:{seen:false,at:null,tip:null,done:[]},
 rules:[{n:'Personal data',d:'Emails, phone numbers and home addresses linked to a person',on:true},{n:'Financial account numbers',d:'Bank accounts, card numbers and IBANs',on:true},{n:'HR',d:'Salaries, reviews and health notes',on:true}],
 custom:[{c:'Customer email',s:'Sales 2026 sheet'},{c:'Salary',s:'Any source'}],
 policies:{send:'Ask',del:'Block',spend:'Ask',share:'Ask',advanced:false,always:true,remind:'2 hours',expire:'1 working day',backup:'Ravi Menon',personal:true},
 hw:'2 × NVIDIA L40S GPUs, 48 GB each',
 models:[{n:'Fast',d:'Small open model, about 8B. Quick, light jobs.',on:true},{n:'Balanced',d:'Medium open model, about 32B. Good for most everyday work.',on:true},{n:'Deep',d:'Large open model, about 70B. Careful, longer work. Uses both GPUs.',on:false}],
 gpu:[{n:'GPU 1 use',v:62},{n:'GPU 2 use',v:18},{n:'GPU memory',v:47},{n:'Disk',v:31}],
 autojoin:true,
 exc:[{id:'e1',who:'Sam Patel',ag:'Payroll check',rule:'HR: Salary column',why:'I need totals per team for the budget review, not names.',st:'waiting'}],
 setup:[{n:'Health check',st:'Done',go:'health'},{n:'Sign-in and domain',st:'Done',go:'people'},{n:'Connect company sources',st:'Done',go:'connections'},{n:'Data held back',st:'Safe defaults on',go:'rules'},{n:'What agents may do',st:'Safe defaults on',go:'policies'},{n:'Allowed models',st:'Safe defaults on',go:'models'},{n:'Invite people',st:'Not started',go:'people'}],
 notify:{appr:{email:true,slack:true,teams:false},fail:{email:true,slack:false,teams:false},res:{email:false,slack:false,teams:false},digest:true,from:'19:00',to:'08:00'},
 teamT:[{n:'Weekly pipeline review',by:'Priya Nair',r:'Every Friday at 3, list deals that moved stage this week from HubSpot and email it to the sales team.'}],
 audit:[
  {t:`${day(0)}, ${ago(60)}`,who:'Overdue invoice reminders',type:'Approval',text:'Asked before emailing 30 customers'},
  {t:`${day(0)}, ${ago(60)}`,who:'Overdue invoice reminders',type:'Held back',text:'1 row skipped (Financial account numbers)'},
  {t:`${day(0)}, ${ago(20)}`,who:'Monday sales brief',type:'Approval',text:'Asked before emailing Sales team (8)'},
  {t:`${day(0)}, 08:15`,who:'Daily support digest',type:'Run',text:"Failed after 3 tries: sheet 'Support tickets 2026' not found"},
  {t:`${day(-2)}, 14:20`,who:'Priya Nair',type:'Agent change',text:'Asked an admin to connect HubSpot'},
  {t:`${monday(0)}, 09:12`,who:'Priya Nair',type:'Approval',text:'Approved: Monday sales brief to Sales team (8)'},
  {t:`${monday(0)}, 09:00`,who:'Monday sales brief',type:'Held back',text:'2 rows skipped (Personal data)'},
  {t:`${day(-6)}, 13:00`,who:'Overdue invoice reminders',type:'Approval',text:'Expired with no answer. Nothing was sent.'},
  {t:`${day(-7)}, 16:02`,who:'Jordan Lee',type:'Agent change',text:'Published Monday sales brief version 3'}
 ]
})

/** Who is in each team, so an approval can show exactly who gets a message. */
const P = (...n: string[]) => n.map((x) => `${x} <${x.toLowerCase().replace(' ', '.')}@company.com>`)
export const MEMBERS: Record<string, string[]> = {
  'Sales team (8)': P('Priya Nair', 'Sam Patel', 'Tom Reid', 'Lena Fischer', 'Omar Haddad', 'Grace Kim', 'Ben Wright', 'Marta Silva'),
  'Support team (5)': P('Ana Costa', 'Joe Turner', 'Mina Cho', 'Luca Rossi', 'Ella Brown'),
  'Finance team (4)': P('Ravi Menon', 'Kate Doyle', 'Noah Weiss', 'Iris Lund'),
  'Operations team (6)': P('Dev Shah', 'Hugo Martin', 'Ruth Adams', 'Finn Moore', 'Zoe Clark', 'Ali Khan'),
}

export type SettingsPage = { id: string; label: string; admin?: boolean }
export const SETTINGS: { group: string; pages: SettingsPage[] }[] = [
  { group: 'You', pages: [{ id: 'preferences', label: 'Preferences' }, { id: 'my-connections', label: 'My connections' }] },
  { group: 'Setup', pages: [{ id: 'setup', label: 'Checklist', admin: true }, { id: 'connections', label: 'Connections', admin: true }, { id: 'models', label: 'Models', admin: true }, { id: 'people', label: 'People and roles', admin: true }] },
  { group: 'Safety', pages: [{ id: 'policies', label: 'What agents may do', admin: true }, { id: 'rules', label: 'Data held back', admin: true }, { id: 'exceptions', label: 'Exceptions', admin: true }, { id: 'pause', label: 'Pause all', admin: true }] },
  { group: 'Activity', pages: [{ id: 'audit', label: 'Audit log', admin: true }, { id: 'health', label: 'System health', admin: true }] },
]

/* ---------- what an agent can be connected to ---------- */
const look = (...n: string[]) => n.map((x) => ({ n: x, does: 'look' as const }))
export const APPS: App[] = [
  { id: 'drive', n: 'Company Drive', kind: 'app', what: 'Sheets and files your company shares', here: true, auth: 'sign-in', tools: [...look('Find files', 'Read sheets'), { n: 'Edit sheets', does: 'change' }, { n: 'Delete files', does: 'change', rule: 'del' }] },
  { id: 'mail', n: 'Microsoft 365 email', kind: 'app', what: 'Sends messages, and reads them if you allow it', here: false, auth: 'sign-in', tools: [...look('Read messages'), { n: 'Send email', does: 'change', rule: 'send' }] },
  { id: 'calendar', n: 'Microsoft 365 calendar', kind: 'app', what: 'Meetings and free time', here: false, auth: 'sign-in', tools: [...look('See events'), { n: 'Create events', does: 'change', rule: 'send' }] },
  { id: 'hubspot', n: 'HubSpot', kind: 'app', what: 'Leads, deals and contacts', here: false, auth: 'sign-in', tools: [...look('Read leads', 'Read deals'), { n: 'Update records', does: 'change' }] },
  { id: 'zendesk', n: 'Zendesk', kind: 'app', what: 'Support tickets', here: false, auth: 'sign-in', tools: [...look('Read tickets'), { n: 'Reply to tickets', does: 'change', rule: 'send' }] },
  { id: 'slack', n: 'Slack', kind: 'app', what: 'Channels and messages', here: false, auth: 'sign-in', tools: [...look('Read channels'), { n: 'Post messages', does: 'change', rule: 'send' }] },
  { id: 'pdf', n: 'PDF reader', kind: 'plugin', what: 'Lets an agent read PDF files', here: true, auth: 'none', tools: look('Read PDFs') },
  { id: 'rates', n: 'Exchange rates', kind: 'plugin', what: 'Converts amounts between currencies', here: true, auth: 'none', tools: look('Convert amounts') },
  { id: 'charts', n: 'Chart maker', kind: 'plugin', what: 'Adds a simple chart to a message', here: true, auth: 'none', tools: look('Draw charts') },
  { id: 'orders', n: 'Order system', kind: 'mcp', what: "Your company's own orders and deliveries", here: true, auth: 'key', host: 'orders.company.internal', tools: [...look('Look up orders', 'Check deliveries'), { n: 'Create orders', does: 'change', rule: 'spend' }, { n: 'Cancel orders', does: 'change', rule: 'del' }] },
  { id: 'notion', n: 'Notion', kind: 'mcp', what: 'Pages and notes', here: false, auth: 'sign-in', host: 'mcp.notion.com', tools: [...look('Search pages', 'Read pages'), { n: 'Create pages', does: 'change' }] },
]
/** Which app each kind of data lives in, and the one tool needed to read it. */
export const SOURCE_APP: Record<string, string> = { 'Sales 2026 sheet': 'drive', 'Invoices sheet': 'drive', 'Support tickets (2026)': 'drive', 'Stock sheet': 'drive', HubSpot: 'hubspot' }
export const READS: Record<string, string> = { drive: 'Read sheets', hubspot: 'Read leads' }
