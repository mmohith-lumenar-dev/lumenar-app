import { expect, test } from 'vitest'
import { onlyOne, sendLabel } from './rules'
import { formedOf, noAdmin } from './store'

const person = (name: string, email: string, role = 'member', status = 'active') => ({ id: email, name, email, role, joined_through: 'domain', status }) as never
const to = (...extra: string[]) => ({ team_id: null, extra })
test('a message to one person names them, and never guesses a name', () => {
  const w = { teams: [{ id: 'me', name: 'Only me', kind: 'me' as const, members: [{ name: 'Jordan Lee', email: 'jordan@acme.example' }] }, { id: 't', name: 'Support', kind: 'team' as const, members: [{ name: 'Ana Ruiz', email: 'ana@acme.example' }] }, { id: 'c', name: 'Customers', kind: 'customers' as const, members: [] }], people: [person('Noor Aziz', 'Noor@acme.example'), person('Sam Patel', 'sam@acme.example'), person('Sam Cole', 'sam.cole@acme.example'), person('new@acme.example', 'new@acme.example', 'member', 'invited')] }
  expect(sendLabel(w, to('noor@acme.example'))).toBe('Send to Noor')
  expect(sendLabel(w, to('sam@acme.example'))).toBe('Send to Sam Patel')
  expect(sendLabel(w, to('new@acme.example'))).toBe('Send to new@acme.example')
  expect(sendLabel(w, to('noor@other.example'))).toBe('Send to noor@other.example')
  expect(sendLabel({ teams: w.teams }, to('noor@acme.example'))).toBe('Send to noor@acme.example')
  expect(sendLabel(w, { team_id: 't', extra: [] })).toBe('Send to Ana')
  expect(sendLabel(w, { team_id: 'me', extra: [] })).toBe('Send to me')
  expect(sendLabel(w, { team_id: 't', extra: ['noor@acme.example'] })).toBe('Send to 2 people')
  expect(sendLabel(w, { team_id: 'c', extra: [] })).toBe('Send to each customer')
  expect(sendLabel(w, to())).toBe('Approve')
  expect(onlyOne(w, to())).toBeNull()
})
test('a company without an admin is only said where the list shows it', () => {
  const me = (workspace?: object) => ({ id: 'p1', role: 'member', workspace }) as never
  const acme = { id: 'w', name: 'Acme', kind: 'company', domain: 'acme.example' }, none = [person('Noor Aziz', 'noor@acme.example')]
  expect(noAdmin({ me: me(acme), people: none, off: [] })).toBe("Acme has no admin yet. Lumenar's team sets up the first one.")
  expect(noAdmin({ me: me(acme), people: [...none, person('Ana Ruiz', 'ana@acme.example', 'admin')], off: [] })).toBeNull()
  expect(noAdmin({ me: me(acme), people: [], off: [] })).toBeNull()
  expect(noAdmin({ me: me(acme), people: none, off: ['people'] })).toBeNull()
  expect(noAdmin({ me: me({ ...acme, domain: null }), people: none, off: [] })).toBeNull()
  expect(noAdmin({ me: me(), people: none, off: [] })).toBeNull()
  expect([formedOf(me(acme)), formedOf(me({ ...acme, domain: null })), formedOf(me({ ...acme, kind: 'personal' })), formedOf(me())]).toEqual(['Acme', null, null, null])
})
