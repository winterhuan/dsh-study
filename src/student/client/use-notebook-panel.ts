/** Shared state, catalog lookup, CAS mutation, and tutoring dispatch hook for subject notebook panels. */
import { useEffect, useRef, useState } from 'react'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import { currentSource, lessonSource } from '../notebooks/sources.ts'
import type { StudentSessionId, TutoringSelection } from '../types.ts'
import { knowledgeAddress } from './resource.ts'
import type { Translate } from './locales.ts'
import css from './workbench.module.css'

/** Minimal source reference stored on notebook panel entries. */
export interface PanelSourceRef {
  bookId: string
  lessonId: string
  pageId: string
  contentSha256: string
  indexSha256?: string | undefined
}

/** Minimal entry shape rendered in Vocabulary, Chinese Wordbook, and Math Notebook panels. */
export interface PanelNotebookEntry<Source extends PanelSourceRef = PanelSourceRef> {
  id: string
  revision: number
  sources: Source[]
}

/** Shared localization keys for notebook learning status badges. */
export const NOTEBOOK_STATUS_BADGES = {
  unknown: 'wordsUnknown',
  weak: 'wordsWeak',
  assisted: 'wordsAssisted',
  uncertain: 'wordsUncertain',
  review: 'wordsReview',
  progress: 'wordsProgress',
  stable: 'wordsStable',
} as const

/** CSS tone class for a notebook entry's descriptive learning status badge. */
export function notebookBadgeTone(status: string): string {
  return status === 'weak' ? css.badgeError
    : status === 'assisted' || status === 'uncertain' || status === 'review' ? css.badgeWarn
      : status === 'stable' ? css.badgeSuccess
        : status === 'progress' ? css.badgeInfo
          : ''
}

