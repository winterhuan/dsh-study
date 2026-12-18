import { execFile } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { request as httpsRequest } from 'node:https'
import { createServer } from 'node:net'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { Context, Service } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import LocalFileSystem from '@deepseek-ai/dsh-fs-local'
import sharp from 'sharp'
import { expect, it, onTestFinished } from 'vitest'
import { StudentRecords } from '../../src/student/records/service.ts'
import { StudentTextbooks } from '../../src/student/textbooks/service.ts'
import { mdnsInstanceName, mdnsTxtRecords, STUDENT_MDNS_SERVICE_TYPE } from '../../src/student/textbooks/mdns.ts'
import { TextbookStore } from '../../src/student/textbooks/store.ts'
import { applicationStudyFiles } from '../../src/student/files/application.ts'

const exec = promisify(execFile)
const sha256 = (value: Buffer | string) => createHash('sha256').update(value).digest('hex')

async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = createServer()
    srv.once('error', reject)
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address()
      srv.close(() => resolve(typeof addr === 'object' && addr ? addr.port : 0))
    })
  })
}

async function callHttps(port: number, path: string, options: { method?: string; auth?: string; body?: Buffer | string; contentType?: string } = {}) {
  return new Promise<{ status: number; json: Record<string, unknown> }>((resolve, reject) => {
    const req = httpsRequest({
      hostname: '127.0.0.1', port, path: '/student/textbooks/v1' + path,
      method: options.method ?? (options.body ? 'POST' : 'GET'),
      rejectUnauthorized: false,
      headers: {
        ...(options.auth ? { authorization: options.auth } : {}),
        ...(options.contentType ? { 'content-type': options.contentType } : {}),
      },
    }, res => {
      const chunks: Buffer[] = []
      res.on('data', chunk => chunks.push(chunk))
      res.on('end', () => resolve({ status: res.statusCode ?? 0, json: JSON.parse(Buffer.concat(chunks).toString('utf8')) }))
    })
    req.on('error', reject)
    if (options.body) req.write(options.body)
    req.end()
  })
}

