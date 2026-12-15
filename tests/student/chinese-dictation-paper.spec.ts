import { describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'
import { buildChineseDictationDraft } from '../../src/student/exams/chinese-dictation.ts'
import { examPageRanges, examQuestionPage } from '../../src/student/exams/schema.ts'
import { examEvidence } from '../../src/student/exams/evidence.ts'
import { chineseWordReviewStates } from '../../src/student/chinese-wordbook/review-state.ts'
import { StudentRecordStore } from '../../src/student/records/store.ts'
import type { ChineseWordEntry } from '../../src/student/types.ts'

const digest = 'a'.repeat(64)
const indexDigest = 'b'.repeat(64)
const concept = { bookId: 'zh-book', indexSha256: indexDigest, lessonId: 'l1', conceptId: 'c1', conceptTitle: '静夜思', pageId: 'p1', contentSha256: digest }

function wordEntry(id: string, term: string, pinyin: string, sentence: string): ChineseWordEntry {
  return {
    id, revision: 1, term, normalized: term, category: 'word', pinyin, meaning: '解释', note: '',
    sources: [{ bookId: 'zh-book', pageId: 'p1', lessonId: 'l1', contentSha256: digest, indexSha256: indexDigest, sentence }],
    createdAt: 1000, updatedAt: 1000,
  }
}

describe('Chinese v1.1 grid-ruled dictation and recitation paper workflow', () => {
  it('deterministically builds pinyin-tianzi dictation sheets with 6 items per page and masked context cues', () => {
    const entries = Array.from({ length: 7 }, (_, i) => wordEntry(
      `w${i + 1}`,
      i === 0 ? '明月' : i === 1 ? '地上霜' : `词语${i + 1}`,
      i === 0 ? 'míng yuè' : i === 1 ? 'dì shàng shuāng' : 'cí yǔ',
      i === 0 ? '# 静夜思 床前明月光，疑是地上霜。' : i === 1 ? '床前明月光，疑是地上霜。' : '',
    ))
    const version = buildChineseDictationDraft({
      requestId: 'req-1', paperId: 'paper-1', title: '静夜思听写', bookId: 'zh-book', lessonId: 'l1', indexSha256: indexDigest,
      source: 'wordbook', style: 'pinyin-tianzi', firstMode: 'paper', includeAudioPrompt: true, maskMode: 'clue',
      entryIds: entries.map(item => item.id), pointsPerQuestion: 10,
    }, { scopeTitle: '静夜思', concept }, { entries })

    expect(version.questions).toHaveLength(7)
    expect(version.questions[0]!.kind).toBe('dictation')
    expect(version.questions[0]!.prompt).toContain('míng yuè')
    expect(version.questions[0]!.prompt).toContain('床前□□光，疑是□□□。')
    expect(version.questions[0]!.prompt).not.toContain('# 静夜思')
    expect(version.questions[0]!.prompt).not.toContain('明月')
    expect(version.questions[0]!.prompt).not.toContain('地上霜')
    expect(version.questions[1]!.prompt).not.toContain('明月')
    expect(version.questions[0]!.audioPrompt).toMatchObject({ kind: 'tts', showText: false })
    expect(version.questions[0]!.chineseSheet).toMatchObject({ style: 'pinyin-tianzi', pinyin: 'míng yuè', gridCount: 2, wordbookEntryId: 'w1' })
    expect(examPageRanges(version)).toEqual([{ start: 0, end: 6 }, { start: 6, end: 7 }])
    expect(examQuestionPage(version, 5)).toBe(1)
    expect(examQuestionPage(version, 6)).toBe(2)
  })

  it('deterministically builds poem recitation sheets with 4 items per page', () => {
    const segments = [
      { id: 'seg-1', text: '床前明月光，疑是地上霜。' },
      { id: 'seg-2', text: '举头望明月，低头思故乡。' },
      { id: 'seg-3', text: '春眠不觉晓，处处闻啼鸟。' },
      { id: 'seg-4', text: '夜来风雨声，花落知多少。' },
      { id: 'seg-5', text: '白日依山尽，黄河入海流。' },
    ]
    const version = buildChineseDictationDraft({
      requestId: 'req-2', paperId: 'paper-2', title: '古诗默写', bookId: 'zh-book', lessonId: 'l1', indexSha256: indexDigest,
      source: 'lesson', style: 'recitation-lines', firstMode: 'paper', includeAudioPrompt: false, maskMode: 'clue',
      segmentIndexes: [0, 1, 2, 3, 4], pointsPerQuestion: 20,
    }, { scopeTitle: '古诗二首', concept }, { segments })

    expect(version.questions).toHaveLength(5)
    expect(version.questions[0]!.kind).toBe('recitation')
    expect(version.questions[0]!.prompt).toContain('床前□□□，疑是□□□。')
    expect(version.questions[0]!.chineseSheet?.style).toBe('recitation-lines')
    expect(examPageRanges(version)).toEqual([{ start: 0, end: 4 }, { start: 4, end: 5 }])
  })

  it('links missed dictation items to Chinese mistakes with typo tag, updates wordbook states, and syncs on regrade', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'study-zh-dictation-'))
    const store = new StudentRecordStore(join(dir, 'records.sqlite'), dir)
    try {
      const ownerObj = { learnerId: 'child', termId: 't1' }
      const owner = JSON.stringify(ownerObj)
      const w1 = store.chineseWordbook.command(owner, { action: 'add', requestId: 'wb-1', term: '明月', category: 'word', pinyin: 'míng yuè', source: { bookId: 'zh-book', pageId: 'p1', lessonId: 'l1', contentSha256: digest, indexSha256: indexDigest, sentence: '床前明月光' } }, 100).entry!
      const w2 = store.chineseWordbook.command(owner, { action: 'add', requestId: 'wb-2', term: '故乡', category: 'word', pinyin: 'gù xiāng', source: { bookId: 'zh-book', pageId: 'p1', lessonId: 'l1', contentSha256: digest, indexSha256: indexDigest, sentence: '低头思故乡' } }, 100).entry!

      const draft = buildChineseDictationDraft({
        requestId: 'd-1', paperId: 'paper-zh-1', title: '静夜思词语听写', bookId: 'zh-book', lessonId: 'l1', indexSha256: indexDigest,
        source: 'wordbook', style: 'pinyin-tianzi', firstMode: 'paper', includeAudioPrompt: true, maskMode: 'clue',
        entryIds: [w1.id, w2.id], pointsPerQuestion: 50,
      }, { scopeTitle: '静夜思', concept }, { entries: [w1, w2] })

      const saved = store.exams.command(owner, ownerObj.learnerId, ownerObj.termId, 'sess-1', 'sess-1', { action: 'save-draft', requestId: 'save-1', version: draft })
      if (!('versionId' in saved)) throw new Error('expected version')
      const sealed = store.exams.command(owner, ownerObj.learnerId, ownerObj.termId, 'sess-1', 'sess-1', { action: 'seal', requestId: 'seal-1', paperId: saved.paperId, versionId: saved.versionId, revision: saved.revision })
      if (!('versionId' in sealed)) throw new Error('expected sealed version')
      const started = store.exams.command(owner, ownerObj.learnerId, ownerObj.termId, 'sess-1', 'sess-1', { action: 'start', requestId: 'start-1', paperId: sealed.paperId, versionId: sealed.versionId, mode: 'paper' })
      if (!('code' in started)) throw new Error('expected attempt')

      // Upload single A4 page photo and enter review
      const jpeg = await sharp({ create: { width: 80, height: 100, channels: 3, background: { r: 255, g: 255, b: 255 } } }).jpeg().toBuffer()
      await store.exams.uploadPhoto(started.id, 1, 'photo-1', jpeg)
      const prepared = store.exams.command(owner, ownerObj.learnerId, ownerObj.termId, 'sess-1', 'sess-1', { action: 'recognize', requestId: 'prep-1', attemptId: started.id })
      if (!('code' in prepared)) throw new Error('expected prepared attempt')

      // Parent marks q1 incorrect (typo) and q2 correct
      const reviewed = store.exams.command(owner, ownerObj.learnerId, ownerObj.termId, 'sess-1', 'sess-1', {
        action: 'review', requestId: 'rev-1', attemptId: prepared.id, revision: prepared.rowRevision, actualDate: '2026-12-13',
        answers: [
          { questionId: 'q1', response: '明曰', status: 'incorrect', score: 0, reason: '月写成曰' },
          { questionId: 'q2', response: '故乡', status: 'correct', score: 50, reason: '书写正确' },
        ],
      })
      if (!('code' in reviewed)) throw new Error('expected reviewed attempt')

      const confirmed = store.exams.command(owner, ownerObj.learnerId, ownerObj.termId, 'sess-1', 'sess-1', { action: 'confirm', requestId: 'conf-1', attemptId: reviewed.id, revision: reviewed.rowRevision })
      if (!('code' in confirmed)) throw new Error('expected confirmed attempt')
      expect(confirmed.result?.score).toBe(50)

      // Missed dictation item links to Chinese mistake notebook with default 'typo' error tag
      const mistakes = store.mistakes.questions()
      expect(mistakes).toHaveLength(1)
      expect(mistakes[0]!.errorTags).toEqual(['typo'])
      expect(mistakes[0]!.reference).toBe('明月')

      // Confirmed exam evidence flows back into Chinese wordbook states
      const ev = examEvidence(store.exams, owner)
      const states = chineseWordReviewStates([w1, w2], ev, Date.parse('2026-12-13T18:00:00Z'))
      expect(states[w1.id]).toBe('weak')
      expect(states[w2.id]).toBe('uncertain') // paper attempt has unknown hint, never assumed independent

      // Regrading q1 to correct deactivates the linked mistake and updates derived state
      const corrected = store.exams.command(owner, ownerObj.learnerId, ownerObj.termId, 'sess-1', 'sess-1', {
        action: 'correct', requestId: 'corr-1', attemptId: confirmed.id, revision: confirmed.rowRevision,
        question: { questionId: 'q1', response: '明月', status: 'correct', score: 50, reason: '复核字形无误' },
      })
      if (!('code' in corrected)) throw new Error('expected corrected attempt')
      expect(corrected.result?.score).toBe(100)
      expect(store.mistakes.questions()).toHaveLength(0)
      const nextStates = chineseWordReviewStates([w1, w2], examEvidence(store.exams, owner), Date.parse('2026-12-13T18:00:00Z'))
      expect(nextStates[w1.id]).toBe('uncertain')
    } finally {
      store.close()
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
