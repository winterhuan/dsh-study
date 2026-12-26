// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { SessionId } from '@deepseek-ai/dsh-session/types'
import { MistakePanel } from '../../src/student/client/mistakes-view.tsx'
import type { KnowledgeBook } from '../../src/student/knowledge/schema.ts'
import { knowledgeLinks } from '../../src/student/knowledge/links.ts'
import { en } from '../../src/student/client/mistakes-copy.ts'
import { mistakeSchema, captureSchema, type MistakeRow } from '../../src/student/mistakes/schema.ts'
afterEach(cleanup)
const photo = { id:'p', sha256:'a'.repeat(64), mediaType:'image/png', width:100, height:100, error:'', requestId:'parse', state:'ready' }
function fixture(confirmed = false) {
  const q = mistakeSchema.parse({ id:'q', batchId:'b', number:'12', stem:'27 + 8 = ?', answer:'34', reference:'', note:'', judgment:'wrong', grading:'teacher', confirmed, links:[], regions:[{ pageId:'p', x:0, y:0, width:.5, height:.2 }, { pageId:'p', x:0, y:.7, width:.5, height:.2 }] })
  const batch = captureSchema.parse({ id:'b', title:'Practice', subject:'math', date:'2026-12-05', closed:false, pages:[photo] })
  const rows: MistakeRow[] = [{ key:'batch/b', revision:1, operationId:'create', value:batch }, { key:'question/q', revision:2, operationId:'parse', value:q }]
  const api = { practiceGroup:vi.fn(async (..._args: unknown[]) => {}), command:vi.fn(async () => ({})), openSession:vi.fn(async () => {}), notify:vi.fn() }
  const state = { loaded:true, failure:undefined as undefined | { message:string }, catalog:false, books:[] as KnowledgeBook[] }
  const snapshot = () => ({ status:'live', failure:state.failure, value:state.loaded ? { rows, links:[], image:{ mediaType:'image/png', data:'' } } : undefined })
  let data = snapshot()
  const unavailable = { status:'pending' }
  const readyCatalog = { status:'live', value:{ kind:'catalog', books:state.books } }
  const props = { sessionId:SessionId('mistakes-test'), t:(key:keyof typeof en) => en[key], mistakeActions:() => api, useResource:(address:string) => address.includes('student-knowledge') ? state.catalog ? readyCatalog : unavailable : data }
  const view = render(<MistakePanel {...props as never} />)
  const rerender = () => { data = snapshot(); view.rerender(<MistakePanel {...props as never} />) }
  const intake = () => { fireEvent.click(screen.getByRole('button', { name:en.manageBatch })) }
  const edit = () => { fireEvent.click(screen.getByRole('button', { name:en.edit })) }
  return { q, batch, rows, api, state, rerender, intake, edit }
}

it('renders inline pending math candidates and collects all + finishes intake in one click', async () => {
  const f = fixture()
  const q2 = mistakeSchema.parse({ id:'q2', batchId:'b', number:'13', stem:'8 + 8 + 8 + 5 = ?', answer:'C', reference:'', note:'', judgment:'wrong', grading:'teacher', confirmed:false, links:[], regions:[{ pageId:'p', x:0, y:.3, width:.5, height:.2 }] })
  f.rows.push({ key:'question/q2', revision:3, operationId:'parse', value:q2 })
  f.rerender()

  // Both candidates are immediately visible inline without opening any modal
  expect(screen.getByText('27 + 8 = ?')).toBeTruthy()
  expect(screen.getByText('8 + 8 + 8 + 5 = ?')).toBeTruthy()

  // One click collects both questions and automatically finishes the intake
  fireEvent.click(screen.getByRole('button', { name:`${en.collectAll} · 2` }))
  await waitFor(() => expect(f.api.command).toHaveBeenCalledTimes(3))
  expect(f.api.command.mock.calls[0]?.[0]).toMatchObject({ action:'save', revision:2, question:{ id:'q', confirmed:true } })
  expect(f.api.command.mock.calls[1]?.[0]).toMatchObject({ action:'save', revision:3, question:{ id:'q2', confirmed:true } })
  expect(f.api.command.mock.calls[2]?.[0]).toMatchObject({ action:'finish', id:'b', revision:1 })
})

