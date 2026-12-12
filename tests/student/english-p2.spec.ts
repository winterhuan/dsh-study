import { createHash } from 'node:crypto'
import { afterEach, expect, it, vi } from 'vitest'
import { examAudioPromptSchema, examQuestionSchema, examQuestionAudioSchema, examVersionSchema, type ExamGenerationRequest } from '../../src/student/exams/schema.ts'
import { parseExamQuestions } from '../../src/student/exams/generate.ts'
import { tutoringSelectionSchema } from '../../src/student/tutoring/schema.ts'
import { tutoringMaterial } from '../../src/student/tutoring/material.ts'
import { TextbookStore } from '../../src/student/textbooks/store.ts'
import { book, source, evidence } from './english-p1-fixtures.ts'
import { rewardQuestion } from '../../src/student/rewards/derive.ts'

const files = vi.hoisted(() => ({ read: vi.fn() }))
vi.mock('../../src/student/files/application.ts', () => ({ workspaceStudyFiles: () => files }))
afterEach(() => vi.restoreAllMocks())
const audio = { bookId: source.bookId, audioId: 'recording', sha256: 'c'.repeat(64), title: 'Talking time' }
const input: ExamGenerationRequest = { paperId: 'paper', requestId: 'request', title: 'English', subject: 'english', bookId: source.bookId, indexSha256: source.indexSha256!, lessonIds: [source.lessonId], conceptIds: ['c1'], firstMode: 'online', scopeTitle: 'Unit', rules: { kind: 'quiz', feedback: 'per-question', hintsAllowed: true, timeLimitMinutes: null }, questionKinds: ['fill'], questionCount: 1, totalPoints: 10 }
const materials = [{ reference: { bookId: source.bookId, indexSha256: source.indexSha256!, lessonId: source.lessonId, conceptId: 'c1', conceptTitle: 'Greetings' }, definition: 'Greeting', example: 'Hello', text: 'Hello' }]
const candidate = { questions: [{ kind: 'fill', prompt: 'Say hello', options: [], acceptedAnswers: ['Hello'], hint: '', rubric: 'Greeting', conceptId: 'c1' }] }
it('defaults only English fill answers to all five friendly matching rules', () => {
  const english = parseExamQuestions(candidate, input, materials)[0]!
  expect(english.answerRules).toEqual({ caseSensitive: false, ignoreSpaces: true, ignorePunctuation: true, ignoreHyphen: true, contractionInsensitive: true })
  const math = parseExamQuestions(candidate, { ...input, subject: 'math' }, materials)[0]!
  expect(math.answerRules).toEqual({ caseSensitive: false, ignoreSpaces: true, ignorePunctuation: false, ignoreHyphen: false, contractionInsensitive: false })
  const other = parseExamQuestions({ questions: [{ ...candidate.questions[0], kind: 'true-false', acceptedAnswers: ['true'] }] }, { ...input, questionKinds: ['true-false'] }, materials)[0]!
  expect(other.answerRules).toEqual(english.answerRules)
})
it('validates strict listening identities, timing and version textbook binding', () => {
  expect(examQuestionAudioSchema.parse(audio)).toEqual(audio)
  expect(examQuestionAudioSchema.safeParse({ ...audio, segmentStart: 0, segmentEnd: 1 }).success).toBe(true)
  for (const patch of [{ segmentStart: -1 }, { segmentEnd: 0 }, { segmentStart: 1, segmentEnd: 1 }, { segmentStart: 2, segmentEnd: 1 }, { sha256: 'bad' }, { title: ' ' }, { extra: 1 }]) expect(examQuestionAudioSchema.safeParse({ ...audio, ...patch }).success).toBe(false)
  const questions = parseExamQuestions(candidate, input, materials).map(question => ({ ...question, audio }))
  const version = { paperId: input.paperId, title: input.title, subject: input.subject, bookId: input.bookId, scopeTitle: input.scopeTitle, rules: input.rules, questions, totalPoints: 10 }
  expect(examVersionSchema.safeParse(version).success).toBe(true)
  expect(examVersionSchema.safeParse({ ...version, questions: [{ ...questions[0], audio: { ...audio, bookId: 'other' } }] }).success).toBe(false)
  expect(examVersionSchema.safeParse({ ...version, questions: questions.map(({ audio: _audio, ...rest }) => rest) }).success).toBe(true)
})
function materialFixture() {
  const current = book(), markdown = 'A: Hello!\nB: Hi!'
  const hash = createHash('sha256').update(markdown).digest('hex')
  current.index!.pages[0]!.contentSha256 = hash
  current.pages[0]!.contentSha256 = hash
  const page = { status: 'confirmed', content: { path: 'page.md', assets: [] }, sha256: 'c'.repeat(64), position: 1 }
  vi.spyOn(TextbookStore.prototype, 'page').mockResolvedValue(page as never)
  files.read.mockResolvedValue(Buffer.from(markdown))
  const selection = { kind: 'roleplay' as const, mode: 'script' as const, bookId: source.bookId, lessonId: source.lessonId, indexSha256: source.indexSha256! }
  const run = (mode: 'script' | 'blind' = 'script') => tutoringMaterial({ agent: {} as never, signal: new AbortController().signal }, { workspace: '/temporary-fixture', files: (value: unknown) => value } as never, { imageLimits: {} } as never, { ...selection, mode }, [current])
  return { current, page, run, selection, markdown }
}
it('builds both role-play modes from verified text without fabricated assessment', async () => {
  const f = materialFixture()
  const { mode: _mode, ...defaultSelection } = f.selection
  expect(tutoringSelectionSchema.parse(defaultSelection)).toEqual(f.selection)
  for (const mode of ['script', 'blind'] as const) {
    const parts = await f.run(mode)
    const text = parts.filter(part => part.type === 'text').map(part => part.text).join('')
    expect(text).toContain(f.markdown)
    expect(text).toContain('openmaic-teach')
    expect(text).toContain('openmaic_render')
    expect(text).toContain('显示/隐藏原文提示')
    expect(text).toContain('每次只说一句简短英文台词')
    expect(text).toContain('只有孩子实际提交的回答才计为练习证据')
    expect(text).toContain('绝不虚构发音评分')
    expect(text).toContain(mode === 'script' ? '每轮可提供简短参考句' : '先不直接展示参考台词')
  }
  const row = evidence('attempt', { selection: f.selection })
  expect(rewardQuestion(row)).toBeTruthy()
  expect(rewardQuestion({ ...row, answer: '', recording: false })).toBeNull()
  expect(rewardQuestion({ ...row, selection: { ...f.selection, mode: 'blind' } })).toEqual(rewardQuestion(row))
})
it('rejects non-English, disabled, unreviewed and stale role-play sources', async () => {
  const f = materialFixture()
  f.current.book.subject = 'math'
  await expect(f.run()).rejects.toThrow('英语')
  f.current.book.subject = 'english'; f.current.book.enabled = false
  await expect(f.run()).rejects.toThrow('停用')
  f.current.book.enabled = true; f.current.pages[0]!.status = 'review'
  await expect(f.run()).rejects.toThrow('校对')
  f.current.pages[0]!.status = 'confirmed'; f.current.index!.review.candidateSha256 = 'f'.repeat(64)
  await expect(f.run()).rejects.toThrow('目录')
  f.current.index!.review.candidateSha256 = source.indexSha256!
  files.read.mockResolvedValue(Buffer.from('changed'))
  await expect(f.run()).rejects.toThrow('课文已更新')
})
it('rejects more than twenty pages and supplemental lessons', async () => {
  const f = materialFixture()
  f.current.index!.lessons[0]!.supplemental = true
  await expect(f.run()).rejects.toThrow('目录')
  f.current.index!.lessons[0]!.supplemental = false
  f.current.index!.lessons[0]!.pageIds = Array(21).fill(source.pageId)
  await expect(f.run()).rejects.toThrow('20 页')
})