/** Manage list loading, catalog source matching, selection grouping, CAS mutations, and practice dispatch for one notebook panel. */
export function useNotebookPanel<Source extends PanelSourceRef, Entry extends PanelNotebookEntry<Source>>(options: {
  subject: 'english' | 'chinese' | 'math'
  useResource: PropsRuntime<'student.desk'>['useResource']
  sessionId: StudentSessionId
  visible: boolean
  active: boolean
  emptyFallbackKey: 'wordsEmpty' | 'zhWordsEmpty' | 'mathNoteEmpty'
  listEntries: () => Promise<Entry[]>
  updateEntry: (entry: Entry, requestId: string) => Promise<Entry | undefined>
  removeEntry: (entry: Entry, requestId: string) => Promise<void>
  startTutoring?: ((sessionId: StudentSessionId, selection: TutoringSelection, requestId: string) => Promise<void>) | undefined
  notify: (message: string, success: boolean) => void
  t: Translate
}) {
  const { subject, useResource, sessionId, visible, active, emptyFallbackKey, listEntries, updateEntry, removeEntry, startTutoring, notify, t } = options
  const [entries, setEntries] = useState<Entry[]>([])
  const [refresh, setRefresh] = useState(0)
  const [query, setQuery] = useState('')
  const [bookFilter, setBookFilter] = useState('all')
  const [lessonFilter, setLessonFilter] = useState('all')
  const [selected, setSelected] = useState<string[]>([])
  const [editing, setEditing] = useState<string>()
  const [removing, setRemoving] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const requests = useRef(new Map<string, string>())
  const practice = useRef<{ key: string; id: string } | undefined>(undefined)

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

  function requestId(key: string): string {
    if (!requests.current.has(key)) requests.current.set(key, crypto.randomUUID())
    return requests.current.get(key)!
  }

  function isCurrentSource(source: Source): boolean {
    return !!currentSource(books, subject, source)
  }

  function sourceOf(entry: Entry) {
    const preferred = entry.sources.find(source => (bookFilter === 'all' || source.bookId === bookFilter) && (lessonFilter === 'all' || source.lessonId === lessonFilter) && isCurrentSource(source))
      ?? entry.sources.find(source => (bookFilter === 'all' || source.bookId === bookFilter) && (lessonFilter === 'all' || source.lessonId === lessonFilter))
      ?? entry.sources.find(source => isCurrentSource(source))
      ?? entry.sources[0]!
    const book = books?.find(item => item.book.id === preferred.bookId)
    const lesson = book?.index?.lessons.find(item => item.id === preferred.lessonId)
    const resolved = lessonSource(books ?? [], subject, entry.sources, { bookId: preferred.bookId, lessonId: preferred.lessonId })
    return { source: (resolved ?? preferred) as Source, book, current: !!resolved, label: [book?.book.title ?? preferred.bookId, lesson?.title ?? preferred.lessonId].join(' · ') }
  }

  const bookOptions = [...new Map(entries.flatMap(entry => entry.sources.map(source => [source.bookId, books?.find(item => item.book.id === source.bookId)?.book.title ?? source.bookId] as const))).entries()]
  const lessonOptions = [...new Map(entries.flatMap(entry => entry.sources.filter(source => bookFilter === 'all' || source.bookId === bookFilter).map(source => {
    const book = books?.find(item => item.book.id === source.bookId)
    const lesson = book?.index?.lessons.find(item => item.id === source.lessonId)
    return [source.lessonId, lesson?.title ?? source.lessonId] as const
  }))).entries()]

  const chosen = entries.filter(entry => selected.includes(entry.id))
  const group = chosen.length ? sourceOf(chosen[0]!) : undefined
  const sameGroup = !!group && chosen.every(entry => entry.sources.some(source => source.bookId === group.source.bookId && source.lessonId === group.source.lessonId && isCurrentSource(source)))

  async function save(entry: Entry): Promise<void> {
    if (busy) return
    const key = `update:${entry.id}:${entry.revision}`
    setBusy(true); setError('')
    try {
      const updated = await updateEntry(entry, requestId(key))
      if (updated) setEntries(previous => previous.map(item => item.id === entry.id ? updated : item))
      requests.current.delete(key); setEditing(undefined); notify(t('wordsSave'), true)
    } catch (reason) { setError(reason instanceof Error ? reason.message : t('wordsStale')) }
    finally { setBusy(false) }
  }

  async function remove(entry: Entry): Promise<void> {
    if (busy) return
    const key = `remove:${entry.id}:${entry.revision}`
    setBusy(true); setError('')
    try {
      await removeEntry(entry, requestId(key))
      requests.current.delete(key)
      setEntries(previous => previous.filter(item => item.id !== entry.id))
      setSelected(previous => previous.filter(id => id !== entry.id))
      setRemoving(undefined)
      notify(t('wordsRemove'), true)
    } catch (reason) { setError(reason instanceof Error ? reason.message : t('wordsStale')) }
    finally { setBusy(false) }
  }

  async function practiceSelection(selection: TutoringSelection, clearSelection = false): Promise<void> {
    if (busy || !startTutoring) return
    const key = JSON.stringify(selection)
    if (practice.current?.key !== key) practice.current = { key, id: crypto.randomUUID() }
    setBusy(true); setError('')
    try {
      await startTutoring(sessionId, selection, practice.current.id)
      practice.current = undefined
      if (clearSelection) setSelected([])
      notify(t('wbSent'), true)
    } catch (reason) { setError(reason instanceof Error ? reason.message : t('wordsStale')) }
    finally { setBusy(false) }
  }

  return {
    entries, setEntries, refresh, setRefresh, query, setQuery, bookFilter, setBookFilter, lessonFilter, setLessonFilter,
    selected, setSelected, editing, setEditing, removing, setRemoving, busy, setBusy, error, setError,
    books, isCurrentSource, sourceOf, bookOptions, lessonOptions, chosen, group, sameGroup,
    save, remove, practiceSelection,
  }
}
