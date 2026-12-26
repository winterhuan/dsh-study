// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { TextbookLibrary, type TextbookActions } from '../../src/student/client/textbooks-view.tsx'
import { en } from '../../src/student/client/locales.ts'
import type { Textbook, TextbookPage } from '../../src/student/types.ts'

afterEach(() => { cleanup(); localStorage.clear(); vi.useRealTimers() })

it('hides excluded shots until requested and explains the retained replacement', async () => {
  const reason = '局部误拍，完整照片已保留'
  const book: Textbook = { format: 1, id: 'book', title: 'Organized math', subject: 'math', expectedPages: 1, revision: 2, organization: { key: 'organized', state: 'ready', attempts: 1, sessionId: 'order', message: '已整理 1 页，排除 1 张；原图可恢复' } }
  const page: TextbookPage = { format: 1, id: 'bad-shot', bookId: book.id, position: 2, printedPage: '1', original: '', sha256: 'a'.repeat(64), width: 100, height: 100, mediaType: 'image/png', revision: 2, status: 'review', updatedAt: 0, excluded: true, selection: { source: 'automatic', replacementId: 'good-shot', reason } }
  const command = vi.fn<TextbookActions['command']>(async input => input.action === 'list' ? { books: [book] } : input.action === 'page' ? { page } : { book, pages: [page] })
  const api: TextbookActions = { openSession: vi.fn(), taskSessions: async () => [], command, devices: async () => [], upload: vi.fn(), image: async () => ({ data: '', mediaType: 'image/png' }) }
  render(<TextbookLibrary api={api} t={key => en[key]} scope="organization" />)
  fireEvent.click(await screen.findByRole('button', { name: book.title }))
  await screen.findByText(book.organization!.message)
  expect(screen.queryByRole('button', { name: '2 · 1 · Excluded (original retained)' })).toBeNull()
  fireEvent.click(screen.getByRole('checkbox', { name: /Show excluded photos/ }))
  fireEvent.click(await screen.findByRole('button', { name: '2 · 1 · Excluded (original retained)' }))
  expect(await screen.findByText(reason)).toBeTruthy()
  expect(screen.getByRole('button', { name: en.tbRestore })).toBeTruthy()
})

it('observes automatic processing that starts after the parsing queue becomes idle', async () => {
  const book: Textbook = { format: 1, id: 'book', title: 'Automatic textbook', subject: 'english', expectedPages: 1, revision: 1 }
  let ready = false
  const command = vi.fn<TextbookActions['command']>(async input => input.action === 'list' ? { books: [book] } : { book: { ...book, ...(ready ? { confirmedAt: 123 } : {}) }, pages: [], ...(ready ? { processing: { format: 1, id: 'job', bookId: book.id, model: { provider: 'test', model: 'vision' }, state: 'ready', updatedAt: 123, totalPages: 1, completedPages: 1, retryUncertain: false } } : {}) })
  const api: TextbookActions = { openSession: vi.fn(), taskSessions: async () => [], command, devices: async () => [], upload: vi.fn(), image: vi.fn() }
  render(<TextbookLibrary api={api} t={key => en[key]} scope="automatic" />)
  const select = await screen.findByRole('button', { name: book.title })
  vi.useFakeTimers()
  await act(async () => { fireEvent.click(select) })
  ready = true
  await act(async () => { await vi.advanceTimersByTimeAsync(5000) })
  expect(screen.getByText(new RegExp(en.tbReady))).toBeTruthy()
  expect(screen.getByText(new RegExp(en.tbComplete))).toBeTruthy()
})

