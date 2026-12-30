import { DatabaseSync } from 'node:sqlite'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it, onTestFinished } from 'vitest'
import sharp from 'sharp'
import { StudentRecordStore } from '../../src/student/records/store.ts'
import { examEvidence } from '../../src/student/exams/evidence.ts'
import { learningTopics, evidenceForTopic } from '../../src/student/profile/derive.ts'
import type { ExamVersion, ReviewedAnswer } from '../../src/student/exams/schema.ts'

async function fixture() {
  const root = await mkdtemp(join(tmpdir(), 'student-exams-'))
  const record = new StudentRecordStore(join(root, 'records.sqlite'), root)
  onTestFinished(async () => { record.close(); await rm(root, { recursive: true, force: true }) })
  const owner = JSON.stringify(record.courseOwner())
  const concept = { bookId: 'book', indexSha256: 'a'.repeat(64), conceptId: 'addition', conceptTitle: 'Addition', lessonId: 'lesson', pageId: 'page', contentSha256: 'b'.repeat(64) }
  const version: ExamVersion = {
    paperId: 'paper', title: 'Addition check', subject: 'math', bookId: 'book', firstMode: 'online', scopeTitle: 'Adding within 100',
    rules: { kind: 'quiz', feedback: 'per-question', hintsAllowed: true, timeLimitMinutes: null }, totalPoints: 10,
    questions: [
      { id: 'q1', kind: 'single-choice', prompt: 'What is 27 + 8?', options: ['34', '35'], acceptedAnswers: ['35'], hint: 'Count on by eight.', maxPoints: 5, rubric: 'Must equal 35.', normalizeSpaces: true, caseSensitive: false, concepts: [concept] },
      { id: 'q2', kind: 'fill', prompt: 'What is 9 + 6?', options: [], acceptedAnswers: ['15'], hint: 'Make ten first.', maxPoints: 5, rubric: 'Must equal 15.', normalizeSpaces: true, caseSensitive: false, concepts: [concept] },
    ],
  }
  return { root, record, store: record.exams, owner, version, concept }
}

