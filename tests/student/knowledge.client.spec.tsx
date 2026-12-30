// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { SessionId } from '@deepseek-ai/dsh-session/types'
import type { KnowledgeBook } from '../../src/student/knowledge/schema.ts'
import type { KnowledgeResource } from '../../src/student/client/resource.ts'
import type { ResourceSnapshot } from '@deepseek-ai/dsh-client-resources/client'
import { KnowledgeContent, KnowledgeLibrary, readingText } from '../../src/student/client/knowledge/library.tsx'
import { requestKnowledgeLesson } from '../../src/student/client/knowledge-intent.ts'
import { en } from '../../src/student/client/knowledge/copy.ts'
import { KnowledgeHome } from '../../src/student/client/learning-content.tsx'
import { en as deskEn } from '../../src/student/client/locales.ts'
import type { LessonAudio } from '../../src/student/knowledge/audio-schema.ts'

afterEach(() => { cleanup(); window.history.replaceState(null, '', '/') })

it('finds lesson audio, loads originals on demand and honors the course audio selection', async () => {
  const { props, rerender } = fixture()
  const recording: LessonAudio = { id: 'audio-one', bookId: 'book0', lessonId: 'first', pageIds: ['page1', 'page2'], title: 'Teacher reading', description: 'Listen to the fruit words', filename: 'fruit.m4a', path: '.study/textbooks/book0/audio/fruit.m4a', sha256: 'b'.repeat(64), mediaType: 'audio/mp4', duration: 90, byteLength: 1000, createdAt: 1 }
  const catalog = structuredClone(books)
  catalog[0]!.audio = [recording]
  const useResource = vi.fn((address: string): ResourceSnapshot<KnowledgeResource> => {
    if (address && JSON.parse(new URL(address).searchParams.get('query')!).kind === 'audio') return { status: 'live', value: { kind: 'audio', data: 'AA==', mediaType: 'audio/mp4' }, failure: undefined }
    return address ? props.useResource(address) : { status: 'idle', value: undefined, failure: undefined }
  })
  const generation = { create: vi.fn(async () => SessionId('audio-session')), submit: vi.fn().mockResolvedValue(undefined) }
  rerender(<KnowledgeContent {...props} books={catalog} useResource={useResource} generation={generation} />)
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'fruit words' } })
  fireEvent.click(screen.getByRole('button', { name: /Chinese · Teacher reading/ }))
  const region = within(screen.getByRole('region', { name: en.audioTitle }))
  expect(useResource.mock.calls.some(([address]) => address.includes(encodeURIComponent('audioId')))).toBe(false)
  fireEvent.click(region.getByRole('button', { name: en.audioListen }))
  const player = document.querySelector('audio')!
  expect(player.src).toBe('data:audio/mp4;base64,AA==')
  fireEvent.change(region.getByRole('combobox'), { target: { value: '0.75' } })
  fireEvent.click(region.getByRole('checkbox', { name: en.audioLoop }))
  expect(player.playbackRate).toBe(0.75)
  expect(player.loop).toBe(true)
  fireEvent.click(screen.getByRole('checkbox', { name: recording.title }))
  fireEvent.click(screen.getByRole('button', { name: en.course }))
  await waitFor(() => expect(generation.submit).toHaveBeenCalledWith(SessionId('audio-session'), expect.objectContaining({ audioIds: [], target: { lessonId: 'first' } }), expect.any(String)))
  fireEvent.click(screen.getByRole('button', { name: en.nextLesson }))
  expect(screen.queryByText(recording.title)).toBeNull()
})
const books: KnowledgeBook[] = ['Chinese', 'Math'].map((title, n) => ({
  book: { format: 1, id: `book${n}`, title, subject: n ? 'math' : 'chinese', expectedPages: 3, revision: 1 },
  pages: [1, 2, 3].map(position => ({ id: `page${position}`, printedPage: String(position), position, revision: 1, status: 'confirmed', hasContent: true })),
  indexState: 'current',
  index: { format: 1, bookId: `book${n}`, pages: [], review: { model: 'jev-test', candidateSha256: 'a'.repeat(64), requests: ['a'.repeat(64)], at: '2026-11-29T00:00:00Z', threshold: 0.7, minimumScore: 0.9 },
    lessons: [{ id: 'first', unit: 'Unit One', title: `${title} first lesson`, pageIds: ['page1', 'page2'], supplemental: false }, { id: 'second', unit: 'Unit Two', title: `${title} second lesson`, pageIds: ['page3'], supplemental: false }],
    concepts: [{ id: 'one', name: `${title} concept`, definition: `${title} definition`, example: 'Example', foundation: 'Foundation', sources: [{ lessonId: 'first', pageId: 'page2' }], related: [] }],
  },
}))
function fixture(startLesson?: (sessionId: import('../../src/student/types.ts').StudentSessionId, selection: import('../../src/student/knowledge/schema.ts').KnowledgeLessonSelection, requestId: string) => Promise<void>) {
  const retry = vi.fn()
  const useResource = vi.fn((address: string): ResourceSnapshot<KnowledgeResource> => {
    const request = JSON.parse(new URL(address).searchParams.get('query')!)
    if (request.kind === 'image') return { status: 'live', value: { kind: 'image', data: 'AA==', mediaType: 'image/png' }, failure: undefined }
    return { status: 'live', value: { kind: 'page', markdown: `# Page\n\nText from ${request.bookId} ${request.pageId}\n\n## 原页注音\n\nPronunciation`, page: { id: request.pageId } as never }, failure: undefined }
  })
  const props = { sessionId: SessionId('library-test'), books, useResource, startLesson, t: (key: keyof typeof en) => en[key], refresh: 0, retry }
  const view = render(<KnowledgeContent {...props} />)
  return { ...view, props, useResource, retry }
}

