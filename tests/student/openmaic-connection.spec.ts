import sharp from 'sharp'
import { describe, expect, it, vi } from 'vitest'
import { OpenmaicConnection, type OpenmaicSecretStore, type OpenmaicConnection as OpenmaicConnectionType } from '../../src/student/openmaic/connection.ts'

const token = (exp: number) => `test.${Buffer.from(JSON.stringify({ exp })).toString('base64url')}.signature`
function store(): OpenmaicSecretStore {
  let value: unknown
  return { async resolve(ref) { return { account: 'parent', password: 'fixture-secret', access: 'fixture-access' }[ref] }, async load() { return value }, async save(next) { value = structuredClone(next) } }
}
const config = { baseUrl: 'https://classroom.test', accountBaseUrl: 'https://account.test/api', accountRef: 'account', passwordRef: 'password', accessCodeRef: 'access', tokenRef: '', accountId: '' }
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json' } })

describe('Host authorized OpenMAIC connection', () => {
  it('renews one account once for simultaneous reads inside the 24 hour threshold', async () => {
    let logins = 0
    let now = 0
    const external: typeof fetch = async (url) => {
      const path = new URL(String(url)).pathname
      if (path.endsWith('get_public_key')) return json({ is_success: true, data: 'key' })
      if (path.endsWith('/user/login')) { logins++; return json({ is_success: true, data: { token: token((now + 7 * 86400000) / 1000), id: 'account-1' } }) }
      if (path.endsWith('/learner-key')) return json({ learnerKey: 'user:account-1' })
      return json({ records: ['submitted'] })
    }
    const connection = new OpenmaicConnection(config, store(), { fetch: external, now: () => now, encryptPassword: async () => 'encrypted' })
    const identities = await Promise.all([connection.identity(new AbortController().signal), connection.identity(new AbortController().signal)])
    expect(identities).toMatchObject([{ learnerKey: 'user:account-1' }, { learnerKey: 'user:account-1' }])
    expect(logins).toBe(1)
    now = 6 * 86400000 + 1
    const answers = await Promise.all([connection.read('/api/persistence/test', new AbortController().signal), connection.read('/api/persistence/test', new AbortController().signal)])
    expect(answers).toEqual([{ records: ['submitted'] }, { records: ['submitted'] }])
    expect(logins).toBe(2)
    expect(JSON.stringify(await connection.identity(new AbortController().signal))).not.toContain('fixture-secret')
  })
})

import { OpenmaicGeneration } from '../../src/student/openmaic/generation.ts'
it('persists the generation identity before returning and resumes it after a Host restart', async () => {
  let submissions = 0
  let saved: unknown
  const external: typeof fetch = async (url) => {
    const path = new URL(String(url)).pathname
    if (path.endsWith('get_public_key')) return json({ is_success: true, data: 'key' })
    if (path.endsWith('/user/login')) return json({ is_success: true, data: { token: token(7 * 86400), id: 'account-1' } })
    if (path.endsWith('/learner-key')) return json({ learnerKey: 'user:account-1' })
    if (path === '/api/generate-classroom') { submissions++; return json({ jobId: 'job-1', pollUrl: '/api/generate-classroom/job-1', status: 'queued' }, 202) }
    return json({ jobId: 'job-1', status: 'succeeded', result: { classroomId: 'stage-1', url: 'https://classroom.test/classroom/stage-1' } })
  }
  const connection = new OpenmaicConnection(config, store(), { fetch: external, now: () => 0, encryptPassword: async () => 'encrypted' })
  const jobs = { async load() { return saved }, async save(_owner: unknown, value: unknown) { saved = structuredClone(value) } }
  const request = { learnerId: 'student-1', termId: 'term-1', blockId: 'block-1', requirement: 'Count to ten' }
  expect(await new OpenmaicGeneration(connection, jobs).run(request, new AbortController().signal)).toMatchObject({ status: 'generating', jobId: 'job-1' })
  expect(await new OpenmaicGeneration(connection, jobs).run({ ...request, jobId: 'job-1' }, new AbortController().signal)).toMatchObject({ status: 'ready', classroomId: 'stage-1' })
  expect(submissions).toBe(1)
  await expect(new OpenmaicGeneration(connection, jobs).run({ ...request, learnerId: 'other-child', jobId: 'job-1' }, new AbortController().signal)).rejects.toMatchObject({ code: 'identity-changed' })
})