it('validates optional listening prompts without changing older questions', () => {
  const question = parseExamQuestions(candidate, input, materials)[0]!
  expect(examQuestionSchema.parse(question).audioPrompt).toBeUndefined()
  expect(examAudioPromptSchema.parse({ kind: 'tts', text: ' Hello ' })).toEqual({ kind: 'tts', text: 'Hello', showText: false })
  expect(examQuestionSchema.parse({ ...question, audioPrompt: { kind: 'recording', audioId: 'recording', sha256: audio.sha256, startSeconds: 0, endSeconds: 2 } }).audioPrompt?.showText).toBe(false)
  for (const prompt of [{ kind: 'tts' }, { kind: 'tts', text: ' ' }, { kind: 'recording' }, { kind: 'recording', audioId: 'recording' }, { kind: 'recording', audioId: 'recording', sha256: 'bad' }, { kind: 'recording', audioId: 'recording', sha256: audio.sha256, startSeconds: 2, endSeconds: 1 }]) {
    expect(examQuestionSchema.safeParse({ ...question, audioPrompt: prompt }).success).toBe(false)
  }
})

it('admits actual recordings from teaching aids and keeps reading review listening-only', async () => {
  const { tutoringAnswerSchema, tutoringAnswerContent } = await import('../../src/student/tutoring/answer.ts')
  const recording = { mediaType: 'audio/webm' as const, data: Buffer.from('actual learner recording').toString('base64') }
  const input = tutoringAnswerSchema.parse({ source: { kind: 'aid', callId: 'roleplay-card', question: 'Your turn as B' }, answer: '', recording })
  const saveFile = vi.fn(async () => ({ id: 'recording-attachment' }))
  const agent = { session: { snapshotEvents: () => [
    { type: 'tool/call', data: { callId: 'roleplay-card', name: 'openmaic_render' } },
    { type: 'tool/result', data: { message: { toolCallId: 'roleplay-card', isError: false } } },
  ] } }
  const result = await tutoringAnswerContent(agent as never, {} as never, { saveFile } as never, input)
  expect(saveFile).toHaveBeenCalledWith({ data: Buffer.from('actual learner recording'), name: 'reading.webm' })
  expect(result.parts).toContainEqual({ type: 'file', attachment: { id: 'recording-attachment' } })
  expect(result.parts[0]).toMatchObject({ type: 'text', text: expect.stringContaining('不要推测发音或评分') })
  expect(tutoringAnswerSchema.safeParse({ ...input, readingReview: { recognized: 'Hello', text: 'Hello' } }).success).toBe(false)
  expect(tutoringAnswerSchema.safeParse({ ...input, recording: undefined }).success).toBe(false)
})

it('checks role-play illustration identities before attaching textbook images', async () => {
  const f = materialFixture()
  Object.assign(f.page.content, { assets: [{ path: 'illustration.png' }] })
  files.read.mockResolvedValueOnce(Buffer.from(f.markdown)).mockResolvedValueOnce(Buffer.from('changed original'))
  await expect(f.run()).rejects.toThrow('课文原图已更新')
})