it('lets a parent dismiss a false positive inline and auto-finish when collecting the last valid candidate', async () => {
  const f = fixture()
  const q2 = mistakeSchema.parse({ id:'q2', batchId:'b', number:'13', stem:'real mistake', answer:'5', reference:'', note:'', judgment:'wrong', grading:'teacher', confirmed:false, links:[], regions:[{ pageId:'p', x:0, y:.3, width:.5, height:.2 }] })
  f.rows.push({ key:'question/q2', revision:3, operationId:'parse', value:q2 })
  f.rerender()

  // Dismiss candidate 1 inline
  const removeButtons = screen.getAllByRole('button', { name:en.dismissShort })
  fireEvent.click(removeButtons[0]!)
  await waitFor(() => expect(f.api.command).toHaveBeenCalledTimes(1))
  expect(f.api.command.mock.calls[0]?.[0]).toMatchObject({ action:'delete', id:'q', revision:2 })
  f.rows.splice(1, 1); f.rerender()

  // Collect the remaining candidate inline -> auto-finishes intake
  fireEvent.click(screen.getByRole('button', { name:en.collectOne }))
  await waitFor(() => expect(f.api.command).toHaveBeenCalledTimes(3))
  expect(f.api.command.mock.calls[1]?.[0]).toMatchObject({ action:'save', revision:3, question:{ id:'q2', confirmed:true } })
  expect(f.api.command.mock.calls[2]?.[0]).toMatchObject({ action:'finish', id:'b', revision:1 })
})

