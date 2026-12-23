/** Workbench math formula and method notebook; review reaches the tutor only through real answers. */
import { currentSource, lessonSource } from '../notebooks/sources.ts'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Button, MarkdownText } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { useProgressiveList } from './use-progressive-list.ts'

const EMPTY_PATH_IMAGES = { resolve: () => undefined }
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type {
  ExtractedMathNotebookCandidate,
  MathNotebookCategory,
  MathNotebookEntry,
  MathNotebookReviewMode,
  MathNotebookSource,
  StudentSessionId,
  TutoringSelection,
} from '../types.ts'
import type { LearningStatus } from '../profile/schema.ts'
import { selectMathDailyReviewBatch } from '../math-notebook/review-state.ts'
import type { KnowledgeBook } from '../knowledge/schema.ts'
import type { MathNotebookActions } from './math-notebook-actions.ts'
import { knowledgeAddress } from './resource.ts'
import type { Translate } from './locales.ts'
import css from './workbench.module.css'

const CATEGORIES: readonly MathNotebookCategory[] = ['formula', 'unit', 'method', 'pitfall']
const CATEGORY_KEYS = {
  formula: 'mathCatFormula',
  unit: 'mathCatUnit',
  method: 'mathCatMethod',
  pitfall: 'mathCatPitfall',
} as const
const REVIEW_MODES: readonly MathNotebookReviewMode[] = ['recall', 'flaw', 'apply']
const MODE_KEYS = {
  recall: 'mathModeRecall',
  flaw: 'mathModeFlaw',
  apply: 'mathModeApply',
} as const

type Props = Pick<PropsRuntime<'student.desk'>, 'useResource' | 'sessionId' | 'visible'> & {
  states?: Record<string, LearningStatus> | undefined
  active: boolean
  actions: MathNotebookActions
  startTutoring?(sessionId: StudentSessionId, selection: TutoringSelection, requestId: string): Promise<void>
  openKnowledgeLesson?(sessionId: StudentSessionId, bookId: string, lessonId: string): void
  notify(message: string, success: boolean): void
  t: Translate
}

