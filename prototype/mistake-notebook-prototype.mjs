// Throwaway UI only: node prototype/mistake-notebook-prototype.mjs
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
const assets = new Map([
  ['/knowledge/mistakes', ['mistake-notebook-prototype.html', 'text/html']],
  ['/prototype.css', ['mistake-notebook-prototype.css', 'text/css']],
  ['/prototype.js', ['mistake-notebook-prototype.js', 'text/javascript']],
])
const port = Number(process.env.STUDENT_PROTOTYPE_PORT || 3096)
createServer(async (req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname
  if (path === '/') { res.writeHead(302, { Location: '/knowledge/mistakes?variant=A' }); res.end(); return }
  const asset = assets.get(path)
  if (!asset) { res.writeHead(404); res.end('Not found'); return }
  res.writeHead(200, { 'Content-Type': asset[1] + '; charset=utf-8', 'Cache-Control': 'no-store' })
  res.end(await readFile(new URL(asset[0], import.meta.url)))
}).listen(port, '127.0.0.1', () => console.log(`Student prototype: http://127.0.0.1:${port}/knowledge/mistakes?variant=A`))
