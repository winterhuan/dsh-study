import { createServer } from 'node:http'
import { once } from 'node:events'
import { expect, it } from 'vitest'
import { reviewTransport } from '../../src/student/textbooks/review-network.ts'

const post = () => ({ method: 'POST' as const, redirect: 'error' as const, headers: { Authorization: 'Bearer test' }, body: '{}', signal: AbortSignal.timeout(3000) })

it('routes Jev through CONNECT without sending the API key to the proxy or falling back', async () => {
  const proxy = createServer()
  const tunnels: unknown[] = []
  proxy.on('connect', (req, socket) => {
    tunnels.push([req.url, req.headers.authorization])
    socket.end('HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\n\r\n')
  })
  proxy.listen(0, '127.0.0.1')
  await once(proxy, 'listening')
  try {
    const address = proxy.address()
    if (!address || typeof address === 'string') throw new Error('Missing port')
    const route = `http://127.0.0.1:${address.port}`
    const endpoint = 'https://api.typesafe.ai/v1/systemone'
    for (const send of [reviewTransport(endpoint, route, { NO_PROXY: '*' }), reviewTransport(endpoint, '', { HTTPS_PROXY: route })]) {
      await expect(send(endpoint, post())).rejects.toThrow()
    }
    expect(tunnels).toEqual(Array(2).fill(['api.typesafe.ai:443', undefined]))
  } finally { proxy.close() }
})

it('leaves custom services alone by default and rejects malformed dedicated proxies', () => {
  const endpoint = 'http://localhost:9000/v1/systemone'
  expect(reviewTransport(endpoint, '', { HTTPS_PROXY: 'http://proxy' })).toBe(fetch)
  for (const value of ['socks://host', 'http://user:secret@proxy', 'http://proxy/path']) {
    expect(() => reviewTransport(endpoint, value)).toThrow()
  }
})
