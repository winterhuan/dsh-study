/** Unit tests for the responsive learning pipeline: tier routing, local evaluator, PracticeStore, fast model fallback, and practice pack tool. */
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { supportsLocalPractice } from '../../src/student/practice/eligibility.ts'
import {
  buildChineseWordHints,
  buildEnglishWordHints,
  buildMathHints,
  classifyMistakeCheck,
  evaluatePracticeAnswer,
} from '../../src/student/practice/evaluate.ts'
import { StudentRecordStore } from '../../src/student/records/store.ts'
import { resolveFastModelConfig } from '../../src/student/fast-model/config.ts'
import { practicePackMetaFrom, studyPracticePackTool } from '../../src/practice-pack.ts'
import { learningStatus } from '../../src/student/profile/derive.ts'
import { rewardKind, rewardQuestion } from '../../src/student/rewards/derive.ts'
import type { TutoringSelection } from '../../src/student/tutoring/schema.ts'

const digest = 'a'.repeat(64)

describe('supportsLocalPractice three-tier routing', () => {
  it('routes Tier A and objective Tier B modes to local zero-wait practice while keeping open modes conversational', () => {
    const localCases: TutoringSelection[] = [
      { kind: 'audio', bookId: 'b1', lessonId: 'l1', indexSha256: digest, audioId: 'a1', sha256: digest },
      { kind: 'recitation', bookId: 'b1', lessonId: 'l1', indexSha256: digest },
      { kind: 'vocabulary', bookId: 'b1', lessonId: 'l1', indexSha256: digest, entryIds: ['v1'], mode: 'spell' },
      { kind: 'vocabulary', bookId: 'b1', lessonId: 'l1', indexSha256: digest, entryIds: ['v1'], mode: 'listen-phonics' },
      { kind: 'chinese-wordbook', bookId: 'b1', lessonId: 'l1', indexSha256: digest, entryIds: ['c1'], mode: 'recognize' },
      { kind: 'chinese-wordbook', bookId: 'b1', lessonId: 'l1', indexSha256: digest, entryIds: ['c1'], mode: 'dictate' },
      { kind: 'math-notebook', bookId: 'b1', lessonId: 'l1', indexSha256: digest, entryIds: ['m1'], mode: 'recall' },
      { kind: 'mistake', mistakeId: 'mk1', revision: 1 },
      { kind: 'mistakes', questions: [{ mistakeId: 'mk1', revision: 1 }], group: { bookId: 'b1', lessonId: 'l1' } },
    ]
    for (const item of localCases) expect(supportsLocalPractice(item)).toBe(true)

    const chatCases: TutoringSelection[] = [
      { kind: 'vocabulary', bookId: 'b1', lessonId: 'l1', indexSha256: digest, entryIds: ['v1'], mode: 'context' },
      { kind: 'chinese-wordbook', bookId: 'b1', lessonId: 'l1', indexSha256: digest, entryIds: ['c1'], mode: 'sentence' },
      { kind: 'math-notebook', bookId: 'b1', lessonId: 'l1', indexSha256: digest, entryIds: ['m1'], mode: 'flaw' },
      { kind: 'math-notebook', bookId: 'b1', lessonId: 'l1', indexSha256: digest, entryIds: ['m1'], mode: 'apply' },
      { kind: 'passage', bookId: 'b1', lessonId: 'l1', indexSha256: digest },
      { kind: 'roleplay', bookId: 'b1', lessonId: 'l1', indexSha256: digest, mode: 'script' },
      { kind: 'writing', bookId: 'b1', lessonId: 'l1', indexSha256: digest },
      { kind: 'math-example', bookId: 'b1', lessonId: 'l1', indexSha256: digest },
      { kind: 'math-variant', bookId: 'b1', lessonId: 'l1', indexSha256: digest },
    ]
    for (const item of chatCases) expect(supportsLocalPractice(item)).toBe(false)
  })
})

