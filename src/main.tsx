import { QueryClientProvider } from '@tanstack/react-query'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { report, setTransport } from './api/client'
import { setDemo } from './api/demo'
import { client } from './api/queries'
import icon from './assets/lumenar-icon.svg'
import { Crash } from './shell/Boot'
import './styles.css'

// Set here so the exported page stays one file.
document.head.append(Object.assign(document.createElement('link'), { rel: 'icon', type: 'image/svg+xml', href: icon }))

// Bugs outside the drawing of a page: a click handler, a timer, a promise nobody caught.
addEventListener('error', (e) => report(e.error ?? e.message))
addEventListener('unhandledrejection', (e) => report(e.reason))

async function start() {
  if (__MOCK__) {
    const { handle, mock } = await import('./mock/server')
    setTransport((r) => (__GATEWAY__ && /\/inferstack\/(stats|ledger|health|models)/.test(r.url) ? fetch(r) : handle(r)))
    setDemo(mock)
    // In the browser console: lumenar.cause('offline'), 'server_error', 'rate_limited', 'forbidden', 'slow', 'engine_down', 'send_fails', 'not_built', 'no_chats', 'may_join', 'on_my_own' or 'none'.
    Object.assign(globalThis, { lumenar: mock })
  }
  createRoot(document.getElementById('app')!).render(<Crash><QueryClientProvider client={client}><App /></QueryClientProvider></Crash>)
}
void start()