it('reads whole lessons, switches precise sources, and follows map links back to the same lesson', () => {
  fixture()
  fireEvent.click(screen.getByRole('button', { name: 'Chinese' }))
  expect(screen.getByText('Text from book0 page1')).toBeTruthy()
  expect(screen.getByText('Text from book0 page2')).toBeTruthy()
  expect(screen.getAllByText(new RegExp(en.pronunciation))).toHaveLength(2)
  expect(screen.getByRole('tab', { name: en.guidedReading }).getAttribute('aria-selected')).toBe('true')
  expect(within(screen.getByRole('navigation', { name: en.catalog })).getByRole('button', { name: 'Chinese first lesson' }).getAttribute('aria-current')).toBe('true')
  fireEvent.click(screen.getByRole('button', { name: /Explore this lesson’s map/ }))
  expect(screen.getByRole('tab', { name: en.knowledgeMap }).getAttribute('aria-selected')).toBe('true')
  fireEvent.click(screen.getByRole('button', { name: 'Source pages · 2' }))
  expect((screen.getByRole('combobox', { name: en.sourcePages }) as HTMLSelectElement).value).toBe('page2')
  expect(screen.getByRole('img', { name: 'Source pages · 2' })).toBeTruthy()
  fireEvent.click(screen.getByRole('tab', { name: en.read }))
  fireEvent.click(screen.getByRole('button', { name: en.nextLesson }))
  expect(screen.getByText('Text from book0 page3')).toBeTruthy()
  fireEvent.click(screen.getByRole('tab', { name: en.knowledgeMap }))
  expect(screen.queryByText('Chinese definition')).toBeNull()
  expect(screen.getAllByText(en.noAssociation).length).toBeGreaterThan(0)
  fireEvent.click(screen.getByRole('button', { name: en.viewLesson }))
  expect(screen.getByText('Text from book0 page3')).toBeTruthy()
})