describe('deterministic practice evaluation and non-spoiler hints', () => {
  it('checks English spelling with normalization and gives non-spoiler feedback on misses', () => {
    expect(evaluatePracticeAnswer({ answer: "I'm ready!", checkKind: 'english-spell', acceptedAnswers: ['I am ready'] }).outcome).toBe('correct')
    const miss = evaluatePracticeAnswer({ answer: 'aple', checkKind: 'english-spell', acceptedAnswers: ['apple'] })
    expect(miss.outcome).toBe('incorrect')
    expect(miss.feedback).not.toContain('apple')
    const hints = buildEnglishWordHints('train', 'The train is fast.')
    expect(hints.phonics.length).toBeGreaterThan(0)
    expect(hints.hints.some(h => h.includes('______'))).toBe(true)
    expect(hints.hints.every(h => !h.toLowerCase().includes('train'))).toBe(true)
  })

  it('evaluates equivalent rational math answers and keeps audio-only attempts unknown', () => {
    expect(evaluatePracticeAnswer({ answer: '0.5', checkKind: 'math-expr', acceptedAnswers: ['1/2'] }).outcome).toBe('correct')
    expect(evaluatePracticeAnswer({ answer: '35 厘米', checkKind: 'math-expr', acceptedAnswers: ['35cm'] }).outcome).toBe('correct')
    expect(evaluatePracticeAnswer({ answer: '0.5（厘米）', checkKind: 'math-expr', acceptedAnswers: ['1/2cm'] }).outcome).toBe('correct')
    expect(evaluatePracticeAnswer({ answer: '38 平方厘米', checkKind: 'math-expr', acceptedAnswers: ['38（cm2）'] }).outcome).toBe('correct')
    expect(evaluatePracticeAnswer({ answer: '', recording: true, checkKind: 'english-spell', acceptedAnswers: ['hello'] }).outcome).toBe('unknown')
    expect(buildMathHints('42 - 17 = ?')[0]).toContain('个位不够减')
    expect(buildChineseWordHints('春风', 'chūn fēng', '春天的风', '春风吹绿了柳树。').every(h => !h.includes('春风'))).toBe(true)
    expect(classifyMistakeCheck('35cm', 'math').checkKind).toBe('math-expr')
    expect(classifyMistakeCheck('因为小明先走了三步，然后再回头，所以一共六步。', 'math').checkKind).toBe('self-check')
  })

  it('verifies full arithmetic equations with optional units while rejecting inconsistent math or wrong units', () => {
    for (const acceptedAnswers of [['38'], ['38页'], ['38（页）'], ['68-30=38'], ['68-30=38（页）'], ['38', '38页']]) {
      expect(evaluatePracticeAnswer({ answer: '68 - 30 = 38 页', checkKind: 'math-expr', acceptedAnswers }).outcome).toBe('correct')
      expect(evaluatePracticeAnswer({ answer: '68-30=38（页）', checkKind: 'math-expr', acceptedAnswers }).outcome).toBe('correct')
    }
    expect(evaluatePracticeAnswer({ answer: '38页', checkKind: 'math-expr', acceptedAnswers: ['68 - 30 = 38（页）'] }).outcome).toBe('correct')
    expect(evaluatePracticeAnswer({ answer: '10 + 20 + 8 = 30 + 8 = 38（页）', checkKind: 'math-expr', acceptedAnswers: ['38页'] }).outcome).toBe('correct')
    expect(evaluatePracticeAnswer({ answer: '3余2', checkKind: 'math-expr', acceptedAnswers: ['3...2'] }).outcome).toBe('correct')
    expect(evaluatePracticeAnswer({ answer: 'x = 4', checkKind: 'math-expr', acceptedAnswers: ['x=4'] }).outcome).toBe('correct')

    // Inconsistent equations, wrong units, missing required units, and non-unit suffixes must fail.
    expect(evaluatePracticeAnswer({ answer: '68 - 20 = 38 页', checkKind: 'math-expr', acceptedAnswers: ['38页'] }).outcome).toBe('incorrect')
    expect(evaluatePracticeAnswer({ answer: '68 - 30 = 39 页', checkKind: 'math-expr', acceptedAnswers: ['39页'] }).outcome).toBe('incorrect')
    expect(evaluatePracticeAnswer({ answer: '10 + 20 + 8 = 25 + 8 = 38 页', checkKind: 'math-expr', acceptedAnswers: ['38页'] }).outcome).toBe('incorrect')
    expect(evaluatePracticeAnswer({ answer: '68 - 30 = 38 米', checkKind: 'math-expr', acceptedAnswers: ['38页'] }).outcome).toBe('incorrect')
    expect(evaluatePracticeAnswer({ answer: '68 - 30 = 38 米', checkKind: 'math-expr', acceptedAnswers: ['38', '38页'] }).outcome).toBe('incorrect')
    expect(evaluatePracticeAnswer({ answer: '68 - 30 = 38', checkKind: 'math-expr', acceptedAnswers: ['38页'] }).outcome).toBe('incorrect')
    expect(evaluatePracticeAnswer({ answer: '38%', checkKind: 'math-expr', acceptedAnswers: ['38'] }).outcome).toBe('incorrect')
    expect(evaluatePracticeAnswer({ answer: '3x', checkKind: 'math-expr', acceptedAnswers: ['3'] }).outcome).toBe('incorrect')
  })
})