it('keeps activity snapshots stable while allowing paper edits, scores unanswered answers, and counts retries once', async () => {
  const f = await fixture()
  const knowledgePointIds = ['00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002']
  f.version.questions[0]!.workbookRef = { workbookId: 'wb', pageId: 'wp1', pageNumber: 2, questionIndex: 0, mode: 'written', knowledgePointIds }
  f.version.questions[0]!.concepts.push({ ...f.concept, conceptId: 'carry', conceptTitle: 'Carrying' })
  const draft = f.store.command(f.owner, 'learner', 'term', 'session', 'reviewer', { action: 'save-draft', requestId: 'draft', version: f.version })
  expect('version' in draft && draft.sealed).toBe(false)
  const saved = draft as Extract<typeof draft, { version: ExamVersion }>
  const sealed = f.store.command(f.owner, 'learner', 'term', 'session', 'reviewer', { action: 'seal', requestId: 'seal', paperId: 'paper', versionId: saved.versionId, revision: saved.revision })
  expect('version' in sealed && sealed.sealed).toBe(false)
  const edited = f.store.command(f.owner, 'learner', 'term', 'session', 'reviewer', { action: 'save-draft', requestId: 'edit-sealed', version: { ...f.version, title: 'Changed' }, versionId: saved.versionId, revision: sealed.revision })
  expect('version' in edited && edited.version.title).toBe('Changed')

  const started = f.store.command(f.owner, 'learner', 'term', 'session', 'reviewer', { action: 'start', requestId: 'start-online', paperId: 'paper', versionId: saved.versionId, mode: 'online' })
  expect('id' in started).toBe(true)
  const attempt = started as Extract<typeof started, { id: string }>
  for (const requestId of ['first-hint', 'repeat-hint']) {
    expect(f.store.command(f.owner, 'learner', 'term', 'session', 'reviewer', { action: 'hint', requestId, attemptId: attempt.id, questionId: 'q1' })).toMatchObject({ hintCount: 1 })
  }
  expect(f.store.getAttempt(attempt.id)).toMatchObject({ hintedQuestionIds: ['q1'], answers: [] })
  const answer = { questionId: 'q1', response: '35', hintCount: 0, updatedAt: 100 }
  const first = f.store.command(f.owner, 'learner', 'term', 'session', 'reviewer', { action: 'answer', requestId: 'answer-q1', attemptId: attempt.id, answer }) as typeof attempt
  const retried = f.store.command(f.owner, 'learner', 'term', 'session', 'reviewer', { action: 'answer', requestId: 'answer-q1', attemptId: attempt.id, answer }) as typeof attempt
  expect(retried.rowRevision).toBe(first.rowRevision)
  expect(retried.answers).toHaveLength(1)
  expect(f.store.command(f.owner, 'learner', 'term', 'session', 'reviewer', { action: 'answer', requestId: 'slow-clock', attemptId: attempt.id, answer: { ...answer, updatedAt: 1 } })).toMatchObject({ answers: [{ hintCount: 1, updatedAt: expect.any(Number) }] })

  const submitted = f.store.command(f.owner, 'learner', 'term', 'session', 'reviewer', { action: 'submit', requestId: 'submit-online', attemptId: attempt.id }) as typeof attempt
  expect(submitted.review.map(row => [row.status, row.score])).toEqual([['correct', 5], ['blank', 0]])
  const confirmed = f.store.command(f.owner, 'learner', 'term', 'session', 'reviewer', { action: 'confirm', requestId: 'confirm-online', attemptId: attempt.id, revision: submitted.rowRevision }) as typeof attempt
  expect(confirmed.result?.score).toBe(5)
  expect(f.store.command(f.owner, 'learner', 'term', 'session', 'reviewer', { action: 'confirm', requestId: 'confirm-online', attemptId: attempt.id, revision: submitted.rowRevision })).toMatchObject({ id: attempt.id, rowRevision: confirmed.rowRevision })
  expect(f.record.mistakes.questions()).toEqual([])
  expect(() => f.store.validateMistakeSource(f.owner, { paperId: 'paper', versionId: saved.versionId, attemptId: attempt.id, questionId: 'q1', photos: [] })).toThrow('错题结果')
  expect(() => f.store.getAttempt(attempt.id, JSON.stringify({ learnerId: 'other', termId: 'term' }))).toThrow('不存在')
  expect(() => f.store.getVersion(saved.versionId, JSON.stringify({ learnerId: 'other', termId: 'term' }))).toThrow('不存在')
  const priorEvidence = examEvidence(f.store, f.owner)
  const firstQuestion = priorEvidence.filter(row => row.examAttempt?.questionId === 'q1')
  expect(firstQuestion).toHaveLength(1)
  expect(firstQuestion[0]?.knowledgePointIds).toEqual(knowledgePointIds)
  expect(firstQuestion[0]?.conceptId).toBeUndefined()
  const corrected = f.store.command(f.owner, 'learner', 'term', 'session', 'reviewer', { action: 'correct', requestId: 'correct-q2', attemptId: attempt.id, revision: confirmed.rowRevision, question: { questionId: 'q2', response: '15', status: 'correct', score: 5, reason: 'Rechecked.' } }) as typeof confirmed
  expect(corrected.result?.score).toBe(10)
  expect(f.record.mistakes.questions()).toHaveLength(0)
  const updatedEvidence = examEvidence(f.store, f.owner)
  expect(updatedEvidence.map(row => row.id)).toEqual(priorEvidence.map(row => row.id))
  expect(updatedEvidence.find(row => row.exam?.questionId === 'q2')?.outcome).toBe('correct')
  const retake = f.store.command(f.owner, 'learner', 'term', 'session', 'reviewer', { action: 'start', requestId: 'retake', paperId: 'paper', versionId: saved.versionId, mode: 'online' }) as typeof confirmed
  expect(retake.id).not.toBe(attempt.id)
  expect(examEvidence(f.store, f.owner)).toHaveLength(2)
})

