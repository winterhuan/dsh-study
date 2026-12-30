// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { SessionId } from '@deepseek-ai/dsh-session/types'
import {
  buildSubjectConceptCatalog,
  deriveWeakConcepts,
  mergeDiagnosisNote,
  parseBatchDiagnosis,
  resolveConceptLinks,
  trailingJsonObject,
  type DiagnosisMiss,
  storedMistakeDiagnosisJobSchema,
} from '../../src/student/mistakes/diagnosis.ts'
import { linkCandidates } from '../../src/student/mistakes/suggestions.ts'
import { knowledgeLinks } from '../../src/student/knowledge/links.ts'
import { pageSkills, skillHint } from '../../src/student/knowledge/skills.ts'
import { recognitionSchema } from '../../src/student/mistakes/parser.ts'
import { captureSchema, mistakeSchema, type MistakeRow } from '../../src/student/mistakes/schema.ts'
import type { KnowledgeBook } from '../../src/student/knowledge/schema.ts'
import { MistakePanel } from '../../src/student/client/mistakes-view.tsx'
import { en } from '../../src/student/client/mistakes-copy.ts'

afterEach(cleanup)

const indexSha = 'c'.repeat(64)
const pageSha = 'b'.repeat(64)

function mathBook(): KnowledgeBook {
  return {
    prerequisites: { 'c-mul': [{bookId:'math-2a',conceptId:'c-add'}] },
    book: { format: 1, id: 'math-2a', title: 'Math 2A', subject: 'math', revision: 1, expectedPages: 2 },
    pages: [
      { id: 'p1', position: 1, printedPage: '10', status: 'confirmed', hasContent: true, contentSha256: pageSha, revision: 1 },
      { id: 'p2', position: 2, printedPage: '20', status: 'confirmed', hasContent: true, contentSha256: pageSha, revision: 1 },
    ],
    indexState: 'current',
    index: {
      format: 1,
      bookId: 'math-2a',
      pages: [],
      lessons: [
        { id: 'l1', unit: 'U1', title: 'Repeated Addition', pageIds: ['p1'], supplemental: false },
        { id: 'l2', unit: 'U2', title: 'Multiplication Meaning', pageIds: ['p2'], supplemental: false },
      ],
      concepts: [
        { id: 'c-add', name: 'Equal-group repeated addition', definition: 'Add equal groups', example: '7+7', foundation: '', related: [], sources: [{ lessonId: 'l1', pageId: 'p1' }] },
        { id: 'c-mul', name: 'Two factors multiplied', definition: '2 sevens multiplied is 7x7', example: '7x7=49', foundation: '', related: ['c-add'], sources: [{ lessonId: 'l2', pageId: 'p2' }] },
      ],
      review: { model: 'fixture', candidateSha256: indexSha, at: '2026-12-23T00:00:00Z', requests: [], minimumScore: 1, threshold: 0.7 },
    },
  } as KnowledgeBook
}

it('ranks by arithmetic conditions and never substitutes a nearby chapter for a missing skill', () => {
  const book = mathBook()
  book.index!.concepts[0]!.name = '进位加法'
  book.index!.concepts[1]!.name = '加减法竖式'
  const select = (stem: string) => linkCandidates([book], 'math', stem, '', [], true).map(l => l.conceptId)
  expect(select('42＋17＝？')).toEqual([])
  expect(select('42+18')).toEqual(['c-add'])
  expect(select('三个人中只有一个人说了真话')).toEqual([])
  expect(pageSkills('math', '42＋17＝ 42＋18＝').map(s => s.name)).toEqual(['两位数不进位加法', '两位数进位加法'])
  expect(pageSkills('chinese', '加上标点符号\n改写被字句').map(s => s.name)).toEqual(['标点符号', '被字句转换'])
  expect(skillHint('chinese', '照样子写词语，水__', '水汪汪')?.name).toBe('ABB 式词语')
})

