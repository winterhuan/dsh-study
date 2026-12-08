// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { SessionId } from '@deepseek-ai/dsh-session/types'
import { MistakePanel } from '../../src/student/client/mistakes-view.tsx'
import { en } from '../../src/student/client/mistakes-copy.ts'
import { mistakeSchema, captureSchema, type MistakeRow } from '../../src/student/mistakes/schema.ts'
afterEach(cleanup)
const photo = { id:'p', sha256:'a'.repeat(64), mediaType:'image/png', width:100, height:100, error:'', requestId:'parse', state:'ready' }
function fixture(confirmed = false) {
  const q = mistakeSchema.parse({ id:'q', batchId:'b', number:'12', stem:'27 + 8 = ?', answer:'34', reference:'', note:'', judgment:'wrong', grading:'teacher', confirmed, links:[], regions:[{ pageId:'p', x:0, y:0, width:.5, height:.2 }, { pageId:'p', x:0, y:.7, width:.5, height:.2 }] })
  const batch = captureSchema.parse({ id:'b', title:'Practice', subject:'math', date:'2026-12-05', closed:false, pages:[photo] })
  const rows: MistakeRow[] = [{ key:'batch/b', revision:1, operationId:'create', value:batch }, { key:'question/q', revision:2, operationId:'parse', value:q }]
  const api = { command:vi.fn(async () => ({})), openSession:vi.fn(async () => {}), notify:vi.fn() }
  const state = { loaded:true, failure:undefined as undefined | { message:string }, catalog:false }
  const snapshot = () => ({ status:'live', failure:state.failure, value:state.loaded ? { rows, links:[], image:{ mediaType:'image/png', data:'' } } : undefined })
  let data = snapshot()
  const unavailable = { status:'pending' }
  const readyCatalog = { status:'live', value:{ kind:'catalog', books:[] } }
  const props = { sessionId:SessionId('mistakes-test'), t:(key:keyof typeof en) => en[key], mistakeActions:() => api, useResource:(address:string) => address.includes('student-knowledge') ? state.catalog ? readyCatalog : unavailable : data }
  const view = render(<MistakePanel {...props as never} />)
  const rerender = () => { data = snapshot(); view.rerender(<MistakePanel {...props as never} />) }
  const intake = () => { fireEvent.click(screen.getByRole('button', { name:en.continueIntake })); fireEvent.click(screen.getByRole('button', { name:en.reviewIntake })) }
  const edit = () => { intake(); fireEvent.click(screen.getByRole('button', { name:/12 · 27/ })); fireEvent.click(screen.getByRole('button', { name:en.edit })) }
  return { q, batch, rows, api, state, rerender, intake, edit }
}
it('preserves dirty drafts through cancel and requires an explicit conflict decision', async () => {
  const f = fixture(); f.edit()
  fireEvent.change(screen.getByRole('textbox', { name:en.stem }), { target:{ value:'corrected question' } })
  fireEvent.click(screen.getByRole('button', { name:en.cancel }))
  expect(screen.getByText(en.discardPrompt)).toBeTruthy()
  fireEvent.click(screen.getAllByRole('button', { name:en.continueEdit }).at(-1)!)
  expect(screen.getByRole<HTMLTextAreaElement>('textbox', { name:en.stem }).value).toBe('corrected question')
  f.rows[1] = { ...f.rows[1]!, revision:3 }; f.rerender()
  expect(screen.getByRole<HTMLButtonElement>('button', { name:en.nextStep }).disabled).toBe(true)
  fireEvent.click(screen.getByRole('button', { name:en.useDraft }))
  fireEvent.click(screen.getByRole('button', { name:en.nextStep }))
  fireEvent.change(screen.getByRole('combobox', { name:en.linkReason }), { target:{ value:en.reasonUnavailable } })
  fireEvent.click(screen.getByRole('button', { name:en.confirmUnlinked }))
  await waitFor(() => expect(f.api.command).toHaveBeenCalledTimes(1))
  expect(f.api.command.mock.calls[0]?.[0]).toMatchObject({ action:'save', revision:3, question:{ confirmed:true, stem:'corrected question', answer:'34', note:en.reasonNote + en.reasonUnavailable } })
})
it('keeps loaded rows through refresh failure and distinguishes initial loading from empty data', () => {
  const f = fixture(true)
  expect(screen.getByText('27 + 8 = ?')).toBeTruthy()
  f.state.loaded = false; f.state.failure = { message:'Read interrupted' }; f.rerender()
  expect(screen.getByText('27 + 8 = ?')).toBeTruthy()
  expect(screen.getByText('Read interrupted')).toBeTruthy()
  cleanup()
  render(<MistakePanel {...{ sessionId:SessionId('loading'), t:(key:keyof typeof en) => en[key], mistakeActions:()=>f.api, useResource:()=>({ status:'pending' }) } as never} />)
  expect(screen.getByRole('status', { name:en.loading })).toBeTruthy()
  expect(screen.queryByText(en.empty)).toBeNull()
})
it('does not classify existing links as stale while the catalog is unavailable', () => {
  const f = fixture(true)
  f.q.links = [{ bookId:'book', pageId:'page', contentSha256:'b'.repeat(64), label:'Addition' }]; f.rerender()
  expect(screen.getByText(en.catalogUnknown)).toBeTruthy()
  expect(screen.getByRole<HTMLButtonElement>('button', { name:en.staleFilter }).disabled).toBe(true)
  fireEvent.click(screen.getByRole('button', { name:en.edit })); fireEvent.click(screen.getByRole('button', { name:en.nextStep }))
  expect(screen.getByText('Addition')).toBeTruthy()
  expect(screen.queryByText(en.stale)).toBeNull()
})
it('updates one of two regions on the same photo and retains the other', async () => {
  const f = fixture(); f.edit()
  fireEvent.click(screen.getByRole('button', { name:en.wholePhoto }))
  fireEvent.click(screen.getByRole('button', { name:en.draft }))
  await waitFor(() => expect(f.api.command).toHaveBeenCalledTimes(1))
  expect(f.api.command.mock.calls[0]?.[0]).toMatchObject({ action:'save', question:{ confirmed:false, regions:[{ pageId:'p', x:0, y:0, width:1, height:1 }, f.q.regions[1]] } })
  expect(screen.getByText(en.intakeBlocked)).toBeTruthy()
})
it('finishes a selected intake queue without entering another intake', async () => {
  const f = fixture()
  f.rows.push({ ...f.rows[1]!, key:'question/other', value:{ ...f.q, id:'other', batchId:'other' } }); f.rerender(); f.intake()
  fireEvent.click(screen.getByRole('checkbox', { name:/12/ })); fireEvent.click(screen.getByRole('button', { name:/Review selected/ }))
  fireEvent.click(screen.getByRole('button', { name:en.nextStep }))
  fireEvent.change(screen.getByRole('combobox', { name:en.linkReason }), { target:{ value:en.reasonMissing } })
  fireEvent.click(screen.getByRole('button', { name:en.confirmUnlinked }))
  await waitFor(() => expect(screen.getByRole('button', { name:en.finishNow })).toBeTruthy())
  expect(screen.queryByRole('button', { name:en.reviewNext })).toBeNull()
})
it('confirms empty cleanup explicitly without offering recognition', async () => {
  const f = fixture(); f.rows.splice(1); f.batch.pages=[]; f.rerender(); f.intake()
  expect(screen.getByRole<HTMLButtonElement>('button', { name:en.retry }).disabled).toBe(true)
  fireEvent.click(screen.getAllByRole('button', { name:en.cleanEmpty }).at(-1)!)
  const confirmation = screen.getAllByRole('dialog').at(-1)!
  const submit = within(confirmation).getByRole<HTMLButtonElement>('button', { name:en.cleanEmpty })
  expect(submit.disabled).toBe(true)
  fireEvent.click(within(confirmation).getByRole('checkbox')); fireEvent.click(submit)
  await waitFor(() => expect(f.api.command).toHaveBeenCalledTimes(1))
  expect(f.api.command.mock.calls[0]?.[0]).toMatchObject({ action:'clean-empty', id:'b', revision:1 })
})