/** List, extract, edit and review captured math formulas, unit conversions, methods and pitfalls. */
export function MathNotebookPanel({ useResource, sessionId, visible, active, actions, startTutoring, openKnowledgeLesson, notify, t, states = {} }: Props) {
  const [entries, setEntries] = useState<MathNotebookEntry[]>([])
  const [refresh, setRefresh] = useState(0), [query, setQuery] = useState('')
  const [categoryFilter, setCategoryFilter] = useState<'all' | MathNotebookCategory>('all')
  const [bookFilter, setBookFilter] = useState('all'), [lessonFilter, setLessonFilter] = useState('all')
  const [reviewMode, setReviewMode] = useState<MathNotebookReviewMode>('recall')
  const [selected, setSelected] = useState<string[]>([])
  const [editing, setEditing] = useState<string>(), [expression, setExpression] = useState(''), [example, setExample] = useState(''), [note, setNote] = useState('')
  const [removing, setRemoving] = useState<string>(), [busy, setBusy] = useState(false), [error, setError] = useState('')
  const requests = useRef(new Map<string, string>()), practice = useRef<{ key: string; id: string } | undefined>(undefined)
  const catalog = useResource<'student-knowledge'>(visible && active ? knowledgeAddress(sessionId, { kind: 'catalog' }, refresh) : '')
  const books = catalog.value?.kind === 'catalog' ? catalog.value.books : undefined

  useEffect(() => {
    if (!visible || !active) return
    let alive = true
    setBusy(true); setError('')
    void actions.command(sessionId, { action: 'list' })
      .then(reply => { if (alive) setEntries(reply.entries ?? []) })
      .catch(reason => { if (alive) setError(reason instanceof Error ? reason.message : t('mathNoteEmpty')) })
      .finally(() => { if (alive) setBusy(false) })
    return () => { alive = false }
  }, [visible, active, refresh, sessionId])

  function requestId(key: string) {
    if (!requests.current.has(key)) requests.current.set(key, crypto.randomUUID())
    return requests.current.get(key)!
  }

  function isCurrentSource(source: MathNotebookSource) {
    return !!currentSource(books, 'math', source)
  }
  function sourceOf(entry: MathNotebookEntry) {
    const preferred = entry.sources.find(source => (bookFilter === 'all' || source.bookId === bookFilter) && (lessonFilter === 'all' || source.lessonId === lessonFilter) && isCurrentSource(source))
      ?? entry.sources.find(source => (bookFilter === 'all' || source.bookId === bookFilter) && (lessonFilter === 'all' || source.lessonId === lessonFilter))
      ?? entry.sources.find(source => isCurrentSource(source))
      ?? entry.sources[0]!
    const book = books?.find(item => item.book.id === preferred.bookId)
    const lesson = book?.index?.lessons.find(item => item.id === preferred.lessonId)
    const resolved = lessonSource(books ?? [], 'math', entry.sources, { bookId: preferred.bookId, lessonId: preferred.lessonId })
    return { source: resolved ?? preferred, book, current: !!resolved, label: [book?.book.title ?? preferred.bookId, lesson?.title ?? preferred.lessonId].join(' · ') }
  }

  const bookOptions = [...new Map(entries.flatMap(entry => entry.sources.map(source => [source.bookId, books?.find(item => item.book.id === source.bookId)?.book.title ?? source.bookId] as const))).entries()]
  const lessonOptions = [...new Map(entries.flatMap(entry => entry.sources.filter(source => bookFilter === 'all' || source.bookId === bookFilter).map(source => {
    const book = books?.find(item => item.book.id === source.bookId)
    const lesson = book?.index?.lessons.find(item => item.id === source.lessonId)
    return [source.lessonId, lesson?.title ?? source.lessonId] as const
  }))).entries()]

  const shown = entries.filter(entry => {
    if (categoryFilter !== 'all' && entry.category !== categoryFilter) return false
    const text = `${entry.title} ${entry.expression} ${entry.example} ${entry.note}`.toLocaleLowerCase()
    if (query.trim() && !text.includes(query.trim().toLocaleLowerCase())) return false
    if (bookFilter !== 'all' && !entry.sources.some(source => source.bookId === bookFilter)) return false
    if (lessonFilter !== 'all' && !entry.sources.some(source => (bookFilter === 'all' || source.bookId === bookFilter) && source.lessonId === lessonFilter)) return false
    return true
  })

  const chosen = entries.filter(entry => selected.includes(entry.id))
  const group = chosen.length ? sourceOf(chosen[0]!) : undefined
  const sameGroup = !!group && chosen.every(entry => entry.sources.some(source => source.bookId === group.source.bookId && source.lessonId === group.source.lessonId && isCurrentSource(source)))

  async function save(entry: MathNotebookEntry) {
    if (busy) return
    const key = `update:${entry.id}:${entry.revision}`
    setBusy(true); setError('')
    try {
      const reply = await actions.command(sessionId, { action: 'update', requestId: requestId(key), id: entry.id, revision: entry.revision, expression, example, note })
      if (reply.entry) setEntries(previous => previous.map(item => item.id === entry.id ? reply.entry! : item))
      requests.current.delete(key); setEditing(undefined); notify(t('wordsSave'), true)
    } catch (reason) { setError(reason instanceof Error ? reason.message : t('wordsStale')) }
    finally { setBusy(false) }
  }

  async function remove(entry: MathNotebookEntry) {
    if (busy) return
    const key = `remove:${entry.id}:${entry.revision}`
    setBusy(true); setError('')
    try {
      await actions.command(sessionId, { action: 'remove', requestId: requestId(key), id: entry.id, revision: entry.revision })
      requests.current.delete(key); setEntries(previous => previous.filter(item => item.id !== entry.id)); setSelected(previous => previous.filter(id => id !== entry.id)); setRemoving(undefined); notify(t('wordsRemove'), true)
    } catch (reason) { setError(reason instanceof Error ? reason.message : t('wordsStale')) }
    finally { setBusy(false) }
  }

  const daily = selectMathDailyReviewBatch(entries, states, source => currentSource(books, 'math', source)?.source.indexSha256 ?? false)
  const badges = { unknown: 'wordsUnknown', weak: 'wordsWeak', assisted: 'wordsAssisted', uncertain: 'wordsUncertain', review: 'wordsReview', progress: 'wordsProgress', stable: 'wordsStable' } as const
  const badgeTone = (status: string) => status === 'weak' ? css.badgeError : status === 'assisted' || status === 'uncertain' || status === 'review' ? css.badgeWarn : status === 'stable' ? css.badgeSuccess : status === 'progress' ? css.badgeInfo : ''

  async function practiceEntries(recommended = false) {
    if (busy || !startTutoring) return
    if (!recommended && (!group || !sameGroup || !group.current || !group.source.indexSha256)) return
    if (recommended && !daily) return
    const selection: TutoringSelection = recommended
      ? { kind: 'math-notebook', bookId: daily!.bookId, lessonId: daily!.lessonId, indexSha256: daily!.indexSha256, entryIds: daily!.entryIds, mode: reviewMode }
      : { kind: 'math-notebook', bookId: group!.source.bookId, lessonId: group!.source.lessonId, indexSha256: group!.source.indexSha256!, entryIds: chosen.map(entry => entry.id), mode: reviewMode }
    const key = JSON.stringify(selection)
    if (practice.current?.key !== key) practice.current = { key, id: crypto.randomUUID() }
    setBusy(true); setError('')
    try {
      await startTutoring(sessionId, selection, practice.current.id)
      practice.current = undefined
      if (!recommended) setSelected([])
      notify(t('wbSent'), true)
    } catch (reason) { setError(reason instanceof Error ? reason.message : t('wordsStale')) }
    finally { setBusy(false) }
  }

  const mdLabels = useMemo(() => ({ code: { copyLabel: t('tbCopy'), copiedLabel: t('tbCopied') }, footnotes: t('tbFootnotes') }), [t])
  const paged = useProgressiveList(shown, [query, categoryFilter, bookFilter, lessonFilter], 30)
  async function practiceSingleEntry(entry: MathNotebookEntry, source: MathNotebookSource) {
    if (busy || !startTutoring || !source.indexSha256) return
    const selection: TutoringSelection = { kind: 'math-notebook', bookId: source.bookId, lessonId: source.lessonId, indexSha256: source.indexSha256, entryIds: [entry.id], mode: reviewMode }
    const key = JSON.stringify(selection)
    if (practice.current?.key !== key) practice.current = { key, id: crypto.randomUUID() }
    setBusy(true); setError('')
    try { await startTutoring(sessionId, selection, practice.current.id); practice.current = undefined; notify(t('wbSent'), true) }
    catch (reason) { setError(reason instanceof Error ? reason.message : t('wordsStale')) }
    finally { setBusy(false) }
  }

  return <section className={css.stack} aria-label={t('mathNoteTitle')}>
    <div className={css.between}><h2>{t('mathNoteTitle')} · {entries.length}</h2><Button size="sm" variant="ghost" disabled={busy} onClick={() => setRefresh(value => value + 1)}>{t('wbRefresh')}</Button></div>
    <p className={css.muted}>{t('wordsHint')}</p>
    {error && <p className={css.notice} role="alert">{error}</p>}

    <div className={css.filters} role="group" aria-label={t('mathReviewMode')}>
      {REVIEW_MODES.map(mode => <Button key={mode} size="sm" variant={reviewMode === mode ? 'primary' : 'outline'} aria-pressed={reviewMode === mode} onClick={() => setReviewMode(mode)}>{t(MODE_KEYS[mode])}</Button>)}
    </div>

    {daily && startTutoring && <article className={css.card}>
      <div className={css.between}><strong>{t('wordsDaily')} · {daily.entryIds.length}</strong><Button size="sm" variant="primary" disabled={busy} onClick={() => void practiceEntries(true)}>{t('wordsDailyStart')}</Button></div>
      <small>{t('wordsDailyHelp')}</small>
    </article>}

    {books && <MathNotebookImport books={books.filter(book => book.book.subject === 'math' && book.book.enabled !== false && book.indexState === 'current')} sessionId={sessionId} actions={actions} busy={busy} onImported={() => setRefresh(value => value + 1)} notify={notify} t={t} />}

    <input className={css.input} aria-label={t('mathNoteSearch')} placeholder={t('mathNoteSearch')} value={query} onChange={event => setQuery(event.target.value)} />
    <div className={css.filters} role="group" aria-label={t('zhCatFilter')}>
      <Button size="sm" variant={categoryFilter === 'all' ? 'primary' : 'ghost'} aria-pressed={categoryFilter === 'all'} onClick={() => setCategoryFilter('all')}>{t('wbAll')}</Button>
      {CATEGORIES.map(category => <Button key={category} size="sm" variant={categoryFilter === category ? 'primary' : 'ghost'} aria-pressed={categoryFilter === category} onClick={() => setCategoryFilter(category)}>{t(CATEGORY_KEYS[category])}</Button>)}
    </div>
    {bookOptions.length > 0 && <div className={css.filters}>
      <select className={css.input} aria-label={t('wordsBookFilter')} value={bookFilter} onChange={event => { setBookFilter(event.target.value); setLessonFilter('all') }}>
        <option value="all">{t('wordsAllBooks')}</option>
        {bookOptions.map(([id, title]) => <option key={id} value={id}>{title}</option>)}
      </select>
      <select className={css.input} aria-label={t('wordsLessonFilter')} value={lessonFilter} onChange={event => setLessonFilter(event.target.value)}>
        <option value="all">{t('wordsAllLessons')}</option>
        {lessonOptions.map(([id, title]) => <option key={id} value={id}>{title}</option>)}
      </select>
    </div>}

    {startTutoring && <div className={css.card}>
      <div className={css.between}><strong>{t('wordsPractice')} ({selected.length} / 10)</strong>{selected.length > 0 && <Button size="sm" variant="ghost" onClick={() => setSelected([])}>{t('wordsClearSelection')}</Button>}</div>
      <small>{t('mathNotePracticeHelp')}</small>
      {selected.length > 0 && !sameGroup && <p role="alert">{t('mathNoteMixed')}</p>}
      <Button variant="primary" size="sm" disabled={busy || !selected.length || !sameGroup || !group?.current || !group.source.indexSha256} onClick={() => void practiceEntries(false)}>{t('wordsPractice')}</Button>
    </div>}

    {paged.visible.map(entry => {
      const info = sourceOf(entry)
      const status = states[entry.id] ?? 'unknown'
      const isSelected = selected.includes(entry.id)
      const matchesGroup = !group || entry.sources.some(source => source.bookId === group.source.bookId && source.lessonId === group.source.lessonId && isCurrentSource(source))
      const canCheck = isSelected || (selected.length < 10 && info.current && matchesGroup)
      return <article className={css.card} key={entry.id}>
        <div className={css.between}>
          <label className={css.filters}>
            <input type="checkbox" checked={isSelected} disabled={busy || !canCheck} onChange={event => setSelected(previous => event.target.checked ? [...previous, entry.id] : previous.filter(id => id !== entry.id))} />
            <strong>{entry.title}</strong>
          </label>
          <div className={css.filters}>
            <span className={css.badge}>{t(CATEGORY_KEYS[entry.category])}</span>
            <span className={`${css.badge} ${badgeTone(status)}`}>{t(badges[status])}</span>
          </div>
        </div>
        {entry.expression
          ? <MarkdownText text={entry.expression} omitHtml labels={mdLabels} pathImages={EMPTY_PATH_IMAGES} />
          : <p className={css.muted}>{t('wordsMeaningEmpty')}</p>}
        {entry.example && <small>{t('mathExampleLabel')}: {entry.example}</small>}
        {entry.note && <small>{entry.note}</small>}
        <div className={css.between}>
          <small>{t('wordsSource')}: {info.label}{!info.current ? ` · ${t('wordsStale')}` : ''}</small>
          {openKnowledgeLesson && info.current && <Button size="sm" variant="ghost" onClick={() => openKnowledgeLesson(sessionId, info.source.bookId, info.source.lessonId)}>{t('wbLibrary')}</Button>}
        </div>
        {editing === entry.id ? <div className={css.form}>
          <label>{t('mathExpressionLabel')}<textarea rows={3} maxLength={1000} value={expression} onChange={event => setExpression(event.target.value)} /></label>
          <label>{t('mathExampleLabel')}<textarea rows={2} maxLength={1000} value={example} onChange={event => setExample(event.target.value)} /></label>
          <label>{t('zhNote')}<textarea rows={2} maxLength={1000} value={note} onChange={event => setNote(event.target.value)} /></label>
          <div className={css.filters}>
            <Button size="sm" variant="primary" disabled={busy} onClick={() => void save(entry)}>{t('wordsSave')}</Button>
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => setEditing(undefined)}>{t('wordsCancel')}</Button>
          </div>
        </div> : removing === entry.id ? <div className={css.filters}>
          <Button size="sm" variant="primary" disabled={busy} onClick={() => void remove(entry)}>{t('wordsRemove')}</Button>
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => setRemoving(undefined)}>{t('wordsCancel')}</Button>
        </div> : <div className={css.filters}>
          {startTutoring && info.current && info.source.indexSha256 && <Button size="sm" variant="primary" disabled={busy} onClick={() => void practiceSingleEntry(entry, info.source)}>{t('practiceOne')}</Button>}
          <Button size="sm" variant="outline" disabled={busy} onClick={() => { setEditing(entry.id); setExpression(entry.expression); setExample(entry.example); setNote(entry.note) }}>{t('wordsEdit')}</Button>
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => setRemoving(entry.id)}>{t('wordsRemove')}</Button>
        </div>}
      </article>
    })}
    {paged.hasMore && <div className={css.filters}><Button size="sm" variant="outline" onClick={paged.showMore}>{t('listShowMore')} · {paged.visibleCount}/{paged.total}</Button><Button size="sm" variant="ghost" onClick={paged.showAll}>{t('listShowAll')}</Button></div>}

    {!shown.length && <p className={css.notice}>{t('mathNoteEmpty')}</p>}
  </section>
}