it('exposes uncertain processing as an explicit potentially billed retry', async () => {
  const book: Textbook = { format: 1, id: 'book', title: 'Retry textbook', subject: 'math', expectedPages: 1, revision: 1 }
  const command = vi.fn<TextbookActions['command']>(async input => input.action === 'list' ? { books: [book] } : { book, pages: [], processing: { format: 1, id: 'old-job', bookId: book.id, model: { provider: 'fixture', model: 'fixture' }, state: 'uncertain', updatedAt: 0, completedPages: 0, totalPages: 1, retryUncertain: false } })
  const api: TextbookActions = { openSession: vi.fn(async () => {}), taskSessions: async () => [], command, devices: async () => [], upload: vi.fn(), image: vi.fn() }
  render(<TextbookLibrary api={api} t={key => en[key]} scope="retry-test" />)
  fireEvent.click(await screen.findByRole('button', { name: book.title }))
  const retry = await screen.findByRole('button', { name: en.tbRetryUncertain })
  await waitFor(() => expect((retry as HTMLButtonElement).disabled).toBe(false))
  fireEvent.click(retry)
  await waitFor(() => expect(command).toHaveBeenCalledWith(expect.objectContaining({ action: 'process', bookId: book.id, retryUncertain: true })))
})

it('restores the whole draft with its original revision and requires an explicit merge after a remote change', async () => {
  const book: Textbook = { format: 1, id: 'book', title: 'My textbook', subject: 'math', expectedPages: 1, revision: 1 }
  const page: TextbookPage = { format: 1, id: 'page', bookId: book.id, position: 1, printedPage: '1', original: '.study/textbooks/book/pages/page/original.png', sha256: 'a'.repeat(64), width: 100, height: 100, mediaType: 'image/png', revision: 5, status: 'review', updatedAt: 0, content: { path: '.study/textbooks/book/pages/page/revisions/current.md', assets: [], issues: [], source: 'manual' } }
  localStorage.setItem('student:textbook:test:page', JSON.stringify({ markdown: 'Retained correction', position: 2, printed: 'cover', candidate: false, revision: 3 }))
  const command = vi.fn<TextbookActions['command']>(async input => {
    if (input.action === 'list') return { books: [book] }
    if (input.action === 'book') return { book, pages: [page] }
    if (input.action === 'page') return { page, markdown: 'Changed on Mac' }
    if (input.action === 'edit') {
      if (input.revision !== page.revision) throw new Error('Revision conflict')
      return { page: { ...page, revision: 6 }, markdown: input.markdown }
    }
    throw new Error(`Unexpected ${input.action}`)
  })
  const api: TextbookActions = { openSession: vi.fn(async () => {}), taskSessions: async () => [{ id: 'background-session', title: 'Review task', createdAt: 1000 }], command, devices: async () => [], upload: vi.fn(), image: async () => ({ data: '', mediaType: 'image/png' }) }
  render(<TextbookLibrary api={api} t={key => en[key]} scope="test" />)
  fireEvent.click(await screen.findByRole('button', { name: book.title }))
  fireEvent.click(await screen.findByRole('button', { name: '1 · 1 · Needs proofreading' }))
  expect((await screen.findByLabelText(en.tbMarkdown) as HTMLTextAreaElement).value).toBe('Retained correction')
  expect((screen.getByLabelText(en.tbPosition) as HTMLInputElement).value).toBe('2')
  expect((screen.getByLabelText(en.tbPrinted) as HTMLInputElement).value).toBe('cover')
  const save = () => screen.getAllByRole('button', { name: en.tbSave }).at(-1)!
  await waitFor(() => expect((save() as HTMLButtonElement).disabled).toBe(false))
  fireEvent.click(save())
  await screen.findByText('Revision conflict')
  expect(command).toHaveBeenLastCalledWith(expect.objectContaining({ action: 'edit', revision: 3 }))
  expect(localStorage.getItem('student:textbook:test:page')).toContain('Retained correction')
  fireEvent.click(screen.getByRole('button', { name: en.tbMerge }))
  fireEvent.click(save())
  await waitFor(() => expect(localStorage.getItem('student:textbook:test:page')).toBeNull())
  expect(command.mock.calls.some(([input]) => input.action === 'edit' && input.revision === 5 && input.position === 2 && input.printedPage === 'cover')).toBe(true)
})

