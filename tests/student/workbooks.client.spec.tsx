// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { SessionId } from '@deepseek-ai/dsh-session/types'
import { book as fixtureBook } from './english-p1-fixtures.ts'
import type { KnowledgeBook } from '../../src/student/knowledge/schema.ts'
import type { WorkbookAction } from '../../src/student/client/knowledge/workbooks.tsx'
import { KnowledgePointReview } from '../../src/student/client/knowledge/workbook-review.tsx'
import { Workbooks } from '../../src/student/client/knowledge/workbooks.tsx'
import type { Workbook, WorkbookReply, WorkbookSummary } from '../../src/student/workbooks/schema.ts'
import type { WorkbookIntakeSummary, WorkbookPreflight } from '../../src/student/workbooks/intake-schema.ts'
import { en } from '../../src/student/client/knowledge/copy.ts'

afterEach(cleanup)

it('reviews an existing completed page without resubmitting answers or running recognition',async()=>{
  const book = fixtureBook(), indexHash=book.index!.review.candidateSha256
  book.index!.concepts.push({id:'words',name:'Fruit vocabulary',definition:'Fruit words',example:'apple',foundation:'Letters',sources:[{lessonId:'lesson',pageId:'page'}],related:[]})
  const w: Workbook={id:'wb',bookId:book.book.id,title:'Workbook',subject:'english',archived:false}
  const page: WorkbookSummary={id:'page',workbookId:w.id,number:1,revision:3,title:'Fruit',state:'complete',lessons:['lesson'],indexHash,total:1,done:1,wrong:1,written:1,marked:false}
  const action=vi.fn<WorkbookAction>(async(_,command)=>{
    if(command.action==='list')return {books:[w],pages:[page]}
    if(command.action==='page')return {page:{...page,round:0,archived:false,submitted:null,photos:[],date:'',sourceId:'photo',results:[],attributions:[{index:0,status:'pending'}],questions:[{number:'1',prompt:'Name the fruit',skillHint:'Spelling',response:'bananna',reference:'banana',teacher:'none',status:'wrong'}]}}
    if(command.action==='review-skills')return {}
    throw new Error(command.action)
  })
  render(<Workbooks books={[book]} sessionId={SessionId('review-ui')} t={key=>en[key]} workbook={action}/>)
  fireEvent.click(await screen.findByRole('button',{name:en.wbDone}))
  fireEvent.click(await screen.findByText(/Review knowledge points/))
  expect(screen.queryByRole('button', { name: en.wbShow })).toBeNull()
  expect(screen.getByText(/pending 1/)).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Apply suggestion' }))
  fireEvent.change(screen.getByRole('combobox', { name: /Name the fruit/ }), { target: { value: '0' } })
  expect(screen.getByText('Linked points (2)')).toBeTruthy()
  fireEvent.click(screen.getByRole('button',{name:'Save question review'}))
  await waitFor(()=>expect(action).toHaveBeenCalledWith(expect.anything(),{action:'review-skills',pageId:'page',revision:3,indexHash,lessons:['lesson'],attributions:[{index:0,status:'linked',targets:[{name:'Spelling',lessonId:'lesson'},{name:'Fruit vocabulary',lessonId:'lesson',conceptId:'words'}]}]},expect.anything()))
})

it('keeps no-match, pending and linked decisions distinct when editing one of several points', () => {
  const book = fixtureBook()
  const save = vi.fn()
  const unchanged = { name: 'Spelling', knowledgePointId: '00000000-0000-4000-8000-000000000001' }
  const removed = { name: 'Grammar', knowledgePointId: '00000000-0000-4000-8000-000000000002' }
  render(<KnowledgePointReview book={book} save={save} zh page={{
    id: 'page', workbookId: 'wb', number: 1, revision: 3, title: 'Fruit', state: 'ready', lessons: ['lesson'], indexHash: book.index!.review.candidateSha256,
    round: 0, archived: false, submitted: null, photos: [], date: '', sourceId: 'photo', results: [],
    questions: ['Read', 'Write', 'Choose'].map((prompt, i) => ({ number: String(i + 1), prompt, response: '', reference: '', teacher: 'none', status: 'blank' })),
    attributions: [{ index: 0, status: 'pending' }, { index: 1, status: 'pending' }, { index: 2, status: 'linked', reviewedAt: 1, targets: [unchanged, removed] }],
  }}/>)
  fireEvent.click(screen.getByText(/逐题核对知识点/))
  fireEvent.change(screen.getByRole('combobox', { name: /Read/ }), { target: { value: 'no-match' } })
  fireEvent.click(screen.getAllByRole('button', { name: '移除' })[1]!)
  fireEvent.click(screen.getByRole('button', { name: '保存逐题核对' }))
  expect(save).toHaveBeenCalledWith(['lesson'], [
    { index: 0, status: 'no-match' }, { index: 1, status: 'pending' }, { index: 2, status: 'linked', targets: [unchanged] },
  ])
})

