import { describe, expect, it } from 'vitest'
import { examVersionSchema, workbookPaperRequestSchema, type WorkbookPaperRequest } from '../../src/student/exams/schema.ts'
import { WORKBOOK_ORAL_DONE_ANSWER, WORKBOOK_VISUAL_DONE_ANSWER, buildWorkbookPaper, classifyWorkbookActivity } from '../../src/student/exams/workbook-paper.ts'
import type { KnowledgeBook } from '../../src/student/knowledge/schema.ts'
import type { Workbook, WorkbookPage, WorkbookQuestion } from '../../src/student/workbooks/schema.ts'

const fruit = { knowledgePointId: '00000000-0000-4000-8000-000000000001', lessonId: 'book-english-l1', conceptId: 'book-english-c1', name: 'Fruit words' }
const animals = { knowledgePointId: '00000000-0000-4000-8000-000000000002', lessonId: 'book-english-l2', conceptId: 'book-english-c2', name: 'Animal words' }
const HASH = 'a'.repeat(64)

function sampleBook(): KnowledgeBook {
  const bookId = 'book-english'
  return {
    book: { id: bookId, title: '二年级英语', subject: 'english', expectedPages: 10, revision: 1, enabled: true, createdAt: 1, confirmedAt: 2 },
    indexState: 'current',
    pages: [
      { id: `${bookId}-p1`, bookId, position: 1, printedPage: '1', status: 'confirmed', revision: 1, excluded: false, hasContent: true, contentSha256: HASH, assetCount: 0 },
      { id: `${bookId}-p2`, bookId, position: 2, printedPage: '2', status: 'confirmed', revision: 1, excluded: false, hasContent: true, contentSha256: HASH, assetCount: 0 },
    ],
    index: {
      version: 1,
      lessons: [
        { id: `${bookId}-l1`, unit: 'Unit 1', title: 'Fruit', pageIds: [`${bookId}-p1`], supplemental: false },
        { id: `${bookId}-l2`, unit: 'Unit 2', title: 'Animals', pageIds: [`${bookId}-p2`], supplemental: false },
      ],
      concepts: [
        { id: `${bookId}-c1`, name: 'Fruit words', foundation: 'Alphabet', definition: 'Names of fruit', example: 'apple', related: [], sources: [{ lessonId: `${bookId}-l1`, pageId: `${bookId}-p1` }] },
        { id: `${bookId}-c2`, name: 'Animal words', foundation: 'Fruit words', definition: 'Names of animals', example: 'cat', related: [], sources: [{ lessonId: `${bookId}-l2`, pageId: `${bookId}-p2` }] },
      ],
      review: { candidateSha256: HASH, reviewedAt: 3, model: 'jev-1.14.0', scores: { coverage: 0.95 } },
    },
  }
}

const workbook: Workbook = { id: 'wb-english', bookId: 'book-english', title: 'Fruit practice', subject: 'english', archived: false }

function q(number: string, prompt: string, reference = '', overrides: Partial<WorkbookQuestion> = {}): WorkbookQuestion {
  return { number, prompt, reference, response: '', teacher: 'none', status: 'blank', ...overrides }
}

function page(id: string, number: number, questions: WorkbookQuestion[], overrides: Partial<WorkbookPage> = {}): WorkbookPage {
  return {
    id, workbookId: workbook.id, number, revision: 1,
    photos: [{ id: `${id}-photo`, sha256: HASH, mediaType: 'image/jpeg', width: 1000, height: 1400, state: 'received', error: '', requestId: '' }],
    sourceId: `${id}-photo`, lessons: ['book-english-l1'], indexHash: HASH, title: '', state: 'ready',
    round: 0, date: '', submitted: null, archived: false, results: [], questions, attributions: questions.map((_, index) => ({ index, status: 'pending' })), ...overrides,
  }
}

function request(overrides: Partial<WorkbookPaperRequest> = {}): WorkbookPaperRequest {
  return workbookPaperRequestSchema.parse({
    requestId: 'req-1', paperId: 'paper-1', bookId: 'book-english', workbookId: 'wb-english',
    pageIds: ['wp-1'], ...overrides,
  })
}

