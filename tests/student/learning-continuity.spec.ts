import { mkdtemp, mkdir, rm } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import { SessionId } from '@deepseek-ai/dsh-session'
import SessionProjections from '@deepseek-ai/dsh-session-projection'
import SessionQuery from '@deepseek-ai/dsh-session-query'
import TypertRegistry from '@deepseek-ai/dsh-typert-registry'
import RemoteAccessService from '@deepseek-ai/dsh-api-remote-access'
import SystemPrompt from '@deepseek-ai/dsh-system-prompt'
import ToolRuntime from '@deepseek-ai/dsh-tools'
import { apply as applyNativeTools, inject as injectNativeTools } from '@deepseek-ai/dsh-tool-registry-native'
import { createAssistantMessage, createUserMessage, ToolCallId } from '@deepseek-ai/dsh-llm'
import { expect, it, onTestFinished, vi } from 'vitest'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { StudentRecent } from '../../src/student/tutoring/recent.ts'
import { StudentRecords } from '../../src/student/records/service.ts'
import { StudentProfile } from '../../src/student/profile/service.ts'
import { registerLearningFeedback } from '../../src/student/profile/tool.ts'
import { learningTopics, mistakeConsolidationStates, progressSuggestedTopic, recommendedTopic } from '../../src/student/profile/derive.ts'
import { vocabularyReviewStates } from '../../src/student/vocabulary/review-state.ts'
import { chineseWordReviewStates } from '../../src/student/chinese-wordbook/review-state.ts'
import { mathNotebookReviewStates } from '../../src/student/math-notebook/review-state.ts'
import type { KnowledgeBook } from '../../src/student/knowledge/schema.ts'
import type { LearningEvidence } from '../../src/student/profile/schema.ts'
import { createSessionFixture, mountSessionFixture } from './session-fixtures.ts'

const day = 86_400_000
const now = Date.UTC(2026, 11, 13)
const hashA = 'a'.repeat(64)
const hashB = 'b'.repeat(64)

function makeBook(overrides: Partial<KnowledgeBook> = {}): KnowledgeBook {
  return {
    book: { id: 'book-en', title: 'English 3A', subject: 'english', enabled: true },
    pages: [
      { id: 'p1', status: 'confirmed', hasContent: true },
      { id: 'p2', status: 'confirmed', hasContent: true },
      { id: 'p3', status: 'review', hasContent: false },
    ],
    indexState: 'current',
    index: {
      review: { candidateSha256: hashA },
      lessons: [
        { id: 'u1', unit: 'Unit 1', title: 'Unit 1 Colors', pageIds: ['p1'], supplemental: false },
        { id: 'u2', unit: 'Unit 2', title: 'Unit 2 Animals', pageIds: ['p1'], supplemental: false },
        { id: 'words', unit: 'Appendix', title: 'Word List', pageIds: ['p2'], supplemental: true },
      ],
      concepts: [
        { id: 'c1', name: 'Color vocabulary', sources: [{ lessonId: 'u1' }] },
      ],
    },
    audio: [{ id: 'aud-1', bookId: 'book-en', lessonId: 'u1', pageIds: ['p1'], title: 'Unit 1 Dialogue', description: '', filename: 'u1.mp3', mediaType: 'audio/mpeg', duration: 30, sha256: hashB, createdAt: 1 }],
    transcripts: { 'aud-1': { state: 'none', segments: 0 } },
    ...overrides,
  } as KnowledgeBook
}

