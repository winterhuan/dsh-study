// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { SuggestedPoints } from '../../src/student/client/knowledge/bank-question.tsx'
import { Bank } from '../../src/student/client/knowledge/bank.tsx'
import { BankActivityView } from '../../src/student/client/knowledge/bank-activity.tsx'
import type { BankList, BankQuestion } from '../../src/student/bank/schema.ts'

const first='84dc3246-dd4c-42a5-81f6-b085fa0b2997'
const row:BankQuestion={id:'a',subject:'math',type:'fill',revision:2,manual:false,variant:false,stem:'A',reference:'',explanation:'',
  status:'pending',points:[],materials:[],answers:[],sections:[],candidates:[{id:first,name:'Length',reason:'Measure the line'}]}
afterEach(cleanup)

it('identifies same-title workbooks and keeps the review filter when switching subjects', async () => {
  const data: BankList = {
    kind: 'list', total: 0, offset: 0, pending: 0, open: [], questions: [], points: [],
    books: [{ id: 'a', title: '数学', subject: 'math' }, { id: 'b', title: '语文', subject: 'chinese' }],
    units: [{ id: 1, bookId: 'a', title: '第一单元' }, { id: 2, bookId: 'b', title: '第一单元' }], lessons: [],
    workbooks: [{ id: 'x', bookId: 'a', title: '一课一练' }, { id: 'y', bookId: 'b', title: '一课一练' }],
    sections: [{ id: 'mx', workbookId: 'x', title: '期末' }, { id: 'cy', workbookId: 'y', title: '期末' }],
  }
  const request = vi.fn(async () => data)
  render(<Bank zh read={vi.fn()} request={request} onPoint={vi.fn()} onMistake={vi.fn()} openVersion={vi.fn()}/>)
  fireEvent.click(await screen.findByText('按教材、练习章节或知识点筛选'))
  const option = (name: string) => screen.queryByRole('option', { name })
  expect(option('数学 · 一课一练')).toBeTruthy()
  expect(option('语文 · 一课一练')).toBeTruthy()
  fireEvent.change(screen.getByRole('combobox', { name: '题目来源' }), { target: { value: 'unresolved' } })
  await screen.findByDisplayValue('待核对且暂无建议')
  fireEvent.change(screen.getByRole('combobox', { name: '学科' }), { target: { value: 'math' } })
  await waitFor(() => expect(option('语文 · 一课一练')).toBeNull())
  expect(option('语文 · 第一单元')).toBeNull()
  expect(option('语文 · 一课一练 · 期末')).toBeNull()
  expect(option('数学 · 一课一练 · 期末')).toBeTruthy()
  fireEvent.change(screen.getByRole('combobox', { name: '练习册' }), { target: { value: 'x' } })
  await screen.findByDisplayValue('数学 · 一课一练')
  expect(request).toHaveBeenLastCalledWith({ action: 'list', filter: expect.objectContaining({
    subject: 'math', source: 'unresolved', workbookId: 'x',
  }) })
})

it('distinguishes identical prompts by workbook, section and printed number before saving', () => {
  const run = vi.fn()
  const items = ['2（11）', '2（5）'].map(number => ({
    ...row, id: number, stem: '39−6=____',
    sections: [{ id: 'section', workbook: '同步练习', title: '不退位减法', number }],
  }))
  render(<SuggestedPoints items={items} points={[]} zh run={run} read={vi.fn()} cancel={vi.fn()}/>)
  const [a, b] = screen.getAllByRole('article')
  expect(within(a!).getByText('同步练习 / 不退位减法 · 2（11）')).toBeTruthy()
  expect(within(b!).getByText('同步练习 / 不退位减法 · 2（5）')).toBeTruthy()
  fireEvent.click(within(b!).getByRole('checkbox'))
  fireEvent.click(screen.getByRole('button', { name: '保存所选关联 · 1 题' }))
  expect(run).toHaveBeenCalledWith({ action: 'review', decisions: [
    { id: '2（5）', revision: 2, status: 'linked', pointIds: [first], newPoints: [] },
  ] })
})

it('sends only the explicitly selected suggestions for their own questions',()=>{
  const run=vi.fn()
  render(<SuggestedPoints items={[row,{...row,id:'b',revision:4,stem:'B',candidates:[{id:null,name:'Weight',reason:'Weigh the box'}]},
    {...row,id:'c',stem:'C'},{...row,id:'d',stem:'D',status:'linked'}]} points={[]} zh={false} run={run} read={vi.fn()} cancel={vi.fn()}/>)
  expect(screen.getAllByRole('checkbox')).toHaveLength(3)
  const save=screen.getByRole('button',{name:/Save chosen links/}) as HTMLButtonElement
  expect(save.disabled).toBe(true)
  fireEvent.click(screen.getAllByLabelText(/Length/)[0]!)
  fireEvent.click(screen.getByLabelText(/Weight/))
  fireEvent.click(save)
  expect(run).toHaveBeenCalledWith({action:'review',decisions:[{id:'a',revision:2,status:'linked',pointIds:[first],newPoints:[]},
    {id:'b',revision:4,status:'linked',pointIds:[],newPoints:['Weight']}]})
})

it('retains the learner draft across an unavailable original and a retry of the supplementary image',async()=>{
  const read=vi.fn().mockRejectedValueOnce(new Error('unavailable')).mockResolvedValue({data:'AQID',mediaType:'image/png'})
  const run=vi.fn()
  render(<BankActivityView read={read} run={run} back={vi.fn()} onMistake={vi.fn()} busy={false} zh={true}
    value={{id:'attempt',revision:1,source:'targeted',status:'active',startedAt:1,score:null,items:[{answerId:'ans',questionId:'q',stem:'看图回答',
      judgment:'pending',score:null,response:null,feedback:null,reference:null,explanation:null,mistakeId:null,
      materials:[{number:3,pageId:'main',primary:true,photoId:null},{number:2,pageId:'other',primary:false,photoId:'scan'}]}]}}/>)
  fireEvent.change(screen.getByRole('textbox'),{target:{value:'东南'}})
  fireEvent.click(screen.getByRole('button',{name:'原始资料 3'}))
  expect(read).not.toHaveBeenCalled()
  expect(screen.getByRole('alert').textContent).toContain('继续作答')
  fireEvent.click(screen.getByRole('button',{name:'补充资料 2'}))
  fireEvent.click(await screen.findByRole('button',{name:'重试'}))
  expect((await screen.findByRole('img')).getAttribute('alt')).toBe('补充资料 2')
  expect(read).toHaveBeenLastCalledWith('other','scan',expect.anything())
  fireEvent.click(screen.getByRole('button',{name:'暂停并保存'}))
  expect(run).toHaveBeenCalledWith({action:'save',attemptId:'attempt',revision:1,pause:true,responses:[{answerId:'ans',response:'东南'}]},true)
})