it('shows queue counts and opens the exact parsing and knowledge sessions without launching work', async () => {
  const book: Textbook = { format: 1, id: 'book', title: 'English', subject: 'english', expectedPages: 4, revision: 1 }
  const pages: TextbookPage[] = ['received', 'queued', 'parsing', 'failed'].map((status, i) => ({
    format: 1, id: `page-${i}`, bookId: book.id, position: i + 1, printedPage: '', original: '', sha256: 'a'.repeat(64), width: 100, height: 100, mediaType: 'image/png', revision: 1, status: status as TextbookPage['status'], updatedAt: 0,
    ...(status === 'received' ? {} : { job: { id: `job-${i}`, model: { provider: 'test', model: 'vision' }, ...(status === 'parsing' ? { sessionId: 'textbook-session', startedAt: 1000 } : {}) } }),
    ...(status === 'failed' ? { error: 'Model unavailable' } : {}),
  }))
  const command = vi.fn<TextbookActions['command']>(async input => input.action === 'list' ? { books: [book] } : { book, pages, processing: { format: 1, id: 'processing', bookId: book.id, model: { provider: 'test', model: 'vision' }, state: 'generating', updatedAt: 0, totalPages: 4, completedPages: 4, retryUncertain: false, sessionId: 'knowledge-session', pagePosition: 1 } })
  const api: TextbookActions = { openSession: vi.fn(async () => {}), taskSessions: async () => [{ id: 'background-session', title: 'Review task', createdAt: 1000 }], command, devices: async () => [], upload: vi.fn(), image: vi.fn() }
  render(<TextbookLibrary api={api} t={key => en[key]} scope="sessions" />)
  fireEvent.click(await screen.findByRole('button', { name: book.title }))
  fireEvent.click(await screen.findByRole('button', { name: en.tbOpenSession }))
  expect(api.openSession).toHaveBeenLastCalledWith('textbook-session')
  fireEvent.click(screen.getByRole('button', { name: `${en.tbKnowledgeSession} · ${en.tbPage} 1` }))
  expect(api.openSession).toHaveBeenLastCalledWith('knowledge-session')
  fireEvent.click(screen.getByText(en.tbProcessingDetails))
  fireEvent.click(screen.getByText(en.tbTaskHistory))
  fireEvent.click(await screen.findByRole('button', { name: 'Review task' }))
  expect(api.openSession).toHaveBeenLastCalledWith('background-session')
  expect(screen.getByText(/Photo received 1 · Queued 1 · Parsing 1/)).toBeTruthy()
  expect(screen.getByText(en.tbLegacySession)).toBeTruthy()
  expect(screen.getByRole('alert').textContent).toBe('Model unavailable')
  expect(command.mock.calls.every(([input]) => ['list', 'book'].includes(input.action))).toBe(true)
})


it('selects the first book, reports real progress and refreshes paired devices', async () => {
  const book: Textbook = { format: 1, id: 'book', title: 'Math', subject: 'math', expectedPages: 4, revision: 1 }
  const pages: TextbookPage[] = ['confirmed', 'review', 'received'].map((status, i) => ({
    format: 1, id: String(i), bookId: book.id, position: i + 1, printedPage: '', original: '', sha256: 'a'.repeat(64), width: 100, height: 100, mediaType: 'image/png', revision: 1, status: status as TextbookPage['status'], updatedAt: 0,
    ...(status === 'confirmed' ? { content: { path: 'current.md', assets: [], issues: [], source: 'manual' as const } } : {}),
  }))
  const devices = vi.fn<TextbookActions['devices']>().mockResolvedValueOnce([]).mockResolvedValue([{ id: 'phone', name: 'Test phone', createdAt: 1000 }])
  const command = vi.fn<TextbookActions['command']>(async input => input.action === 'list' ? { books: [book] } : { book, pages })
  render(<TextbookLibrary api={{ command, devices, openSession: vi.fn(), taskSessions: async () => [], upload: vi.fn(), image: vi.fn() }} t={key => en[key]} scope="progress" pairing={<button>Pair phone</button>} />)
  const progress = await screen.findByRole('progressbar', { name: en.tbProofreading })
  expect(progress.getAttribute('aria-valuenow')).toBe('25')
  expect(screen.getByRole('button', { name: book.title }).getAttribute('aria-pressed')).toBe('true')
  expect(screen.getByRole('button', { name: 'Pair phone' })).toBeTruthy()
  const header = screen.getByRole('heading', { name: en.menuManageBooks }).closest('header')!
  await waitFor(() => expect((within(header).getByRole('button', { name: en.tbRefresh }) as HTMLButtonElement).disabled).toBe(false))
  fireEvent.click(within(header).getByRole('button', { name: en.tbRefresh }))
  expect(await screen.findByText('Test phone')).toBeTruthy()
  expect(devices).toHaveBeenCalledTimes(2)
})