it('opens the primary library on school books and requires a learning session to start a lesson', () => {
  const { props, unmount } = fixture()
  unmount()
  const t = (key: keyof typeof deskEn) => deskEn[key]
  function Library({ name = '琪琪', grade = '上海市 · 五四学制 · 二年级上册' }) {
    const resource = () => ({ status: 'live', failure: undefined, value: {
      profile: { revision: 1, fields: { name, grade, progress: '', goal: '' }, notes: [], lastCourseId: null },
      topics: [], evidence: [], total: 0, offset: 0, partial: false,
      rewards: { settings: { theme: 'forest', revision: 0, agreement: '' }, stages: [], pendingTotal: 0, receipts: [], totalReceipts: 0, offset: 0 },
    } })
    return <KnowledgeHome t={t} useSessions={() => [{ id: props.sessionId, cwd: '/books' }]} useResource={resource} renderSlot={(slot, owner) => slot === 'student.knowledge.textbooks' ? <div hidden={'maintenance' in owner && owner.maintenance}><KnowledgeContent {...props} embedded /></div> : null} />
  }
  const view = render(<Library />)
  expect(screen.getByText('琪琪 · 上海市 · 五四学制 · 二年级上册')).toBeTruthy()
  view.rerender(<Library name="小禾" grade="杭州市 · 六三制 · 三年级下册" />)
  expect(screen.getByText('小禾 · 杭州市 · 六三制 · 三年级下册')).toBeTruthy()
  expect(screen.queryByRole('heading', { name: en.title })).toBeNull()
  expect(screen.getByRole('button', { name: 'Math' })).toBeTruthy()
  expect(screen.queryByRole('button', { name: /Chinese first lesson/ })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Chinese' }))
  expect(screen.getByText('Text from book0 page2')).toBeTruthy()
  fireEvent.click(screen.getByRole('tab', { name: en.original }))
  fireEvent.change(screen.getByRole('combobox', { name: en.sourcePages }), { target: { value: 'page2' } })
  fireEvent.click(screen.getByRole('tab', { name: deskEn.menuManageBooks }))
  expect(screen.getByRole('tabpanel', { name: deskEn.menuManageBooks })).toBeTruthy()
  expect(screen.queryByRole('combobox', { name: en.sourcePages })).toBeNull()
  fireEvent.keyDown(screen.getByRole('tab', { name: deskEn.menuManageBooks }), { key: 'ArrowLeft' })
  expect(screen.getByRole('tab', { name: deskEn.menuMistakeShelf }).getAttribute('aria-selected')).toBe('true')
  for (const label of [deskEn.menuMistakeShelf, deskEn.menuBank, deskEn.menuGraph]) {
    const tab = screen.getByRole('tab', { name: label })
    expect(tab.getAttribute('aria-selected')).toBe('true')
    fireEvent.keyDown(tab, { key: 'ArrowLeft' })
  }
  expect(screen.getByRole('tab', { name: deskEn.menuShelf }).getAttribute('aria-selected')).toBe('true')
  expect(screen.getByRole('heading', { name: deskEn.menuLibrary })).toBeTruthy()
  expect(screen.queryByText('Today’s learning plan')).toBeNull()
  expect(screen.getByRole('button', { name: en.startLesson }).hasAttribute('disabled')).toBe(true)
  expect(screen.getByRole('tab', { name: en.original }).getAttribute('aria-selected')).toBe('true')
  expect(screen.getByRole<HTMLSelectElement>('combobox', { name: en.sourcePages }).value).toBe('page2')
  expect(screen.getByRole('img', { name: 'Source pages · 2' })).toBeTruthy()
  fireEvent.click(within(screen.getByRole('navigation', { name: en.currentLocation })).getByRole('button', { name: 'Chinese' }))
  expect(screen.getByRole('region', { name: en.catalog })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: en.books }))
  expect(screen.queryByRole('region', { name: en.catalog })).toBeNull()
})

