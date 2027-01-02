/* Where the person is. Pages have short names inside the app and real addresses outside it. */
import { useSyncExternalStore } from 'react'
import { isConsole, isSettings } from './settings'

/** The one-file demo opens from disk or inside a frame, where only the part after # may change. */
const HASH = import.meta.env.MODE === 'demo'
const PATHS: Record<string, string> = { home: '/', 'new-agent': '/agents/new', settings: '/settings', approvals: '/approvals', agents: '/agents', brief: '/brief', meetings: '/meetings', 'follow-ups': '/follow-ups', documents: '/documents', ...(__LATER__ ? { templates: '/templates' } : {}), guide: '/docs', components: '/components' }
/** Addresses from before the pages were renamed. */
const OLD: Record<string, string> = { '/inbox': 'approvals', ...(__LATER__ ? { '/library': 'templates' } : {}), '/guide': 'guide' }
const KINDS: Record<string, string> = { chat: '/chats/', agent: '/agents/', draft: '/drafts/', connect: '/connect/' }

export function pathOf(r: string): string {
  const [, kind, id] = /^(chat|agent|draft|connect)-(.+)$/.exec(r) ?? []
  return kind ? KINDS[kind] + encodeURIComponent(id) : isSettings(r) ? `/settings/${r}` : isConsole(r) ? `/${r}` : (PATHS[r] ?? '/')
}
export function keyOf(path: string): string {
  const p = path.replace(/[?#].*$/, '').replace(/(.)\/+$/, '$1') || '/', fixed = Object.entries(PATHS).find(([, v]) => v === p)
  if (fixed) return fixed[0]
  if (OLD[p]) return OLD[p]
  if (isConsole(p.slice(1))) return p.slice(1)
  const [, kind, id] = /^\/(chats|agents|drafts|connect)\/([^/]+)$/.exec(p) ?? []
  try { if (kind) return `${{ chats: 'chat', agents: 'agent', drafts: 'draft', connect: 'connect' }[kind]}-${decodeURIComponent(id)}` } catch { return 'lost' }
  const page = /^\/settings\/([\w-]+)$/.exec(p)?.[1]
  return page && (isSettings(page) || isConsole(page)) ? page : 'lost'
}

const inPage = typeof location !== 'undefined', subs = new Set<() => void>()
const full = () => (!inPage ? '/' : HASH ? location.hash.slice(1) || '/' : location.pathname + location.search)
export const route = () => keyOf(full())
export const search = () => new URLSearchParams(full().split('?')[1] ?? '')
const changed = () => subs.forEach((f) => f())
/** Opens an address of this app. Anything else is a real page load. */
export function open(path: string, replace = false) {
  if (!inPage) return
  if (!path.startsWith('/')) return location.assign(path)
  if (path === full()) return
  if (HASH) { if (replace) history.replaceState(null, '', '#' + path); else location.hash = path } else history[replace ? 'replaceState' : 'pushState'](null, '', path)
  changed()
}
export const go = (r: string, replace = false) => open(pathOf(r), replace)
/** For a real link to a page of this app. A plain click moves inside the app; Ctrl, Shift or the middle button are left to the browser, so "open in a new tab" works. */
export const link = (r: string, onGo: (r: string) => void = go) => ({
  href: (HASH ? '#' : '') + pathOf(r),
  onClick: (e: { metaKey: boolean; ctrlKey: boolean; shiftKey: boolean; altKey: boolean; button: number; preventDefault: () => void }) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return
    e.preventDefault()
    onGo(r)
  },
})
if (inPage) { addEventListener('popstate', changed); addEventListener('hashchange', changed) }
export const useRoute = () => useSyncExternalStore((f) => (subs.add(f), () => void subs.delete(f)), route)
