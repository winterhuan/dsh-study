/** Shared textbook candidate importer and compact filter/action controls for subject notebook panels. */
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { KnowledgeBook } from '../knowledge/schema.ts'
import type { Translate } from './locales.ts'
import css from './workbench.module.css'

/** Minimal candidate shape extracted from a textbook for batch import. */
export interface ImportCandidate { alreadySaved?: boolean | undefined }

/** Parameterized textbook extraction and batch-import dialog shared across subject notebooks. */
export function NotebookImporter<Candidate extends ImportCandidate>({
  books, subject, busy, shell, hideWhenEmpty, requireBookChoice, closeOnSave, countStyle = 'dot',
  keyOf, extract, save, onImported, renderCandidate, labels, t,
}: {
  books: KnowledgeBook[] | undefined; subject: 'chinese' | 'math' | 'english'; busy: boolean; shell: 'toggle' | 'details'
  hideWhenEmpty?: boolean; requireBookChoice?: boolean; closeOnSave?: boolean; countStyle?: 'dot' | 'parens'
  keyOf: (c: Candidate) => string
  extract: (bookId: string, lessonId?: string) => Promise<Candidate[]>
  save: (items: Candidate[], requestId: string) => Promise<void>
  onImported: () => void
  renderCandidate: (c: Candidate, ctx: { checked: boolean; disabled: boolean; toggle: (next: boolean) => void; update: (patch: Partial<Candidate>) => void }) => ReactNode
  labels: { title: string; help: string; bookLabel: string; extract: string; empty: string; importSelected: string; errorFallback?: string }
  t: Translate
}) {
  const available = books?.filter(book => book.book.subject === subject && book.book.enabled !== false && book.indexState === 'current') ?? []
  const [open, setOpen] = useState(false), [bookId, setBookId] = useState(''), [lessonId, setLessonId] = useState('')
  const [candidates, setCandidates] = useState<(Candidate & { checked: boolean })[]>([]), [extracted, setExtracted] = useState(false)
  const [working, setWorking] = useState(false), [error, setError] = useState('')
  const generation = useRef(0), receipt = useRef<{ key: string; id: string } | undefined>(undefined)
  useEffect(() => () => { generation.current++ }, [])

  if (hideWhenEmpty && !available.length) return null
  const book = available.find(item => item.book.id === bookId) ?? (requireBookChoice ? undefined : available[0])
  const lessons = book?.index?.lessons ?? []
  const selected = candidates.filter(item => item.checked)
  const reset = () => { generation.current++; setCandidates([]); setExtracted(false); setWorking(false); setError(''); receipt.current = undefined }

  async function runExtract() {
    if (!book || working) return
    const version = ++generation.current
    setWorking(true); setError(''); setExtracted(false)
    try {
      const list = await extract(book.book.id, lessonId || undefined)
      if (generation.current !== version) return
      let autoCount = 0
      setCandidates(list.map(item => ({ ...item, checked: !item.alreadySaved && autoCount++ < 50 })))
      setExtracted(true); receipt.current = undefined
    } catch (reason) { if (generation.current === version) setError(reason instanceof Error ? reason.message : (labels.errorFallback ?? t('wordsStale'))) }
    finally { if (generation.current === version) setWorking(false) }
  }

  async function runSave() {
    if (working || !selected.length || selected.length > 50) return
    const items = selected.slice(0, 50), key = JSON.stringify(items), version = generation.current
    if (receipt.current?.key !== key) receipt.current = { key, id: crypto.randomUUID() }
    setWorking(true); setError('')
    try {
      await save(items, receipt.current.id)
      if (generation.current !== version) return
      receipt.current = undefined
      if (closeOnSave) { setCandidates([]); setExtracted(false); setOpen(false) }
      else setCandidates(prev => prev.map(item => item.checked ? { ...item, checked: false, alreadySaved: true } : item))
      onImported()
    } catch (reason) { if (generation.current === version) setError(reason instanceof Error ? reason.message : t('wordsStale')) }
    finally { if (generation.current === version) setWorking(false) }
  }

  const bookSelect = <select className={requireBookChoice ? undefined : css.input} aria-label={requireBookChoice ? undefined : labels.bookLabel} value={book?.book.id ?? ''} disabled={working} onChange={e => { reset(); setBookId(e.target.value); setLessonId('') }}>{requireBookChoice && <option value="">{t('wordsChooseBook')}</option>}{available.map(item => <option key={item.book.id} value={item.book.id}>{item.book.title}</option>)}</select>
  const lessonSelect = <select className={requireBookChoice ? undefined : css.input} aria-label={requireBookChoice ? undefined : t('wordsImportLesson')} value={lessonId} disabled={working} onChange={e => { reset(); setLessonId(e.target.value) }}><option value="">{t('wordsAllLessons')}</option>{lessons.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}</select>
  const extractBtn = <Button size="sm" variant="outline" disabled={working || busy || !book} onClick={() => void runExtract()}>{labels.extract}</Button>
  const body = <>
    <p className={css.muted}>{labels.help}</p>
    {requireBookChoice ? <><label>{labels.bookLabel}{bookSelect}</label><label>{t('wordsImportLesson')}{lessonSelect}</label><div>{extractBtn}</div></> : <div className={css.filters}>{bookSelect}{lessonSelect}{extractBtn}</div>}
    {error && <p role="alert" className={requireBookChoice ? css.notice : undefined}>{error}</p>}
    {extracted && !candidates.length && <p className={css.notice} role="status">{labels.empty}</p>}
    {candidates.length > 0 && <div className={css.stack}>
      {candidates.map((item, index) => <Fragment key={keyOf(item)}>{renderCandidate(item, {
        checked: item.checked,
        disabled: working || (!item.checked && selected.length >= 50),
        toggle: next => setCandidates(prev => prev.map((v, at) => at === index ? { ...v, checked: next } : v)),
        update: patch => setCandidates(prev => prev.map((v, at) => at === index ? { ...v, ...patch } : v)),
      })}</Fragment>)}
      <Button size="sm" variant="primary" disabled={working || busy || !selected.length} onClick={() => void runSave()}>{countStyle === 'parens' ? `${labels.importSelected} (${selected.length})` : `${labels.importSelected} · ${selected.length}`}</Button>
    </div>}
  </>
  return shell === 'toggle'
    ? <section className={css.section}><Button size="sm" variant="outline" disabled={busy || working} onClick={() => setOpen(v => !v)}>{labels.title}</Button>{open && <div className={css.card}>{body}</div>}</section>
    : <details className={css.card} {...(closeOnSave ? { open, onToggle: e => setOpen(e.currentTarget.open) } : {})}><summary>{labels.title}</summary><div className={requireBookChoice ? css.form : css.stack}>{body}</div></details>
}