it('serves paired Phone workbook list, create, idempotent upload, conflict errors and append over HTTPS', async () => {
  const root = await mkdtemp(join(tmpdir(), 'study-wb-phone-'))
  const protectedRoot = join(homedir(), '.cache')
  await mkdir(protectedRoot, { recursive: true })
  const privateRoot = await mkdtemp(join(protectedRoot, 'study-wb-phone-records-'))
  const cwd = join(root, 'workspace')
  await mkdir(cwd, { recursive: true })
  const cert = join(root, 'cert.pem'), key = join(root, 'key.pem')
  await exec('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', key, '-out', cert, '-days', '1', '-subj', '/CN=127.0.0.1'])
  const port = await freePort()
  const ctx = new Context()
  const recordsStore = new Map<string, unknown>()
  const agent = { id: 'learning', session: { header: { cwd } }, ctx: { root: ctx.root, get: (name: string) => name === 'sandboxPolicy' ? { resolve: () => ({ mode: 'workspace-write', workspaceRoot: cwd }) } : ctx.get(name) }, model: { current: () => ({ provider: 'fixture', model: 'vision' }) } } as Agent
  onTestFinished(async () => { await ctx.fiber.dispose(); await rm(root, { recursive: true, force: true }); await rm(privateRoot, { recursive: true, force: true }) })
  await ctx.plugin(LocalFileSystem, { cwd })
  ctx.provide('agents', { get: (id: string) => id === 'learning' ? agent : undefined } as Context['agents'])
  ctx.provide('credentials', {
    listRecords: async () => [...recordsStore.keys()].map(k => ({ key: k })),
    readRecord: async (k: string) => recordsStore.get(k),
    modifyRecord: async (k: string, fn: (existing: unknown) => Promise<unknown>) => { recordsStore.set(k, await fn(recordsStore.get(k))) },
    deleteRecord: async (k: string) => { recordsStore.delete(k) },
  } as Context['credentials'])
  await ctx.plugin(StudentRecords, { root: privateRoot })

  // Seed one enabled math textbook with a confirmed page and a current reviewed knowledge index.
  const signal = new AbortController().signal
  const records = ctx.studentRecords.ensure({ agent, signal })
  const files = applicationStudyFiles({ agent, signal })
  const bookStore = new TextbookStore(cwd, files, signal)
  await bookStore.command({ action: 'create', id: 'math-book', title: '二年级数学上', subject: 'math', expectedPages: 1 }, { provider: 'fixture', model: 'vision' })
  const pageImg = await sharp({ create: { width: 32, height: 32, channels: 3, background: '#fff' } }).png().toBuffer()
  const uploaded = await bookStore.upload({ bookId: 'math-book', pageId: 'p1', position: 1, printedPage: '1' }, pageImg, { provider: 'fixture', model: 'vision' })
  const mdPath = '.study/textbooks/math-book/pages/p1/content/current.md'
  await mkdir(join(cwd, '.study/textbooks/math-book/pages/p1/content'), { recursive: true })
  const mdBody = '# 第一课\n\n27 + 8 = 35'
  await writeFile(join(cwd, mdPath), mdBody)
  const confirmed = await bookStore.savePage({ ...uploaded, status: 'confirmed', content: { path: mdPath, assets: [], issues: [], source: 'manual' } }, uploaded.revision)
  const body = {
    bookId: 'math-book',
    pages: [{ id: confirmed.id, sha256: confirmed.sha256, contentSha256: sha256(mdBody), contentPath: mdPath, position: 1 }],
    lessons: [{ id: 'l1', unit: '第一单元', title: '加减法', pageIds: [confirmed.id], supplemental: false }],
    concepts: [],
  }
  const indexDoc = {
    format: 1, ...body,
    review: { model: 'jev-1.14.0', candidateSha256: sha256(JSON.stringify(body)), at: new Date().toISOString(), requests: ['b'.repeat(64)], minimumScore: 0.95, threshold: 0.8 },
  }
  await files.write!('.study/textbooks/math-book/knowledge.json', JSON.stringify(indexDoc), { kind: 'create' }, signal)

  const service = new StudentTextbooks(ctx, { host: '127.0.0.1', port, certFile: cert, keyFile: key, parseTimeoutMs: 10000, pollIntervalMs: 60000, reviewBudgetUsd: 1, autoProcess: false })
  await service[Service.init]()

  // Pair a phone device with default textbook grant only (no mistakes/exams needed for workbooks).
  const pairing = service.pair(agent)
  const token = randomBytes(32).toString('base64url')
  const pairRes = await callHttps(port, '/pair', { contentType: 'application/json', body: JSON.stringify({ code: pairing.code, id: 'phone-1', name: 'Test Phone', token }) })
  expect(pairRes.status).toBe(200)
  const auth = `Bearer phone-1.${token}`

  // Unauthenticated rejected
  const unauth = await callHttps(port, '/workbooks/list')
  expect(unauth.status).toBe(401)

  // List returns eligible book and empty workbooks
  const listed = await callHttps(port, '/workbooks/list', { auth })
  expect(listed).toMatchObject({ status: 200 })
  expect(listed.json.workspaceId).toBe(pairing.workspaceId)
  expect(listed.json.eligibleBooks).toEqual([{ id: 'math-book', title: '二年级数学上', subject: 'math' }])
  expect(listed.json.books).toEqual([])

  // Create workbook (and retry idempotently)
  const createBody = JSON.stringify({ id: 'wb-1', bookId: 'math-book', title: '数学一课一练' })
  const created = await callHttps(port, '/workbooks/create', { auth, contentType: 'application/json', body: createBody })
  expect(created.status).toBe(200)
  expect(created.json.workbook).toMatchObject({ id: 'wb-1', bookId: 'math-book', title: '数学一课一练', subject: 'math' })
  const retryCreate = await callHttps(port, '/workbooks/create', { auth, contentType: 'application/json', body: createBody })
  expect(retryCreate.status).toBe(200)

  // Upload page 1 photo and verify sha256 receipt + idempotent retry + conflict error
  const photo1 = await sharp({ create: { width: 24, height: 24, channels: 3, background: '#f5f5f5' } }).png().toBuffer()
  const photo2 = await sharp({ create: { width: 24, height: 24, channels: 3, background: '#e0e0e0' } }).png().toBuffer()
  const uploadArgs = 'workbookId=wb-1&number=1&batchId=phone-batch-1&requestId=phone-photo-1&captureSeq=4'
  const up1 = await callHttps(port, `/workbooks/upload?${uploadArgs}`, { auth, contentType: 'application/octet-stream', body: photo1 })
  expect(up1.status).toBe(200)
  expect(up1.json.sha256).toBe(sha256(photo1))
  const page1 = up1.json.page as { id: string; revision: number; number: number }
  expect(page1.number).toBe(1)

  // Same photo retry succeeds idempotently
  const up1Retry = await callHttps(port, `/workbooks/upload?${uploadArgs}`, { auth, contentType: 'application/octet-stream', body: photo1 })
  expect(up1Retry.status).toBe(200)
  expect((up1Retry.json.page as { id: string }).id).toBe(page1.id)
  expect(records.workbooks.intake.requested(JSON.stringify(records.courseOwner()), 'wb-1', 'phone-photo-1')).toMatchObject({ batchId: 'phone-batch-1', captureSeq: 4, pageId: page1.id, sha256: sha256(photo1) })

  // Different photo at same page number returns 400 with Chinese guidance
  const conflict = await callHttps(port, '/workbooks/upload?workbookId=wb-1&number=1&batchId=phone-batch-1&requestId=phone-photo-2&captureSeq=5', { auth, contentType: 'application/octet-stream', body: photo2 })
  expect(conflict.status).toBe(400)
  expect((conflict.json.error as { message: string }).message).toContain('页码已存在')

  // Append answer key photo to page 1, and verify idempotent retry with old revision
  const appendArgs = `pageId=${page1.id}&revision=${page1.revision}&role=key&batchId=phone-batch-2&requestId=phone-key-1&captureSeq=1`
  const app1 = await callHttps(port, `/workbooks/append?${appendArgs}`, { auth, contentType: 'application/octet-stream', body: photo2 })
  expect(app1.status).toBe(200)
  expect(app1.json.sha256).toBe(sha256(photo2))
  const app1Retry = await callHttps(port, `/workbooks/append?${appendArgs}`, { auth, contentType: 'application/octet-stream', body: photo2 })
  expect(app1Retry.status).toBe(200)
  expect(app1Retry.json.sha256).toBe(sha256(photo2))
  expect(records.workbooks.intake.requested(JSON.stringify(records.courseOwner()), 'wb-1', 'phone-key-1')).toMatchObject({ batchId: 'phone-batch-2', captureSeq: 1, role: 'key', sha256: sha256(photo2) })
})