it('retrieves relevant anchored concepts outside the hint vocabulary and ignores stale anchors', () => {
  const book = mathBook()
  book.book.subject = 'chinese'
  book.index!.concepts[0]!.name = '句末语气'
  const lesson = knowledgeLinks([book]).find(l => l.lessonId === 'l1' && !l.conceptId)!
  const select = (anchor: typeof lesson) => linkCandidates([book], 'chinese', '根据句末语气加上标点', '', [anchor], true).map(l => l.conceptId)
  expect(select(lesson)).toEqual(['c-add'])
  expect(select({ ...lesson, contentSha256: indexSha })).toEqual([])
  expect(select({ ...lesson, indexSha256: pageSha })).toEqual([])
})

it('keeps a lesson source distinct from a concept with the same ID', () => {
  const book = mathBook()
  book.index!.concepts[0]!.id = 'l1'
  const links = linkCandidates([book], 'math', 'repeated addition')
  expect(links.map(link => [link.lessonId, link.conceptId])).toEqual([['l1', undefined], ['l1', 'l1']])
})

it('retries lesson-only and invalid concept sources but not confirmed workbook skills', () => {
  const book = mathBook()
  book.index!.concepts[1]!.sources.push({ lessonId: 'l1', pageId: 'p1' })
  const batch = captureSchema.parse({ id: 'b1', title: 'Quiz', subject: 'math', date: '2026-12-23', closed: true, pages: [] })
  const links = knowledgeLinks([book])
  const concept = links.find(l => l.conceptId === 'c-add')!
  const lesson = links.find(l => l.lessonId === 'l2' && !l.conceptId)!
  const row = (id: string, sources: typeof links, subject = 'math') => ({ revision: 1, value: mistakeSchema.parse({
    id, batchId: subject, number: '1', stem: '7+7', answer: '7', reference: '14', note: '', judgment: 'wrong', grading: 'teacher', confirmed: true, links: sources,
    regions: [{ pageId: 'p', x: 0, y: 0, width: 1, height: 1 }],
    workbookSource: id === 'skill' ? { workbookId: 'w', pageId: 'p', sourceId: 's', round: 1, index: 0, points: [{ id: 'abcdeabc-1234-4321-8123-123456789abc', subject: 'math' as const, name: 'sum' }] } : undefined,
  }) })
  const report = deriveWeakConcepts({ books: [book], batchById: new Map([['math', batch], ['english', { ...batch, subject: 'english' as const }]]), questions: [
    row('valid', [lesson, links.find(l => l.conceptId === 'c-mul' && l.pageId === 'p1')!]), row('skill', [lesson]), row('lesson', [lesson]),
    row('index', [{ ...concept, indexSha256: pageSha }]), row('content', [{ ...concept, contentSha256: indexSha }]),
    row('missing', [{ ...concept, conceptId: 'gone' }]), row('source', [{ ...lesson, conceptId: concept.conceptId }]), row('subject', [concept], 'english'),
  ] })
  expect(report.unattributedMistakeIds).toEqual(['lesson', 'index', 'content', 'missing', 'source', 'subject'])
  expect(report.attributedMistakeCount).toBe(2)
  expect(report.concepts).toMatchObject([{ conceptId: 'c-mul', lessonId: 'l1', lessonTitle: 'Repeated Addition', mistakeCount: 1 }])
})

it('keeps reasons for missing results and rejects another question’s concept across restart', () => {
  const catalog = buildSubjectConceptCatalog([mathBook()], 'math'), misses: DiagnosisMiss[] = []
  const requested = ['a', 'b', 'c'].map(id => ({ id, subject: 'math' as const, revision: 1, stem: 'sum', number: id, candidates: catalog.slice(0, 1) }))
  const items = parseBatchDiagnosis({ items: [{ mistakeId: 'a', conceptIds: ['math-2a:c-mul'] }, { mistakeId: 'b', conceptIds: [] }] }, requested, catalog, misses)
  expect(items).toEqual([])
  const saved = storedMistakeDiagnosisJobSchema.parse({ snapshot: { id: 'j', status: 'completed', items, misses, completedChunks: 1, totalChunks: 1, failedChunks: 0 }, mistakeIds: ['a','b','c'], chunks: [{ subject: 'math', group: requested.map(({ candidates, ...q }) => q) }], nextChunk: 1 })
  expect(saved.snapshot.misses?.map(m => m.reason)).toEqual(['invalidConcept', 'insufficient', 'omitted'])
})