it('searches across books and keeps input arrow keys and empty results ordinary', () => {
  fixture()
  const search = screen.getByRole('searchbox')
  fireEvent.change(search, { target: { value: 'Math concept' } })
  fireEvent.keyDown(search, { key: 'ArrowLeft' })
  fireEvent.click(within(screen.getByRole('region', { name: en.searchResults })).getByRole('button', { name: /Math · Math concept/ }))
  expect(screen.getByRole('tab', { name: en.knowledgeMap }).getAttribute('aria-selected')).toBe('true')
  expect(screen.getAllByText('Math definition').length).toBeGreaterThan(0)
  expect(screen.queryByText('Chinese definition')).toBeNull()
  fireEvent.change(search, { target: { value: 'impossible match' } })
  expect(screen.getByText(en.searchEmpty)).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: en.clear }))
  expect((search as HTMLInputElement).value).toBe('')
})

it('shows real proofreading progress and index status, and filters both books and search results', () => {
  const { props, rerender, useResource } = fixture()
  const draft: KnowledgeBook = { ...books[1]!, indexState: 'missing', index: null, book: { ...books[1]!.book, expectedPages: 4 }, pages: books[1]!.pages.map((page, i) => ({ ...page, status: i ? 'review' : 'confirmed' })) }
  rerender(<KnowledgeContent {...props} books={[books[0]!, draft]} embedded />)
  expect(screen.getByText(en.indexPublished)).toBeTruthy()
  expect(screen.getByText(en.pendingPages.replace('{n}', '2'))).toBeTruthy()
  expect(screen.getByRole('progressbar', { name: en.proofreading + ' · Math' }).getAttribute('aria-valuenow')).toBe('25')
  expect(screen.getByRole('progressbar', { name: en.proofreading + ' · Chinese' }).getAttribute('aria-valuenow')).toBe('100')
  fireEvent.click(screen.getByRole('button', { name: en.subjectFilter + ': ' + en.math }))
  expect(screen.queryByRole('button', { name: 'Chinese', exact: true })).toBeNull()
  expect(screen.getByRole('button', { name: 'Math', exact: true })).toBeTruthy()
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Chinese' } })
  expect(screen.getByText(en.searchEmpty)).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: en.subjectFilter + ': ' + en.all }))
  expect(within(screen.getByRole('region', { name: en.searchResults })).getByRole('button', { name: /Chinese first lesson/ })).toBeTruthy()
  expect(useResource).not.toHaveBeenCalled()
})

it('renders textbook tools directly in management and keeps them out of the shelf', () => {
  const sessionId = SessionId('library-test')
  const props = {
    t: (key: keyof typeof en) => en[key],
    useSessions: () => [{ id: sessionId, cwd: '/books' }],
    useResource: () => ({ status: 'live', value: { kind: 'catalog', books } }),
    renderSlot: vi.fn((name: string) => name === 'student.knowledge.tools' ? <button>Create textbook</button> : <div>Mistakes</div>),
    embedded: true,
    workspaceSessionId: sessionId,
    shelf: { toggle: vi.fn(), pair: vi.fn() },
  }
  const { rerender } = render(<KnowledgeLibrary {...props} />)
  expect(props.renderSlot.mock.calls.some(call => call[0] === 'student.knowledge.tools')).toBe(false)
  rerender(<KnowledgeLibrary {...props} maintenance />)
  expect(props.renderSlot).toHaveBeenCalledWith('student.knowledge.tools', expect.objectContaining({ sessionId, hiddenBookIds: [], pairing: expect.anything() }))
  expect(screen.getByRole('button', { name: 'Create textbook' }).closest('details')).toBeNull()
})

