/** Shared state, catalog lookup, CAS mutation, and tutoring dispatch hook for subject notebook panels. */
import { useEffect, useRef, useState } from 'react'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import { currentSource, lessonSource } from '../notebooks/sources.ts'
import type { StudentSessionId, TutoringSelection } from '../types.ts'
import { knowledgeAddress } from './resource.ts'
import type { Translate } from './locales.ts'
import css from './workbench.module.css'

/** Minimal source reference stored on notebook panel entries. */
export interface PanelSourceRef { bookId: string; lessonId: string; pageId: string; contentSha256: string; indexSha256?: string | undefined }
/** Minimal entry shape rendered in Vocabulary, Chinese Wordbook, and Math Notebook panels. */
export interface PanelNotebookEntry<Source extends PanelSourceRef = PanelSourceRef> { id: string; revision: number; sources: Source[] }

/** Shared localization keys for notebook learning status badges. */
export const NOTEBOOK_STATUS_BADGES = { unknown: 'wordsUnknown', weak: 'wordsWeak', assisted: 'wordsAssisted', uncertain: 'wordsUncertain', review: 'wordsReview', progress: 'wordsProgress', stable: 'wordsStable' } as const

/** CSS tone class for a notebook entry's descriptive learning status badge. */
export function notebookBadgeTone(status: string): string {
  return status === 'weak' ? css.badgeError : status === 'assisted' || status === 'uncertain' || status === 'review' ? css.badgeWarn : status === 'stable' ? css.badgeSuccess : status === 'progress' ? css.badgeInfo : ''
}