it('scores matching online and paper answers with one source-photo receipt and blocks unresolved confirmation', async () => {
  const f = await fixture()
  const draft = f.store.command(f.owner, 'learner', 'term', 'session', 'reviewer', { action: 'save-draft', requestId: 'draft', version: f.version }) as { versionId: string; revision: number }
  f.store.command(f.owner, 'learner', 'term', 'session', 'reviewer', { action: 'seal', requestId: 'seal', paperId: 'paper', versionId: draft.versionId, revision: draft.revision })
  const paper = f.store.command(f.owner, 'learner', 'term', 'session', 'reviewer', { action: 'start', requestId: 'start-paper', paperId: 'paper', versionId: draft.versionId, mode: 'paper' }) as { id: string }
  const image = await sharp({ create: { width: 64, height: 80, channels: 3, background: '#fff' } }).png().toBuffer()
  const upload = await f.store.uploadPhoto(paper.id, 1, 'photo-one', image)
  expect(upload).toHaveLength(1)
  expect(await f.store.uploadPhoto(paper.id, 1, 'photo-one', image)).toHaveLength(1)
  const prepared = f.store.command(f.owner, 'learner', 'term', 'session', 'reviewer', { action: 'recognize', requestId: 'prepare-paper', attemptId: paper.id }) as { id: string; rowRevision: number; review: ReviewedAnswer[] }
  const transcription = f.store.beginTranscription(f.owner, 'transcribe-paper', paper.id, prepared.rowRevision)
  const answers: ReviewedAnswer[] = [
    { questionId: 'q1', response: '35', status: 'correct', score: 5, reason: 'Checked against the page.' },
    { questionId: 'q2', response: '15', responseEvidence: { firstResponseStatus: 'not-recorded', firstResponse: null, correctedResponse: '15' }, status: 'incorrect', score: 0, reason: 'Teacher marked incorrect, then learner corrected it. The first answer is not recorded.' },
  ]
  const reviewed = f.store.saveTranscription(f.owner, 'transcribe-paper', paper.id, prepared.rowRevision, answers)
  expect(reviewed.review.map(row => [row.status, row.score])).toEqual([['correct', 5], ['incorrect', 0]])
  const pending = { ...reviewed.review[1]!, status: 'unreadable' as const, score: null, reason: 'Cannot read.' }
  const incomplete = [reviewed.review[0]!, pending]
  const saved = f.store.command(f.owner, 'learner', 'term', 'session', 'reviewer', { action: 'review', requestId: 'save-incomplete', attemptId: paper.id, revision: reviewed.rowRevision, answers: incomplete }) as typeof reviewed
  expect(() => f.store.command(f.owner, 'learner', 'term', 'session', 'reviewer', { action: 'confirm', requestId: 'confirm-incomplete', attemptId: paper.id, revision: saved.rowRevision })).toThrow()
  expect(f.store.getAttempt(paper.id, f.owner).state).toBe('review')
  const complete = f.store.command(f.owner, 'learner', 'term', 'session', 'reviewer', { action: 'review', requestId: 'save-complete', attemptId: paper.id, revision: saved.rowRevision, actualDate: '2026-12-09', durationMinutes: 12, answers }) as typeof reviewed
  const confirmed = f.store.command(f.owner, 'learner', 'term', 'session', 'reviewer', { action: 'confirm', requestId: 'confirm-paper', attemptId: paper.id, revision: complete.rowRevision }) as typeof reviewed
  expect(confirmed.result?.score).toBe(5)
  expect(confirmed.actualDate).toBe('2026-12-09')
  expect(f.record.mistakes.questions()[0]?.examSource?.photos).toEqual(['photo-one'])
  expect(f.record.mistakes.questions()[0]?.responseEvidence).toEqual({ firstResponseStatus: 'not-recorded', firstResponse: null, correctedResponse: '15' })
  expect(f.store.validateMistakeSource(f.owner, { paperId: 'paper', versionId: draft.versionId, attemptId: paper.id, questionId: 'q2', photos: ['photo-one'] }).answer.status).toBe('incorrect')
  expect(() => f.store.validateMistakeSource(f.owner, { paperId: 'paper', versionId: draft.versionId, attemptId: paper.id, questionId: 'q2', photos: [] })).toThrow('照片')
  const completedRetry = f.store.beginTranscription(f.owner, 'transcribe-paper-retry', paper.id, reviewed.rowRevision)
  expect(completedRetry.cached?.review.map(row => [row.status, row.score])).toEqual([['correct', 5], ['incorrect', 0]])

  const evidence = examEvidence(f.store, f.owner)
  const topics = learningTopics([], evidence, Date.now())
  expect(topics).toHaveLength(1)
  expect(evidenceForTopic(topics[0]!, evidence)).toHaveLength(2)
  expect(evidence.every(item => item.exam?.bookId === 'book' && item.exam.paperId === 'paper')).toBe(true)
  const attempts = f.store.list(f.owner).attempts
  expect(attempts.filter(item => item.paperId === 'paper')).toHaveLength(1)
  f.store.command(f.owner,'learner','term','session','reviewer',{action:'correct',attemptId:paper.id,requestId:'paper-correction',revision:attempts[0]!.rowRevision,
    question:{questionId:'q2',response:'15',status:'correct',score:5,reason:'Checked again'}})
  const db = new DatabaseSync(join(f.root,'records.sqlite'),{readOnly:true})
  try {
    expect(db.prepare("SELECT response,display_response,judgment FROM answers WHERE attempt_id=? AND slot='q2'").get(paper.id))
      .toEqual({response:null, display_response:'15', judgment:'correct'})
    expect(f.record.mistakes.questions()).toHaveLength(0)
  } finally { db.close() }
})

