// Keep a static, readable article at /, with the React dashboard under /app.
import { readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'vite'
import { gzipSync } from 'node:zlib'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
// Distribute the original licence notices alongside the self-hosted fonts.
const fonts = ['@fontsource-variable/dm-sans', '@fontsource-variable/newsreader', '@fontsource/ibm-plex-mono']
const licences = fonts.map((name) => name + '\n' + readFileSync('node_modules/' + name + '/LICENSE', 'utf8'))
writeFileSync('dist/app/assets/font-licenses.txt', licences.join('\n\n'))

// Adjacent coordinates are correlated. Delta-code each stream separately, then
// group the low and high bytes before compression. Keep the raw files for fallback.
for (const run of ['celecoxib', 'methotrexate', 'dasabuvir']) {
  const base = 'dist/app/data/md_traj/' + run
  const meta = JSON.parse(readFileSync(base + '.json', 'utf8'))
  const raw = readFileSync(base + '.bin')
  const count = raw.length / 2
  const bytes = Buffer.alloc(raw.length)
  let first = 0
  for (const atoms of [meta.n_residues, meta.n_ligand_atoms]) {
    const step = atoms * 3
    const end = first + meta.frames * step
    for (let i = first; i < end; i++) {
      const delta = raw.readInt16LE(2 * i) - (i < first + step ? 0 : raw.readInt16LE(2 * (i - step)))
      bytes[i] = delta
      bytes[i + count] = delta >> 8
    }
    first = end
  }
  if (first !== count) throw new Error('Unexpected coordinate count in ' + run)
  writeFileSync(base + '.delta.gz', gzipSync(bytes))
}

// Vite emits two small stylesheets per entry. Embed the actual build output
// so the browser can paint the HTML without a blocking CSS round trip.
function firstPaint(file, includeItalic = false) {
  const fonts = new Set()
  const source = readFileSync(file, 'utf8')
  const html = source.replace(/<link rel="stylesheet"[^>]*href="(\/app\/assets\/[^"]+\.css)"[^>]*>/g, (_, path) => {
    const css = readFileSync('dist' + path, 'utf8')
    for (const [, url] of css.matchAll(/url\(["']?(\/app\/assets\/[^"')]+\.woff2)/g)) {
      if (includeItalic || !url.includes('newsreader-credit-')) fonts.add(url)
    }
    return '<style>' + css + '</style>'
  })
  if (!fonts.size) throw Error('Missing entry styles in ' + file)
  const hints = [...fonts].map(url => `<link rel="preload" href="${url}" as="font" type="font/woff2" crossorigin>`)
  return html.replace('<script type="module"', hints.join('\n    ') + '\n    <script type="module"')
}

const server = await createServer({
  server: { middlewareMode: true, hmr: false, watch: null },
  appType: 'custom',
})
try {
  const { default: Study } = await server.ssrLoadModule('/src/pages/Study.tsx')
  const source = firstPaint('dist/app/landing/index.html', true)
  const article = renderToString(createElement(Study))
  if (!source.includes('<!--article-->')) throw Error('Missing article mount point')
  writeFileSync('dist/index.html', source.replace('<!--article-->', () => article))

  // An entry into another tab must never flash the default dashboard first.
  const entry = firstPaint('dist/app/index.html')
  writeFileSync('dist/app/route.html', entry)
  const { overview } = await server.ssrLoadModule('/src/overview.server.tsx')
  const data = Object.fromEntries(['summary', 'targets', 'field'].map(key => [
    key, JSON.parse(readFileSync('dist/app/data/' + key + '.json', 'utf8')),
  ]))
  const markup = renderToString(overview(data))
  const serialized = JSON.stringify(data).replaceAll('<', '\\u003c')
  const mount = '<div id="root"></div>'
  if (!entry.includes(mount) || !markup.includes('dashboard-overview')) throw Error('Missing dashboard overview')
  // Avoid displaying the default selection on a different target's deep link.
  // Keep the normal HTML visible with scripting disabled.
  const guard = `<style>html[data-custom-overview] #root{visibility:hidden}</style>
    <script>
      try {
        if (new URLSearchParams(location.search).has('target') || localStorage.getItem('gt-locale') === 'id')
          document.documentElement.setAttribute('data-custom-overview','')
      } catch {}
    </script>`
  const html = entry.replace(mount, () =>
    `${guard}<div id="root">${markup}</div><script type="application/json" id="overview-data">${serialized}</script>`,
  )
  writeFileSync('dist/app/index.html', html)
} finally {
  await server.close()
}