it('preserves dirty drafts through cancel, requires conflict decision, and confirms + auto-finishes from editor', async () => {
  const f = fixture(); f.edit()
  fireEvent.change(screen.getByRole('textbox', { name:en.stem }), { target:{ value:'corrected question' } })
  fireEvent.click(screen.getByRole('button', { name:en.cancel }))
  expect(screen.getByText(en.discardPrompt)).toBeTruthy()
  fireEvent.click(screen.getAllByRole('button', { name:en.continueEdit }).at(-1)!)
  expect(screen.getByRole<HTMLTextAreaElement>('textbox', { name:en.stem }).value).toBe('corrected question')
  f.rows[1] = { ...f.rows[1]!, revision:3 }; f.rerender()
  expect(screen.getByRole<HTMLButtonElement>('button', { name:en.confirmAndFinish }).disabled).toBe(true)
  fireEvent.click(screen.getByRole('button', { name:en.useDraft }))
  fireEvent.click(screen.getByRole('button', { name:en.confirmAndFinish }))
  await waitFor(() => expect(f.api.command).toHaveBeenCalledTimes(2))
  expect(f.api.command.mock.calls[0]?.[0]).toMatchObject({ action:'save', revision:3, question:{ confirmed:true, stem:'corrected question', answer:'34', note:'' } })
  expect(f.api.command.mock.calls[1]?.[0]).toMatchObject({ action:'finish', id:'b', revision:1 })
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
  fireEvent.click(screen.getByRole('button', { name:en.edit }))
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

it('groups concept-linked questions by their parent lesson, caps selection at five and reuses failed requests', async () => {
  const f = fixture(true)
  const index = { format:1, bookId:'book', pages:[], lessons:[{ id:'lesson', unit:'Unit', title:'Addition', pageIds:['page'], supplemental:false }], concepts:[{ id:'concept', name:'Make ten', definition:'', example:'', foundation:'', related:[], sources:[{ lessonId:'lesson', pageId:'page' }] }], review:{ model:'fixture', candidateSha256:'c'.repeat(64), at:'2026-12-09T00:00:00Z', requests:[], minimumScore:1, threshold:0.7 } }
  f.state.books.push({ book:{ format:1, id:'book', title:'Math', subject:'math', revision:1, expectedPages:1 }, pages:[{ id:'page', position:1, printedPage:'1', status:'confirmed', hasContent:true, contentSha256:'b'.repeat(64), revision:1 }], indexState:'current', index } as KnowledgeBook)
  const link = knowledgeLinks(f.state.books).find(link => link.conceptId === 'concept')!
  f.q.links = [link]
  for (let i=2;i<=6;i++) f.rows.push({ key:'question/q'+i, revision:i, operationId:'save'+i, value:{ ...f.q, id:'q'+i, number:String(i) } })
  f.state.catalog=true; f.rerender()
  const select = screen.getByRole<HTMLSelectElement>('combobox', { name:en.practiceGroup })
  expect([...select.options].map(option=>option.text)).toEqual(['All questions','Math · 1 · Addition','Math · 1 · Addition · Make ten'])
  fireEvent.change(select,{target:{value:JSON.stringify(['book','lesson',''])}})
  const choices = screen.getAllByRole<HTMLInputElement>('checkbox', { name:en.practiceSelect })
  expect(choices).toHaveLength(6)
  for (const choice of choices.slice(0,5)) fireEvent.click(choice)
  expect(choices[5]!.disabled).toBe(true)
  f.api.practiceGroup.mockRejectedValueOnce(new Error('Try again'))
  fireEvent.click(screen.getByRole('button', {name:en.practiceSelected}))
  await waitFor(()=>expect(f.api.notify).toHaveBeenCalledWith('Try again',false))
  fireEvent.click(screen.getByRole('button', {name:en.practiceSelected}))
  await waitFor(()=>expect(f.api.practiceGroup).toHaveBeenCalledTimes(2))
  expect(f.api.practiceGroup.mock.calls[0]?.[0]).toEqual(f.api.practiceGroup.mock.calls[1]?.[0])
  expect(f.api.practiceGroup.mock.calls[1]?.[0]).toMatchObject({kind:'mistakes',group:{bookId:'book',lessonId:'lesson'},questions:[
    { mistakeId:'q6', revision:6 },
    { mistakeId:'q5', revision:5 },
    { mistakeId:'q4', revision:4 },
    { mistakeId:'q3', revision:3 },
    { mistakeId:'q', revision:2 },
  ]})
  f.q.links=[]
  for (const row of f.rows.slice(2)) if (row.value && 'links' in row.value) row.value.links=[]
  f.rerender()
  expect(select.value).toBe('')
  expect(screen.getAllByRole('button',{name:en.edit})).toHaveLength(6)
})

it('keeps cross-page evidence together and resets confirmation after changing a fragment', async () => {
  const f = fixture()
  f.batch.pages.push({ ...f.batch.pages[0]!, id: 'p2' })
  f.q.regions[1]!.pageId = 'p2'
  f.rerender()
  expect(screen.getByText(en.checkRegions)).toBeTruthy()
  expect(screen.queryByRole('button', { name: en.collectAll + ' · 1' })).toBeNull()
  f.edit()
  const check = screen.getByRole<HTMLInputElement>('checkbox', { name: en.checkedSource })
  fireEvent.click(check)
  fireEvent.click(screen.getByRole('button', { name: en.addRegion }))
  expect(check.checked).toBe(false)
  fireEvent.change(screen.getByRole('combobox', { name: en.photo }), { target: { value: 'p2' } })
  fireEvent.click(screen.getByRole('button', { name: en.earlier }))
  fireEvent.click(screen.getByRole('button', { name: en.confirmAndFinish }))
  expect(f.api.command).not.toHaveBeenCalled()
  fireEvent.click(check)
  fireEvent.click(screen.getByRole('button', { name: en.confirmAndFinish }))
  await waitFor(() => expect(f.api.command.mock.calls[0]?.[0]).toMatchObject({ question: { confirmed: true, regions: [f.q.regions[0], { pageId: 'p2', width: 1 }, f.q.regions[1]] } }))
})