it('hides disabled books and their open pages, selects a remaining book, and restores them on enable', async () => {
  const books: Textbook[] = ['Math', 'Chinese'].map((title, i) => ({ format: 1, id: `book-${i}`, title, subject: i ? 'chinese' : 'math', expectedPages: 1, revision: 1 }))
  const command = vi.fn<TextbookActions['command']>(async input => input.action === 'list' ? { books } : input.action === 'book' ? { book: books.find(book => book.id === input.bookId), pages: [] } : {})
  const api: TextbookActions = { openSession: vi.fn(), taskSessions: async () => [], command, devices: async () => [], upload: vi.fn(), image: vi.fn() }
  const props = { api, t: (key: keyof typeof en) => en[key], scope: 'visibility' }
  const view = render(<TextbookLibrary {...props} />)
  await screen.findByRole('heading', { name: 'Math' })
  view.rerender(<TextbookLibrary {...props} hiddenBookIds={['book-0']} />)
  expect(screen.queryByRole('button', { name: 'Math' })).toBeNull()
  expect(screen.queryByRole('heading', { name: 'Math' })).toBeNull()
  await screen.findByRole('heading', { name: 'Chinese' })
  view.rerender(<TextbookLibrary {...props} hiddenBookIds={['book-0', 'book-1']} />)
  await waitFor(() => expect(screen.queryByRole('progressbar')).toBeNull())
  view.rerender(<TextbookLibrary {...props} hiddenBookIds={[]} />)
  await screen.findByRole('heading', { name: 'Math' })
  expect(screen.getByRole('button', { name: 'Chinese' })).toBeTruthy()
  expect(command.mock.calls.every(([input]) => input.action === 'list' || input.action === 'book')).toBe(true)
})

it('refreshes paired devices without books or a manual refresh and stops after unmount', async () => {
  vi.useFakeTimers()
  const devices = vi.fn<TextbookActions['devices']>().mockResolvedValueOnce([]).mockResolvedValue([{ id: 'phone', name: 'New phone', createdAt: 1000 }])
  const api: TextbookActions = { command: async () => ({ books: [] }), devices, openSession: vi.fn(), taskSessions: async () => [], upload: vi.fn(), image: vi.fn() }
  const view = render(<TextbookLibrary api={api} t={key => en[key]} scope="device-poll" />)
  await act(async () => {})
  expect(devices).toHaveBeenCalledTimes(1)
  await act(async () => { await vi.advanceTimersByTimeAsync(3000) })
  expect(screen.getByText('New phone')).toBeTruthy()
  view.unmount()
  await act(async () => { await vi.advanceTimersByTimeAsync(6000) })
  expect(devices).toHaveBeenCalledTimes(2)
})

it('keeps a stale device poll from restoring a revoked phone', async () => {
  vi.useFakeTimers()
  const device = { id: 'phone', name: 'Old phone', createdAt: 1000 }
  let finishPoll!: (value: typeof device[]) => void
  const devices = vi.fn<TextbookActions['devices']>(async revoke => {
    if (revoke) return []
    if (devices.mock.calls.length === 1) return [device]
    return new Promise(resolve => { finishPoll = resolve })
  })
  const api: TextbookActions = { command: async () => ({ books: [] }), devices, openSession: vi.fn(), taskSessions: async () => [], upload: vi.fn(), image: vi.fn() }
  render(<TextbookLibrary api={api} t={key => en[key]} scope="device-revoke" />)
  await act(async () => {})
  await act(async () => { await vi.advanceTimersByTimeAsync(3000) })
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: en.tbRevoke })) })
  await act(async () => { finishPoll([device]) })
  expect(screen.queryByText('Old phone')).toBeNull()
})