it('builds concept catalog, validates batch diagnosis against live concepts/tags, and derives weak concepts with prerequisites', () => {
  const book = mathBook()
  const catalog = buildSubjectConceptCatalog([book], 'math')
  expect(catalog.map(c => c.conceptId)).toEqual(['c-add', 'c-mul'])

  // Recognition schema accepts optional conceptIds + diagnosis and defaults cleanly when omitted
  const rec = recognitionSchema.parse({
    questions: [{
      number: '1', stem: '2个7相乘的积是多少？', answer: '2×7=14', judgment: 'wrong',
      errorTags: ['concept'], conceptIds: ['math-2a:c-mul'], diagnosis: '混淆“2个7相加”与“2个7相乘”',
      regions: [{ pageId: 'p1', x: 0, y: 0, width: 1, height: 0.3 }],
    }],
  })
  expect(rec.questions[0]?.conceptIds).toEqual(['math-2a:c-mul'])

  // resolveConceptLinks drops hallucinated IDs and deduplicates
  const resolved = resolveConceptLinks(catalog, ['math-2a:c-mul', 'fake-concept', 'c-mul'])
  expect(resolved).toHaveLength(1)
  expect(resolved[0]?.conceptId).toBe('c-mul')
  expect(resolved[0]?.indexSha256).toBe(indexSha)

  // parseBatchDiagnosis rejects cross-subject error tags and unrequested IDs
  const batchDiag = parseBatchDiagnosis({
    items: [
      { mistakeId: 'm1', conceptIds: ['math-2a:c-mul', 'hallucinated'], errorTags: ['concept', 'spelling'], diagnosis: '把两个乘数相乘误写成相加' },
      { mistakeId: 'foreign', conceptIds: ['c-add'], errorTags: ['calculation'], diagnosis: 'ignored' },
    ],
  }, [{ id: 'm1', revision: 5, subject: 'math' }], catalog)
  expect(batchDiag).toHaveLength(1)
  expect(batchDiag[0]?.links.map(l => l.conceptId)).toEqual(['c-mul'])
  expect(batchDiag[0]?.errorTags).toEqual(['concept'])

  const withoutFirstResponse = parseBatchDiagnosis({
    items: [{ mistakeId: 'm1', conceptIds: ['math-2a:c-mul'], errorTags: ['concept'], diagnosis: '孩子把乘法误写成加法' }],
  }, [{ id: 'm1', revision: 5, subject: 'math', hasWrongAnswer: false }], catalog)
  expect(withoutFirstResponse).toEqual([{ mistakeId: 'm1', revision: 5, links: [expect.objectContaining({ conceptId: 'c-mul' })], errorTags: [], diagnosis: '' }])

  // deriveWeakConcepts aggregates counts, prerequisites, diagnosis, and unattributed IDs
  const batch = captureSchema.parse({ id: 'b1', title: 'Math Quiz', subject: 'math', date: '2026-12-23', closed: true, pages: [] })
  const q1 = mistakeSchema.parse({
    id: 'm1', batchId: 'b1', number: '1', stem: '2个7相乘', answer: '14', reference: '49',
    note: mergeDiagnosisNote('', '把2个7相乘误算成2×7'),
    judgment: 'wrong', grading: 'teacher', confirmed: true, errorTags: ['concept'],
    regions: [], examSource: { paperId: 'ep', versionId: 'ev', attemptId: 'b1', questionId: 'm1', photos: [] },
    links: resolved,
  })
  const q2 = mistakeSchema.parse({
    id: 'm2', batchId: 'b1', number: '2', stem: '3×8+5', answer: '27', reference: '29',
    note: '', judgment: 'wrong', grading: 'teacher', confirmed: true, errorTags: [],
    regions: [], examSource: { paperId: 'ep', versionId: 'ev', attemptId: 'b1', questionId: 'm2', photos: [] },
    links: [],
  })
  const report = deriveWeakConcepts({
    questions: [{ value: q1, revision: 10 }, { value: q2, revision: 12 }],
    batchById: new Map([['b1', batch]]),
    books: [book],
    subject: 'math',
    mistakeStates: { m1: 'weak', m2: 'unknown' },
  })
  expect(report.attributedMistakeCount).toBe(1)
  expect(report.unattributedMistakeIds).toEqual(['m2'])
  expect(report.concepts).toHaveLength(1)
  expect(report.concepts[0]).toMatchObject({
    conceptId: 'c-mul',
    conceptName: 'Two factors multiplied',
    mistakeCount: 1,
    unconsolidatedCount: 1,
    sampleDiagnosis: '把2个7相乘误算成2×7',
    prerequisites: [{ conceptId: 'c-add', name: 'Equal-group repeated addition', lessonTitle: 'Repeated Addition' }],
  })
})