it('keeps background import projects out of the textbook workspace picker', () => {
  render(<KnowledgeLibrary t={key => en[key]} useSessions={() => [
    { id: SessionId('textbook-11111111-1111-1111-1111-111111111111'), cwd: '/background' },
    { id: SessionId('blank-background'), cwd: `/records/student-imports/${'a'.repeat(64)}` },
    { id: SessionId('learning'), cwd: '/books' },
  ]} useResource={() => ({ status: 'live', value: { kind: 'catalog', books: [] } })} renderSlot={() => null} />)
  expect(screen.getByRole('option', { name: '/books' })).toBeTruthy()
  expect(screen.queryByRole('option', { name: '/background' })).toBeNull()
  expect(screen.getAllByRole('option')).toHaveLength(1)
})

it('retains the selected lesson while a refreshed catalog is loading', () => {
  const sessionId = SessionId('catalog-refresh')
  let loading = false
  const props = {
    t: (key: keyof typeof en) => en[key],
    useSessions: () => [{ id: sessionId, cwd: '/books' }],
    useResource: (address: string) => {
      const request = JSON.parse(new URL(address).searchParams.get('query')!)
      if (request.kind === 'catalog') return loading ? { status: 'loading' } : { status: 'live', value: { kind: 'catalog', books } }
      return { status: 'live', value: { kind: 'text', markdown: 'Lesson source' } }
    },
    renderSlot: () => null,
  }
  const { rerender } = render(<KnowledgeLibrary {...props} />)
  fireEvent.click(screen.getByRole('button', { name: 'Chinese' }))
  fireEvent.click(screen.getByRole('button', { name: en.nextLesson }))
  expect(screen.getByRole('navigation', { name: en.currentLocation }).textContent).toContain('Chinese second lesson')
  loading = true
  fireEvent.click(screen.getByRole('button', { name: en.refresh }))
  expect(screen.queryByRole('navigation', { name: en.currentLocation })).toBeNull()
  loading = false
  rerender(<KnowledgeLibrary {...props} />)
  expect(screen.getByRole('navigation', { name: en.currentLocation }).textContent).toContain('Chinese second lesson')
})

it('suspends stale relationships while keeping original pages accessible', () => {
  const { rerender, props } = fixture()
  rerender(<KnowledgeContent {...props} books={[{ ...books[0]!, indexState: 'stale' }]} />)
  fireEvent.click(screen.getByRole('button', { name: 'Chinese' }))
  expect(screen.getByText(en.stale)).toBeTruthy()
  expect(screen.queryByRole('button', { name: /Chinese first lesson/ })).toBeNull()
  expect(screen.queryByRole('tab', { name: en.knowledgeMap })).toBeNull()
  expect(screen.getByText('Text from book0 page1')).toBeTruthy()
  fireEvent.change(screen.getByRole('combobox', { name: en.sourcePages }), { target: { value: 'page2' } })
  expect(screen.getByText('Text from book0 page2')).toBeTruthy()
  fireEvent.click(screen.getByRole('tab', { name: en.original }))
  expect(screen.getByRole('img', { name: 'Source pages · 2' })).toBeTruthy()
})