it('waits for an accepted generation operation to settle during disposal', async () => {
  const started = Promise.withResolvers<void>()
  const load = Promise.withResolvers<unknown>()
  const connection = {
    operationTimeoutMs: 1000,
    async identity() { return { baseUrl: config.baseUrl, learnerKey: 'user:account-1' } },
    async prepareGeneration() {},
    async request() { return { jobId: 'job-1', pollUrl: '/api/generate-classroom/job-1' } },
  } as unknown as OpenmaicConnectionType
  const jobs = {
    async load() { started.resolve(); return load.promise },
    async save() {},
  }
  const generation = new OpenmaicGeneration(connection, jobs)
  const request = { learnerId: 'student-1', termId: 'term-1', blockId: 'block-1', requirement: 'Count to ten' }
  const running = generation.run(request, new AbortController().signal)
  await started.promise
  let disposed = false
  const disposing = generation.dispose().then(() => { disposed = true })
  await Promise.resolve()
  expect(disposed).toBe(false)
  load.resolve(undefined)
  await expect(running).resolves.toMatchObject({ status: 'generating', jobId: 'job-1' })
  await disposing
  expect(disposed).toBe(true)
  await expect(generation.run(request, new AbortController().signal)).rejects.toMatchObject({ code: 'operation-canceled' })
})

it('rejects resuming a saved job with different instructions before polling it or submitting again', async () => {
  let submissions = 0, polls = 0
  let saved: unknown
  const external: typeof fetch = async url => {
    const path = new URL(String(url)).pathname
    if (path.endsWith('get_public_key')) return json({ is_success: true, data: 'key' })
    if (path.endsWith('/user/login')) return json({ is_success: true, data: { token: token(7 * 86400), id: 'account-1' } })
    if (path.endsWith('/learner-key')) return json({ learnerKey: 'user:account-1' })
    if (path === '/api/generate-classroom') { submissions++; return json({ jobId: 'job-1', pollUrl: '/api/generate-classroom/job-1' }, 202) }
    polls++
    return json({ jobId: 'job-1', status: 'generating' })
  }
  const connection = new OpenmaicConnection(config, store(), { fetch: external, now: () => 0, encryptPassword: async () => 'encrypted' })
  const jobs = { async load() { return saved }, async save(_owner: unknown, value: unknown) { saved = structuredClone(value) } }
  const request = { learnerId: 'student-1', termId: 'term-1', blockId: 'block-1', requirement: 'Count to ten' }
  const generation = new OpenmaicGeneration(connection, jobs)
  expect(await generation.run(request, new AbortController().signal)).toMatchObject({ status: 'generating', jobId: 'job-1' })
  expect(polls).toBe(1)
  const changed = new OpenmaicGeneration(connection, jobs).run({ ...request, jobId: 'job-1', requirement: 'Count to twenty' }, new AbortController().signal)
  await expect(changed).rejects.toMatchObject({ code: 'identity-changed' })
  expect(submissions).toBe(1)
  expect(polls).toBe(1)
  expect(await generation.run({ ...request, jobId: 'job-1' }, new AbortController().signal)).toMatchObject({ status: 'generating' })
  expect(submissions).toBe(1)
  expect(polls).toBe(2)
})

it('retries a confirmed expired authorization once, while permission refusals never restart login', async () => {
  let logins = 0
  let reads = 0
  let denied = false
  const external: typeof fetch = async (url) => {
    const path = new URL(String(url)).pathname
    if (path.endsWith('get_public_key')) return json({ is_success: true, data: 'key' })
    if (path.endsWith('/user/login')) { logins++; return json({ is_success: true, data: { token: token(7 * 86400), id: 'account-1' } }) }
    if (path.endsWith('/learner-key')) return json({ learnerKey: 'user:account-1' })
    reads++
    if (denied) return json({ message: 'fixture-secret' }, 403)
    return reads === 1 ? json({ message: 'fixture-secret' }, 401) : json({ answer: 'B' })
  }
  const connection = new OpenmaicConnection(config, store(), { fetch: external, now: () => 0, encryptPassword: async () => 'encrypted' })
  expect(await connection.read('/api/persistence/test', new AbortController().signal)).toEqual({ answer: 'B' })
  expect(logins).toBe(2)
  denied = true
  await expect(connection.read('/api/persistence/test', new AbortController().signal)).rejects.toMatchObject({ code: 'permission-denied' })
  expect(logins).toBe(2)
  await expect(connection.read('//other.test/api/persistence/test', new AbortController().signal)).rejects.toMatchObject({ code: 'unsafe-origin' })
  await expect(connection.read('/api/persistence/../../private', new AbortController().signal)).rejects.toMatchObject({ code: 'unsafe-origin' })
})

