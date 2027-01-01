import { Context } from '@deepseek-ai/cordis'
import { mkdtemp, mkdir, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { expect, it, onTestFinished, vi } from 'vitest'
import { StudentRecords } from '../../src/student/records/service.ts'
import { StudentOpenmaic, openmaicConfig } from '../../src/student/openmaic/service.ts'

it('serializes OpenMAIC job reads and waits for generation work before Host disposal', async () => {
  const root = await mkdtemp(join(tmpdir(), 'student-openmaic-service-'))
  const workspace = join(root, 'workspace')
  await mkdir(workspace)
  const ctx = new Context()
  onTestFinished(async () => { await ctx.fiber.dispose(); await rm(root, { recursive: true, force: true }) })
  ctx.provide('credentials', { async resolve() {}, async readRecord() {}, async modifyRecord() {} } as Context['credentials'])
  await ctx.plugin(StudentRecords, { root: join(root, 'records') })
  await ctx.plugin(StudentOpenmaic, openmaicConfig({ accountRef: '', passwordRef: '', accessCodeRef: '', tokenRef: '' }))

  Object.assign(ctx.studentOpenmaic.connection, {
    async identity() { return { baseUrl: 'https://open.maic.chat', learnerKey: 'user:child' } },
    async prepareGeneration() {},
    async request() { return { jobId: 'job-1', pollUrl: '/api/generate-classroom/job-1' } },
  })
  const store = ctx.studentRecords.current(workspace)
  const loaded = Promise.withResolvers<unknown>()
  const loadStarted = Promise.withResolvers<void>()
  const job = store.job.bind(store)
  store.job = (id, payload) => {
    if (id === 'block-1' && payload === undefined) { loadStarted.resolve(); return loaded.promise }
    return job(id, payload)
  }
  const queued = vi.spyOn(ctx.studentRecords, 'run')
  const generation = ctx.studentOpenmaic.generation(workspace)
  const running = generation.run({ learnerId: 'child', termId: 'default', blockId: 'block-1', requirement: 'Count to ten' }, new AbortController().signal)
  await loadStarted.promise
  expect(queued).toHaveBeenCalledWith(workspace, expect.any(Function))

  let disposed = false
  const disposing = ctx.fiber.dispose().then(() => { disposed = true })
  await Promise.resolve()
  expect(disposed).toBe(false)
  loaded.resolve(undefined)
  await running.catch(() => undefined)
  await disposing
  expect(disposed).toBe(true)
})
