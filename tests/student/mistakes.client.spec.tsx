// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { SessionId } from '@deepseek-ai/dsh-session/types'
import { MistakePanel } from '../../src/student/client/mistakes-view.tsx'
import { en } from '../../src/student/client/mistakes-copy.ts'
import { mistakeSchema, captureSchema, type MistakeRow } from '../../src/student/mistakes/schema.ts'
afterEach(cleanup)
it('requires human confirmation, retains canceled edits until discarded, and blocks stale saves', async () => {
  const q = mistakeSchema.parse({ id:'q', batchId:'b', number:'12', stem:'27 + 8 = ?', answer:'34', reference:'', note:'', judgment:'wrong', grading:'teacher', confirmed:false, links:[], regions:[{ pageId:'p', x:0, y:0, width:1, height:1 }] })
  const batch = captureSchema.parse({ id:'b', title:'Practice', subject:'math', date:'2026-12-05', closed:false, pages:[] })
  const rows: MistakeRow[] = [{ key:'batch/b', revision:1, operationId:'create', value:batch }, { key:'question/q', revision:2, operationId:'parse', value:q }]
  const command = vi.fn(async () => ({})), pair = vi.fn()
  const props = { sessionId:SessionId('mistakes-test'), t:(key: keyof typeof en) => en[key], mistakeActions:() => ({ command, pair }), useResource:() => ({ status:'live', value:{ rows, links:[] } }) }
  const view = render(<MistakePanel {...props as never} />)
  fireEvent.click(screen.getByRole('button', { name:/Math notebook/ }))
  expect(screen.getByText(en.empty)).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name:en.pending }))
  fireEvent.click(screen.getByRole('button', { name:'Practice' }))
  fireEvent.click(screen.getByRole('button', { name:/12 · 27/ }))
  fireEvent.click(screen.getByRole('button', { name:en.edit }))
  fireEvent.change(screen.getByRole('textbox', { name:en.stem }), { target:{ value:'corrected question' } })
  fireEvent.click(screen.getByRole('button', { name:en.cancel }))
  expect(screen.getByText(en.discardPrompt)).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name:en.continueEdit }))
  expect(screen.getByRole<HTMLTextAreaElement>('textbox', { name:en.stem }).value).toBe('corrected question')
  rows[1] = { ...rows[1]!, revision:3 }
  view.rerender(<MistakePanel {...props as never} />)
  expect(screen.getByRole<HTMLButtonElement>('button', { name:en.confirm }).disabled).toBe(true)
  fireEvent.click(screen.getByRole('button', { name:en.useDraft }))
  fireEvent.click(screen.getByRole('button', { name:en.confirm }))
  await waitFor(() => expect(command).toHaveBeenCalledTimes(1))
  expect(command.mock.calls[0]?.[0]).toMatchObject({ action:'save', revision:3, question:{ confirmed:true, stem:'corrected question', answer:'34' } })
})

it('keeps confirmed questions and pending intake in their subject notebooks', () => {
  const rows: MistakeRow[] = ['math', 'english'].flatMap(subject => [
    { key:`batch/${subject}`, revision:1, operationId:'create', value:captureSchema.parse({ id:subject, title:`${subject} exam`, subject, date:'2026-12-05', closed:false, pages:[] }) },
    { key:`question/${subject}`, revision:1, operationId:'save', value:mistakeSchema.parse({ id:subject, batchId:subject, number:'1', stem:`${subject} question`, answer:'', reference:'', note:'', judgment:'wrong', grading:'parent', confirmed:true, links:[], regions:[{ pageId:'p', x:0, y:0, width:1, height:1 }] }) },
  ])
  const props = { sessionId:SessionId('shelves'), onOpenChange:vi.fn(), t:(key: keyof typeof en) => en[key], mistakeActions:() => ({ command:vi.fn(), pair:vi.fn() }), useResource:() => ({ status:'live', value:{ rows, links:[] } }) }
  render(<MistakePanel {...props as never} />)
  expect(screen.getByRole('button', { name:/Math notebook 1 confirmed/ })).toBeTruthy()
  expect(screen.queryByRole('button', { name:/Other notebook/ })).toBeNull()
  expect(screen.getByRole('button', { name:/Chinese notebook 0 confirmed/ })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name:/Math notebook/ }))
  expect(screen.getByText('math question')).toBeTruthy()
  expect(props.onOpenChange).toHaveBeenLastCalledWith(true)
  expect(screen.queryByText('english question')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name:en.pending }))
  expect(screen.getByRole('button', { name:'math exam' })).toBeTruthy()
  expect(screen.queryByRole('button', { name:'english exam' })).toBeNull()
  fireEvent.change(screen.getByRole('textbox', { name:en.search }), { target:{ value:'unmatched' } })
  fireEvent.click(screen.getByRole('button', { name:en.backShelf }))
  expect(props.onOpenChange).toHaveBeenLastCalledWith(false)
  fireEvent.click(screen.getByRole('button', { name:/English notebook/ }))
  expect(screen.getByText('english question')).toBeTruthy()
  expect(screen.queryByText('math question')).toBeNull()
})