it('navigates an already-mounted KnowledgeLibrary when a lesson intent arrives and protects audio removal behind parent management and confirmation', async () => {
  const sessionId = SessionId('reactive-library')
  const recording: LessonAudio = { id: 'audio-one', bookId: 'book0', lessonId: 'second', pageIds: ['page3'], title: 'Teacher reading', description: '', filename: 'r.m4a', path: 'r.m4a', sha256: 'b'.repeat(64), mediaType: 'audio/mp4', duration: 60, byteLength: 500, createdAt: 1 }
  const catalog = structuredClone(books)
  catalog[0]!.audio = [recording]
  const remove = vi.fn(async () => {})
  const audioActions = { upload: vi.fn(async () => {}), remove, notify: vi.fn() }
  render(<KnowledgeLibrary t={key => en[key]} audioActions={audioActions} useSessions={() => [{ id: sessionId, cwd: '/books' }]} useResource={address => {
    if (!address) return { status: 'idle', value: undefined }
    const query = JSON.parse(new URL(address).searchParams.get('query')!)
    if (query.kind === 'catalog') return { status: 'live', value: { kind: 'catalog', books: catalog } }
    return { status: 'live', value: { kind: 'page', markdown: 'Lesson body' } }
  }} renderSlot={() => null} />)

  // Reactive lesson jump works even after the library is already mounted
  requestKnowledgeLesson(sessionId, 'book0', 'second')
  await waitFor(() => expect(screen.getByRole('navigation', { name: en.currentLocation }).textContent).toContain('Chinese second lesson'))

  // Audio management controls stay hidden until parent toggles management, and removal requires confirmation
  const region = within(screen.getByRole('region', { name: en.audioTitle }))
  expect(region.queryByRole('button', { name: en.audioRemove })).toBeNull()
  expect(region.queryByRole('button', { name: en.audioAdd })).toBeNull()
  fireEvent.click(region.getByRole('button', { name: en.audioManage }))
  fireEvent.click(region.getByRole('button', { name: en.audioRemove }))
  expect(remove).not.toHaveBeenCalled()
  fireEvent.click(region.getByRole('button', { name: en.audioRemoveCancel }))
  expect(remove).not.toHaveBeenCalled()
  fireEvent.click(region.getByRole('button', { name: en.audioRemove }))
  fireEvent.click(region.getByRole('button', { name: en.audioRemoveConfirm }))
  await waitFor(() => expect(remove).toHaveBeenCalledWith(sessionId, 'book0', 'audio-one'))
})

it('preserves text and subheadings while folding only importer pronunciation metadata', () => {
  expect(readingText('# First\n\nBody\n\n## 原页注音\n\nNotes\n---\n\n印刷页码：1', true)).toEqual({ text: 'Body\n', annotation: '\n## 原页注音\n\nNotes' })
  expect(readingText('# A new poem\n\nPoem', false).text).toContain('## A new poem')
  expect(readingText('# Lesson（续）\n\nRest', false).text).toBe('Rest')
})


it('starts the searched lesson with its exact source identity and reuses the request on retry', async () => {
  const start = vi.fn().mockRejectedValueOnce(new Error('Connection lost')).mockResolvedValue(undefined)
  fixture(start)
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Math concept' } })
  fireEvent.click(within(screen.getByRole('region', { name: en.searchResults })).getByRole('button', { name: /Math · Math concept/ }))
  fireEvent.click(screen.getByRole('button', { name: en.startLesson }))
  expect((await screen.findByRole('alert')).textContent).toContain('Connection lost')
  fireEvent.click(screen.getByRole('button', { name: en.startLesson }))
  await waitFor(() => expect(start).toHaveBeenCalledTimes(2))
  expect(start.mock.calls[0]).toEqual([SessionId('library-test'), { bookId: 'book1', lessonId: 'first', indexSha256: 'a'.repeat(64) }, expect.any(String)])
  expect(start.mock.calls[1]).toEqual(start.mock.calls[0])
})

it('blocks duplicate in-flight starts and unconfirmed pages', async () => {
  let finish!: () => void
  const start = vi.fn(() => new Promise<void>(resolve => { finish = resolve }))
  const { rerender, props } = fixture(start)
  fireEvent.click(screen.getByRole('button', { name: 'Chinese' }))
  fireEvent.click(screen.getByRole('button', { name: en.startLesson }))
  fireEvent.click(screen.getByRole('button', { name: en.starting }))
  expect(start).toHaveBeenCalledTimes(1)
  finish()
  await waitFor(() => expect(screen.getByRole('button', { name: en.startLesson }).hasAttribute('disabled')).toBe(false))
  const pending = structuredClone(books)
  pending[0]!.pages[0]!.status = 'review'
  rerender(<KnowledgeContent {...props} books={pending} />)
  expect(screen.getByRole('button', { name: en.startLesson }).hasAttribute('disabled')).toBe(true)
  expect(screen.getByText(en.proofreadFirst)).toBeTruthy()
})