it('recreates an exam batch when an all-correct attempt is regraded as wrong after recovery', async () => {
  const f = await fixture()
  const draft = f.store.command(f.owner, 'learner', 'term', 'session', 'reviewer', { action: 'save-draft', requestId: 'batch-draft', version: f.version }) as { versionId: string; revision: number }
  f.store.command(f.owner, 'learner', 'term', 'session', 'reviewer', { action: 'seal', requestId: 'batch-seal', paperId: 'paper', versionId: draft.versionId, revision: draft.revision })
  const started = f.store.command(f.owner, 'learner', 'term', 'session', 'reviewer', { action: 'start', requestId: 'batch-start', paperId: 'paper', versionId: draft.versionId, mode: 'online' }) as { id: string }
  f.store.command(f.owner, 'learner', 'term', 'session', 'reviewer', { action: 'answer', requestId: 'batch-a1', attemptId: started.id, answer: { questionId: 'q1', response: '35', hintCount: 0, updatedAt: 1 } })
  f.store.command(f.owner, 'learner', 'term', 'session', 'reviewer', { action: 'answer', requestId: 'batch-a2', attemptId: started.id, answer: { questionId: 'q2', response: '15', hintCount: 0, updatedAt: 2 } })
  const submitted = f.store.command(f.owner, 'learner', 'term', 'session', 'reviewer', { action: 'submit', requestId: 'batch-submit', attemptId: started.id }) as { rowRevision: number }
  const confirmed = f.store.command(f.owner, 'learner', 'term', 'session', 'reviewer', { action: 'confirm', requestId: 'batch-confirm', attemptId: started.id, revision: submitted.rowRevision }) as { rowRevision: number }
  f.record.mistakes.recover()
  const result = f.store.command(f.owner, 'learner', 'term', 'session', 'reviewer', { action: 'correct', requestId: 'batch-correct', attemptId: started.id, revision: confirmed.rowRevision, question: { questionId: 'q2', response: '14', status: 'incorrect', score: 0, reason: 'Rechecked as wrong.' } })
  expect(result).toMatchObject({ id: started.id })
  expect(f.record.mistakes.batch(started.id)).toMatchObject({ id: started.id, closed: true })
  expect(f.record.mistakes.questions(started.id)).toHaveLength(1)
})

it('rejects a transcription result after the selected page revision changes', async () => {
  const f = await fixture()
  const draft = f.store.command(f.owner, 'learner', 'term', 'session', 'reviewer', { action: 'save-draft', requestId: 'draft', version: f.version }) as { versionId: string; revision: number }
  f.store.command(f.owner, 'learner', 'term', 'session', 'reviewer', { action: 'seal', requestId: 'seal', paperId: 'paper', versionId: draft.versionId, revision: draft.revision })
  const paper = f.store.command(f.owner, 'learner', 'term', 'session', 'reviewer', { action: 'start', requestId: 'start', paperId: 'paper', versionId: draft.versionId, mode: 'paper' }) as { id: string }
  const image = await sharp({ create: { width: 32, height: 48, channels: 3, background: '#fff' } }).png().toBuffer()
  await f.store.uploadPhoto(paper.id, 1, 'photo-one', image)
  const prepared = f.store.command(f.owner, 'learner', 'term', 'session', 'reviewer', { action: 'recognize', requestId: 'prepare', attemptId: paper.id }) as { rowRevision: number }
  f.store.beginTranscription(f.owner, 'transcription', paper.id, prepared.rowRevision)
  const duplicate = await f.store.uploadPhoto(paper.id, 1, 'photo-two', image)
  expect(duplicate).toHaveLength(2)
  expect(() => f.store.saveTranscription(f.owner, 'transcription', paper.id, prepared.rowRevision, [
    { questionId: 'q1', response: '35', status: 'correct', score: 5, reason: '' },
    { questionId: 'q2', response: '', status: 'blank', score: 0, reason: '' },
  ])).toThrow('已变化')
  f.store.failTranscription('transcription', paper.id)
  expect(() => f.store.beginTranscription(f.owner, 'transcription', paper.id, f.store.getAttempt(paper.id).rowRevision)).toThrow('结果未知')
  const refreshed = f.store.getAttempt(paper.id)
  expect(() => f.store.beginTranscription(f.owner, 'transcription-retry', paper.id, refreshed.rowRevision)).toThrow('明确重试')
  expect(() => f.store.beginTranscription(f.owner, 'transcription-retry', paper.id, refreshed.rowRevision, true)).not.toThrow()
})

