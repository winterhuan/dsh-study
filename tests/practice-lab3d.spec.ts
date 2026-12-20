import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { createToolResultMessage, ToolCallId } from '@deepseek-ai/dsh-llm'
import { SessionSeq, type SessionEvent } from '@deepseek-ai/dsh-session'
import { describe, expect, it } from 'vitest'
import { study3dLabTool } from '../src/lab3d.ts'
import { study3dLabMetaFrom } from '../src/lab3d-meta.ts'
import { StudentRecordStore } from '../src/student/records/store.ts'
import { PracticeVariantPrefetcher } from '../src/student/practice/prefetch.ts'
import { resolvePracticeRecord } from '../src/student/practice/resolve.ts'
import type { PracticeRecordInput } from '../src/student/practice/schema.ts'

const callId = ToolCallId('lab3d-call')
const cells = [
  { id: 'a', row: 0, col: 0 }, { id: 'b', row: -1, col: 0 }, { id: 'c', row: 1, col: 0 },
  { id: 'd', row: 0, col: -1 }, { id: 'e', row: 0, col: 1 }, { id: 'f', row: -2, col: 0 },
]

function events(meta: unknown, isError = false, args: unknown = {}): SessionEvent[] {
  const callSeq = SessionSeq(0)
  return [
    { type: 'tool/call', seq: callSeq, time: 0, data: { turn: 1, step: 1, callId, name: 'study_3d_lab', arguments: JSON.stringify(args) } },
    { type: 'tool/result', seq: SessionSeq(1), time: 1, data: { meta, message: createToolResultMessage({ callId, content: [{ type: 'text', text: 'lab result' }], isError }), turn: 1, step: 1 }, surfaceOp: 'append', sourceEventSeqs: [callSeq] },
  ]
}

function makeAgent(source: readonly SessionEvent[] = []): Agent {
  return { session: { readEvents: async () => source } } as Agent
}

function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'study-lab3d-practice-'))
  const store = new StudentRecordStore(join(root, 'records.sqlite'), root)
  return { root, store, owner: JSON.stringify(store.courseOwner()) }
}