it('retains active learning material across ordinary chat follow-ups while ending prior feedback capture', async () => {
  const ctx = new Context()
  onTestFinished(() => ctx.fiber.dispose())
  await mountSessionFixture(ctx)
  await ctx.plugin(SessionProjections)
  await ctx.plugin(StudentRecent)
  const session = await createSessionFixture(ctx, 'learning')
  const material = { owner: { learnerId: 'l1', termId: 't1' }, title: 'Unit 1 Colors', selection: { kind: 'passage' as const, bookId: 'book-en', lessonId: 'u1', indexSha256: hashA } }
  const startMsg = createUserMessage({ source: { kind: 'user', rpcId: 'start-1', studentRequestHash: 'h1', studentLearning: { title: 'Unit 1 Colors', selection: material.selection, material } }, content: [{ type: 'text', text: 'Learn' }] })
  session.append('agent/inbox/spliced', { target: 'next-turn', start: 0, inserted: [startMsg] })
  session.append('user/message', startMsg, { surfaceOp: 'append' })

  // Learner asks a free-form clarifying question in ordinary chat.
  const chatMsg = createUserMessage({ source: { kind: 'user' }, content: [{ type: 'text', text: 'Can you explain again?' }] })
  session.append('user/message', chatMsg, { surfaceOp: 'append' })
  session.append('assistant/message', { turn: 2, step: 0, message: createAssistantMessage({ source: { provider: 'fixture', model: 'fixture' }, content: [{ type: 'text', text: 'Sure!' }] }), stream: [] }, { surfaceOp: 'append' })
  session.append('tool/call', { callId: ToolCallId('aid-after-chat'), name: 'openmaic_render', arguments: '{}', turn: 2, step: 1 })

  // Prior learning entry should NOT absorb ordinary chat reply, yet the new aid and turn retain bound material.
  expect(ctx.studentRecent.entries(session)[0]?.feedback).toBe('')
  expect(ctx.studentRecent.materialFor(session, { kind: 'aid', callId: 'aid-after-chat' })).toEqual(material)
  const next = { ...material, title: 'Unit 2', selection: { ...material.selection, lessonId: 'u2' } }
  const second = createUserMessage({ source: { kind: 'user', rpcId: 'start-2', studentRequestHash: 'h2', studentLearning: { title: next.title, selection: next.selection, material: next } }, content: [{ type: 'text', text: 'Next' }] })
  session.append('agent/inbox/spliced', { target: 'next-turn', start: 0, inserted: [second] })
  session.append('user/message', second, { surfaceOp: 'append' })
  session.append('assistant/message', { turn: 3, step: 0, message: createAssistantMessage({ source: { provider: 'fixture', model: 'fixture' }, content: [{ type: 'text', text: 'Next?' }] }), stream: [] }, { surfaceOp: 'append' })
  expect(ctx.studentRecent.materialFor(session, { kind: 'turn', turnId: 'turn-2' })).toEqual(material)
  expect(ctx.studentRecent.materialFor(session, { kind: 'turn', turnId: 'turn-3' })).toEqual(next)
  expect(ctx.studentRecent.materialFor(session, { kind: 'turn', turnId: 'turn-99' })).toBeUndefined()
})