/** Shared textbook and lesson filter select pair for notebook panels. */
export function NotebookBookLessonFilters({ bookOptions, lessonOptions, bookFilter, lessonFilter, onBookChange, onLessonChange, t, className }: {
  bookOptions: readonly (readonly [string, string])[]; lessonOptions: readonly (readonly [string, string])[]
  bookFilter: string; lessonFilter: string; onBookChange: (bookId: string) => void; onLessonChange: (lessonId: string) => void; t: Translate; className?: string
}) {
  if (!bookOptions.length) return null
  return <>
    <select className={className} aria-label={t('wordsBookFilter')} value={bookFilter} onChange={e => onBookChange(e.target.value)}><option value="all">{t('wordsAllBooks')}</option>{bookOptions.map(([id, title]) => <option key={id} value={id}>{title}</option>)}</select>
    <select className={className} aria-label={t('wordsLessonFilter')} value={lessonFilter} onChange={e => onLessonChange(e.target.value)}><option value="all">{t('wordsAllLessons')}</option>{lessonOptions.map(([id, title]) => <option key={id} value={id}>{title}</option>)}</select>
  </>
}

/** Inline two-step delete confirmation button pair for notebook entries. */
export function NotebookRemoveButton({ confirming, busy, confirmVariant = 'primary', onRequest, onConfirm, onCancel, t }: {
  confirming: boolean; busy: boolean; confirmVariant?: 'primary' | 'outline'; onRequest: () => void; onConfirm: () => void; onCancel: () => void; t: Translate
}) {
  return confirming
    ? <><Button size="sm" variant={confirmVariant} disabled={busy} onClick={onConfirm}>{t('wordsRemove')}</Button><Button size="sm" variant="ghost" disabled={busy} onClick={onCancel}>{t('wordsCancel')}</Button></>
    : <Button size="sm" variant="ghost" disabled={busy} onClick={onRequest}>{t('wordsRemove')}</Button>
}

/** Progressive list "Show more / Show all" footer shared across notebook panels. */
export function ProgressiveListFooter({ paged, t }: { paged: { hasMore: boolean; visibleCount: number; total: number; showMore: () => void; showAll: () => void }; t: Translate }) {
  if (!paged.hasMore) return null
  return <div className={css.filters}><Button size="sm" variant="outline" onClick={paged.showMore}>{t('listShowMore')} · {paged.visibleCount}/{paged.total}</Button><Button size="sm" variant="ghost" onClick={paged.showAll}>{t('listShowAll')}</Button></div>
}