function MathNotebookImport({ books, sessionId, actions, busy, onImported, notify, t }: {
  books: KnowledgeBook[]; sessionId: StudentSessionId; actions: MathNotebookActions; busy: boolean; onImported(): void; notify(message: string, success: boolean): void; t: Translate
}) {
  const [open, setOpen] = useState(false)
  const [bookId, setBookId] = useState(''), [lessonId, setLessonId] = useState('all')
  const [candidates, setCandidates] = useState<ExtractedMathNotebookCandidate[]>([])
  const [extracted, setExtracted] = useState(false)
  const [checked, setChecked] = useState<string[]>([]), [loading, setLoading] = useState(false), [error, setError] = useState('')
  const book = books.find(item => item.book.id === bookId) ?? books[0]
  const lessons = book?.index?.lessons ?? []

  if (!books.length) return null

  async function extract() {
    if (!book || loading) return
    setLoading(true); setError(''); setExtracted(false)
    try {
      const reply = await actions.command(sessionId, { action: 'extract', bookId: book.book.id, ...(lessonId !== 'all' ? { lessonId } : {}) })
      const list = reply.candidates ?? []
      setCandidates(list)
      setExtracted(true)
      setChecked(list.filter(item => !item.alreadySaved).slice(0, 50).map(item => `${item.category}:${item.title}`))
    } catch (reason) { setError(reason instanceof Error ? reason.message : t('mathNoteCandidatesEmpty')) }
    finally { setLoading(false) }
  }

  async function importSelected() {
    const items = candidates.filter(item => checked.includes(`${item.category}:${item.title}`)).slice(0, 50)
    if (!items.length || loading) return
    setLoading(true); setError('')
    try {
      await actions.command(sessionId, {
        action: 'add-batch',
        requestId: crypto.randomUUID(),
        items: items.map(item => ({ title: item.title, category: item.category, expression: item.expression, example: item.example, source: item.source })),
      })
      notify(t('wordsSave'), true)
      setCandidates([]); setChecked([]); setOpen(false); onImported()
    } catch (reason) { setError(reason instanceof Error ? reason.message : t('wordsStale')) }
    finally { setLoading(false) }
  }

  return <details className={css.card} open={open} onToggle={event => setOpen(event.currentTarget.open)}>
    <summary><strong>{t('mathNoteImport')}</strong></summary>
    <div className={css.stack}>
      <small>{t('mathNoteImportHelp')}</small>
      {error && <p role="alert">{error}</p>}
      <div className={css.filters}>
        <select className={css.input} aria-label={t('mathNoteImportBook')} value={book?.book.id ?? ''} onChange={event => { setBookId(event.target.value); setLessonId('all'); setCandidates([]); setExtracted(false) }}>
          {books.map(item => <option key={item.book.id} value={item.book.id}>{item.book.title}</option>)}
        </select>
        <select className={css.input} aria-label={t('wordsImportLesson')} value={lessonId} onChange={event => { setLessonId(event.target.value); setCandidates([]); setExtracted(false) }}>
          <option value="all">{t('wordsAllLessons')}</option>
          {lessons.map(lesson => <option key={lesson.id} value={lesson.id}>{lesson.title}</option>)}
        </select>
        <Button size="sm" variant="outline" disabled={busy || loading} onClick={() => void extract()}>{t('mathNoteExtract')}</Button>
      </div>
      {extracted && !candidates.length && <p className={css.muted} role="status">{t('mathNoteCandidatesEmpty')}</p>}
      {candidates.length > 0 && <div className={css.stack}>
        {candidates.map(item => {
          const key = `${item.category}:${item.title}`
          const isChecked = checked.includes(key)
          return <label key={key} className={css.filters}>
            <input type="checkbox" checked={isChecked} disabled={loading || (!isChecked && checked.length >= 50)} onChange={event => setChecked(previous => event.target.checked ? [...previous, key] : previous.filter(id => id !== key))} />
            <span><strong>{item.title}</strong> · {t(CATEGORY_KEYS[item.category])}{item.expression ? ` · ${item.expression.slice(0, 60)}` : ''}{item.alreadySaved ? ` (${t('wordsAlreadySaved')})` : ''}</span>
          </label>
        })}
        <Button size="sm" variant="primary" disabled={busy || loading || !checked.length} onClick={() => void importSelected()}>{t('mathNoteImportSelected')} ({checked.length})</Button>
      </div>}
    </div>
  </details>
}