it('keeps StudentTextbooks active when configured LAN IP is absent and explains the mismatch on pair()', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'student-lan-degrade-'))
  const ctx = new Context()
  const agent = { id: 'learning', session: { header: { cwd: dir } }, model: { current: () => ({ provider: 'fixture', model: 'vision' }) } } as Agent
  onTestFinished(async () => { await ctx.fiber.dispose(); await rm(dir, { recursive: true, force: true }) })

  const cert = join(dir, 'cert.pem'), key = join(dir, 'key.pem')
  await exec('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', key, '-out', cert, '-days', '1', '-subj', '/CN=Student', '-addext', 'subjectAltName=IP:198.51.100.5'])

  const service = new StudentTextbooks(ctx, { host: '198.51.100.5', port: 3082, certFile: cert, keyFile: key, parseTimeoutMs: 10000, pollIntervalMs: 60000, reviewBudgetUsd: 1, autoProcess: false })
  await expect(service[Service.init]()).resolves.toBeUndefined()
  expect(() => service.pair(agent)).toThrow(/198\.51\.100\.5.*不在本机网卡上/u)
})

it('still rejects wildcard or missing TLS paths at init time', async () => {
  const ctx1 = new Context()
  const ctx2 = new Context()
  onTestFinished(async () => { await ctx1.fiber.dispose(); await ctx2.fiber.dispose() })

  const wildcard = new StudentTextbooks(ctx1, { host: '0.0.0.0', port: 3082, certFile: '/tmp/cert.pem', keyFile: '/tmp/key.pem', parseTimeoutMs: 10000, pollIntervalMs: 60000, reviewBudgetUsd: 1, autoProcess: false })
  await expect(wildcard[Service.init]()).rejects.toThrow('Student textbooks requires an explicit local interface and TLS certificate/key.')

  const noCert = new StudentTextbooks(ctx2, { host: 'auto', port: 3082, certFile: '', keyFile: '', parseTimeoutMs: 10000, pollIntervalMs: 60000, reviewBudgetUsd: 1, autoProcess: false })
  await expect(noCert[Service.init]()).rejects.toThrow('Student textbooks requires an explicit local interface and TLS certificate/key.')
})

it('derives deterministic public mDNS instance and TXT records from the certificate pin', () => {
  const pin = '0123456789abcdef'.repeat(4)
  expect(STUDENT_MDNS_SERVICE_TYPE).toBe('_dsh-student._tcp')
  expect(mdnsInstanceName(pin)).toBe('dsh-student-0123456789ab')
  const txt = mdnsTxtRecords(pin)
  expect(txt).toContain('v=1')
  expect(txt).toContain('pin=0123456789abcdef')
  expect(txt.every(entry => !entry.includes(pin))).toBe(true)
})