it('preserves the old learner cache when renewal resolves a different account partition', async () => {
  let now = 0
  let changed = false
  let saved: unknown
  const secrets = { ...store(), async load() { return saved }, async save(value: unknown) { saved = structuredClone(value) } }
  const external: typeof fetch = async (url) => {
    const path = new URL(String(url)).pathname
    if (path.endsWith('get_public_key')) return json({ is_success: true, data: 'key' })
    if (path.endsWith('/user/login')) return json({ is_success: true, data: { token: token((now + 7 * 86400000) / 1000), id: 'account-1' } })
    return json({ learnerKey: changed ? 'user:other-child' : 'user:account-1' })
  }
  const connection = new OpenmaicConnection(config, secrets, { fetch: external, now: () => now, encryptPassword: async () => 'encrypted' })
  await connection.identity(new AbortController().signal)
  changed = true; now = 7 * 86400000
  await expect(connection.identity(new AbortController().signal)).rejects.toMatchObject({ code: 'identity-changed' })
  expect(saved).toMatchObject({ learnerKey: 'user:account-1' })
})

it('requires an explicit account partition when official login offers more than one', async () => {
  let selected: unknown
  const external: typeof fetch = async (url, init) => {
    const path = new URL(String(url)).pathname
    if (path.endsWith('get_public_key')) return json({ is_success: true, data: 'key' })
    if (path.endsWith('/user/login')) return json({ is_success: true, data: { auth_token: 'fixture-selection-secret', accounts: [{ account_user_id: 'parent-one' }, { account_user_id: 'parent-two' }] } })
    if (path.endsWith('/account/sign')) { selected = JSON.parse(String(init?.body)); return json({ is_success: true, data: { token: token(7 * 86400), id: 'parent-two' } }) }
    return json({ learnerKey: 'user:parent-two' })
  }
  const runtime = { fetch: external, now: () => 0, encryptPassword: async () => 'encrypted' }
  await expect(new OpenmaicConnection(config, store(), runtime).identity(new AbortController().signal)).rejects.toMatchObject({ code: 'login-challenge' })
  expect(selected).toBeUndefined()
  const identity = await new OpenmaicConnection({ ...config, accountId: 'parent-two' }, store(), runtime).identity(new AbortController().signal)
  expect(identity).toMatchObject({ accountId: 'parent-two', learnerKey: 'user:parent-two' })
  expect(selected).toMatchObject({ account_user_id: 'parent-two' })
  expect(JSON.stringify(identity)).not.toContain('fixture-selection-secret')
})

it('retains an unknown submission and never creates another classroom when its response is lost', async () => {
  let submissions = 0
  let saved: unknown
  const external: typeof fetch = async (url) => {
    const path = new URL(String(url)).pathname
    if (path.endsWith('get_public_key')) return json({ is_success: true, data: 'key' })
    if (path.endsWith('/user/login')) return json({ is_success: true, data: { token: token(7 * 86400), id: 'account-1' } })
    if (path.endsWith('/learner-key')) return json({ learnerKey: 'user:account-1' })
    if (path.endsWith('/access-code/verify')) return json({ success: true })
    submissions++; throw new Error('Lost response after server acceptance')
  }
  const connection = new OpenmaicConnection(config, store(), { fetch: external, now: () => 0, encryptPassword: async () => 'encrypted' })
  const jobs = { async load() { return saved }, async save(_owner: unknown, value: unknown) { saved = structuredClone(value) } }
  const input = { learnerId: 'student-1', termId: 'term-1', blockId: 'block-1', requirement: 'Count to ten' }
  await expect(new OpenmaicGeneration(connection, jobs).run(input, new AbortController().signal)).rejects.toMatchObject({ code: 'service-unavailable' })
  await expect(new OpenmaicGeneration(connection, jobs).run(input, new AbortController().signal)).rejects.toMatchObject({ code: 'generation-unknown' })
  expect(submissions).toBe(1)
})