it('recovers the final JSON object from assistant prose and keeps normal diagnosis validation', () => {
  const catalog = buildSubjectConceptCatalog([mathBook()], 'math')
  const text = '我会按题干匹配教材知识点。三题都没有记录首次作答。\n```json\n{"items":[{"mistakeId":"m1","conceptIds":["math-2a:c-mul"],"errorTags":[],"diagnosis":""}]}\n```'
  const raw = trailingJsonObject(text)
  expect(parseBatchDiagnosis(raw, [{ id: 'm1', revision: 4, subject: 'math', hasWrongAnswer: false }], catalog)).toEqual([
    { mistakeId: 'm1', revision: 4, links: [expect.objectContaining({ conceptId: 'c-mul' })], errorTags: [], diagnosis: '' },
  ])
  expect(trailingJsonObject('Here is an incomplete result: {"items":')).toBeUndefined()
})

it('renders weak concepts card with prerequisites and lets parents batch-diagnose and apply attributions in 1 click', async () => {
  const book = mathBook()
  const catalog = buildSubjectConceptCatalog([book], 'math')
  const mulLink = catalog.find(c => c.conceptId === 'c-mul')!.link
  const photo = { id: 'ph', sha256: 'a'.repeat(64), mediaType: 'image/png' as const, width: 100, height: 100, error: '', requestId: 'req', state: 'ready' as const }
  const batch = captureSchema.parse({ id: 'b1', title: 'Math Practice', subject: 'math', date: '2026-12-23', closed: true, pages: [photo] })
  const qLinked = mistakeSchema.parse({
    id: 'm1', batchId: 'b1', number: '1', stem: '2个7相乘', answer: '14', reference: '', note: '知识点诊断：概念混淆',
    judgment: 'wrong', grading: 'teacher', confirmed: true, errorTags: ['concept'],
    regions: [{ pageId: 'ph', x: 0, y: 0, width: 1, height: 0.3 }], links: [mulLink],
  })
  const qUnlinked = mistakeSchema.parse({
    id: 'm2', batchId: 'b1', number: '2', stem: '3个8相加', answer: '11', reference: '', note: '',
    judgment: 'wrong', grading: 'teacher', confirmed: true, errorTags: [],
    regions: [{ pageId: 'ph', x: 0, y: 0.3, width: 1, height: 0.3 }], links: [],
  })
  const rows: MistakeRow[] = [
    { key: 'batch/b1', revision: 1, operationId: 'op-b', value: batch },
    { key: 'question/m1', revision: 2, operationId: 'op-1', value: qLinked },
    { key: 'question/m2', revision: 3, operationId: 'op-2', value: qUnlinked },
  ]
  const addLink = catalog.find(c => c.conceptId === 'c-add')!.link
  const api = {
    command: vi.fn(async () => ({})),
    openSession: vi.fn(async () => {}),
    notify: vi.fn(),
    practiceGroup: vi.fn(async () => {}),
    diagnoseBatch: vi.fn(async () => ({ id: 'job-1', status: 'completed' as const, completedChunks: 1, totalChunks: 1, failedChunks: 0, items: [{
      mistakeId: 'm2',
      revision: 3,
      links: [addLink],
      errorTags: ['modeling' as const],
      diagnosis: '将3个8相加误算成3+8',
    }] })),
  }
  const catalogSnap = { status: 'live', value: { kind: 'catalog', books: [book] } }
  const mistakeSnap = { status: 'live', value: { rows, links: [], image: { mediaType: 'image/png', data: '' } } }
  const useResource = (address: string) => address.includes('student-knowledge') ? catalogSnap : mistakeSnap

  render(<MistakePanel {...{
    sessionId: SessionId('diag-test'),
    t: (key: keyof typeof en) => en[key],
    mistakeActions: () => api,
    useResource,
  } as never} />)

  // Weak concepts card displays concept, prerequisite, and targeted tutor action
  expect(screen.getByText(en.weakConceptsTitle)).toBeTruthy()
  expect(screen.getByText('Two factors multiplied')).toBeTruthy()
  expect(screen.getByText(`${en.weakPrereqPrefix} · Equal-group repeated addition`)).toBeTruthy()

  // Trigger batch diagnosis for the 1 unattributed mistake
  fireEvent.click(screen.getByRole('button', { name: `${en.diagnoseBatch} · 1` }))
  await waitFor(() => expect(api.diagnoseBatch).toHaveBeenCalledWith(['m2'], expect.any(AbortSignal)))
  await screen.findByText('将3个8相加误算成3+8')

  // Apply attribution in 1 click -> saves merged concept link, error tag, and diagnosis note
  fireEvent.click(screen.getByRole('button', { name: `${en.applyBatchDiagnosis} · 1` }))
  await waitFor(() => expect(api.command).toHaveBeenCalledTimes(1))
  expect(api.command.mock.calls[0]?.[0]).toMatchObject({
    action: 'save',
    revision: 3,
    question: {
      id: 'm2',
      errorTags: ['modeling'],
      note: '知识点诊断：将3个8相加误算成3+8',
      links: [expect.objectContaining({ conceptId: 'c-add' })],
    },
  })
})