describe('classifyWorkbookActivity', () => {
  it('routes oral, visual-matching and written prompts into the right practice modes', () => {
    expect(classifyWorkbookActivity('Read aloud: apple, banana')).toBe('oral')
    expect(classifyWorkbookActivity('Exercise for speaking. Ask and answer.')).toBe('oral')
    expect(classifyWorkbookActivity('口语练习：说一说你的家人')).toBe('oral')
    expect(classifyWorkbookActivity('Match and say.')).toBe('visual')
    expect(classifyWorkbookActivity('连一连，把单词和图片连起来')).toBe('visual')
    expect(classifyWorkbookActivity('看图说话：图中有什么？')).toBe('visual')
    expect(classifyWorkbookActivity('Write the word: a____e', 'apple')).toBe('written')
    expect(classifyWorkbookActivity('Look and write: ____', 'apple')).toBe('written')
    expect(classifyWorkbookActivity('填一填：1 + 1 = （ ）', '2')).toBe('written')
  })
})

describe('buildWorkbookPaper', () => {
  it('restricts a mixed page to the requested lesson and keeps the original question index',()=>{
    const p=page('wp-1',1,[q('1','Fruit'),q('2','Animals')],{lessons:['book-english-l1','book-english-l2'],attributions:[
      { index: 0, status: 'linked', reviewedAt: 1, targets: [fruit] },
      { index: 1, status: 'linked', reviewedAt: 1, targets: [animals] },
    ],questionLessons:[['book-english-l1'],['book-english-l2']]})
    const paper=buildWorkbookPaper(request({lessonId:'book-english-l2'}),sampleBook(),workbook,[p])
    expect(paper.questions).toMatchObject([{workbookRef:{questionIndex:1},concepts:[{conceptId:'book-english-c2'}]}])
    expect(()=>buildWorkbookPaper(request(),sampleBook(),workbook,[{...p,indexHash:'f'.repeat(64)}])).toThrow(/重新核对/)
  })
  it('keeps an established multi-lesson placement when reviewed skills differ by lesson',()=>{
    const p=page('wp-1',1,[q('1','Fruit'),q('2','Animals')],{lessons:['book-english-l1','book-english-l2'],attributions:[
      {index:0,status:'linked',reviewedAt:1,targets:[fruit]},
      {index:1,status:'linked',reviewedAt:1,targets:[animals]},
    ]})
    const paper=buildWorkbookPaper(request(),sampleBook(),workbook,[p])
    expect(paper.questions).toHaveLength(2)
  })
  it('keeps all reviewed points on a question without an original image', () => {
    const p = page('wp-1', 1, [q('1', 'Write the words', 'cat, apple')], {
      lessons: [fruit.lessonId, animals.lessonId], photos: [],
      attributions: [{ index: 0, status: 'linked', reviewedAt: 1, targets: [fruit, animals] }],
    })
    const paper = buildWorkbookPaper(request(), sampleBook(), workbook, [p])
    expect(paper.questions[0]!.workbookRef?.photoId).toBeUndefined()
    expect(paper.questions[0]!.workbookRef?.knowledgePointIds).toEqual([fruit.knowledgePointId, animals.knowledgePointId])
    expect(paper.questions[0]!.concepts.map(c => c.conceptId)).toEqual([fruit.conceptId, animals.conceptId])
    expect(examVersionSchema.safeParse(paper).success).toBe(true)
  })
  it('maps oral, visual and written workbook questions into a valid ExamVersion with workbookRef preserved', () => {
    const p = page('wp-1', 1, [
      q('1', 'Read aloud: apple, banana, orange'),
      q('2', 'Match and say the pictures.'),
      q('3', 'Write the missing letter: a____e', 'apple'),
    ])
    p.attributions = p.questions.map((_, index) => ({ index, status: 'linked', reviewedAt: 1, targets: [fruit] }))
    const paper = buildWorkbookPaper(request(), sampleBook(), workbook, [p], new Map([['wp-1', 'P12']]))
    expect(examVersionSchema.safeParse(paper).success).toBe(true)
    expect(paper.subject).toBe('english')
    expect(paper.title).toBe('Fruit practice · 同步练习纸')
    expect(paper.scopeTitle).toBe('Fruit practice · 共 3 题')
    expect(paper.totalPoints).toBe(30)
    expect(paper.rules).toEqual({ kind: 'quiz', feedback: 'per-question', timeLimitMinutes: null, hintsAllowed: true })
    expect(paper.questions.map(item => item.workbookRef?.mode)).toEqual(['oral', 'visual', 'written'])
    expect(paper.questions[0]!.workbookRef).toMatchObject({ workbookId: 'wb-english', pageId: 'wp-1', photoId: 'wp-1-photo', pageNumber: 1, printedPage: 'P12', mode: 'oral' })
    expect(paper.questions[0]!.acceptedAnswers).toEqual([WORKBOOK_ORAL_DONE_ANSWER])
    expect(paper.questions[1]!.acceptedAnswers).toEqual([WORKBOOK_VISUAL_DONE_ANSWER])
    expect(paper.questions[2]!.acceptedAnswers).toEqual(['apple'])
    expect(paper.questions.every(item => item.concepts.length === 1 && item.concepts[0]!.bookId === 'book-english')).toBe(true)
  })

  it('collects unfinished questions first and falls back to all questions when the learner redoes a finished page', () => {
    const p = page('wp-1', 1, [
      q('1', 'Write the word: ____', 'cat'),
      q('2', 'Write the word: ____', 'dog'),
    ], {
      results: [{ round: 0, index: 0, question: q('1', 'Write the word: ____', 'cat'), at: 1, sessionId: 'session', sourceId: 'source', links: [], online: true }],
    })
    const first = buildWorkbookPaper(request(), sampleBook(), workbook, [p])
    expect(first.questions).toHaveLength(1)
    expect(first.questions[0]!.prompt).toBe('Write the word: ____')
    expect(first.questions[0]!.acceptedAnswers).toEqual(['dog'])
    expect(first.questions[0]!.workbookRef?.questionIndex).toBe(1)
    expect(first.questions[0]!.concepts).toEqual([])

    const all = buildWorkbookPaper(request({ onlyUnfinished: false }), sampleBook(), workbook, [p])
    expect(all.questions).toHaveLength(2)

    const fallback = buildWorkbookPaper(request({ pageIds: ['wp-1'] }), sampleBook(), workbook, [page('wp-1', 1, [
      q('1', 'Write the word: ____', 'cat'),
    ], { results: [{ round: 0, index: 0, question: q('1', 'Write the word: ____', 'cat'), at: 1, sessionId: 'session', sourceId: 'source', links: [], online: true }] })])
    expect(fallback.questions).toHaveLength(1)
    expect(fallback.questions[0]!.acceptedAnswers).toEqual(['cat'])
  })

  it('leaves workbook questions unlinked when no reviewed concept has a source for the lesson', () => {
    const book = sampleBook()
    book.index!.concepts = []
    const paper = buildWorkbookPaper(request(), book, workbook, [page('wp-unlinked', 1, [q('1', 'Write the word: ____', 'apple')])])
    expect(paper.bookId).toBe(book.book.id)
    expect(paper.questions[0]?.concepts).toEqual([])
  })

  it('sorts pages by number, uses the title override and throws clear errors for unusable sources', () => {
    const p2 = page('wp-2', 2, [q('1', 'Write the word: ____', 'dog')])
    const p1 = page('wp-1', 1, [q('1', 'Write the word: ____', 'cat')])
    const paper = buildWorkbookPaper(request({ pageIds: ['wp-2', 'wp-1'], title: '  My sheet  ' }), sampleBook(), workbook, [p2, p1])
    expect(paper.title).toBe('My sheet')
    expect(paper.questions.map(item => item.prompt)).toEqual(['Write the word: ____', 'Write the word: ____'])
    expect(paper.questions.map(item => item.workbookRef?.pageId)).toEqual(['wp-1', 'wp-2'])

    const pendingBook = { ...sampleBook(), indexState: 'stale' as const }
    expect(() => buildWorkbookPaper(request(), pendingBook, workbook, [p1])).toThrow(/请先启用已确认目录/)
    expect(() => buildWorkbookPaper(request(), sampleBook(), workbook, [page('wp-empty', 1, [q('1', '   ')])])).toThrow(/暂无可加入练习纸的题目/)
  })
})
