import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
const port = Number(process.argv[2] || 54521)
const files = new Map([
  ['/', 'checks/benchmark.html'],
  ['/travel.json', 'qa/travel.json'],
  ['/strata/', 'dist/index.html'],
])
for (const f of fs.readdirSync('dist', { recursive: true }))
  if (fs.statSync('dist/' + f).isFile()) files.set('/strata/' + f, 'dist/' + f)
http
  .createServer((req, res) => {
    const p = req.url.split('?')[0]
    if (req.headers.host !== '127.0.0.1:' + port) return res.writeHead(403).end()
    if (p === '/report' && req.method === 'POST' && req.headers.origin === 'http://127.0.0.1:' + port) {
      let s = ''
      req.on('data', (d) => {
        if (s.length < 1024) s += d
      })
      req.on('end', () => {
        console.log(JSON.stringify({ at: Date.now(), data: JSON.parse(s) }))
        res.end('ok')
      })
      return
    }
    const f = files.get(p)
    if (!f) return res.writeHead(404).end()
    res.setHeader(
      'Content-Type',
      {
        '.html': 'text/html; charset=utf-8',
        '.css': 'text/css',
        '.js': 'application/javascript',
        '.wav': 'audio/wav',
        '.woff2': 'font/woff2',
        '.json': 'application/json',
        '.jpg': 'image/jpeg',
        '.webp': 'image/webp',
        '.svg': 'image/svg+xml',
      }[path.extname(f)] || 'text/plain'
    )
    fs.createReadStream(f).pipe(res)
  })
  .listen(port, '127.0.0.1')