it('reserves generation attempts across restart and commits one fixed draft', async () => {
  const f = await fixture()
  const inputHash = 'c'.repeat(64)
  expect(f.store.reserveGeneration('generation', inputHash)).toBeUndefined()
  expect(() => f.store.beginGeneration('generation', inputHash)).toThrow('结果未知')
  const saved = f.store.commitGeneratedDraft(f.owner, 'generation', inputHash, f.version)
  expect(saved.sealed).toBe(false)
  expect(f.store.beginGeneration('generation', inputHash)).toEqual(saved)
  expect(() => f.store.beginGeneration('generation', 'd'.repeat(64))).toThrow('不能用于不同试卷要求')
  // A failed generation reservation rejects both silent reuse and late commits.
  expect(f.store.reserveGeneration('generation-failed', inputHash)).toBeUndefined()
  f.store.failGeneration('generation-failed')
  expect(() => f.store.beginGeneration('generation-failed', inputHash)).toThrow('已失败')
  expect(() => f.store.commitGeneratedDraft(f.owner, 'generation-failed', inputHash, f.version)).toThrow('已失效')
})

it('marks online hinted-but-blank answers as assisted rather than independent', async () => {
  const f = await fixture()
  const draft = f.store.command(f.owner, 'learner', 'term', 'session', 'reviewer', { action: 'save-draft', requestId: 'draft', version: f.version }) as { versionId: string; revision: number }
  f.store.command(f.owner, 'learner', 'term', 'session', 'reviewer', { action: 'seal', requestId: 'seal', paperId: 'paper', versionId: draft.versionId, revision: draft.revision })
  const started = f.store.command(f.owner, 'learner', 'term', 'session', 'reviewer', { action: 'start', requestId: 'start-online', paperId: 'paper', versionId: draft.versionId, mode: 'online' }) as { id: string }
  // Request hint on q2 without submitting an answer for q2; answer q1 without hint.
  f.store.command(f.owner, 'learner', 'term', 'session', 'reviewer', { action: 'hint', requestId: 'hint-q2', attemptId: started.id, questionId: 'q2' })
  f.store.command(f.owner, 'learner', 'term', 'session', 'reviewer', { action: 'answer', requestId: 'a1', attemptId: started.id, answer: { questionId: 'q1', response: '35', hintCount: 0, updatedAt: 100 } })
  const submitted = f.store.command(f.owner, 'learner', 'term', 'session', 'reviewer', { action: 'submit', requestId: 'submit-online', attemptId: started.id }) as { rowRevision: number }
  f.store.command(f.owner, 'learner', 'term', 'session', 'reviewer', { action: 'confirm', requestId: 'confirm-online', attemptId: started.id, revision: submitted.rowRevision })
  const evidence = examEvidence(f.store, f.owner)
  expect(evidence.find(item => item.exam?.questionId === 'q1')?.hint).toBe('independent')
  expect(evidence.find(item => item.exam?.questionId === 'q2')?.hint).toBe('assisted')
})