/** Manage list loading, catalog source matching, filtering, selection grouping, CAS mutations, and practice dispatch for one notebook panel. */
export function useNotebookPanel<Source extends PanelSourceRef, Entry extends PanelNotebookEntry<Source>>(options: {
  subject: 'english' | 'chinese' | 'math'
  useResource: PropsRuntime<'student.desk'>['useResource']
  sessionId: StudentSessionId; visible: boolean; active: boolean
  emptyFallbackKey: 'wordsEmpty' | 'zhWordsEmpty' | 'mathNoteEmpty'
  searchText?: (entry: Entry) => string
  extraFilter?: (entry: Entry) => boolean
  listEntries: () => Promise<Entry[]>
  updateEntry: (entry: Entry, requestId: string) => Promise<Entry | undefined>
  removeEntry: (entry: Entry, requestId: string) => Promise<void>
  startTutoring?: ((sessionId: StudentSessionId, selection: TutoringSelection, requestId: string) => Promise<void>) | undefined
  notify: (message: string, success: boolean) => void
  t: Translate
}) {
  const { subject, useResource, sessionId, visible, active, emptyFallbackKey, searchText, extraFilter, listEntries, updateEntry, removeEntry, startTutoring, notify, t } = options
  const [entries, setEntries] = useState<Entry[]>([]), [refresh, setRefresh] = useState(0)
  const [query, setQuery] = useState(''), [bookFilter, setBookFilter] = useState('all'), [lessonFilter, setLessonFilter] = useState('all')
  const [selected, setSelected] = useState<string[]>([]), [editing, setEditing] = useState<string>(), [removing, setRemoving] = useState<string>()
  const [busy, setBusy] = useState(false), [error, setError] = useState('')
  const requests = useRef(new Map<string, string>()), practice = useRef<{ key: string; id: string } | undefined>(undefined)

  const catalog = useResource<'student-knowledge'>(visible && active ? knowledgeAddress(sessionId, { kind: 'catalog' }, refresh) : '')
  const books = catalog.value?.kind === 'catalog' ? catalog.value.books : undefined

  useEffect(() => {
    if (!visible || !active) return
    let alive = true
    setBusy(true); setError('')
    void listEntries()
      .then(next => { if (alive) setEntries(next) })
      .catch(reason => { if (alive) setError(reason instanceof Error ? reason.message : t(emptyFallbackKey)) })
      .finally(() => { if (alive) setBusy(false) })
    return () => { alive = false }
  }, [visible, active, refresh, sessionId])

  const requestId = (key: string) => { if (!requests.current.has(key)) requests.current.set(key, crypto.randomUUID()); return requests.current.get(key)! }
  const sourceIndexSha = (source: Source): string | false => currentSource(books, subject, source)?.source.indexSha256 ?? false
  const isCurrentSource = (source: Source): boolean => !!currentSource(books, subject, source)

  function sourceOf(entry: Entry) {
    const matchFilter = (source: Source) => (bookFilter === 'all' || source.bookId === bookFilter) && (lessonFilter === 'all' || source.lessonId === lessonFilter)
    const preferred = entry.sources.find(s => matchFilter(s) && isCurrentSource(s)) ?? entry.sources.find(matchFilter) ?? entry.sources.find(isCurrentSource) ?? entry.sources[0]!
    const book = books?.find(item => item.book.id === preferred.bookId)
    const lesson = book?.index?.lessons.find(item => item.id === preferred.lessonId)
    const resolved = lessonSource(books ?? [], subject, entry.sources, { bookId: preferred.bookId, lessonId: preferred.lessonId })
    return { source: (resolved ?? preferred) as Source, book, current: !!resolved, label: [book?.book.title ?? preferred.bookId, lesson?.title ?? preferred.lessonId].join(' · ') }
  }

  const bookOptions = [...new Map(entries.flatMap(entry => entry.sources.map(s => [s.bookId, books?.find(item => item.book.id === s.bookId)?.book.title ?? s.bookId] as const))).entries()]
  const lessonOptions = [...new Map(entries.flatMap(entry => entry.sources.filter(s => bookFilter === 'all' || s.bookId === bookFilter).map(s => {
    const lesson = books?.find(item => item.book.id === s.bookId)?.index?.lessons.find(item => item.id === s.lessonId)
    return [s.lessonId, lesson?.title ?? s.lessonId] as const
  }))).entries()]

  const needle = query.trim().toLocaleLowerCase()
  const shown = entries.filter(entry =>
    (!extraFilter || extraFilter(entry))
    && (!needle || !searchText || searchText(entry).toLocaleLowerCase().includes(needle))
    && (bookFilter === 'all' || entry.sources.some(s => s.bookId === bookFilter))
    && (lessonFilter === 'all' || entry.sources.some(s => (bookFilter === 'all' || s.bookId === bookFilter) && s.lessonId === lessonFilter)))

  const chosen = entries.filter(entry => selected.includes(entry.id))
  const group = chosen.length ? sourceOf(chosen[0]!) : undefined
  const matchesGroup = (entry: Entry) => !group || entry.sources.some(s => s.bookId === group.source.bookId && s.lessonId === group.source.lessonId && isCurrentSource(s))
  const sameGroup = !!group && chosen.every(matchesGroup)

  function canCheck(entry: Entry, info = sourceOf(entry), requireIndexSha = false): boolean {
    const isSelected = selected.includes(entry.id)
    if (requireIndexSha) return info.current && !!info.source.indexSha256 && (!selected.length || isSelected || (selected.length < 10 && matchesGroup(entry)))
    return isSelected || (selected.length < 10 && info.current && matchesGroup(entry))
  }
  const toggleSelected = (id: string, checked: boolean) => setSelected(prev => checked ? [...prev, id] : prev.filter(item => item !== id))

  async function runBusy(work: () => Promise<void>): Promise<void> {
    if (busy) return
    setBusy(true); setError('')
    try { await work() } catch (reason) { setError(reason instanceof Error ? reason.message : t('wordsStale')) }
    finally { setBusy(false) }
  }
  const save = (entry: Entry) => runBusy(async () => {
    const key = `update:${entry.id}:${entry.revision}`
    const updated = await updateEntry(entry, requestId(key))
    if (updated) setEntries(prev => prev.map(item => item.id === entry.id ? updated : item))
    requests.current.delete(key); setEditing(undefined); notify(t('wordsSave'), true)
  })
  const remove = (entry: Entry) => runBusy(async () => {
    const key = `remove:${entry.id}:${entry.revision}`
    await removeEntry(entry, requestId(key))
    requests.current.delete(key)
    setEntries(prev => prev.filter(item => item.id !== entry.id))
    setSelected(prev => prev.filter(id => id !== entry.id))
    setRemoving(undefined); notify(t('wordsRemove'), true)
  })
  const practiceSelection = (selection: TutoringSelection, clearSelection = false) => startTutoring ? runBusy(async () => {
    const key = JSON.stringify(selection)
    if (practice.current?.key !== key) practice.current = { key, id: crypto.randomUUID() }
    await startTutoring(sessionId, selection, practice.current.id)
    practice.current = undefined
    if (clearSelection) setSelected([])
    notify(t('wbSent'), true)
  }) : Promise.resolve()

  return {
    entries, shown, setEntries, refresh, setRefresh, query, setQuery, bookFilter, setBookFilter, lessonFilter, setLessonFilter,
    selected, setSelected, toggleSelected, canCheck, editing, setEditing, removing, setRemoving, busy, setBusy, error, setError,
    books, sourceIndexSha, isCurrentSource, sourceOf, bookOptions, lessonOptions, chosen, group, sameGroup,
    save, remove, practiceSelection,
  }
}
