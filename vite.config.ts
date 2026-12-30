import { defineConfig, type Connect } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const proxy = {
  '^/health/(ready|live)$': 'http://127.0.0.1:3100',
  '^/auth/': 'http://127.0.0.1:3100',
  '^/academic/': 'http://127.0.0.1:3100',
  '^/lessons/': 'http://127.0.0.1:3100',
  '^/materials/': 'http://127.0.0.1:3100',
  '^/agent/': 'http://127.0.0.1:3100',
  '^/community/': 'http://127.0.0.1:3100',
  '^/grades/': 'http://127.0.0.1:3100',
  '^/papers/': 'http://127.0.0.1:3100',
}

function serveOnlineEntry({ middlewares }: { middlewares: Connect.Server }) {
  middlewares.use((req: Connect.IncomingMessage & { url?: string }, _res, next) => {
    if (req.url && /^\/(?:index\.html)?(?:\?|$)/.test(req.url)) req.url = '/online.html'
    next()
  })
}

export default defineConfig(({ mode }) => {
  const online = mode === 'online'
  return {
    base: './',
    appType: online ? 'mpa' : 'spa',
    plugins: [
      react(),
      tailwindcss(),
      online && {
        name: 'afterbell-online-entry',
        configureServer: serveOnlineEntry,
        configurePreviewServer: serveOnlineEntry,
      },
    ],
    server: {
      port: online ? 5174 : 5173,
      host: online ? '127.0.0.1' : true,
      proxy: online ? proxy : undefined,
    },
    preview: { port: online ? 4174 : 4173, proxy: online ? proxy : undefined },
    // Only bundle assets explicitly imported by the online entry.
    publicDir: online ? false : 'public',
    build: online
      ? { outDir: 'dist-online', rollupOptions: { input: 'online.html' } }
      : {},
  }
})