it('separates specialized activity streams from lesson Q&A, supports supplemental lessons, and prioritizes non-audio-only topics and school progress', () => {
  const book = makeBook()
  const passageCorrect: LearningEvidence = {
    id: 's/a1', at: now - 10_000, sessionId: SessionId('s'), title: 'Unit 1 Colors', question: 'What color is the sky?',
    answer: 'Blue', feedback: 'Great', recording: false, source: 'conversation', outcome: 'correct', hint: 'independent', assessed: true,
    selection: { kind: 'passage', bookId: 'book-en', lessonId: 'u1', indexSha256: hashA },
  }
  const audioOnly: LearningEvidence = {
    id: 's/a2', at: now, sessionId: SessionId('s'), title: 'Unit 1 Dialogue', question: 'Sentence 1',
    answer: '', feedback: 'Saved recording', recording: true, source: 'conversation', outcome: 'unknown', hint: 'unknown', assessed: true,
    selection: { kind: 'audio', bookId: 'book-en', lessonId: 'u1', indexSha256: hashA, audioId: 'aud-1', sha256: hashB },
  }
  const supplementalVocab: LearningEvidence = {
    id: 's/a3', at: now - 5_000, sessionId: SessionId('s'), title: 'Word List', question: 'Spell red',
    answer: 'rad', feedback: 'Check vowel', recording: false, source: 'conversation', outcome: 'incorrect', hint: 'independent', assessed: true, targetId: 'v1',
    selection: { kind: 'vocabulary', bookId: 'book-en', lessonId: 'words', indexSha256: hashA, entryIds: ['v1'] },
  }

  const topics = learningTopics([book], [passageCorrect, audioOnly, supplementalVocab], now)
  const lessonTopic = topics.find(t => t.lessonTitle === 'Unit 1 Colors' && !t.activityKind && !t.conceptId)
  const listeningTopic = topics.find(t => t.activityKind === 'listening')
  const suppTopic = topics.find(t => t.activityKind === 'vocabulary')

  // Audio-only recording does NOT regress the already-correct lesson topic!
  expect(lessonTopic?.status).toBe('progress')
  expect(listeningTopic).toMatchObject({ status: 'uncertain', audioOnlyUnknown: true, selection: audioOnly.selection })
  // Supplemental lesson generates a valid selectable vocabulary activity topic!
  expect(suppTopic).toMatchObject({ subject: 'english', status: 'weak', selection: supplementalVocab.selection })
  // Recommended topic picks the weak vocabulary activity over audio-only uncertain.
  expect(recommendedTopic(topics)?.activityKind).toBe('vocabulary')

  // When only audio-only uncertain and review topics exist, review ranks ahead of audioOnlyUnknown.
  const reviewTopic = { ...lessonTopic!, status: 'review' as const }
  expect(recommendedTopic([listeningTopic!, reviewTopic])?.id).toBe(reviewTopic.id)

  // School progress keyword breaks ties and suggests matching unpracticed lesson when no focus topic exists.
  const unpracticedTopics = learningTopics([book], [], now)
  expect(progressSuggestedTopic(unpracticedTopics, { progress: '正在学 Unit 2 Animals', goal: '' })?.title).toBe('Unit 2 Animals')
  expect(progressSuggestedTopic(unpracticedTopics, { progress: '正在学Unit 2', goal: '' })?.title).toBe('Unit 2 Animals')
  const math = { ...reviewTopic, status: 'unknown' as const, title: '乘除法', lessonTitle: '乘除法' }
  expect(progressSuggestedTopic([math], { progress: '正在学第三单元乘除法', goal: '' })).toBe(math)
})

