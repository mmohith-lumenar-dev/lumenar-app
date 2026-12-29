import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { type Plugin, defineConfig, loadEnv } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

/** The page may only talk to its own server. The server should send this as a header too. */
const policy: Plugin = {
  name: 'content-security-policy',
  transformIndexHtml: () => [{ tag: 'meta', injectTo: 'head-prepend', attrs: { 'http-equiv': 'Content-Security-Policy', content: "default-src 'self'; img-src 'self' data:; font-src 'self' data:; style-src 'self' 'unsafe-inline'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'" } }],
}

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, import.meta.dirname, ''), demo = mode === 'demo', check = mode === 'e2e', dev = command === 'serve', server = env.LUMENAR_API
  const gateway = dev && !server ? env.INFERSTACK_URL : undefined
  return {
    base: demo ? './' : '/',
    // Sample data only without a server to talk to, or for the browser tests. A normal build never has any.
    define: { __MOCK__: JSON.stringify(demo || check || (dev && !server)), __GATEWAY__: JSON.stringify(!!gateway), __DEV_SERVER__: JSON.stringify(dev && !!server), __LATER__: JSON.stringify(demo) },
    // The demo is one file with everything inside, to open from disk or send to someone.
    plugins: [react(), tailwindcss(), ...(demo ? [viteSingleFile()] : dev ? [] : [policy])],
    build: { outDir: demo ? 'dist-demo' : check ? 'dist-e2e' : 'dist' },
    server: {
      proxy: {
        ...(server && { '/api': { target: server, changeOrigin: true } }),
        // For developers: read a real gateway while the rest is sample data. The key stays in this process.
        ...(gateway && { '/api/app/inferstack': { target: gateway, changeOrigin: true, headers: { Authorization: `Bearer ${env.INFERSTACK_KEY ?? ''}` }, rewrite: (p: string) => p.replace(/^\/api\/app\/inferstack\/(health)/, '/$1').replace(/^\/api\/app\/inferstack\/(models)/, '/v1/$1').replace(/^\/api\/app\/inferstack/, '/v1/inferstack') } }),
      },
    },
  }
})
