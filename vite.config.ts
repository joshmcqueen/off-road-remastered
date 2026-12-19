import { defineConfig } from 'vite'
import { fileURLToPath } from 'node:url'
import pkg from './package.json' with { type: 'json' }

const localPath = (relative: string) => fileURLToPath(new URL(relative, import.meta.url))
const siteOrigin = 'https://offroad-remastered.joshmcqueen.chatgpt.site'

export default defineConfig({
  root: localPath('./src'),
  publicDir: false,
  cacheDir: localPath('./node_modules/.vite-offroad-remastered'),
  server: {
    host: '127.0.0.1',
    fs: {
      strict: true,
      allow: [localPath('./src'), localPath('./node_modules')],
      deny: ['**/*.{nes,NES,sfc,SFC,smc,SMC,mov,MOV}', '**/.env*', '**/.git/**', '**/*.{crt,pem}'],
    },
  },
  plugins: [{
    name: 'game-metadata',
    transformIndexHtml: html => html
      .replaceAll('__GAME_VERSION__', pkg.version.replace(/\.0$/, ''))
      // Prefix only the social URLs. Vite resolves the image filename after this hook.
      .replace(/("(?:og:url|og:image|twitter:image)"\s+content=")/g, `$1${siteOrigin}`),
  }, {
    name: 'private-media',
    enforce: 'pre',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        let path = req.url ?? ''
        try {
          path = decodeURIComponent(path)
        } catch {
          res.writeHead(400).end()
          return
        }
        if (/\.(?:nes|sfc|smc|mov)\b/i.test(path)) {
          res.writeHead(404).end()
          return
        }
        next()
      })
    },
  }],
  build: {
    outDir: localPath('./dist'),
    emptyOutDir: true,
    chunkSizeWarningLimit: 700,
    // Keep the 3D engine cacheable across menu and course updates.
    rolldownOptions: {
      output: { codeSplitting: { groups: [{ name: 'three', test: /node_modules\/three\// }] } },
    },
  },
})