it('never repeats a generation POST after an authorization refusal with unknown acceptance', async () => {
  let submissions = 0
  let logins = 0
  let saved: unknown
  const external: typeof fetch = async url => {
    const path = new URL(String(url)).pathname
    if (path.endsWith('get_public_key')) return json({ is_success: true, data: 'key' })
    if (path.endsWith('/user/login')) { logins++; return json({ is_success: true, data: { token: token(7 * 86400), id: 'account-1' } }) }
    if (path.endsWith('/learner-key')) return json({ learnerKey: 'user:account-1' })
    if (path.endsWith('/access-code/verify')) return json({ success: true })
    submissions++
    return json({ message: 'fixture-secret' }, 401)
  }
  const connection = new OpenmaicConnection(config, store(), { fetch: external, now: () => 0, encryptPassword: async () => 'encrypted' })
  const jobs = { async load() { return saved }, async save(_owner: unknown, value: unknown) { saved = structuredClone(value) } }
  const input = { learnerId: 'student-1', termId: 'term-1', blockId: 'block-1', requirement: 'Count to ten' }
  await expect(new OpenmaicGeneration(connection, jobs).run(input, new AbortController().signal)).rejects.toMatchObject({ code: 'login-required' })
  expect(submissions).toBe(1)
  expect(logins).toBe(1)
  await expect(new OpenmaicGeneration(connection, jobs).run(input, new AbortController().signal)).rejects.toMatchObject({ code: 'generation-unknown' })
  expect(submissions).toBe(1)
})

it('bounds stalled requests and scrubs cancellation reasons before returning to tools', async () => {
  const started = Promise.withResolvers<AbortSignal>()
  const external: typeof fetch = async (_url, init) => {
    started.resolve(init!.signal!)
    return new Promise((_resolve, reject) => init!.signal!.addEventListener('abort', () => reject(init!.signal!.reason), { once: true }))
  }
  const connection = new OpenmaicConnection({ ...config, requestTimeoutMs: 20, operationTimeoutMs: 200 }, store(), { fetch: external, now: () => 0 })
  const pending = connection.identity(new AbortController().signal)
  const networkSignal = await started.promise
  await expect(pending).rejects.toMatchObject({ code: 'operation-timeout' })
  expect(networkSignal.aborted).toBe(true)
  const canceled = new AbortController()
  canceled.abort(new Error('fixture-secret'))
  await expect(connection.identity(canceled.signal)).rejects.toMatchObject({ code: 'operation-canceled' })
  await expect(connection.identity(canceled.signal)).rejects.not.toThrow('fixture-secret')
})

it('applies the request deadline while reading a stalled response body', async () => {
  const started = Promise.withResolvers<void>()
  let transport: AbortSignal | undefined
  const connection = new OpenmaicConnection({ ...config, requestTimeoutMs: 20, operationTimeoutMs: 10000 }, store(), { fetch: async (_url, init) => {
    transport = init!.signal!
    started.resolve()
    return new Response(new ReadableStream({ start(controller) { transport!.addEventListener('abort', () => controller.error(transport!.reason), { once: true }) } }))
  } })
  const work = connection.identity(new AbortController().signal)
  await started.promise
  await expect(work).rejects.toMatchObject({ code: 'operation-timeout' })
  expect(transport!.aborted).toBe(true)
})