describe('PracticeStore persistence, idempotency, and evidence projection', () => {
  it('persists verified attempts into LearningEvidence and respects assisted/audio-only guardrails', () => {
    const dir = mkdtempSync(join(tmpdir(), 'study-practice-store-'))
    try {
      const store = new StudentRecordStore(join(dir, 'student.sqlite'), dir)
      const owner = JSON.stringify(store.courseOwner())
      const selection: TutoringSelection = { kind: 'vocabulary', bookId: 'en-1', lessonId: 'u1', indexSha256: digest, entryIds: ['w1'], mode: 'spell' }
      const resolved = (requestId: string, answer: string, options: { usedHint?: boolean; acceptedAnswers?: string[]; recording?: boolean; question?: string } = {}) => ({
        requestId,
        source: { kind: 'prepared-item' as const, selection, itemId: 'practice-item' },
        selection,
        title: '生词复习 · Unit 1',
        question: options.question ?? '看中文拼写英文：苹果',
        answer,
        recording: options.recording ?? false,
        usedHint: options.usedHint ?? false,
        targetId: 'w1',
        checkKind: 'english-spell' as const,
        acceptedAnswers: options.acceptedAnswers ?? ['apple'],
      })

      const first = store.practice.record(owner, 'sess-1', resolved('req-1', 'apple'), 1_000_000)
      expect(first.duplicated).toBe(false)
      expect(first.attempt.outcome).toBe('correct')
      expect(first.attempt.hint).toBe('independent')

      // Exact retry is idempotent; conflicting payload with same requestId rejects.
      const retry = store.practice.record(owner, 'sess-1', resolved('req-1', 'apple'), 1_000_500)
      expect(retry.duplicated).toBe(true)
      expect(() => store.practice.record(owner, 'sess-1', resolved('req-1', 'orange'))).toThrow('不同的练习内容')

      // Assisted attempt marks hint=assisted; audio-only stays unknown.
      const assisted = store.practice.record(owner, 'sess-1', resolved('req-2', 'banana', { usedHint: true, acceptedAnswers: ['banana'], question: '看中文拼写英文：香蕉' }), 1_001_000)
      expect(assisted.attempt.outcome).toBe('correct')
      expect(assisted.attempt.hint).toBe('assisted')

      const audioOnly = store.practice.record(owner, 'sess-1', resolved('req-3', '', { recording: true, question: '听音跟读：apple' }), 1_002_000)
      expect(audioOnly.attempt.outcome).toBe('unknown')
      expect(audioOnly.attempt.hint).toBe('unknown')

      const evidence = store.practice.evidence(owner)
      expect(evidence).toHaveLength(3)
      expect(evidence.every(row => row.source === 'practice' && row.assessed === true)).toBe(true)
      const independentRow = evidence.find(row => row.id === 'practice/req-1')!
      expect(rewardQuestion(independentRow)).toBeTruthy()
      expect(rewardKind(independentRow, evidence)).toBe('progress')
      expect(learningStatus([independentRow], 1_005_000)).toBe('progress')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe('fast-model config and study_practice_pack tool', () => {
  it('resolves complete volatile fast-model pairs and falls back when incomplete', () => {
    expect(resolveFastModelConfig(undefined)).toBeUndefined()
    expect(resolveFastModelConfig({ provider: 'me', model: '' })).toBeUndefined()
    expect(resolveFastModelConfig({ provider: '', model: 'deepseek-chat' })).toBeUndefined()
    let liveModel = 'deepseek-chat'
    const resolved = resolveFastModelConfig({
      provider: { get: () => 'me' } as never,
      model: { get: () => liveModel } as never,
    })
    expect(resolved).toEqual({ provider: 'me', model: 'deepseek-chat' })
    liveModel = ''
    expect(resolveFastModelConfig({
      provider: { get: () => 'me' } as never,
      model: { get: () => liveModel } as never,
    })).toBeUndefined()
  })

  it('validates multi-step study_practice_pack payloads and emits persisted meta', async () => {
    const tool = studyPracticePackTool()
    const items = [
      { id: 'q1', prompt: '27 + 8 = ?', kind: 'calc', checkKind: 'math-expr', acceptedAnswers: ['35'], hints: ['先算 7 + 8'] },
      { id: 'q2', prompt: '36 + 7 = ?', kind: 'calc', checkKind: 'math-expr', acceptedAnswers: ['43'], hints: ['先凑整十'] },
    ]
    const output = await tool.execute({ title: '进位加法变式', subject: 'math', itemsJson: JSON.stringify(items) }, {} as never)
    expect(output.count).toBe(2)
    const meta = tool.output?.presentationMeta?.({ title: '进位加法变式', subject: 'math', itemsJson: '' } as never, output as never)
    const parsed = practicePackMetaFrom(meta)
    expect(parsed?.kind).toBe('study-practice-pack')
    expect(parsed?.items).toHaveLength(2)
    await expect(tool.execute({ title: 'bad', itemsJson: 'not-json' }, {} as never)).rejects.toThrow('JSON')
  })
})
