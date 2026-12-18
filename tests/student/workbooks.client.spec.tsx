// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { SessionId } from '@deepseek-ai/dsh-session/types'
import { book as fixtureBook } from './english-p1-fixtures.ts'
import type { KnowledgeBook } from '../../src/student/knowledge/schema.ts'
import type { WorkbookAction } from '../../src/student/client/knowledge/workbooks.tsx'
import { Workbooks } from '../../src/student/client/knowledge/workbooks.tsx'
import type { Workbook, WorkbookReply, WorkbookSummary } from '../../src/student/workbooks/schema.ts'
import type { WorkbookIntakeSummary, WorkbookPreflight } from '../../src/student/workbooks/intake-schema.ts'
import { en } from '../../src/student/client/knowledge/copy.ts'

afterEach(cleanup)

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