it('cancels only local waiting while retaining an accepted job for the original activity', async () => {
  const accepted = Promise.withResolvers<void>()
  const persist = Promise.withResolvers<void>()
  const committed = Promise.withResolvers<void>()
  let saved: unknown
  let submissions = 0
  const external: typeof fetch = async url => {
    const path = new URL(String(url)).pathname
    if (path.endsWith('get_public_key')) return json({ is_success: true, data: 'key' })
    if (path.endsWith('/user/login')) return json({ is_success: true, data: { token: token(7 * 86400), id: 'account-1' } })
    if (path.endsWith('/learner-key')) return json({ learnerKey: 'user:account-1' })
    if (path.endsWith('/access-code/verify')) return json({ success: true })
    if (path === '/api/generate-classroom') { submissions++; return json({ jobId: 'job-accepted', pollUrl: '/api/generate-classroom/job-accepted' }, 202) }
    return json({ status: 'running' })
  }
  const connection = new OpenmaicConnection(config, store(), { fetch: external, now: () => 0, encryptPassword: async () => 'encrypted' })
  const jobs = { async load() { return saved }, async save(_owner: unknown, value: unknown) {
    if (typeof value === 'object' && value !== null && 'jobId' in value) { accepted.resolve(); await persist.promise }
    saved = structuredClone(value)
    if (typeof value === 'object' && value !== null && 'jobId' in value) committed.resolve()
  } }
  const input = { learnerId: 'student-1', termId: 'term-1', blockId: 'block-1', requirement: 'Count to ten' }
  const controller = new AbortController()
  const pending = new OpenmaicGeneration(connection, jobs).run(input, controller.signal)
  try {
    await accepted.promise
    controller.abort(new Error('fixture-secret'))
    await expect(pending).rejects.toMatchObject({ code: 'operation-canceled' })
  } finally { persist.resolve() }
  await committed.promise
  expect(await new OpenmaicGeneration(connection, jobs).run({ ...input, jobId: 'job-accepted' }, new AbortController().signal)).toMatchObject({ status: 'generating', jobId: 'job-accepted', blockId: 'block-1' })
  expect(submissions).toBe(1)
})

it('checks every redirect before sending credentials and never exposes service errors', async () => {
  const calls: string[] = []
  const external: typeof fetch = async (url, init) => {
    const path = new URL(String(url)).pathname
    if (path.endsWith('get_public_key')) return json({ is_success: true, data: 'key' })
    if (path.endsWith('/user/login')) return json({ is_success: true, data: { token: token(7 * 86400), id: 'account-1' } })
    if (path.endsWith('/learner-key')) return json({ learnerKey: 'user:account-1' })
    calls.push(String(url))
    expect(init?.redirect).toBe('manual')
    if (path.endsWith('/start')) return new Response(null, { status: 302, headers: { location: '/api/persistence/next' } })
    if (path.endsWith('/next')) return new Response(null, { status: 302, headers: { location: 'https://other.test/fixture-secret' } })
    return json({ error: 'fixture-secret' }, 500)
  }
  const connection = new OpenmaicConnection(config, store(), { fetch: external, now: () => 0, encryptPassword: async () => 'encrypted' })
  await expect(connection.read('/api/persistence/start', new AbortController().signal)).rejects.toMatchObject({ code: 'unsafe-origin' })
  expect(calls).toEqual(['https://classroom.test/api/persistence/start', 'https://classroom.test/api/persistence/next'])
  await expect(connection.read('/api/persistence/failure', new AbortController().signal)).rejects.not.toThrow('fixture-secret')
})

it('rejects an altered durable polling path before making any generation request', async () => {
  const external: typeof fetch = async url => {
    const path = new URL(String(url)).pathname
    if (path.endsWith('get_public_key')) return json({ is_success: true, data: 'key' })
    if (path.endsWith('/user/login')) return json({ is_success: true, data: { token: token(7 * 86400), id: 'account-1' } })
    if (path.endsWith('/learner-key')) return json({ learnerKey: 'user:account-1' })
    throw new Error('Must not request an unvalidated saved poll URL')
  }
  const connection = new OpenmaicConnection(config, store(), { fetch: external, now: () => 0, encryptPassword: async () => 'encrypted' })
  const owner = { learnerId: 'student-1', termId: 'term-1', blockId: 'block-1' }
  const jobs = { async load() { return { ...owner, learnerKey: 'user:account-1', baseUrl: config.baseUrl, requirementHash: '', status: 'generating', jobId: 'job-1', pollUrl: 'https://classroom.test/private' } }, async save() {} }
  await expect(new OpenmaicGeneration(connection, jobs).run(owner, new AbortController().signal)).rejects.toMatchObject({ code: 'unsafe-origin' })
})

