import http from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, resolve, sep } from 'node:path'
const root = resolve(process.argv[2] || '.')
const port = Number(process.argv[3] || 8899)
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.gif': 'image/gif', '.ico': 'image/x-icon' }
http.createServer(async (req, res) => {
  const url = decodeURIComponent((req.url || '/').split('?')[0])
  /* 目录路径按 Pages 的习惯回落到 index.html，方便验证 /<repo>/ 子路径部署 */
  const file = resolve(join(root, url.endsWith('/') ? url + 'index.html' : url))
  if (!file.startsWith(root + sep) && file !== root) { res.writeHead(403).end('forbidden'); return }
  try {
    const buf = await readFile(file)
    res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' })
    res.end(buf)
  } catch { res.writeHead(404).end('not found') }
}).listen(port, '127.0.0.1', () => console.log('serving ' + root + ' on ' + port))
