/** Extracurricular Chinese reading shelf, private imported passage library, ruby/TTS reader, and 5-genre balance panel. */
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react'
import { Button, SegmentedControl } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import type { ChineseReadingPassage, ChineseReadingSummary, ReadingCommand, ReadingGenre, ReadingPassage, ReadingReply, ShelfBook, StudentSessionId } from '../types.ts'
import { READING_GENRES } from '../reading/schema.ts'
import { buildBookChatPrompt, buildGenreReadingPrompt, categoryToGenre } from '../reading/parse.ts'
import { inferChineseWordCategory, validChineseTerm } from '../chinese-wordbook/schema.ts'
import { ChineseRubyText, hasConfirmedChinesePinyin, stripConfirmedChinesePinyin } from './knowledge/chinese-ruby.tsx'
import { useTextSpeaker, type SpeakEnglish } from './english-speech.ts'
import { READING_NS, type ReadingTranslate } from './reading-copy.ts'
import css from './reading-library.module.css'

/** Remote bridge for reading shelf and private passage mutations. */
export interface ReadingActions {
  command(sessionId: StudentSessionId, request: ReadingCommand): Promise<ReadingReply>
  logWorkbookPassage?(sessionId: StudentSessionId, passage: ChineseReadingPassage, date: string): Promise<void>
}

interface ReadingLibraryProps {
  sessionId: StudentSessionId
  active?: boolean
  learnerGrade?: string | undefined
  chineseSummary?: ChineseReadingSummary | undefined
  readingActions: ReadingActions
  synthesizeSpeech?: SpeakEnglish
  draftTutoring?: (sessionId: StudentSessionId, prompt: string) => void
  notify?: (message: string, success: boolean) => void
  t?: ReadingTranslate
}

type SubTab = 'shelf' | 'passages' | 'catalog'
type SourceFilter = 'all' | 'private' | 'workbook'

interface ReaderItem {
  kind: 'private' | 'workbook'
  id: string
  title: string
  genre: ReadingGenre
  chars: number
  sourceLabel: string
  content: string
  readCount: number
  workbookPassage?: ChineseReadingPassage
}

const GENRE_KEYS: Record<ReadingGenre, keyof typeof import('./reading-copy.ts').readingZh> = {
  story: 'genreStory',
  science: 'genreScience',
  fable: 'genreFable',
  poem: 'genrePoem',
  info: 'genreInfo',
}