it('stops reading oversized streamed JSON before parsing or exposing its body', async () => {
  let canceled = false
  const connection = new OpenmaicConnection(config, store(), { fetch: async () => new Response(new ReadableStream({
    pull(controller) { controller.enqueue(new TextEncoder().encode('fixture-secret'.repeat(75000))) },
    cancel() { canceled = true },
  })) })
  await expect(connection.identity(new AbortController().signal)).rejects.toMatchObject({ code: 'response-too-large' })
  expect(canceled).toBe(true)
})

it('lets a second caller cancel its shared login wait without canceling the first caller', async () => {
  const login = Promise.withResolvers<Response>()
  const started = Promise.withResolvers<void>()
  let logins = 0
  const external: typeof fetch = async url => {
    const path = new URL(String(url)).pathname
    if (path.endsWith('get_public_key')) return json({ is_success: true, data: 'key' })
    if (path.endsWith('/user/login')) { logins++; started.resolve(); return login.promise }
    return json({ learnerKey: 'user:account-1' })
  }
  const connection = new OpenmaicConnection(config, store(), { fetch: external, now: () => 0, encryptPassword: async () => 'encrypted' })
  const first = connection.identity(new AbortController().signal)
  await started.promise
  const canceled = new AbortController()
  const second = connection.identity(canceled.signal)
  canceled.abort()
  await expect(second).rejects.toMatchObject({ code: 'operation-canceled' })
  login.resolve(json({ is_success: true, data: { token: token(7 * 86400), id: 'account-1' } }))
  expect(await first).toMatchObject({ learnerKey: 'user:account-1' })
  expect(logins).toBe(1)
})

it('rejects malformed and non-HTTP service addresses without echoing them', async () => {
  let requests = 0
  const connection = new OpenmaicConnection(config, store(), { fetch: async () => { requests++; throw new Error('Unexpected request') } })
  for (const address of ['https://[fixture-secret', 'blob:https://classroom.test/fixture-secret']) {
    await expect(connection.request(address, {}, new AbortController().signal)).rejects.toMatchObject({ code: 'unsafe-origin' })
    await expect(connection.request(address, {}, new AbortController().signal)).rejects.not.toThrow('fixture-secret')
  }
  expect(requests).toBe(0)
})


it.each([401, 403, 404])('renews only an expired bootstrap token (%s) on a fresh Host', async status => {
  let logins = 0
  let reads = 0
  const bootstrap = token(1)
  const secrets = { ...store(), async resolve(ref: string) { return ref === 'token' ? bootstrap : store().resolve(ref) } }
  const connection = new OpenmaicConnection({ ...config, tokenRef: 'token', accountId: 'account-1' }, secrets, {
    now: () => 2000, encryptPassword: async () => 'encrypted', fetch: async (url, init) => {
      const path = new URL(String(url)).pathname
      if (path.endsWith('get_public_key')) return json({ is_success: true, data: 'key' })
      if (path.endsWith('/user/login')) { logins++; return json({ is_success: true, data: { token: token(7 * 86400), id: 'account-1' } }) }
      if (path.endsWith('/learner-key')) return new Headers(init?.headers).get('cookie') === `auth_token=${bootstrap}` ? json({}, status) : json({ learnerKey: 'user:account-1' })
      reads++; return json({ answer: 'B' })
    },
  })
  if (status === 401) {
    expect(await connection.read('/api/persistence/test', new AbortController().signal)).toEqual({ answer: 'B' })
    expect(logins).toBe(1); expect(reads).toBe(1)
  } else {
    await expect(connection.read('/api/persistence/test', new AbortController().signal)).rejects.toMatchObject({ status })
    expect(logins).toBe(0); expect(reads).toBe(0)
  }
})

it('never submits or authenticates when progress is requested for a missing or unknown job', async () => {
  let requests = 0
  const connection = new OpenmaicConnection(config, store(), { fetch: async () => { requests++; throw new Error('No request is allowed') }, now: () => 0, encryptPassword: async () => 'encrypted' })
  const owner = { learnerId: 'child', termId: 'term', blockId: 'block' }
  const generation = new OpenmaicGeneration(connection, { async load() { return undefined }, async save() { throw new Error('No save is allowed') } })
  await expect(generation.poll(owner, new AbortController().signal)).rejects.toMatchObject({ code: 'generation-unknown' })
  expect(requests).toBe(0)
})

