/** Workspace textbook library with durable remote saves and retained local proofreading drafts. */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Button, MarkdownText } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { Textbook, TextbookPage, TextbookCommand, TextbookReply, TextbookDevice, TextbookProcessing } from '../types.ts'
import { readFileAsBase64 } from './client-utils.tsx'
import type { Translate } from './locales.ts'
import css from './textbooks.module.css'

/** Session-bound callbacks; the view never receives management credentials or filesystem paths to mutate. */
export interface TextbookActions {
  openSession(id: string): Promise<void>
  taskSessions(): Promise<{ id: string; title: string; createdAt: number }[]>
  command(input: TextbookCommand): Promise<TextbookReply>
  devices(revoke?: string): Promise<TextbookDevice[]>
  upload(input: { bookId: string; pageId: string; position: number; printedPage: string; requestId?: string; data: string }): Promise<TextbookReply>
  image(bookId: string, pageId: string, kind: 'original' | 'asset', index: number, candidate: boolean, revision: number): Promise<{ data: string; mediaType: string }>
}

const noHiddenBooks: readonly string[] = []
const SUBJECTS = ['math', 'chinese', 'english', 'other'] as const

const statusKeys = { received: 'tbReceived', queued: 'tbQueued', parsing: 'tbParsing', review: 'tbReview', confirmed: 'tbConfirmed', failed: 'tbFailed' } as const
const processingKeys = { queued: 'tbQueued', reviewing: 'tbReviewing', generating: 'tbGenerating', checking: 'tbChecking', ready: 'tbReady', 'needs-correction': 'tbNeedsCorrection', budget: 'tbBudget', uncertain: 'tbUncertain', failed: 'tbProcessFailed', stale: 'tbStale' } as const

function useVisiblePoll(enabled: boolean, intervalMs: number, immediate: boolean, task: () => Promise<void>, onError: (reason: unknown) => void, deps: readonly unknown[]) {
  useEffect(() => {
    if (!enabled) return
    let disposed = false, inFlight = false, timer: ReturnType<typeof setTimeout> | undefined
    async function tick() {
      if (!disposed && !inFlight && (typeof document === 'undefined' || !document.hidden)) {
        inFlight = true
        try { await task() } catch (reason) { if (!disposed) onError(reason) } finally { inFlight = false }
      }
      if (!disposed) timer = setTimeout(() => void tick(), intervalMs)
    }
    if (immediate) void tick()
    else timer = setTimeout(() => void tick(), intervalMs)
    return () => { disposed = true; if (timer) clearTimeout(timer) }
  }, deps)
}

