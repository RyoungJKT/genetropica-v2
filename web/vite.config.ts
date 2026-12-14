/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  // The dashboard is mounted under /app; the static landing page is served at the site root.
  base: '/app/',
  plugins: [
    react(),
    {
      name: 'study-at-site-root',
      configureServer(server) {
        // Keep links back to the article working during local development.
        server.middlewares.use((req, _res, next) => {
          if (req.url === '/' || req.url?.startsWith('/?'))
            req.url = '/app/landing/index.html' + req.url.slice(1)
          next()
        })
      },
    },
    {
      name: 'omit-3dmol-shader-note',
      enforce: 'pre',
      transform: {
        filter: { id: /\/node_modules\/3dmol\/build\/3Dmol\.js$/ },
        handler(source) {
          // The GLSL is embedded in a string, so JS minification preserves its comments.
          return source.replace(/\/\/code for pseudorandom vector from [^\\\r\n]+(?=\\nfloat hash\()/, '')
        },
      },
    },
  ],
  build: {
    outDir: 'dist/app',
    rolldownOptions: { input: ['index.html', 'landing/index.html'] },
  },
  test: { environment: 'node', include: ['src/**/*.test.ts'], passWithNoTests: true },
})