it.each(['upload', 'refused', 'unknown'] as const)('recovers a %s failure without losing material or duplicating an uncertain classroom', async failure => {
  let saved: unknown
  let uploads = 0, submissions = 0
  const requests: { path: string; body: unknown }[] = []
  const external: typeof fetch = async (url, init) => {
    const path = new URL(String(url)).pathname
    if (path.endsWith('get_public_key')) return json({ is_success: true, data: 'key' })
    if (path.endsWith('/user/login')) return json({ is_success: true, data: { token: token(7 * 86400), id: 'account-1' } })
    if (path.endsWith('/learner-key')) return json({ learnerKey: 'user:account-1' })
    if (path.endsWith('/access-code/verify')) return json({ success: true })
    requests.push({ path, body: init?.body })
    if (path === '/api/materials') {
      uploads++
      if (failure === 'upload' && uploads === 1) return json({}, 413)
      return json({ materialId: `material-${uploads}` }, 201)
    }
    if (path === '/api/generate-classroom') {
      submissions++
      if (submissions === 1 && failure === 'refused') return json({}, 422)
      if (failure === 'unknown') throw new TypeError('Connection lost after submission')
      return json({ jobId: 'job', pollUrl: '/api/generate-classroom/job' }, 202)
    }
    return json({ status: 'running' })
  }
  const connection = new OpenmaicConnection(config, store(), { fetch: external, now: () => 0, encryptPassword: async () => 'encrypted' })
  const jobs = { async load() { return saved }, async save(_owner: unknown, value: unknown) { saved = structuredClone(value) } }
  const input = { learnerId: 'student', termId: 'term', blockId: 'course', requirement: 'One task at a time', material: { filename: 'lesson.md', text: 'Original textbook content', images: [{ filename: 'page-1.webp', data: Buffer.from('image bytes').toString('base64') }] } }
  const run = () => new OpenmaicGeneration(connection, jobs).run(input, new AbortController().signal)
  await expect(run()).rejects.toThrow()
  if (failure === 'unknown') {
    await expect(run()).rejects.toMatchObject({ code: 'generation-unknown' })
    expect(submissions).toBe(1)
  } else {
    expect(await run()).toMatchObject({ status: 'generating', jobId: 'job' })
    const submission = JSON.parse(String(requests.filter(row => row.path === '/api/generate-classroom').at(-1)!.body))
    expect(submission).toMatchObject({ requirement: input.requirement, materialIds: [expect.any(String), expect.any(String)] })
    expect(JSON.stringify(submission)).not.toContain(input.material.text)
    expect(requests.some(row => row.path === '/api/materials' && row.body === input.material.text)).toBe(true)
    expect(requests.some(row => row.path === '/api/materials' && Buffer.isBuffer(row.body) && row.body.toString() === 'image bytes')).toBe(true)
  }
})