it('does not abort the diagnosis start request when the mistake panel unmounts', () => {
  const book = mathBook()
  const catalog = buildSubjectConceptCatalog([book], 'math')
  const photo = { id: 'ph', sha256: 'a'.repeat(64), mediaType: 'image/png' as const, width: 100, height: 100, error: '', requestId: 'req', state: 'ready' as const }
  const batch = captureSchema.parse({ id: 'b1', title: 'Math Practice', subject: 'math', date: '2026-12-23', closed: true, pages: [photo] })
  const question = mistakeSchema.parse({
    id: 'm1', batchId: 'b1', number: '1', stem: '3个8相加', answer: '11', reference: '', note: '',
    judgment: 'wrong', grading: 'teacher', confirmed: true, errorTags: [],
    regions: [{ pageId: 'ph', x: 0, y: 0, width: 1, height: 0.3 }], links: [],
  })
  const rows: MistakeRow[] = [
    { key: 'batch/b1', revision: 1, operationId: 'op-b', value: batch },
    { key: 'question/m1', revision: 2, operationId: 'op-1', value: question },
  ]
  let startSignal: AbortSignal | undefined
  const api = {
    command: vi.fn(async () => ({})), openSession: vi.fn(async () => {}), notify: vi.fn(), practiceGroup: vi.fn(async () => {}),
    diagnoseBatch: vi.fn((_ids: string[], signal: AbortSignal) => { startSignal = signal; return new Promise<MistakeDiagnosisJob>(() => {}) }),
    stopDiagnosis: vi.fn(async () => undefined),
  }
  const catalogSnap = { status: 'live', value: { kind: 'catalog', books: [book] } }
  const mistakeSnap = { status: 'live', value: { rows, links: [], image: { mediaType: 'image/png', data: '' } } }
  const useResource = (address: string) => address.includes('student-knowledge') ? catalogSnap : mistakeSnap
  const view = render(<MistakePanel {...{
    sessionId: SessionId('diag-unmount-test'), t: (key: keyof typeof en) => en[key],
    mistakeActions: () => api, useResource,
  } as never} />)

  fireEvent.click(screen.getByRole('button', { name: `${en.diagnoseBatch} · 1` }))
  expect(api.diagnoseBatch).toHaveBeenCalledTimes(1)
  expect(startSignal?.aborted).toBe(false)
  view.unmount()
  expect(startSignal?.aborted).toBe(false)
  expect(api.stopDiagnosis).not.toHaveBeenCalled()
})