it('preflights existing pages and requires confirmation before queuing the sample organization plan', async () => {
  const book: KnowledgeBook = fixtureBook()
  const workbook: Workbook = { id:'wb', bookId:book.book.id, title:'Fruit practice', subject:'english', archived:false }
  const page: WorkbookSummary = { id:'page', workbookId:workbook.id, number:1, revision:1, title:'', state:'photo', lessons:[], indexHash:'', total:0, done:0, wrong:0, written:0, marked:false }
  const initial: WorkbookIntakeSummary = { pageId:page.id, revision:1, pageRevision:1, indexHash:'', preflight:null, organization:null, approval:'pending', transcriptionHash:'', repairs:0, acceptedIssues:[], message:'', transcriptionReviewed:false }
  const preflight: WorkbookPreflight = { sha256:'a'.repeat(64), width:1200, height:1600, signature:'b'.repeat(64), mean:200, deviation:30, edge:12, warnings:[], similarTo:null, duplicateOf:null }
  const plan = { pageIds:[page.id], model:'fixture/vision', scanCalls:2, minReviewCalls:2, maxReviewCalls:4, reviewModel:'jev-1.14.0', reviewReserveUsd:0.03, budgetUsd:1, configured:true }
  let checked = false
  const list = (): WorkbookReply => ({ books:[workbook], pages:[page], intake:[{ ...initial, preflight:checked?preflight:null }] })
  const action: WorkbookAction = vi.fn(async (_sessionId, command) => {
    if (command.action==='list') return list()
    if (command.action==='preflight') { checked=true; return { intake:[{ ...initial, preflight }] } }
    if (command.action==='plan') return { plan }
    if (command.action==='queue') return list()
    throw new Error(`Unexpected workbook command: ${command.action}`)
  })
  const notify = vi.fn()
  render(<Workbooks books={[book]} sessionId={SessionId('workbooks-ui')} t={key=>en[key]} workbook={action} notify={notify} />)

  fireEvent.click(await screen.findByRole('button', { name:en.wbPreflight }))
  await waitFor(() => expect(action).toHaveBeenCalledWith(expect.anything(), { action:'preflight', workbookId:workbook.id }, expect.anything()))
  fireEvent.click(await screen.findByRole('button', { name:en.wbTrial }))
  await screen.findByText(en.wbPlanTitle)
  expect(screen.getByText(en.wbModelCalls.replace('{n}', String(plan.scanCalls)))).toBeTruthy()
  expect(screen.getByText(en.wbReviewCalls.replace('{min}', String(plan.minReviewCalls)).replace('{max}', String(plan.maxReviewCalls)) + ' · ' + plan.reviewModel)).toBeTruthy()
  expect(action.mock.calls.some(([, command])=>command.action==='queue')).toBe(false)

  fireEvent.click(screen.getByRole('button', { name:en.wbQueue }))
  await waitFor(() => expect(action.mock.calls.some(([, command])=>command.action==='queue')).toBe(true))
  expect(notify).toHaveBeenCalledWith(en.wbStored, true)
})

it('deduplicates the ready pill, launches lesson and page practice sheets through openWorkbookPaper', async () => {
  const book: KnowledgeBook = fixtureBook()
  const workbook: Workbook = { id:'wb', bookId:book.book.id, title:'Fruit practice', subject:'english', archived:false }
  const summary = (id: string, number: number, overrides: Partial<WorkbookSummary> = {}): WorkbookSummary => ({ id, workbookId:workbook.id, number, revision:1, title:'', state:'ready', lessons:['lesson'], indexHash:book.index!.review.candidateSha256, total:3, done:1, wrong:0, written:0, marked:false, ...overrides })
  const readyPage = summary('page-a', 1, { done:1, total:3 })
  const donePage = summary('page-b', 2, { state:'complete', done:3, total:3 })
  const action: WorkbookAction = vi.fn(async (_sessionId, command) => {
    if (command.action==='list') return { books:[workbook], pages:[readyPage, donePage, summary('stale',3,{indexHash:''})], intake:[] }
    if (command.action==='page') return { page:{ id:'page-a', workbookId:workbook.id, number:1, revision:1, photos:[], sourceId:'ph', lessons:['lesson'], indexHash:'', title:'', state:'ready', round:0, date:'', submitted:null, archived:false, results:[], attributions:[], questions:[] } }
    throw new Error(`Unexpected workbook command: ${command.action}`)
  })
  const openWorkbookPaper = vi.fn(async () => ({ versionId:'v1', attemptId:'a1', receipt:{ paperId:'p', versionId:'v1', versionNumber:1, sealed:true, version:{} as never, revision:2 } }))
  render(<Workbooks books={[book]} sessionId={SessionId('workbooks-paper')} t={key=>en[key]} workbook={action} lessonId='lesson' openWorkbookPaper={openWorkbookPaper} />)

  const pill = await screen.findByText(en.wbStateReady)
  expect(pill).toBeTruthy()
  expect(screen.queryByRole('button', { name: en.wbOpen })).toBeNull()
  expect(screen.getAllByText(en.wbStateReady).length).toBeGreaterThan(0)
  expect(screen.getAllByRole('button', { name: en.wbStartPaper }).length).toBe(2)

  const lessonButton = screen.getByRole('button', { name: en.wbStartLessonPaper.replace('{n}', '2') })
  fireEvent.click(lessonButton)
  await waitFor(() => expect(openWorkbookPaper).toHaveBeenCalledTimes(1))
  expect(openWorkbookPaper.mock.calls[0]![1]).toMatchObject({ bookId: book.book.id, workbookId: workbook.id, lessonId: 'lesson', pageIds: ['page-a'], firstMode: 'online', startNow: true, onlyUnfinished: true })

  const pageButtons = screen.getAllByRole('button', { name: en.wbStartPaper })
  fireEvent.click(pageButtons[1]!)
  await waitFor(() => expect(openWorkbookPaper).toHaveBeenCalledTimes(2))
  expect(openWorkbookPaper.mock.calls[1]![1]).toMatchObject({ pageIds: ['page-b'] })
})