it.each([0, 1, 3])('submits twenty pages and %i recordings within five official material IDs', async count => {
  const connection = new OpenmaicConnection(config, store())
  vi.spyOn(connection, 'identity').mockResolvedValue({ baseUrl: config.baseUrl, learnerKey: 'child', accountId: 'one', expiresAt: 1 })
  vi.spyOn(connection, 'prepareGeneration').mockResolvedValue()
  const uploads: RequestInit[] = []
  const wire = vi.spyOn(connection, 'request').mockImplementation(async (path, init) => {
    if (path === '/api/materials') return { materialId: 'material-' + uploads.push(init) }
    return { jobId: 'job', pollUrl: '/api/generate-classroom/job' }
  })
  const images = await Promise.all(Array.from({ length: 20 }, async (_, i) => ({
    filename: 'page-' + (i + 1) + '.webp',
    data: (await sharp({ create: { width: 8, height: 6, channels: 3, background: { r: i * 10, g: i * 10, b: i * 10 } } }).webp({ lossless: true }).toBuffer()).toString('base64'),
  })))
  const owner = { learnerId: 'learner', termId: 'term', blockId: 'block' }
  const transport = new OpenmaicGeneration(connection, { load: async () => undefined, save: async () => {} })
  const audio = Array.from({ length: count }, (_, i) => ({ filename: `reading-${i}.m4a`, mediaType: 'audio/mp4' as const, data: Buffer.from('original recording ' + i).toString('base64') }))
  await transport.run({ ...owner, requirement: 'Count', material: { filename: 'book.md', text: 'Twenty pages', images, audio } }, new AbortController().signal)
  expect(uploads).toHaveLength(5)
  expect(JSON.parse(String(wire.mock.lastCall?.[1].body))).toEqual({ requirement: 'Count', materialIds: [1, 2, 3, 4, 5].map(i => 'material-' + i) })
  for (const [index, item] of audio.entries()) {
    expect(uploads[index + 1]!.body).toEqual(Buffer.from(item.data, 'base64'))
    expect(new Headers(uploads[index + 1]!.headers).get('content-type')).toBe('audio/mp4')
  }
  const groupSize = Math.ceil(20 / (4 - count))
  for (const [index, init] of uploads.slice(1 + count).entries()) {
    if (!Buffer.isBuffer(init.body)) throw new Error('Missing image bytes')
    const { data, info } = await sharp(init.body).raw().toBuffer({ resolveWithObject: true })
    const pages = Math.min(groupSize, 20 - index * groupSize)
    expect(info.height).toBe(pages * 6)
    for (let page = 0; page < pages; page++) expect(Math.abs(data[(page * 6 + 3) * info.width * info.channels]! - (index * groupSize + page) * 10)).toBeLessThan(4)
  }
})

it('retries the original paused step idempotently, retains warnings and targets one failed image', async () => {
  const conn = new OpenmaicConnection(config, store())
  vi.spyOn(conn, 'identity').mockResolvedValue({ baseUrl: config.baseUrl, learnerKey: 'child', accountId: 'one', expiresAt: 1 })
  const signal = new AbortController().signal
  const owner = { learnerId: 'learner', termId: 'term', blockId: 'block' }
  const pollUrl = config.baseUrl + '/api/generate-classroom/job'
  let saved: unknown = { ...owner, learnerKey: 'child', baseUrl: config.baseUrl, requirementHash: '', status: 'generating', pollUrl, jobId: 'job' }
  const jobs = { async load() { return saved }, async save(_owner: unknown, value: unknown) { saved = structuredClone(value) } }
  const poll = () => new OpenmaicGeneration(conn, jobs)
  const wire = vi.spyOn(conn, 'request').mockResolvedValueOnce({ status: 'failed', runState: 'paused', retryable: true, error: 'scene:2:content: provider timeout' })
  expect(await poll().run(owner, signal)).toMatchObject({ status: 'failed', error: 'scene:2:content: provider timeout', retryable: true })
  wire.mockRejectedValueOnce(new Error('lost reply'))
  await expect(poll().run({ ...owner, retry: {} }, signal)).rejects.toThrow('lost reply')
  const firstCommand = wire.mock.lastCall?.[1].body
  wire.mockResolvedValueOnce({ success: true }).mockResolvedValueOnce({ status: 'succeeded', result: { classroomId: 'stage', warning: '1 image missing' } })
  expect(await poll().run({ ...owner, retry: {} }, signal)).toMatchObject({ status: 'ready', warning: '1 image missing' })
  expect(wire.mock.calls[2]?.[1].body).toBe(firstCommand)
  wire.mockResolvedValueOnce({ success: true }).mockResolvedValueOnce({ status: 'succeeded', result: { classroomId: 'stage' } })
  expect(await poll().run({ ...owner, retry: { elementId: 'image-1' } }, signal)).not.toHaveProperty('warning')
  const retry = wire.mock.calls[4]!
  expect(retry[0]).toBe('/api/generation-runs/job/retry')
  expect(JSON.parse(String(retry[1].body))).toMatchObject({ commandId: expect.any(String), media: { elementId: 'image-1' } })
  expect(wire.mock.calls.every(([path]) => path !== '/api/generate-classroom')).toBe(true)
})