function todayDateKey(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Main extracurricular Chinese reading library tab inside the Knowledge Library. */
export function ReadingLibrary(props: ReadingLibraryProps & Partial<PropsLocale<typeof READING_NS>>) {
  const t = props.t as ReadingTranslate
  const { sessionId, active = true, learnerGrade, chineseSummary, readingActions, synthesizeSpeech, draftTutoring, notify } = props

  const [subTab, setSubTab] = useState<SubTab>('shelf')
  const [data, setData] = useState<ReadingReply | undefined>()
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')

  // Add physical book form
  const [bookTitle, setBookTitle] = useState('')
  const [bookAuthor, setBookAuthor] = useState('')
  const [bookGenre, setBookGenre] = useState<ReadingGenre>('story')
  const [bookTotalPages, setBookTotalPages] = useState('100')
  const [bookCurrentPage, setBookCurrentPage] = useState('0')
  const [pageDrafts, setPageDrafts] = useState<Record<string, string>>({})

  // Batch import & paste form
  const [importGenre, setImportGenre] = useState<ReadingGenre>('story')
  const [pasteTitle, setPasteTitle] = useState('')
  const [pasteContent, setPasteContent] = useState('')
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  // Passage filters & immersive reader
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all')
  const [genreFilter, setGenreFilter] = useState<ReadingGenre | 'all'>('all')
  const [reader, setReader] = useState<ReaderItem | null>(null)
  const [showPinyin, setShowPinyin] = useState(true)
  const [selectedPhrase, setSelectedPhrase] = useState('')

  const speaker = useTextSpeaker(
    synthesizeSpeech ? (req, signal) => synthesizeSpeech(sessionId, req, signal) : undefined,
  )

  async function loadList() {
    setError('')
    try {
      const reply = await readingActions.command(sessionId, { action: 'list' })
      setData(reply)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('failed'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!active) return
    void loadList()
  }, [sessionId, active])

  useEffect(() => {
    if (!reader) speaker.stop()
  }, [reader])

  async function run(action: () => Promise<string | void>) {
    if (busy) return
    setBusy(true); setError(''); setStatus('')
    try {
      const msg = await action()
      if (msg) {
        if (notify) notify(msg, true)
        else setStatus(msg)
      }
    } catch (reason) {
      const msg = reason instanceof Error ? reason.message : t('failed')
      setError(msg)
      notify?.(msg, false)
    } finally {
      setBusy(false)
    }
  }

  const books = data?.books ?? []
  const privatePassages = data?.passages ?? []
  const recommendations = data?.recommendations ?? []
  const shelfCatalogIds = useMemo(() => new Set(books.map(b => b.catalogId).filter(Boolean)), [books])
  const shelfTitles = useMemo(() => new Set(books.map(b => b.title.trim().toLowerCase())), [books])

  // Combine private imported passages + workbook reading passages
  const combinedPassages = useMemo<ReaderItem[]>(() => {
    const priv: ReaderItem[] = privatePassages.map((p: ReadingPassage) => ({
      kind: 'private',
      id: p.id,
      title: p.title,
      genre: p.genre,
      chars: p.chars,
      sourceLabel: p.sourceLabel || t('filterSourcePrivate'),
      content: p.content,
      readCount: p.readCount,
    }))
    const wb: ReaderItem[] = (chineseSummary?.recommendedPassages ?? []).map(p => ({
      kind: 'workbook',
      id: p.sourceKey,
      title: p.title,
      genre: categoryToGenre('workbook', p.title),
      chars: p.chars,
      sourceLabel: `${p.lessonTitle} · P.${p.pageNumber}`,
      content: p.content,
      readCount: 0,
      workbookPassage: p,
    }))
    return [...priv, ...wb]
  }, [privatePassages, chineseSummary?.recommendedPassages, t])

  const filteredPassages = useMemo(() => combinedPassages.filter(item => {
    if (sourceFilter !== 'all' && item.kind !== sourceFilter) return false
    if (genreFilter !== 'all' && item.genre !== genreFilter) return false
    return true
  }), [combinedPassages, sourceFilter, genreFilter])

  const genreCounts: Record<ReadingGenre, number> = chineseSummary?.genreCounts ?? { story: 0, science: 0, fable: 0, poem: 0, info: 0 }
  const leastGenre: ReadingGenre = chineseSummary?.leastReadGenre ?? 'science'
  const maxGenreCount = Math.max(1, ...READING_GENRES.map(g => genreCounts[g] ?? 0))

  const booksReadingCount = books.filter(b => b.status === 'reading').length
  const booksFinishedCount = books.filter(b => b.status === 'finished').length

  async function handleAddBook() {
    const title = bookTitle.trim()
    const totalPages = Math.max(1, Math.min(5000, Number(bookTotalPages) || 100))
    const currentPage = Math.max(0, Math.min(totalPages, Number(bookCurrentPage) || 0))
    if (!title) return
    await run(async () => {
      const reply = await readingActions.command(sessionId, {
        action: 'add-book',
        title,
        ...(bookAuthor.trim() ? { author: bookAuthor.trim() } : {}),
        genre: bookGenre,
        totalPages,
        currentPage,
      })
      setData(reply)
      setBookTitle('')
      setBookAuthor('')
      setBookCurrentPage('0')
      return t('bookAdded')
    })
  }

  async function handleAddCatalogBook(book: (typeof recommendations)[number]) {
    await run(async () => {
      const reply = await readingActions.command(sessionId, {
        action: 'add-book',
        title: book.title,
        author: book.author,
        genre: book.genre,
        totalPages: book.estimatedPages,
        currentPage: 0,
        catalogId: book.catalogId,
      })
      setData(reply)
      setSubTab('shelf')
      return t('bookAdded')
    })
  }

  async function handleUpdateProgress(book: ShelfBook, nextPage: number) {
    const clamped = Math.max(0, Math.min(book.totalPages, Math.round(nextPage)))
    await run(async () => {
      const reply = await readingActions.command(sessionId, {
        action: 'update-book-progress',
        id: book.id,
        currentPage: clamped,
        date: todayDateKey(),
      })
      setData(reply)
      setPageDrafts(prev => ({ ...prev, [book.id]: String(clamped) }))
      return t('bookUpdated')
    })
  }

  async function handleRemoveBook(id: string) {
    await run(async () => {
      const reply = await readingActions.command(sessionId, { action: 'remove-book', id })
      setData(reply)
      return t('bookRemoved')
    })
  }

  async function handleFilesSelected(event: ChangeEvent<HTMLInputElement>) {
    const list = event.target.files
    if (!list?.length) return
    const selectedFiles = Array.from(list).slice(0, 30)
    event.target.value = ''
    await run(async () => {
      const payload = await Promise.all(selectedFiles.map(async file => ({
        filename: file.name,
        content: (await file.text()).slice(0, 200_000),
      })))
      const valid = payload.filter(f => f.content.trim().length > 0)
      if (!valid.length) return t('importEmpty')
      const reply = await readingActions.command(sessionId, {
        action: 'import-passages',
        genre: importGenre,
        files: valid,
      })
      setData(reply)
      const count = reply.importedCount ?? 0
      return count > 0 ? t('importSuccess').replace('{n}', String(count)) : t('importEmpty')
    })
  }

  async function handlePasteSave() {
    const title = pasteTitle.trim()
    const content = pasteContent.trim()
    if (!title || !content) return
    await run(async () => {
      const reply = await readingActions.command(sessionId, {
        action: 'import-passages',
        genre: importGenre,
        files: [{ filename: `${title}.md`, content: `# ${title}\n\n${content}` }],
      })
      setData(reply)
      setPasteTitle('')
      setPasteContent('')
      const count = reply.importedCount ?? 0
      return count > 0 ? t('importSuccess').replace('{n}', String(count)) : t('importEmpty')
    })
  }

  async function handleMarkReaderRead(item: ReaderItem) {
    await run(async () => {
      if (item.kind === 'private') {
        const reply = await readingActions.command(sessionId, {
          action: 'mark-passage-read',
          id: item.id,
          date: todayDateKey(),
        })
        setData(reply)
        setReader(prev => prev && prev.id === item.id ? { ...prev, readCount: prev.readCount + 1 } : prev)
      } else if (item.workbookPassage && readingActions.logWorkbookPassage) {
        await readingActions.logWorkbookPassage(sessionId, item.workbookPassage, todayDateKey())
        setReader(prev => prev && prev.id === item.id ? { ...prev, readCount: prev.readCount + 1 } : prev)
      }
      return t('readerMarked')
    })
  }

  async function handleRemovePassage(id: string) {
    await run(async () => {
      const reply = await readingActions.command(sessionId, { action: 'remove-passage', id })
      setData(reply)
      if (reader?.id === id) setReader(null)
      return t('passageRemoved')
    })
  }

  function handleReaderMouseUp() {
    const raw = window.getSelection()?.toString().trim() ?? ''
    const cleaned = raw.replace(/\s+/gu, '').slice(0, 40)
    if (cleaned && validChineseTerm(cleaned)) {
      setSelectedPhrase(cleaned)
    } else {
      setSelectedPhrase('')
    }
  }

  async function handleSaveSelectedPhrase() {
    const term = selectedPhrase.trim()
    if (!term) return
    await run(async () => {
      const reply = await readingActions.command(sessionId, {
        action: 'capture-word',
        term,
        category: inferChineseWordCategory(term),
        ...(reader ? { passageTitle: reader.title } : {}),
      })
      setData(reply)
      setSelectedPhrase('')
      window.getSelection()?.removeAllRanges()
      return t('readerSavedWord').replace('{term}', term)
    })
  }

  if (loading && !data) {
    return <div className={css.empty} aria-busy="true">{t('loading')}</div>
  }

  // Immersive Reader view when a passage is opened
  if (reader) {
    const hasPinyin = hasConfirmedChinesePinyin(reader.content)
    const spokenText = stripConfirmedChinesePinyin(reader.content).slice(0, 1800)
    const speaking = speaker.playingKey === reader.id
    return <section className={css.reader} aria-label={reader.title}>
      <div className={css.readerTop}>
        <Button size="sm" variant="ghost" onClick={() => { speaker.stop(); setSelectedPhrase(''); setReader(null) }}>{t('readerBack')}</Button>
        <div className={css.filters}>
          {hasPinyin && <Button size="sm" variant="outline" onClick={() => setShowPinyin(v => !v)}>{showPinyin ? t('readerHidePinyin') : t('readerShowPinyin')}</Button>}
          <Button size="sm" variant="outline" onClick={() => void speaker.speak(reader.id, spokenText, { language: 'zh' })}>
            {speaking ? t('readerStopSpeak') : t('readerSpeak')}
          </Button>
          <Button size="sm" variant="primary" disabled={busy} onClick={() => void handleMarkReaderRead(reader)}>
            {t('readerMarkRead')}
          </Button>
          {draftTutoring && <Button size="sm" variant="outline" onClick={() => draftTutoring(sessionId, buildBookChatPrompt(reader.title, reader.genre, learnerGrade))}>
            {t('readerChat')}
          </Button>}
        </div>
      </div>

      <div>
        <h2 className={css.readerTitle}>{reader.title}</h2>
        <div className={css.cardMeta}>
          {t(GENRE_KEYS[reader.genre])} · {t('passageChars').replace('{n}', String(reader.chars))} · {reader.sourceLabel}
        </div>
      </div>

      {error && <div className={css.notice} role="alert">{error}</div>}
      {status && <div className={css.notice} role="status">{status}</div>}

      <div className={css.readerHint}>
        <span>{t('readerSelectHint')}</span>
        {selectedPhrase && <Button size="sm" variant="primary" disabled={busy} onClick={() => void handleSaveSelectedPhrase()}>
          {t('readerSaveSelection').replace('{term}', selectedPhrase)}
        </Button>}
      </div>

      <article className={css.readerBody} onMouseUp={handleReaderMouseUp} onTouchEnd={handleReaderMouseUp}>
        <ChineseRubyText text={reader.content} showPinyin={showPinyin} />
      </article>
    </section>
  }

  return <section className={css.root} aria-label={t('title')}>
    <header className={css.header}>
      <div>
        <h2>{t('title')}</h2>
        <p>{t('subtitle')}</p>
      </div>
      <div className={css.statsRow}>
        <span className={css.statChip}>{t('statBooksReading').replace('{n}', String(booksReadingCount))}</span>
        <span className={css.statChip}>{t('statBooksFinished').replace('{n}', String(booksFinishedCount))}</span>
        <span className={css.statChip}>{t('statPassages').replace('{priv}', String(privatePassages.length)).replace('{wb}', String(chineseSummary?.workbookPassageTotal ?? 0))}</span>
        {chineseSummary && <span className={css.statChip}>{t('statMonthChars').replace('{chars}', String(chineseSummary.monthChars)).replace('{count}', String(chineseSummary.monthCount))}</span>}
      </div>
    </header>

    {/* 5-Genre Balance Card */}
    <article className={css.genreCard} aria-label={t('genreTitle')}>
      <div className={css.genreHead}>
        <div>
          <strong>{t('genreTitle')}</strong>
          <div><small>{t('genreLeastHint').replace('{genre}', t(GENRE_KEYS[leastGenre]))}</small></div>
        </div>
        {draftTutoring && <Button size="sm" variant="outline" onClick={() => draftTutoring(sessionId, buildGenreReadingPrompt(leastGenre, learnerGrade))}>
          {t('genreGenerateMissing').replace('{genre}', t(GENRE_KEYS[leastGenre]))}
        </Button>}
      </div>
      <div className={css.genreBars}>
        {READING_GENRES.map(genre => {
          const count = genreCounts[genre] ?? 0
          const pct = count > 0 ? Math.max(12, Math.round((count / maxGenreCount) * 100)) : 0
          return <div key={genre} className={css.genreCell} data-least={genre === leastGenre ? 'true' : 'false'}>
            <div className={css.genreCellHead}>
              <span>{t(GENRE_KEYS[genre])}</span>
              <strong>{count}</strong>
            </div>
            <div className={css.genreTrack}><span style={{ width: `${pct}%` }} /></div>
          </div>
        })}
      </div>
    </article>

    {error && <div className={css.notice} role="alert"><span>{error}</span><Button size="sm" variant="outline" onClick={() => void loadList()}>{t('retry')}</Button></div>}
    {status && <div className={css.notice} role="status">{status}</div>}

    <div className={css.toolbar}>
      <SegmentedControl
        id="reading-subtabs"
        label={t('title')}
        value={subTab}
        onChange={next => setSubTab(next)}
        options={[
          { value: 'shelf', label: t('tabBookshelf') },
          { value: 'passages', label: t('tabPassages') },
          { value: 'catalog', label: t('tabCatalog') },
        ]}
      />
    </div>

    {/* SubTab 1: Whole-Book Reading Shelf */}
    {subTab === 'shelf' && <>
      <details className={css.fold}>
        <summary>{t('bookAddSummary')}</summary>
        <div className={css.form}>
          <div className={css.formRow}>
            <label className={css.field}>{t('bookTitleLabel')}
              <input className={css.input} maxLength={200} placeholder={t('bookTitlePh')} value={bookTitle} onChange={e => setBookTitle(e.target.value)} />
            </label>
            <label className={css.field}>{t('bookAuthorLabel')}
              <input className={css.input} maxLength={120} placeholder={t('bookAuthorPh')} value={bookAuthor} onChange={e => setBookAuthor(e.target.value)} />
            </label>
            <label className={css.field}>{t('bookGenreLabel')}
              <select className={css.select} value={bookGenre} onChange={e => setBookGenre(e.target.value as ReadingGenre)}>
                {READING_GENRES.map(g => <option key={g} value={g}>{t(GENRE_KEYS[g])}</option>)}
              </select>
            </label>
          </div>
          <div className={css.formRow}>
            <label className={css.field}>{t('bookTotalPagesLabel')}
              <input className={css.input} type="number" min={1} max={5000} value={bookTotalPages} onChange={e => setBookTotalPages(e.target.value)} />
            </label>
            <label className={css.field}>{t('bookCurrentPageLabel')}
              <input className={css.input} type="number" min={0} max={5000} value={bookCurrentPage} onChange={e => setBookCurrentPage(e.target.value)} />
            </label>
          </div>
          <div>
            <Button size="sm" variant="primary" disabled={busy || !bookTitle.trim()} onClick={() => void handleAddBook()}>{t('bookAddBtn')}</Button>
          </div>
        </div>
      </details>

      {!books.length
        ? <div className={css.empty}>{t('bookEmpty')}</div>
        : <div className={css.grid}>
          {books.map(book => {
            const pct = Math.min(100, Math.round((book.currentPage / Math.max(1, book.totalPages)) * 100))
            const draft = pageDrafts[book.id] ?? String(book.currentPage)
            return <article key={book.id} className={css.card}>
              <div className={css.cardHead}>
                <div>
                  <h3>{book.title}</h3>
                  <div className={css.cardMeta}>{[book.author, t(GENRE_KEYS[book.genre])].filter(Boolean).join(' · ')}</div>
                </div>
                <span className={`${css.badge} ${book.status === 'finished' ? css.badgeDone : ''}`}>
                  {t(book.status === 'finished' ? 'bookStatusFinished' : 'bookStatusReading')}
                </span>
              </div>
              <div className={css.cardMeta}>
                {t('bookProgress').replace('{cur}', String(book.currentPage)).replace('{total}', String(book.totalPages)).replace('{pct}', String(pct))}
              </div>
              <div className={css.progressTrack} role="progressbar" aria-label={book.title} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
                <span style={{ width: `${pct}%` }} />
              </div>
              <div className={css.pageInputRow}>
                <Button size="sm" variant="outline" disabled={busy || book.currentPage >= book.totalPages} onClick={() => void handleUpdateProgress(book, book.currentPage + 5)}>{t('bookPlus5')}</Button>
                <Button size="sm" variant="outline" disabled={busy || book.currentPage >= book.totalPages} onClick={() => void handleUpdateProgress(book, book.currentPage + 10)}>{t('bookPlus10')}</Button>
                <input
                  className={css.pageInput}
                  type="number"
                  min={0}
                  max={book.totalPages}
                  aria-label={t('bookCurrentPageLabel')}
                  value={draft}
                  onChange={e => setPageDrafts(prev => ({ ...prev, [book.id]: e.target.value }))}
                />
                <Button size="sm" variant="primary" disabled={busy} onClick={() => void handleUpdateProgress(book, Number(draft))}>{t('bookSavePage')}</Button>
              </div>
              <div className={css.filters}>
                {draftTutoring && <Button size="sm" variant="outline" onClick={() => draftTutoring(sessionId, buildBookChatPrompt(book.title, book.genre, learnerGrade, { currentPage: book.currentPage, totalPages: book.totalPages }))}>
                  {t('bookChat')}
                </Button>}
                <Button size="sm" variant="ghost" disabled={busy} onClick={() => void handleRemoveBook(book.id)}>{t('bookRemove')}</Button>
              </div>
            </article>
          })}
        </div>}
    </>}

    {/* SubTab 2: Private Passage Library + Workbook Passages + Batch Import */}
    {subTab === 'passages' && <>
      <div className={css.importBox}>
        <div>
          <strong>{t('importTitle')}</strong>
          <div><small>{t('importHelp')}</small></div>
        </div>
        <div className={css.filters}>
          <label className={css.filters}>
            <small>{t('importGenre')}</small>
            <select className={css.select} style={{ width: 'auto' }} value={importGenre} onChange={e => setImportGenre(e.target.value as ReadingGenre)}>
              {READING_GENRES.map(g => <option key={g} value={g}>{t(GENRE_KEYS[g])}</option>)}
            </select>
          </label>
          <input
            ref={fileInputRef}
            className={css.fileInput}
            type="file"
            multiple
            accept=".md,.markdown,.txt,text/plain,text/markdown"
            onChange={e => void handleFilesSelected(e)}
          />
          <Button size="sm" variant="primary" disabled={busy} onClick={() => fileInputRef.current?.click()}>
            {busy ? t('importImporting') : t('importPickFiles')}
          </Button>
        </div>

        <details className={css.fold}>
          <summary>{t('pasteSummary')}</summary>
          <div className={css.form}>
            <label className={css.field}>{t('pasteTitle')}
              <input className={css.input} maxLength={200} placeholder={t('pasteTitlePh')} value={pasteTitle} onChange={e => setPasteTitle(e.target.value)} />
            </label>
            <label className={css.field}>{t('pasteContent')}
              <textarea className={css.textarea} maxLength={20000} placeholder={t('pasteContentPh')} value={pasteContent} onChange={e => setPasteContent(e.target.value)} />
            </label>
            <div>
              <Button size="sm" variant="primary" disabled={busy || !pasteTitle.trim() || !pasteContent.trim()} onClick={() => void handlePasteSave()}>{t('pasteSave')}</Button>
            </div>
          </div>
        </details>
      </div>

      <div className={css.toolbar}>
        <div className={css.filters}>
          {(['all', 'private', 'workbook'] as const).map(src => (
            <Button key={src} size="sm" variant={sourceFilter === src ? 'primary' : 'outline'} onClick={() => setSourceFilter(src)}>
              {t(src === 'all' ? 'filterSourceAll' : src === 'private' ? 'filterSourcePrivate' : 'filterSourceWorkbook')}
            </Button>
          ))}
        </div>
        <div className={css.filters}>
          <Button size="sm" variant={genreFilter === 'all' ? 'primary' : 'ghost'} onClick={() => setGenreFilter('all')}>{t('filterAll')}</Button>
          {READING_GENRES.map(g => (
            <Button key={g} size="sm" variant={genreFilter === g ? 'primary' : 'ghost'} onClick={() => setGenreFilter(g)}>{t(GENRE_KEYS[g])}</Button>
          ))}
        </div>
      </div>

      {!filteredPassages.length
        ? <div className={css.empty}>{t('passagesEmpty')}</div>
        : <div className={css.grid}>
          {filteredPassages.map(item => <article key={`${item.kind}:${item.id}`} className={css.card}>
            <div className={css.cardHead}>
              <h3>{item.title}</h3>
              <span className={`${css.badge} ${item.readCount > 0 ? css.badgeDone : ''}`}>
                {item.readCount > 0 ? t('passageReadCount').replace('{n}', String(item.readCount)) : t('passageUnread')}
              </span>
            </div>
            <div className={css.cardMeta}>
              {t(GENRE_KEYS[item.genre])} · {t('passageChars').replace('{n}', String(item.chars))} · {item.sourceLabel}
            </div>
            <p className={css.cardExcerpt}>{stripConfirmedChinesePinyin(item.content).replace(/\s+/gu, ' ').slice(0, 90)}</p>
            <div className={css.filters}>
              <Button size="sm" variant="primary" onClick={() => { setSelectedPhrase(''); setStatus(''); setError(''); setReader(item) }}>{t('passageOpen')}</Button>
              {item.kind === 'private' && <Button size="sm" variant="ghost" disabled={busy} onClick={() => void handleRemovePassage(item.id)}>{t('passageRemove')}</Button>}
            </div>
          </article>)}
        </div>}
    </>}

    {/* SubTab 3: Grade-Aligned Curated Catalog (快乐读书吧等) */}
    {subTab === 'catalog' && <>
      <div>
        <strong>{t('catalogTitle')}</strong>
        <div className={css.cardMeta}>{t('catalogHelp')}</div>
      </div>
      <div className={css.grid}>
        {recommendations.map(rec => {
          const added = shelfCatalogIds.has(rec.catalogId) || shelfTitles.has(rec.title.trim().toLowerCase())
          return <article key={rec.catalogId} className={css.card}>
            <div className={css.cardHead}>
              <div>
                <h3>{rec.title}</h3>
                <div className={css.cardMeta}>{rec.author} · {rec.series}</div>
              </div>
              <span className={css.badge}>{t(GENRE_KEYS[rec.genre])}</span>
            </div>
            <p className={css.cardExcerpt}>{rec.blurb}</p>
            <div className={css.toolbar}>
              <span className={css.cardMeta}>{t('catalogPages').replace('{n}', String(rec.estimatedPages))}</span>
              <Button size="sm" variant={added ? 'outline' : 'primary'} disabled={busy || added} onClick={() => void handleAddCatalogBook(rec)}>
                {added ? t('catalogOnShelf') : t('catalogAdd')}
              </Button>
            </div>
          </article>
        })}
      </div>
    </>}
  </section>
}