it('attributes grouped mistakes and batch notebook reviews accurately via explicit targetId even when answers are misspelled', () => {
  const book = makeBook()
  const groupedSelection = {
    kind: 'mistakes' as const,
    group: { bookId: 'book-en', lessonId: 'u1' },
    questions: [{ mistakeId: 'm1', revision: 2 }, { mistakeId: 'm2', revision: 1 }],
  }
  const attributedMistake: LearningEvidence = {
    id: 's/m-1', at: now, sessionId: SessionId('s'), title: 'Grouped', question: 'Q1', answer: 'wrong', feedback: 'Try again',
    recording: false, source: 'conversation', outcome: 'incorrect', hint: 'independent', assessed: true, targetId: 'm1', selection: groupedSelection,
  }
  const unattributedMistake: LearningEvidence = {
    id: 's/m-2', at: now - 1000, sessionId: SessionId('s'), title: 'Grouped', question: 'Q2', answer: 'wrong', feedback: 'Try again',
    recording: false, source: 'conversation', outcome: 'incorrect', hint: 'independent', assessed: true, selection: groupedSelection,
  }
  const topics = learningTopics([book], [attributedMistake, unattributedMistake], now)
  expect(topics.find(t => t.selection?.kind === 'mistake' && t.selection.mistakeId === 'm1')).toMatchObject({ status: 'weak', subject: 'english' })
  expect(topics.find(t => t.selection?.kind === 'mistakes')).toMatchObject({ status: 'weak', subject: 'english' })

  // Mistake consolidation lifecycle across days with targetId-attributed grouped attempts.
  const m1 = { id: 'm1', batchId: 'b1', number: '1', stem: 'Stem', answer: 'a', reference: 'b', note: '', judgment: 'wrong' as const, grading: 'parent' as const, confirmed: true, errorTags: [], regions: [{ pageId: 'p1', x: 0, y: 0, width: 1, height: 1 }], links: [] }
  const consolidatedEvidence: LearningEvidence[] = [
    { ...attributedMistake, id: 's/c1', at: now - 2 * day, question: 'Q1', outcome: 'correct', hint: 'independent' },
    { ...attributedMistake, id: 's/c2', at: now - day, question: 'Q2', outcome: 'correct', hint: 'independent' },
    { ...attributedMistake, id: 's/c3', at: now, question: 'Q3', outcome: 'correct', hint: 'independent' },
  ]
  expect(mistakeConsolidationStates([{ question: m1, revision: 2 }], consolidatedEvidence, now)).toEqual({ m1: 'stable' })
  expect(mistakeConsolidationStates([{ question: m1, revision: 4, equivalentRevisions: [2, 3] }], consolidatedEvidence, now)).toEqual({ m1: 'stable' })
  expect(mistakeConsolidationStates([{ question: m1, revision: 5 }], consolidatedEvidence, now)).not.toEqual({ m1: 'stable' })
  expect(mistakeConsolidationStates([{ question: m1, revision: 2 }], [attributedMistake], now)).toEqual({ m1: 'weak' })

  // Batch vocabulary spell mode: learner misspells "apple" as "aple" while question mentions "banana" in context.
  const vocabSelection = { kind: 'vocabulary' as const, bookId: 'book-en', lessonId: 'u1', indexSha256: hashA, entryIds: ['v-apple', 'v-banana'], mode: 'spell' as const }
  const vocabEvidence: LearningEvidence[] = [{
    id: 's/v1', at: now, sessionId: SessionId('s'), title: 'Vocab', question: 'Spell the fruit (not banana): 苹果',
    answer: 'aple', feedback: 'Double p', recording: false, source: 'conversation', outcome: 'incorrect', hint: 'independent',
    assessed: true, targetId: 'v-apple', selection: vocabSelection,
  }]
  const vocabStates = vocabularyReviewStates([
    { id: 'v-apple', term: 'apple', normalized: 'apple', meaning: '苹果', reading: '', note: '', sources: [], createdAt: 1, updatedAt: 1, revision: 1 },
    { id: 'v-banana', term: 'banana', normalized: 'banana', meaning: '香蕉', reading: '', note: '', sources: [], createdAt: 1, updatedAt: 1, revision: 1 },
  ], vocabEvidence, now)
  expect(vocabStates['v-apple']).toBe('weak')
  expect(vocabStates['v-banana']).toBe('unknown')

  // Chinese wordbook & math notebook honor explicit targetId similarly.
  const zhSelection = { kind: 'chinese-wordbook' as const, bookId: 'book-zh', lessonId: 'l1', indexSha256: hashA, entryIds: ['z1', 'z2'], mode: 'dictate' as const }
  const zhStates = chineseWordReviewStates([
    { id: 'z1', term: '前进', normalized: '前进', category: 'word', pinyin: '', meaning: '', note: '', sources: [], createdAt: 1, updatedAt: 1, revision: 1 },
    { id: 'z2', term: '方向', normalized: '方向', category: 'word', pinyin: '', meaning: '', note: '', sources: [], createdAt: 1, updatedAt: 1, revision: 1 },
  ], [{
    id: 's/z1', at: now, sessionId: SessionId('s'), title: 'Zh', question: '往前的方向：请听写', answer: '前近',
    feedback: '写错了近', recording: false, source: 'conversation', outcome: 'incorrect', hint: 'independent', assessed: true, targetId: 'z1', selection: zhSelection,
  }], now)
  expect(zhStates.z1).toBe('weak')
  expect(zhStates.z2).toBe('unknown')

  const mathSelection = { kind: 'math-notebook' as const, bookId: 'book-m', lessonId: 'l1', indexSha256: hashA, entryIds: ['n1', 'n2'], mode: 'recall' as const }
  const mathStates = mathNotebookReviewStates([
    { id: 'n1', title: '乘法分配律', normalized: '乘法分配律', category: 'formula', expression: '', example: '', note: '', sources: [], createdAt: 1, updatedAt: 1, revision: 1 },
    { id: 'n2', title: '乘法结合律', normalized: '乘法结合律', category: 'formula', expression: '', example: '', note: '', sources: [], createdAt: 1, updatedAt: 1, revision: 1 },
  ], [{
    id: 's/n1', at: now, sessionId: SessionId('s'), title: 'Math', question: '说出和乘法结合律不同的那条运算律', answer: '忘了',
    feedback: '再想想', recording: false, source: 'conversation', outcome: 'incorrect', hint: 'independent', assessed: true, targetId: 'n1', selection: mathSelection,
  }], now)
  expect(mathStates.n1).toBe('weak')
  expect(mathStates.n2).toBe('unknown')
})

