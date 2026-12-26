import { expect, it, vi } from 'vitest'
import sharp from 'sharp'
import { Context } from '@deepseek-ai/cordis'
import type { StudyStructuredTaskOptions } from '../../src/student/tutoring/assist.ts'
import { recognizeMistakes } from '../../src/student/mistakes/parser.ts'

const run = vi.hoisted(() => vi.fn<(options: StudyStructuredTaskOptions<unknown>) => unknown>())
vi.mock('../../src/student/tutoring/assist.ts', () => ({ runStudyStructuredTask: (_ctx: Context, options: StudyStructuredTaskOptions<unknown>) => run(options) }))
const region = (pageId: string) => ({ pageId, x: 0, y: .5, width: .5, height: .5 })
const question = { number: '1', stem: 'text', answer: 'response', judgment: 'wrong', regions: [region('second'), region('first')] }
async function recognize(signal = new AbortController().signal) {
  const bytes = await sharp({ create: { width: 80, height: 60, channels: 3, background: 'blue' } }).jpeg().withMetadata({ orientation: 6 }).toBuffer()
  return recognizeMistakes(Object.assign(new Context(), { logger: { warn: vi.fn() } }), 'workspace', 'session', 'paper', ['first', 'second'].map(id => ({ id, bytes })), { provider: 'test', model: 'test' }, signal)
}
it('reviews all upright fragments of a single cross-page question together in photo order', async () => {
  const sizes: number[] = []
  run.mockImplementationOnce(o => o.parse({ questions: [question] })).mockImplementationOnce(async o => {
    const parts = await o.prepareContent()
    for (const part of parts) if (part.type === 'image') {
      const meta = await sharp(Buffer.from(part.data, 'base64')).metadata()
      sizes.push(meta.width, meta.height)
    }
    return o.parse({ checks: [{ id: 0, matches: true }] })
  })
  const result = await recognize()
  expect(sizes).toEqual([30, 40, 30, 40])
  expect(result).toMatchObject([{ judgment: 'wrong', regions: [region('first'), region('second')] }])
})
it.each([{ checks: [] }, { checks: [{ id: 0, matches: false }] }, { checks: [{ id: 1, matches: true }] }])('holds incomplete or mismatched evidence for review %#', async ({ checks }) => {
  run.mockImplementationOnce(o => o.parse({ questions: [question] })).mockImplementationOnce(o => o.parse({ checks }))
  expect(await recognize()).toMatchObject([{ judgment: 'unknown', diagnosis: expect.stringContaining('来源待核对') }])
})
it('does not save candidates after cancellation during review', async () => {
  const controller = new AbortController()
  run.mockImplementationOnce(o => o.parse({ questions: [question] })).mockImplementationOnce(() => { controller.abort(); throw new Error() })
  await expect(recognize(controller.signal)).rejects.toMatchObject({ name: 'AbortError' })
})
