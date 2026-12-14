// Serve the assembled public site on loopback. Safari verifies byte ranges before starting an MP4.
import { createServer } from 'node:http'
import { createReadStream, statSync } from 'node:fs'
import { extname, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
const root = fileURLToPath(new URL('../dist', import.meta.url))
const port = Number(process.env.PORT || 5196)
const types = {
  '.html': 'text/html; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.woff2': 'font/woff2',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.gz': 'application/gzip',
  '.bin': 'application/octet-stream',
  '.pdf': 'application/pdf',
  '.mp4': 'video/mp4',
  '.vtt': 'text/vtt; charset=utf-8',
}
createServer((req, res) => {
  if (!['GET', 'HEAD'].includes(req.method)) return res.writeHead(405, { Allow: 'GET, HEAD' }).end()
  let path
  try {
    path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname)
  } catch {
    return res.writeHead(400).end()
  }
  if (path === '/') path = '/index.html'
  else if (path === '/app' || path === '/app/') path = '/app/index.html'
  else if (/^\/app\/[^./]+\/?$/.test(path)) path = '/app/route.html'
  const file = resolve(root, '.' + path)
  if (!file.startsWith(root + sep) || file.includes('\0')) return res.writeHead(404).end()
  const stat = statSync(file, { throwIfNoEntry: false })
  if (!stat?.isFile()) return res.writeHead(404).end()
  const size = stat.size
  const header = {
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'no-cache',
    'Content-Type': types[extname(file)] || 'application/octet-stream',
  }
  let start = 0,
    end = size - 1,
    status = 200
  const match = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '')
  if (match && (match[1] || match[2])) {
    start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]))
    if (match[1] && match[2]) end = Math.min(end, Number(match[2]))
    if (start > end) return res.writeHead(416, { 'Content-Range': 'bytes */' + size }).end()
    header['Content-Range'] = 'bytes ' + start + '-' + end + '/' + size
    status = 206
  }
  res.writeHead(status, { ...header, 'Content-Length': end - start + 1 })
  if (req.method === 'HEAD' || !size) return res.end()
  const stream = createReadStream(file, { start, end })
  res.on('close', () => stream.destroy())
  stream.on('error', () => res.destroy()).pipe(res)
}).listen(port, '127.0.0.1', () => console.log('GeneTropica · http://127.0.0.1:' + port))