/** Import pages, proofread text and manage paired devices. */
export function TextbookLibrary({ api, t, scope, pairing, hiddenBookIds = noHiddenBooks }: { api: TextbookActions; t: Translate; scope: string; pairing?: ReactNode; hiddenBookIds?: readonly string[] | undefined }) {
  const [books, setBooks] = useState<Textbook[]>([])
  const [loadedBook, setBook] = useState<Textbook | undefined>(undefined)
  const book = loadedBook && !hiddenBookIds.includes(loadedBook.id) ? loadedBook : undefined
  const [pages, setPages] = useState<TextbookPage[]>([])
  const [processing, setProcessing] = useState<TextbookProcessing | undefined>(undefined)
  const [taskSessions, setTaskSessions] = useState<{ id: string; title: string; createdAt: number }[] | undefined>(undefined)
  const [selected, setSelected] = useState<TextbookReply | undefined>(undefined)
  const [draft, setDraft] = useState('')
  const [position, setPosition] = useState(1)
  const [printed, setPrinted] = useState('')
  const [candidate, setCandidate] = useState(false)
  const [baseRevision, setBaseRevision] = useState(0)
  const [image, setImage] = useState('')
  const [assets, setAssets] = useState<Record<string, string>>({})
  const [devices, setDevices] = useState<TextbookDevice[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [showExcluded, setShowExcluded] = useState(false)
  const generation = useRef(0)
  const refreshGeneration = useRef(0)
  const devicesGeneration = useRef(0)
  const lastBooksJson = useRef('')
  const lastBookJson = useRef('')
  const lastDevicesJson = useRef('')
  const page = selected?.page && !hiddenBookIds.includes(selected.page.bookId) ? selected.page : undefined
  const draftKey = (pageId: string) => `student:textbook:${scope}:${pageId}`

  async function run(action: () => Promise<void>) {
    setBusy(true); setError('')
    try { await action() } catch (reason) { setError(reason instanceof Error ? reason.message : t('networkError')) }
    finally { setBusy(false) }
  }
  const setIfChanged = <T,>(ref: { current: string }, value: T, setter: () => void) => {
    const json = JSON.stringify(value)
    if (json !== ref.current) { ref.current = json; setter() }
  }
  async function refreshDevices(revoke?: string) {
    const current = ++devicesGeneration.current, next = await api.devices(revoke)
    if (current === devicesGeneration.current) setIfChanged(lastDevicesJson, next, () => setDevices(next))
  }
  async function refreshTaskSessions() {
    const next = await api.taskSessions()
    setTaskSessions(next)
  }
  async function refresh(bookId = book?.id) {
    const current = ++refreshGeneration.current, catalog = await api.command({ action: 'list' })
    if (current !== refreshGeneration.current) return
    const nextBooks = catalog.books ?? []
    setIfChanged(lastBooksJson, nextBooks, () => setBooks(nextBooks))
    if (!bookId || hiddenBookIds.includes(bookId)) bookId = nextBooks.find(item => !hiddenBookIds.includes(item.id))?.id
    if (bookId) {
      const reply = await api.command({ action: 'book', bookId })
      if (current !== refreshGeneration.current) return
      setIfChanged(lastBookJson, { book: reply.book, pages: reply.pages ?? [], processing: reply.processing }, () => { setBook(reply.book); setPages(reply.pages ?? []); setProcessing(reply.processing) })
    } else if (lastBookJson.current !== '') {
      lastBookJson.current = ''; setBook(undefined); setPages([]); setProcessing(undefined)
    }
  }
  const exec = (cmd: TextbookCommand, reloadPage?: TextbookPage) => void run(async () => { await api.command(cmd); if (reloadPage) await choose(reloadPage); await refresh() })
  useEffect(() => {
    generation.current += 1
    void run(async () => { await refresh() })
  }, [hiddenBookIds])
  useVisiblePoll(!busy && !!book, 5000, false, () => refresh(book!.id), reason => setError(String(reason)), [busy, book?.id, hiddenBookIds])
  useVisiblePoll(true, 3000, true, () => refreshDevices(), reason => setError(reason instanceof Error ? reason.message : t('networkError')), [])
  useEffect(() => () => { generation.current += 1; refreshGeneration.current += 1; devicesGeneration.current += 1 }, [])

  async function choose(item: TextbookPage) {
    const current = ++generation.current
    const reply = await api.command({ action: 'page', bookId: item.bookId, pageId: item.id })
    if (generation.current !== current) return
    setSelected(reply); setCandidate(false); setImage(''); setAssets({})
    let saved: { markdown: string; position: number; printed: string; candidate: boolean; revision: number } | undefined
    try {
      const retained = window.localStorage.getItem(draftKey(item.id))
      saved = retained ? JSON.parse(retained) as typeof saved : undefined
    } catch { saved = undefined }
    setDraft(saved?.markdown ?? reply.markdown ?? ''); setPosition(saved?.position ?? reply.page!.position); setPrinted(saved?.printed ?? reply.page!.printedPage); setCandidate(saved?.candidate ?? false); setBaseRevision(saved?.revision ?? reply.page!.revision)
    const original = await api.image(item.bookId, item.id, 'original', 0, false, reply.page!.revision)
    if (generation.current !== current) return
    setImage(`data:${original.mediaType};base64,${original.data}`)
    const pictures: Record<string, string> = {}
    for (const [isCandidate, content] of [[false, reply.page?.content], [true, reply.page?.candidate]] as const) {
      for (const [index, asset] of (content?.assets ?? []).entries()) {
        const value = await api.image(item.bookId, item.id, 'asset', index, isCandidate, reply.page!.revision)
        pictures[`../assets/${asset.path.split('/').at(-1)}`] = `data:${value.mediaType};base64,${value.data}`
      }
    }
    if (generation.current === current) setAssets(pictures)
  }
  function retain(value = draft, order = position, printedPage = printed, useCandidate = candidate, revision = baseRevision) {
    if (!page) return
    try { window.localStorage.setItem(draftKey(page.id), JSON.stringify({ markdown: value, position: order, printed: printedPage, candidate: useCandidate, revision })) } catch { /* ignore storage quota failures */ }
  }
  function edit(value: string) { setDraft(value); retain(value) }
  async function save(confirm: boolean) {
    if (!page) return
    const reply = await api.command({ action: 'edit', bookId: page.bookId, pageId: page.id, revision: baseRevision, markdown: draft, position, printedPage: printed, confirm, useCandidate: candidate })
    window.localStorage.removeItem(draftKey(page.id))
    setSelected(reply); setCandidate(false); setBaseRevision(reply.page!.revision)
    await refresh(page.bookId)
  }

  const activePages = pages.filter(item => !item.excluded)
  const total = Math.max(book?.expectedPages ?? 0, activePages.length)
  const percent = total ? Math.floor(activePages.filter(item => item.status === 'confirmed' && item.content).length / total * 100) : 0
  const mdProps = { omitHtml: true, labels: { code: { copyLabel: t('tbCopy'), copiedLabel: t('tbCopied') }, footnotes: t('tbFootnotes') }, pathImages: { resolve: (value: string) => assets[value] } }
  const schoolYearFields = (value?:Textbook) => <>
    <label>{t('tbGrade')}<input name="grade" type="number" min={1} max={12} defaultValue={value?.grade??''}/></label>
    <label>{t('tbSemester')}<input name="semester" maxLength={200} defaultValue={value?.semester??''}/></label>
  </>
  const subjectSelect = (defaultValue: Textbook['subject']) => <label>{t('tbSubject')}<select name="subject" defaultValue={defaultValue}>{SUBJECTS.map(subject => <option key={subject} value={subject}>{t(subject)}</option>)}</select></label>

  return <section className={`${css.root} study-surface`} aria-labelledby="student-textbook-import">
    <header className={css.heading}><div><h2 id="student-textbook-import">{t('menuManageBooks')}</h2><p>{t('tbManageHint')}</p></div><Button size="sm" variant="outline" disabled={busy} onClick={() => { void run(async () => { await refresh(); await refreshDevices() }) }}>{t('tbRefresh')}</Button></header>
    {error && <p role="alert">{error}</p>}
    <details className={css.import}><summary>{t('tbCreate')}</summary><p>{t('tbHelp')}</p>
    <form onSubmit={event => {
      event.preventDefault(); const form = event.currentTarget; const data = new FormData(form)
      void run(async () => { const result = await api.command({ action: 'create', id: crypto.randomUUID(), title: String(data.get('title')), grade:Number(data.get('grade'))||undefined, semester:String(data.get('semester')).trim()||undefined, subject: String(data.get('subject')) as Textbook['subject'], expectedPages: data.get('count') ? Number(data.get('count')) : null }); form.reset(); await refresh(result.book!.id) })
    }}>
      <label>{t('tbBookName')}<input name="title" required maxLength={200} /></label>
      {subjectSelect('other')}{schoolYearFields()}
      <label>{t('tbPageCount')}<input name="count" type="number" min={1} max={2000} /></label>
      <Button variant="primary" type="submit" disabled={busy}>{t('tbCreate')}</Button>
    </form>
    </details>
    <div className={css.layout}>
    <nav className={css.books} aria-label={t('tbMyBooks')}><h3>{t('tbMyBooks')}</h3>{books.filter(item => !hiddenBookIds.includes(item.id)).map(item => <button key={item.id} type="button" disabled={busy} aria-label={item.title} aria-pressed={book?.id === item.id} onClick={() => { generation.current++; setSelected(undefined); setShowExcluded(false); void run(() => refresh(item.id)) }}><span className={css.cover} data-subject={item.subject}>{t(item.subject)}</span><span>{item.title}<small>{item.expectedPages ?? '—'} {t('tbPage')}</small></span></button>)}</nav>
    <div className={css.detail}>
    {!book && busy && <div className={css.loading} aria-busy="true" aria-label={t('tbRefresh')}><span /></div>}
    {book && <section>
      <h3>{book.title}</h3>
      <div className={css.progress} role="progressbar" aria-label={t('tbProofreading')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}><span style={{ width: percent + '%' }} /></div>
      <p className={css.progressLabel}>{t('tbProofreading')} <span>{percent}%</span></p>
      <div className={css.metrics}>{(['confirmed', 'review', 'received'] as const).map(status => <div key={status}><span>{t(statusKeys[status])}</span><strong>{activePages.filter(item => item.status === status).length}</strong></div>)}</div>
      <details><summary>{t('tbProcessingDetails')}</summary><p>{t('tbProcessingHelp')}</p>
      <p role="status">{Object.entries(statusKeys).map(([status, key]) => `${t(key)} ${pages.filter(item => !item.excluded && item.status === status).length}`).join(' · ')}</p>
      <p>{t('tbSessionHelp')}</p>
      <details onToggle={event => { if (event.currentTarget.open && taskSessions === undefined) void run(refreshTaskSessions) }}><summary>{t('tbTaskHistory')}</summary>
        {taskSessions?.length ? <ol className={css.pages}>{taskSessions.map(task => <li key={task.id}><Button size="sm" variant="outline" onClick={() => { void run(() => api.openSession(task.id)) }}>{task.title || task.id}</Button><small>{new Date(task.createdAt).toLocaleString()}</small></li>)}</ol> : taskSessions ? <p>{t('tbNoTaskHistory')}</p> : busy ? <div className={css.loading} aria-busy="true"><span /></div> : null}
        <Button size="sm" variant="ghost" disabled={busy} onClick={() => { void run(refreshTaskSessions) }}>{t('tbRefresh')}</Button>
      </details>
      {book.organization && <p role="status">{book.organization.message}</p>}
      {processing && <p role="status">{t(processingKeys[processing.state])} · {processing.completedPages} / {processing.totalPages}{processing.message && ` · ${processing.message}`}</p>}
      {processing?.sessionId && <Button size="sm" variant="outline" onClick={() => { void run(() => api.openSession(processing.sessionId!)) }}>{t('tbKnowledgeSession')} · {t('tbPage')} {processing.pagePosition}</Button>}
      </details><div className={css.actions}><Button variant="primary" disabled={busy || !!processing && ['queued', 'reviewing', 'generating', 'checking'].includes(processing.state)} onClick={() => exec({ action: 'process', bookId: book.id, requestId: crypto.randomUUID(), retryUncertain: processing?.state === 'uncertain' })}>{t(processing?.state === 'uncertain' ? 'tbRetryUncertain' : 'tbProcess')}</Button>
      </div><details><summary>{t('tbConfigure')}</summary><p>{pages.filter(item => !item.excluded).length} / {book.expectedPages ?? '—'} · {book.confirmedAt ? t('tbComplete') : t('tbIncomplete')}</p>
      <form key={`${book.id}:${book.revision}`} onSubmit={event => { event.preventDefault(); const data = new FormData(event.currentTarget), count = data.get('count'); exec({ action: 'configure', bookId: book.id, revision: book.revision, title:String(data.get('title')), grade:Number(data.get('grade'))||null, semester:String(data.get('semester')).trim()||null, subject: String(data.get('subject')) as Textbook['subject'], expectedPages: count ? Number(count) : null }) }}>
        <label>{t('tbBookName')}<input name="title" required maxLength={200} defaultValue={book.title}/></label>
        {subjectSelect(book.subject)}{schoolYearFields(book)}
        <label>{t('tbPageCount')}<input name="count" type="number" min={1} max={2000} defaultValue={book.expectedPages ?? ''} /></label><Button size="sm" type="submit" disabled={busy}>{t('tbSave')}</Button>
      </form>
      </details><div className={css.actions}><label>{t('tbUpload')}<input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={busy} onChange={event => {
        const files = Array.from(event.currentTarget.files ?? []); event.currentTarget.value = ''
        void run(async () => {
          let next = Math.max(0, ...pages.map(item => item.position)) + 1
          for (const file of files) {
            if (file.size > 20 * 1024 * 1024) throw new Error(t('tbPhotoSize'))
            await api.upload({ bookId: book.id, pageId: crypto.randomUUID(), position: next++, printedPage: '', requestId: crypto.randomUUID(), data: await readFileAsBase64(file) })
          }
          await refresh()
        })
      }} /></label>
      <Button size="sm" variant="outline" disabled={busy || !pages.some(item => !item.excluded && (item.status === 'received' || item.status === 'failed'))} onClick={() => { void run(async () => { for (const item of pages.filter(item => !item.excluded && (item.status === 'received' || item.status === 'failed'))) await api.command({ action: 'queue', bookId: book.id, pageId: item.id, revision: item.revision, requestId: crypto.randomUUID() }); await refresh() }) }}>{t('tbParsePending')}</Button>
      </div><details><summary>{t('tbConfirmBook')}</summary><p>{t('tbCompleteHelp')}</p>
      <Button size="sm" variant="primary" disabled={busy} onClick={() => exec({ action: 'complete', bookId: book.id, revision: book.revision })}>{t('tbConfirmBook')}</Button>
      </details><h3>{t('tbPages')}</h3>{pages.some(item => item.excluded) && <label><input type="checkbox" checked={showExcluded} onChange={e => setShowExcluded(e.currentTarget.checked)} />{t('tbShowExcluded')} ({pages.filter(item => item.excluded).length})</label>}
      <ol className={css.pages}>{pages.filter(item => showExcluded || !item.excluded).map(item => <li key={item.id}><Button size="sm" variant="outline" disabled={busy} onClick={() => { void run(() => choose(item)) }}>{item.position} · {item.printedPage || t('tbUnnumbered')} · {t(item.excluded ? 'tbExcluded' : statusKeys[item.status])}</Button><Button size="sm" variant="ghost" disabled={busy} onClick={() => exec({ action: 'exclude', bookId: item.bookId, pageId: item.id, revision: item.revision, excluded: !item.excluded })}>{t(item.excluded ? 'tbRestore' : 'tbExclude')}</Button>{item.job?.sessionId ? <Button size="sm" variant="ghost" onClick={() => { void run(() => api.openSession(item.job!.sessionId!)) }}>{t('tbOpenSession')}</Button> : item.job && !['queued', 'received'].includes(item.status) && <span>{t('tbLegacySession')}</span>}{item.job && <small> · {item.job.model.provider} / {item.job.model.model}{item.job.startedAt && <> · {t('tbStarted')} <time dateTime={new Date(item.job.startedAt).toISOString()}>{new Date(item.job.startedAt).toLocaleTimeString()}</time></>}</small>}{item.error && <p role="alert">{item.error}</p>}</li>)}</ol>
    </section>}
    {page && <section>
      <h3>{t('tbPage')} {page.position}</h3>
      {page.selection && <p role="status">{page.selection.reason}</p>}
      <label>{t('tbDuplicate')}<select disabled={busy} value={page.duplicateOf ?? ''} onChange={e => exec({ action: 'duplicate', bookId: page.bookId, pageId: page.id, revision: page.revision, duplicateOf: e.currentTarget.value || null }, page)}>
        <option value="">{t('tbNotDuplicate')}</option>
        {pages.filter(item => item.id !== page.id && !item.excluded && !item.duplicateOf && item.sha256 === page.sha256).map(item => <option key={item.id} value={item.id}>{item.position} · {item.printedPage || t('tbUnnumbered')}</option>)}
      </select></label>
      <p>{t('tbDuplicateHelp')}</p>
      {image && <details><summary>{t('tbOriginal')}</summary><img src={image} alt={t('tbOriginal')} style={{ maxWidth: '100%' }} /></details>}
      <div className={css.actions}><Button size="sm" variant="outline" disabled={busy} onClick={() => exec({ action: 'queue', bookId: page.bookId, pageId: page.id, revision: page.revision }, page)}>{t('tbReparse')}</Button></div>
      {page.candidate && <details><summary>{t('tbCandidate')}</summary><MarkdownText text={selected?.candidateMarkdown ?? ''} {...mdProps} /><Button size="sm" variant="outline" disabled={busy} onClick={() => { const value = selected?.candidateMarkdown ?? ''; setCandidate(true); setDraft(value); setBaseRevision(page.revision); retain(value, position, printed, true, page.revision) }}>{t('tbUseCandidate')}</Button></details>}
      {(candidate ? page.candidate : page.content)?.issues.map((issue, index) => <p key={index} role="status">{issue}</p>)}
      {page.content && <>
        {draft !== selected?.markdown && <details><summary>{t('tbSavedVersion')}</summary><MarkdownText text={selected?.markdown ?? ''} {...mdProps} /></details>}
        <MarkdownText text={draft} {...mdProps} />
        <label>{t('tbPosition')}<input disabled={busy} type="number" min={1} max={2000} value={position} onChange={event => { const value = Number(event.currentTarget.value); setPosition(value); retain(draft, value) }} /></label>
        <label>{t('tbPrinted')}<input disabled={busy} maxLength={40} value={printed} onChange={event => { const value = event.currentTarget.value; setPrinted(value); retain(draft, position, value) }} /></label>
        <label>{t('tbMarkdown')}<textarea disabled={busy} rows={16} value={draft} onChange={event => edit(event.currentTarget.value)} /></label>
        <div className={css.actions}>
          <Button size="sm" variant="outline" disabled={busy || !draft.trim()} onClick={() => { void run(() => save(false)) }}>{t('tbSave')}</Button>
          <Button size="sm" variant="primary" disabled={busy || !draft.trim()} onClick={() => { void run(() => save(true)) }}>{t('tbConfirmPage')}</Button>
        </div>
        <p>{t('tbConflictHelp')}</p>
        {baseRevision !== page.revision && <Button size="sm" variant="outline" disabled={busy} onClick={() => { setBaseRevision(page.revision); retain(draft, position, printed, candidate, page.revision) }}>{t('tbMerge')}</Button>}
      </>}
    </section>}
    </div><aside className={css.pairing}>{pairing}
    <details className={css.devices}><summary>{t('tbDevices')} ({devices.length})</summary>
      {devices.length ? devices.map(device => <p key={device.id}>{device.name}<time dateTime={new Date(device.createdAt).toISOString()}>{new Date(device.createdAt).toLocaleString()}</time><Button size="sm" variant="outline" disabled={busy} onClick={() => { void run(() => refreshDevices(device.id)) }}>{t('tbRevoke')}</Button></p>) : <p>{t('tbNoDevices')}</p>}
    </details></aside></div>
  </section>
}