describe('3D lab tool and Host practice evidence', () => {
  it('rebuilds hidden scene answers from the matching Host call and never trusts public metadata alone', async () => {
    const { root, store } = fixture()
    try {
      const props = [
        { id: 'm', shape: 'moon', label: '明月', slot: 0 },
        { id: 'b', shape: 'boat', label: '小船', slot: 1 },
      ]
      const material = { owner: store.courseOwner(), title: 'Language', selection: { kind: 'passage' as const, bookId: 'book', lessonId: 'lesson', indexSha256: 'a'.repeat(64) } }
      const find = { engine: 'scene-diorama', scene: 'poem-landscape', props, challenge: { kind: 'find-item', prompt: 'Find the moon', targetPropId: 'm' } }
      const imagery = { ...find, challenge: { kind: 'light-imagery', clues: ['举头望明月', '孤帆远影碧空尽'], targetOrder: ['m', 'b'] } }
      const published = async (spec: unknown) => {
        const args = { title: 'Scene', mode: 'challenge', specJson: JSON.stringify(spec) }
        const result = await study3dLabTool().execute(args, {} as never)
        const meta = { kind: 'study-3d-lab', ...result }
        expect(result.spec).not.toHaveProperty('challenge.targetPropId')
        expect(result.spec).not.toHaveProperty('challenge.targetOrder')
        return { args, meta }
      }
      const resolve = (sourceEvents: SessionEvent[], answer: unknown, ownerMaterial = material) => resolvePracticeRecord(makeAgent(sourceEvents), store, root, [], new PracticeVariantPrefetcher(), {
        requestId: 'scene-check', source: { kind: 'lab3d', callId }, answer: JSON.stringify(answer), recording: false, usedHint: false,
      }, new AbortController().signal, ownerMaterial)
      const { args, meta } = await published(find)
      expect((await resolve(events(meta, false, args), { kind: 'scene-pick', propId: 'm' })).resolvedEvaluation?.outcome).toBe('correct')
      const miss = await resolve(events(meta, false, args), { kind: 'scene-pick', propId: 'b' })
      expect(miss.resolvedEvaluation).toMatchObject({ outcome: 'incorrect', feedback: expect.not.stringContaining('明月') })
      await expect(resolve(events(meta), { kind: 'scene-pick', propId: 'm' })).rejects.toThrow('规格无效')
      await expect(resolve(events(meta, true, args), { kind: 'scene-pick', propId: 'm' })).rejects.toThrow('已失效')
      await expect(resolve(events(meta, false, { ...args, mode: 'demo' }), { kind: 'scene-pick', propId: 'm' })).rejects.toThrow('规格无效')
      await expect(resolve(events(meta, false, { ...args, specJson: '{' }), { kind: 'scene-pick', propId: 'm' })).rejects.toThrow('规格无效')
      const different = { ...find, props: props.map(prop => ({ ...prop, label: 'different' })) }
      await expect(resolve(events(meta, false, { ...args, specJson: JSON.stringify(different) }), { kind: 'scene-pick', propId: 'm' })).rejects.toThrow('规格无效')
      await expect(resolve(events(meta, false, args), { kind: 'scene-pick', propId: 'm' }, { ...material, owner: { learnerId: 'other', termId: 'other' } })).rejects.toThrow('当前学习档案')
      const wrongCall = events(meta, false, args).map(event => event.type === 'tool/call' ? { ...event, data: { ...event.data, callId: ToolCallId('other-call') } } : event)
      await expect(resolve(wrongCall, { kind: 'scene-pick', propId: 'm' })).rejects.toThrow('已失效')
      const poem = await published(imagery)
      expect((await resolve(events(poem.meta, false, poem.args), { kind: 'scene-sequence', propIds: ['m', 'b'] })).resolvedEvaluation?.outcome).toBe('correct')
      expect((await resolve(events(poem.meta, false, poem.args), { kind: 'scene-sequence', propIds: ['b', 'm'] })).resolvedEvaluation).toMatchObject({ outcome: 'incorrect', feedback: expect.stringContaining('第 1 处') })
      await expect(resolve(events(poem.meta, false, poem.args), { kind: 'scene-pick', propId: 'm' })).rejects.toThrow('规格无效')
    } finally { store.close(); rmSync(root, { recursive: true, force: true }) }
  })

  it('validates tool specs and strips reference voxels for build-from-views challenges', async () => {
    const tool = study3dLabTool()
    const result = await tool.execute({ title: 'Build', mode: 'challenge', specJson: JSON.stringify({ engine: 'voxel-views', gridSize: 2, voxels: [[0, 0, 0]], challenge: { kind: 'build-from-views' } }) }, {} as never)
    const publicSpec = typeof result.spec === 'string' ? JSON.parse(result.spec) : result.spec
    expect(publicSpec).not.toHaveProperty('voxels')
    expect(publicSpec).toHaveProperty('challenge.targetViews')
    const drawing = await tool.execute({ title: 'Draw', mode: 'challenge', specJson: JSON.stringify({ engine: 'voxel-views', gridSize: 2, voxels: [[0, 0, 0]], challenge: { kind: 'draw-projection', view: 'front' } }) }, {} as never)
    expect(drawing.spec).toHaveProperty('voxels')
    expect(drawing.spec).toHaveProperty('challenge.target')
    await expect(tool.execute({ title: 'Bad', mode: 'challenge', specJson: '{' }, {} as never)).rejects.toThrow('合法的 JSON')
    await expect(tool.execute({ title: 'Bad', mode: 'demo', specJson: JSON.stringify({ engine: 'voxel-views', gridSize: 2, voxels: [[0, 2, 0]], requireGravity: true }) }, {} as never)).rejects.toThrow()
  })

  it('resolves a successful challenge, rejects self-assessment, and records deterministic assisted evidence idempotently', async () => {
    const { root, store, owner } = fixture()
    try {
      store.learningRewards.command(owner, { action: 'theme', revision: 0, theme: 'ocean' }, [], () => true, Date.now() - 100)
      const meta = study3dLabMetaFrom({ kind: 'study-3d-lab', title: 'Opposite faces', mode: 'challenge', spec: { engine: 'cube-net', cells, baseCellId: 'a', challenge: { kind: 'opposite-face', targetCellId: 'a' } } })!
      const material = { owner: store.courseOwner(), title: 'Geometry', selection: { kind: 'passage' as const, bookId: 'book', lessonId: 'lesson', indexSha256: 'a'.repeat(64) } }
      const input: PracticeRecordInput = { requestId: 'lab-attempt', source: { kind: 'lab3d', callId }, answer: JSON.stringify({ kind: 'opposite-face', selectedCellId: 'f' }), recording: false, usedHint: true }
      const resolved = await resolvePracticeRecord(makeAgent(events(meta)), store, root, [], new PracticeVariantPrefetcher(), input, new AbortController().signal, material)
      const recorded = store.practice.record(owner, 'session-1', resolved)
      expect(recorded.attempt).toMatchObject({ outcome: 'correct', hint: 'assisted', answer: expect.stringContaining('原提交') })
      expect(store.practice.retry(owner, 'session-1', input)).toMatchObject({ duplicated: true, attempt: { id: 'lab-attempt' } })
      const independentInput = { ...input, requestId: 'lab-independent', usedHint: false }
      const independent = await resolvePracticeRecord(makeAgent(events(meta)), store, root, [], new PracticeVariantPrefetcher(), independentInput, new AbortController().signal, material)
      expect(store.practice.record(owner, 'session-1', independent).attempt.hint).toBe('independent')
      await expect(resolvePracticeRecord(makeAgent(events(meta)), store, root, [], new PracticeVariantPrefetcher(), { ...input, requestId: 'self', selfOutcome: 'correct' }, new AbortController().signal, material)).rejects.toThrow('不能使用自查')
      const pending = store.learningRewards.view(owner, store.practice.evidence(owner), () => true, Date.now() + 1).pending
      expect(pending).toHaveLength(1)
      expect(['practice/lab-attempt', 'practice/lab-independent']).toContain(pending[0]!.id)
    } finally { store.close(); rmSync(root, { recursive: true, force: true }) }
  })

  it('rejects failed tool events and cross-owner material', async () => {
    const { root, store } = fixture()
    try {
      const meta = { kind: 'study-3d-lab', title: 'Build', mode: 'challenge', spec: { engine: 'voxel-views', gridSize: 2, requireGravity: false, challenge: { kind: 'build-from-views', targetViews: { front: [[true, false], [false, false]], left: [[true, false], [false, false]], top: [[true, false], [false, false]] }, requireGravity: false } } }
      const input: PracticeRecordInput = { requestId: 'bad-owner', source: { kind: 'lab3d', callId }, answer: JSON.stringify({ kind: 'build-from-views', voxels: [[0, 0, 0]] }), recording: false, usedHint: false }
      const wrongMaterial = { owner: { learnerId: 'other', termId: 'other' }, selection: { kind: 'passage' as const, bookId: 'book', lessonId: 'lesson', indexSha256: 'b'.repeat(64) } }
      await expect(resolvePracticeRecord(makeAgent(events(meta)), store, root, [], new PracticeVariantPrefetcher(), input, new AbortController().signal, wrongMaterial)).rejects.toThrow('当前学习档案')
      await expect(resolvePracticeRecord(makeAgent(events(meta, true)), store, root, [], new PracticeVariantPrefetcher(), input, new AbortController().signal, { ...wrongMaterial, owner: store.courseOwner() })).rejects.toThrow('已失效')
    } finally { store.close(); rmSync(root, { recursive: true, force: true }) }
  })

  it('hides the scale solution and host-checks the learner substitution', async () => {
    const { root, store } = fixture()
    try {
      const authored = { engine: 'balance-scale' as const, leftWeights: [2], rightWeights: [12], unknown: { side: 'left' as const, count: 2, value: 5 }, challenge: { kind: 'solve-unknown' as const } }
      const tool = study3dLabTool()
      const result = await tool.execute({ title: '求出砝码', mode: 'challenge', specJson: JSON.stringify(authored) }, {} as never)
      expect(result.spec).not.toHaveProperty('unknown.value')
      const meta = study3dLabMetaFrom({ kind: 'study-3d-lab', title: '求出砝码', mode: 'challenge', spec: result.spec })!
      const material = { owner: store.courseOwner(), title: 'Math', selection: { kind: 'passage' as const, bookId: 'book', lessonId: 'lesson', indexSha256: 'a'.repeat(64) } }
      const resolve = (value: number, requestId: string) => resolvePracticeRecord(makeAgent(events(meta)), store, root, [], new PracticeVariantPrefetcher(), {
        requestId, source: { kind: 'lab3d', callId }, answer: JSON.stringify({ kind: 'solve-unknown', value }), recording: false, usedHint: false,
      }, new AbortController().signal, material)
      expect((await resolve(5, 'scale-correct')).resolvedEvaluation).toMatchObject({ outcome: 'correct' })
      expect((await resolve(4, 'scale-wrong')).resolvedEvaluation).toMatchObject({ outcome: 'incorrect', feedback: expect.not.stringContaining('5') })
      await expect(resolve(5, 'scale-wrong-kind').then(() => undefined)).resolves.toBeUndefined()
    } finally { store.close(); rmSync(root, { recursive: true, force: true }) }
  })

  it('host-checks finite-multiset mass placement and volume answers', async () => {
    const { root, store } = fixture()
    try {
      const material = { owner: store.courseOwner(), title: 'Math', selection: { kind: 'passage' as const, bookId: 'book', lessonId: 'lesson', indexSha256: 'a'.repeat(64) } }
      const resolve = async (spec: unknown, answer: unknown, requestId: string) => {
        const meta = study3dLabMetaFrom({ kind: 'study-3d-lab', title: 'Math lab', mode: 'challenge', spec })!
        return resolvePracticeRecord(makeAgent(events(meta)), store, root, [], new PracticeVariantPrefetcher(), {
          requestId, source: { kind: 'lab3d', callId }, answer: JSON.stringify(answer), recording: false, usedHint: false,
        }, new AbortController().signal, material)
      }
      const balance = { engine: 'balance-scale', leftWeights: [4], rightWeights: [], availableWeights: [2, 2], challenge: { kind: 'balance-weights', targetSide: 'right' } }
      expect((await resolve(balance, { kind: 'balance-weights', addedWeights: [2, 2] }, 'pool-correct')).resolvedEvaluation).toMatchObject({ outcome: 'correct' })
      expect((await resolve(balance, { kind: 'balance-weights', addedWeights: [2, 2, 2] }, 'pool-cheat')).resolvedEvaluation).toMatchObject({ outcome: 'incorrect' })
      const volume = { engine: 'volume-container', variant: 'fill-box', dimensions: [3, 2, 2], prefilledCount: 4, challenge: { kind: 'box-remaining-blocks' } }
      expect((await resolve(volume, { kind: 'volume-answer', value: 8 }, 'volume-correct')).resolvedEvaluation).toMatchObject({ outcome: 'correct' })
      expect((await resolve(volume, { kind: 'volume-answer', value: 12 }, 'volume-total')).resolvedEvaluation).toMatchObject({ outcome: 'incorrect' })
      const cone = { engine: 'volume-container', variant: 'cone-cylinder', radius: 2, height: 6, cylinderVolume: 15, challenge: { kind: 'cone-volume' } }
      expect((await resolve(cone, { kind: 'volume-answer', value: 5 }, 'cone-correct')).resolvedEvaluation).toMatchObject({ outcome: 'correct' })
    } finally { store.close(); rmSync(root, { recursive: true, force: true }) }
  })
})