it.each([{ mode: 'course', embedded: true }, { mode: 'course', embedded: false }] as const)('generates $mode (embedded: $embedded) for a chapter or unit and retries in the same session', async ({ mode, embedded }) => {
  const { props, rerender } = fixture()
  const destination = SessionId('new-session')
  const generation = { create: vi.fn(async () => destination), submit: vi.fn().mockRejectedValueOnce(new Error('Connection lost')).mockResolvedValue(undefined) }
  rerender(<KnowledgeContent {...props} embedded={embedded} generation={generation} />)
  fireEvent.click(screen.getByRole('button', { name: 'Chinese' }))
  const concepts = within(screen.getByRole('region', { name: en.associated }))
  const chapter = within(concepts.getByRole('group', { name: 'Chinese first lesson' }))
  if (embedded) expect(screen.queryByRole('button', { name: en.widget })).toBeNull()
  const generateButton = chapter.getByRole('button', { name: en[mode] })
  expect(generateButton.compareDocumentPosition(concepts.getByText(en.associated))).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  fireEvent.click(generateButton)
  expect((await chapter.findByRole('alert')).textContent).toContain('Connection lost')
  fireEvent.click(screen.getByRole('tab', { name: en.knowledgeMap }))
  fireEvent.click(chapter.getByRole('button', { name: en[mode] }))
  await waitFor(() => expect(generation.submit).toHaveBeenCalledTimes(2))
  expect(generation.create).toHaveBeenCalledTimes(1)
  expect(generation.submit.mock.calls[0]).toEqual([destination, { mode, audioIds: [], target: { lessonId: 'first' }, bookId: 'book0', indexSha256: 'a'.repeat(64) }, expect.any(String)])
  expect(generation.submit.mock.calls[1]).toEqual(generation.submit.mock.calls[0])
  fireEvent.click(within(screen.getByRole('navigation', { name: en.currentLocation })).getByRole('button', { name: 'Chinese' }))
  if (embedded) expect(screen.queryByRole('button', { name: en.widget })).toBeNull()
  fireEvent.click(within(screen.getByRole('group', { name: 'Unit One' })).getByRole('button', { name: en[mode] }))
  await waitFor(() => expect(generation.create).toHaveBeenCalledTimes(2))
  expect(generation.submit).toHaveBeenLastCalledWith(destination, { mode, audioIds: [], target: { unit: 'Unit One' }, bookId: 'book0', indexSha256: 'a'.repeat(64) }, expect.any(String))
})

it('keeps the textbook shelf free of subject notebooks, including its empty state', () => {
  const sessionId = SessionId('shelf-order')
  const props = { t:(key: keyof typeof en) => en[key], useSessions:() => [{ id:sessionId, cwd:'/empty' }],
    useResource:() => ({ status:'live', value:{ kind:'catalog', books } }),
    renderSlot:vi.fn(() => <section aria-label="Mistake shelf">Subject notebooks</section>), embedded:true, workspaceSessionId:sessionId }
  const { rerender } = render(<KnowledgeLibrary {...props} />)
  expect(screen.getByRole('region', { name:en.books })).toBeTruthy()
  expect(screen.queryByRole('region', { name:'Mistake shelf' })).toBeNull()
  rerender(<KnowledgeLibrary {...props} useResource={() => ({ status:'live', value:{ kind:'catalog', books:[] } })} />)
  expect(screen.getByText(en.empty)).toBeTruthy()
  expect(props.renderSlot).not.toHaveBeenCalled()
})