it('validates targetId in study_learning_feedback, survives stale textbook indexes, and exposes parentOverview, examSummary and recentActivities', async () => {
  const root = await mkdtemp(join(homedir(), '.study-continuity-test-')), cwd = join(root, 'workspace')
  await mkdir(cwd)
  const ctx = new Context()
  onTestFinished(async () => { await ctx.fiber.dispose(); await rm(root, { recursive: true, force: true }) })
  await mountSessionFixture(ctx)
  await ctx.plugin(SessionProjections)
  await ctx.plugin(SessionQuery)
  await ctx.plugin(TypertRegistry)
  await ctx.plugin(RemoteAccessService)
  await ctx.plugin(SystemPrompt)
  await ctx.plugin(ToolRuntime)
  await ctx.plugin({ apply: applyNativeTools, inject: injectNativeTools })
  await ctx.plugin(StudentRecords, { root: join(root, 'private') })
  await ctx.plugin(StudentRecent)
  registerLearningFeedback(ctx)
  ctx.provide('sandboxPolicy', { resolve: () => ({ mode: 'workspace-write', workspaceRoot: cwd }) } as Context['sandboxPolicy'])
  const session = await createSessionFixture(ctx, 'main', { cwd })
  const agent = { session, ctx } as Agent
  ctx.provide('agents', { get: id => id === session.id ? agent : undefined } as Context['agents'])
  const book = makeBook()
  ctx.provide('student', { knowledge: vi.fn(async () => ({ kind: 'catalog', books: [book] })) } as Context['student'])
  await ctx.plugin(StudentProfile, { refreshIntervalMs: 3000, maxWireBytes: 1_048_576 })

  const signal = new AbortController().signal
  const store = ctx.studentRecords.current(cwd), owner = store.courseOwner(), ownerKey = JSON.stringify(owner)
  const v1 = store.vocabulary.command(ownerKey, { action: 'add', requestId: 'r-v1', term: 'apple', source: { bookId: 'book-en', pageId: 'p1', lessonId: 'u1', indexSha256: hashA, contentSha256: hashA } }, 1).entry!

  // Attempt with stale indexSha256 (book changed since attempt) + valid vocabulary target.
  const staleMaterial = { owner, title: 'Vocab', selection: { kind: 'vocabulary' as const, bookId: 'book-en', lessonId: 'u1', indexSha256: 'c'.repeat(64), entryIds: [v1.id], mode: 'spell' as const } }
  const msg1 = createUserMessage({ source: { kind: 'user', rpcId: 'att-1', studentRequestHash: 'att-1', studentAttempt: { question: 'Spell 苹果', answer: 'aple', recording: false, material: staleMaterial } }, content: [{ type: 'text', text: 'aple' }] })
  const msg2 = createUserMessage({ source: { kind: 'user', rpcId: 'att-2', studentRequestHash: 'att-2', studentAttempt: { question: 'Spell 苹果 again', answer: 'apple', recording: false, targetId: v1.id, material: staleMaterial } }, content: [{ type: 'text', text: 'apple' }] })
  session.append('agent/inbox/spliced', { target: 'next-turn', start: 0, inserted: [msg1, msg2] })

  const runTool = async (args: object) => JSON.stringify(await ctx.tools.execute({ agent, signal, calls: [{ type: 'tool-call', id: ToolCallId(crypto.randomUUID()), name: 'study_learning_feedback', arguments: JSON.stringify(args) }] }))

  // Inspect works even though indexSha256 is stale and returns allowed targets.
  const inspected = await runTool({ attemptId: 'att-1' })
  expect(inspected).toContain(v1.id)
  expect(inspected).toContain('apple')
  // Rejects fabricated targetId.
  expect(await runTool({ attemptId: 'att-1', outcome: 'incorrect', hint: 'independent', reason: 'Misspelled', targetId: 'forged' })).toContain('targetId')
  // Succeeds with valid targetId.
  expect(await runTool({ attemptId: 'att-1', outcome: 'incorrect', hint: 'independent', reason: 'Misspelled', targetId: v1.id })).toContain('recorded')

  // Seed a sealed exam and an in-progress attempt + record course opened/synced.
  const draft = store.exams.command(ownerKey, owner.learnerId, owner.termId, session.id, 'parent', {
    action: 'save-draft', requestId: 'ex-d1', version: {
      paperId: 'paper-1', title: 'Unit 1 Quiz', subject: 'english', bookId: 'book-en', scopeTitle: 'Unit 1',
      firstMode: 'online', totalPoints: 10, rules: { kind: 'quiz', feedback: 'per-question', timeLimitMinutes: null, hintsAllowed: true },
      questions: [{ id: 'q1', kind: 'fill', prompt: 'Spell apple', options: [], maxPoints: 10, acceptedAnswers: ['apple'], rubric: 'apple', concepts: [{ bookId: 'book-en', lessonId: 'u1', indexSha256: hashA, conceptId: 'c1', conceptTitle: 'Color vocabulary' }] }],
    },
  })
  if (!('versionId' in draft)) throw new Error('expected version')
  store.exams.command(ownerKey, owner.learnerId, owner.termId, session.id, 'parent', { action: 'seal', requestId: 'ex-s1', paperId: 'paper-1', versionId: draft.versionId, revision: draft.revision })
  store.exams.command(ownerKey, owner.learnerId, owner.termId, session.id, 'parent', { action: 'start', requestId: 'ex-a1', paperId: 'paper-1', versionId: draft.versionId, mode: 'online' })

  const revision = store.learningProfile.read(ownerKey).revision
  store.learningProfile.opened(ownerKey, 'course-1')
  const view = await ctx.studentProfile.read(session.id, {}, signal)

  expect(view.unassessedCount).toBe(1)
  expect(view.evidence.find(row => row.id.endsWith('/att-1'))).toMatchObject({ assessed: true, targetId: v1.id, outcome: 'incorrect' })
  expect(view.evidence.find(row => row.id.endsWith('/att-2'))).toMatchObject({ assessed: false, outcome: 'unknown' })
  expect(view.examSummary?.inProgress).toHaveLength(1)
  expect(view.examSummary?.inProgress[0]?.title).toBe('Unit 1 Quiz')
  const firstExam = view.examSummary!.inProgress[0]!.attemptId
  store.exams.command(ownerKey, owner.learnerId, owner.termId, session.id, 'parent', { action: 'submit', requestId: 'submit-first', attemptId: firstExam })
  for (let index = 0; index < 51; index++) {
    store.exams.command(ownerKey, owner.learnerId, owner.termId, session.id, 'parent', { action: 'start', requestId: `more-${index}`, paperId: 'paper-1', versionId: draft.versionId, mode: 'online' })
  }
  expect(store.exams.pendingSummaries(ownerKey)).toHaveLength(52)
  expect(view.recentActivities?.length).toBeGreaterThan(0)
  expect(view.parentOverview).toMatchObject({
    pendingTextbookPages: 1,
    pendingAudioTranscripts: 1,
    unassessedAttempts: 1,
  })
  expect(view.parentOverview?.pendingAudio[0]).toMatchObject({ bookId: 'book-en', lessonId: 'u1', audioId: 'aud-1', state: 'none' })
  expect(view.profile.courseOpenedAt?.['course-1']).toBeTypeOf('number')
  store.learningProfile.synced(ownerKey, 'course-1')
  expect(store.learningProfile.read(ownerKey).courseSyncedAt?.['course-1']).toBeTypeOf('number')
  expect(store.learningProfile.read(ownerKey).revision).toBe(revision)

  const extra = Array.from({ length: 32 }, (_, index) => {
    const rpcId = `a-${index}`
    if (index) store.learningProfile.assess(ownerKey, session.id, { attemptId: rpcId, outcome: 'correct', hint: 'unknown', reason: 'Correct' })
    return createUserMessage({ source: { kind: 'user', rpcId, studentRequestHash: rpcId, studentAttempt: { question: 'Additional', answer: 'A', recording: false, ...(index ? { material: staleMaterial } : {}) } }, content: [{ type: 'text', text: 'A' }] })
  })
  session.append('agent/inbox/spliced', { target: 'next-turn', start: 0, inserted: extra })
  const full = await ctx.studentProfile.read(session.id, {}, signal)
  expect(full.evidence).toHaveLength(30)
  expect(full.sessionSummary).toEqual({ total: 34, independent: 0, assisted: 0, incorrect: 1, pending: 33 })
  expect(full.parentOverview?.unassessedAttempts).toBe(1)
  expect(full.examSummary?.inProgress).toHaveLength(5)
  expect(full.examSummary?.awaitingReview[0]?.attemptId).toBe(firstExam)
  expect(full.parentOverview?.awaitingExams).toBe(1)
  const pending = await ctx.studentProfile.read(session.id, { unassessedOnly: true }, signal)
  expect(pending.evidence.map(row => row.id)).toEqual([session.id + '/att-2'])
  expect(pending.total).toBe(1)
  expect(pending.allEvidenceTotal).toBe(34)
  const verifiedUnknown = await ctx.studentProfile.read(session.id, { outcome: 'unknown' }, signal)
  expect(verifiedUnknown.evidence.map(row => row.id)).toEqual([session.id + '/a-0'])
  expect(verifiedUnknown.allEvidenceTotal).toBe(34)
  store.vocabulary.command(ownerKey, { action: 'remove', requestId: 'remove-1', id: v1.id, revision: v1.revision }, 2)
  expect(await runTool({ attemptId: 'att-2' })).toContain('submittedTargetId')
  expect(await runTool({ attemptId: 'att-2', outcome: 'correct', hint: 'unknown', reason: 'Spelling', targetId: v1.id })).toContain('recorded')
  const group = { bookId: 'book-en', lessonId: 'u1' }
  const questions = [{ mistakeId: 'm1', revision: 1 }, { mistakeId: 'm2', revision: 2 }]
  const grouped = { kind: 'mistakes' as const, group, questions }
  const history = createUserMessage({ source: { kind: 'user', rpcId: 'grouped', studentRequestHash: 'grouped', studentAttempt: { question: 'Prior grouped item', answer: 'blue', recording: false, targetId: 'm1', material: { owner, selection: grouped } } }, content: [{ type: 'text', text: 'blue' }] })
  session.append('agent/inbox/spliced', { target: 'next-turn', start: 0, inserted: [history] })
  expect(await ctx.studentProfile.practiceContext(session.id, grouped, signal)).toContain('Prior grouped item')
  expect(await ctx.studentProfile.practiceContext(session.id, { ...grouped, questions: [{ mistakeId: 'm1', revision: 3 }, questions[1]!] }, signal)).not.toContain('Prior grouped item')
  expect(await ctx.studentProfile.practiceContext(session.id, { kind: 'passage', ...group, indexSha256: staleMaterial.selection.indexSha256, practice: {} }, signal)).not.toContain('Additional')
})
