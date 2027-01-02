/* For the browser tests only: a server that knows who is signed in and nothing else, which is where a real one starts.
   Everything else answers 404. Not a reference for the real one: it keeps no sessions and checks no accounts. */
import { createServer } from 'node:http'

const ME = {
  id: 'p1', name: 'Test Person', email: 'test.person@company.com', role: 'admin', job: null, onboarded: false, company: { name: 'Sample company', domain: 'company.com' },
  notifications: { approval: ['email'], stopped: ['email'], result: [], weekly_digest: false, quiet_from: '19:00', quiet_to: '08:00' },
}
const cookie = (rest) => `lumenar_session=${rest}; Path=/; HttpOnly; SameSite=Lax`
const no = (res, status, code, message) => res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error: { code, message } }))

createServer((req, res) => {
  const { pathname, searchParams } = new URL(req.url, 'http://localhost'), call = `${req.method} ${pathname}`
  if (pathname === '/') return res.end('ready')
  if (call === 'GET /api/app/auth/mock/start') {
    const to = searchParams.get('return_to') ?? '/'
    return res.writeHead(302, { Location: /^\/(?![/\\])/.test(to) ? to : '/', 'Set-Cookie': cookie('test') }).end()
  }
  // Codes are off, unless a test sets the cookie `codes`. The right code is 123456.
  const codes = /\bcodes=on\b/.test(req.headers.cookie ?? '')
  if (call === 'GET /api/app/auth/ways') return res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ google: true, microsoft: false, email_code: codes }))
  if (codes && call.startsWith('POST /api/app/auth/email') && req.headers['x-lumenar-app'] === '1') {
    let text = ''
    req.on('data', (d) => { text += d }).on('end', () => {
      const { email, code } = JSON.parse(text)
      if (pathname.endsWith('/email')) return email.includes('@') ? res.writeHead(202, { 'Content-Type': 'application/json' }).end('{"expires_in":600}') : no(res, 422, 'invalid', 'Enter your work email, for example sam@company.com.')
      return code.replace(/\s/g, '') === '123456' ? res.writeHead(204, { 'Set-Cookie': cookie('test') }).end() : no(res, 422, 'invalid', "That code isn't right, or it has expired. Check it, or ask for a new one.")
    })
    return
  }
  if (!/\blumenar_session=test\b/.test(req.headers.cookie ?? '')) return no(res, 401, 'signed_out', 'Sign in to carry on.')
  if (req.method !== 'GET' && req.headers['x-lumenar-app'] !== '1') return no(res, 403, 'forbidden', 'This request did not come from the app.')
  if (call === 'GET /api/app/me') return res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(JSON.stringify(ME))
  if (call === 'POST /api/app/auth/logout') return res.writeHead(204, { 'Set-Cookie': cookie('; Max-Age=0') }).end()
  no(res, 404, 'not_found', 'Not Found')
}).listen(5294)