it('preserves parent edits on untouched mistakes during regrade and marks online unassisted answers independent', async () => {
  const f = await fixture()
  const draft = f.store.command(f.owner, 'learner', 'term', 'session', 'reviewer', { action: 'save-draft', requestId: 'draft', version: f.version }) as { versionId: string; revision: number }
  f.store.command(f.owner, 'learner', 'term', 'session', 'reviewer', { action: 'seal', requestId: 'seal', paperId: 'paper', versionId: draft.versionId, revision: draft.revision })
  const started = f.store.command(f.owner, 'learner', 'term', 'session', 'reviewer', { action: 'start', requestId: 'start-online', paperId: 'paper', versionId: draft.versionId, mode: 'online' }) as { id: string }
  await f.store.command(f.owner, 'learner', 'term', 'session', 'reviewer', { action: 'answer', requestId: 'a1', attemptId: started.id, answer: { questionId: 'q1', response: '34', hintCount: 0, updatedAt: 100 } })
  await f.store.command(f.owner, 'learner', 'term', 'session', 'reviewer', { action: 'answer', requestId: 'a2', attemptId: started.id, answer: { questionId: 'q2', response: '14', hintCount: 0, updatedAt: 101 } })
  const submitted = f.store.command(f.owner, 'learner', 'term', 'session', 'reviewer', { action: 'submit', requestId: 'submit-online', attemptId: started.id }) as { rowRevision: number }
  // Reusing another operation's requestId on confirm throws a conflict ExamError rather than raw SQLite constraint failure.
  expect(() => f.store.command(f.owner, 'learner', 'term', 'session', 'reviewer', { action: 'confirm', requestId: 'submit-online', attemptId: started.id, revision: submitted.rowRevision })).toThrow('同一请求编号')
  const confirmed = f.store.command(f.owner, 'learner', 'term', 'session', 'reviewer', { action: 'confirm', requestId: 'confirm-online', attemptId: started.id, revision: submitted.rowRevision }) as { rowRevision: number }
  const evidence = examEvidence(f.store, f.owner)
  expect(evidence.every(row => row.hint === 'independent')).toBe(true)

  const q1Mistake = f.record.mistakes.questions().find(item => item.examSource?.questionId === 'q1')!
  const q1Row = f.record.mistakes.row('question/' + q1Mistake.id)!
  const edited = { ...q1Mistake, note: '家长补充笔记', errorTags: ['spelling' as const] }
  f.record.mistakes.write('question/' + q1Mistake.id, q1Row.revision, 'parent-edit-q1', edited, () => edited)

  // Correcting q2 must not overwrite the parent's annotations on q1.
  f.store.command(f.owner, 'learner', 'term', 'session', 'reviewer', { action: 'correct', requestId: 'correct-q2', attemptId: started.id, revision: confirmed.rowRevision, question: { questionId: 'q2', response: '15', status: 'correct', score: 5, reason: 'Regraded' } })
  const after = f.record.mistakes.questions().find(item => item.examSource?.questionId === 'q1')!
  expect(after.note).toBe('家长补充笔记')
  expect(after.errorTags).toEqual(['spelling'])
})

it('keeps historical answer slots and total points after a paper is reordered and replaced', async () => {
  const f = await fixture()
  const first = f.store.command(f.owner, 'learner', 'term', 'session', 'reviewer', { action: 'save-draft', requestId: 'draft-history', version: f.version }) as { versionId: string; revision: number }
  const started = f.store.command(f.owner, 'learner', 'term', 'session', 'reviewer', { action: 'start', requestId: 'start-history', paperId: 'paper', versionId: first.versionId, mode: 'online' }) as { id: string }
  const edited: ExamVersion = { ...f.version, totalPoints: 10, questions: [
    { ...f.version.questions[1]!, maxPoints: 9 }, { ...f.version.questions[0]!, maxPoints: 1 },
  ] }
  f.store.command(f.owner, 'learner', 'term', 'session', 'reviewer', { action: 'save-draft', requestId: 'reorder-history', version: edited, versionId: first.versionId, revision: first.revision })
  const attempt = f.store.getAttempt(started.id)
  expect(attempt.answers.map(answer => answer.questionId)).toEqual([])
  expect(f.record.db.prepare('SELECT slot,question_id,position,max_points FROM answers WHERE attempt_id=? ORDER BY position').all(started.id)).toEqual([
    { slot: 'q1', question_id: expect.any(String), position: 0, max_points: 5 },
    { slot: 'q2', question_id: expect.any(String), position: 1, max_points: 5 },
  ])
  expect(f.record.db.prepare('SELECT COALESCE(SUM(max_points),0) AS total FROM answers WHERE attempt_id=?').get(started.id)).toEqual({ total: 10 })
})