it('places mistake notebooks in a peer tab and preserves drafts across tabs, scoped to the workspace', () => {
  const props = { t:(key: keyof typeof deskEn) => deskEn[key],
    useSessions:() => [{ id:SessionId('one'), cwd:'/one' }, { id:SessionId('two'), cwd:'/two' }],
    useResource:() => ({ status:'live' }),
    renderSlot:(slot: string) => slot === 'student.knowledge.mistakes' ? <input aria-label="Question draft" defaultValue="" /> : <div>Textbook content</div> }
  render(<KnowledgeHome {...props as never} />)
  expect(screen.getAllByRole('tab').map(tab => tab.textContent)).toEqual([deskEn.menuShelf, deskEn.menuGraph, deskEn.menuBank, deskEn.menuMistakeShelf, deskEn.menuManageBooks, deskEn.menuReadingShelf])
  expect(screen.queryByRole('textbox', { name:'Question draft' })).toBeNull()
  fireEvent.click(screen.getByRole('tab', { name:deskEn.menuMistakeShelf }))
  expect(screen.getByRole('tabpanel', { name:deskEn.menuMistakeShelf }).textContent).not.toContain('Textbook content')
  fireEvent.change(screen.getByRole('textbox', { name:'Question draft' }), { target:{ value:'unsaved correction' } })
  fireEvent.click(screen.getByRole('tab', { name:deskEn.menuManageBooks }))
  expect(screen.getByRole('tabpanel', { name:deskEn.menuManageBooks }).textContent).toBe('Textbook content')
  fireEvent.click(screen.getByRole('tab', { name:deskEn.menuMistakeShelf }))
  expect(screen.getByRole<HTMLInputElement>('textbox', { name:'Question draft' }).value).toBe('unsaved correction')
  fireEvent.change(screen.getByRole('combobox', { name:deskEn.menuWorkspace }), { target:{ value:'/two' } })
  expect(screen.getByRole('tab', { name:deskEn.menuShelf }).getAttribute('aria-selected')).toBe('true')
  fireEvent.click(screen.getByRole('tab', { name:deskEn.menuMistakeShelf }))
  expect(screen.getByRole<HTMLInputElement>('textbox', { name:'Question draft' }).value).toBe('')
})

it('deduplicates linked lesson cards when a concept cites two pages of the same lesson', () => {
  const dedupeBook = structuredClone(books)
  dedupeBook[0]!.index!.concepts[0]!.sources = [{ lessonId: 'first', pageId: 'page1' }, { lessonId: 'first', pageId: 'page2' }]
  const useResource = vi.fn((address: string): ResourceSnapshot<KnowledgeResource> => {
    const request = JSON.parse(new URL(address).searchParams.get('query')!)
    if (request.kind === 'image') return { status: 'live', value: { kind: 'image', data: 'AA==', mediaType: 'image/png' }, failure: undefined }
    return { status: 'live', value: { kind: 'page', markdown: `# Page\n\nText from ${request.bookId} ${request.pageId}`, page: { id: request.pageId } as never }, failure: undefined }
  })
  render(<KnowledgeContent sessionId={SessionId('dedupe-test')} books={dedupeBook} useResource={useResource} t={(key: keyof typeof en) => en[key]} refresh={0} retry={vi.fn()} />)
  fireEvent.click(screen.getByRole('button', { name: 'Chinese' }))
  const inspector = within(screen.getAllByRole('complementary').at(-1)!)
  expect(inspector.getAllByRole('button', { name: en.viewSource })).toHaveLength(1)
  expect(inspector.getByRole('button', { name: `${en.original} · 1` })).toBeTruthy()
  expect(inspector.getByRole('button', { name: `${en.original} · 2` })).toBeTruthy()
  fireEvent.click(screen.getByRole('tab', { name: en.knowledgeMap }))
  const map = within(screen.getByRole('region', { name: en.knowledgeMap }))
  expect(map.getAllByText(en.linkedLessons)).toHaveLength(1)
  expect(map.getAllByText('Chinese first lesson').length).toBeGreaterThan(0)
  expect(map.getByText(new RegExp(`${en.page} 1、2`))).toBeTruthy()
})
