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

const server = await createServer({
  server: { middlewareMode: true, hmr: false, watch: null },
  appType: 'custom',
})
try {
  const { default: Study } = await server.ssrLoadModule('/src/pages/Study.tsx')
  const source = readFileSync('dist/app/landing/index.html', 'utf8')
  const article = renderToString(createElement(Study))
  if (!source.includes('<!--article-->')) throw Error('Missing article mount point')
  writeFileSync(
    'dist/index.html',
    source.replace('<!--article-->', () => article),
  )
} finally {
  await server.close()
}
