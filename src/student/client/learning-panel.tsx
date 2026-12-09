import { useRef, useState } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type { StudentSessionId } from '../types.ts'
import type { TutoringSelection } from '../tutoring/schema.ts'
import { audioBelongsToLesson } from '../knowledge/audio-schema.ts'
import { knowledgeAddress } from './resource.ts'
import { mistakeAddress } from './mistakes-resource.ts'
import type { Translate } from './locales.ts'
import css from './learning.module.css'

const choices = { passage: 'learningPassage', audio: 'learningAudio', mistake: 'learningMistake' } as const

/** Select verified material for an OpenMAIC tutoring turn in the current conversation. */
export function LearningPanel({ sessionId, visible, useResource, startTutoring, openKnowledge, t }: Pick<PropsRuntime<'student.desk'>, 'sessionId' | 'visible' | 'useResource'> & {
  startTutoring(sessionId: StudentSessionId, selection: TutoringSelection, requestId: string): Promise<void>
  openKnowledge(): void
  t: Translate
}) {
  const [mode, setMode] = useState<Exclude<TutoringSelection['kind'], 'mistakes'>>(), [selected, setSelected] = useState('')
  const [refresh, setRefresh] = useState(0), [busy, setBusy] = useState(false), [error, setError] = useState('')
  const lock = useRef(false)
  const request = useRef<{ key: string; id: string }>()
  const catalog = useResource<'student-knowledge'>(visible && mode && mode !== 'mistake' ? knowledgeAddress(sessionId, { kind: 'catalog' }, refresh) : '')
  const mistakes = useResource<'student-mistakes'>(visible && mode === 'mistake' ? mistakeAddress(sessionId, refresh) : '')
  const options: { key: string; title: string; selection: TutoringSelection }[] = []
  if (mode === 'mistake') {
    for (const row of mistakes.value?.rows ?? []) {
      if (!row.value || !('stem' in row.value) || !row.value.confirmed) continue
      options.push({ key: row.key, title: `${row.value.number} ${row.value.stem.slice(0, 100)}`.trim(), selection: { kind: 'mistake', mistakeId: row.value.id, revision: row.revision } })
    }
  } else if (catalog.value?.kind === 'catalog') {
    for (const { book, index, indexState, pages, audio } of catalog.value.books) {
      if (!index || indexState !== 'current' || book.enabled === false) continue
      for (const lesson of index.lessons) {
        if (lesson.supplemental || !lesson.pageIds.every(id => pages.some(page => page.id === id && page.status === 'confirmed' && page.hasContent))) continue
        const selection = { bookId: book.id, lessonId: lesson.id, indexSha256: index.review.candidateSha256 }
        if (mode === 'passage') options.push({ key: `${book.id}/${lesson.id}`, title: `${book.title} · ${lesson.title}`, selection: { kind: mode, ...selection } })
        if (mode === 'audio') for (const recording of audio ?? []) {
          if (audioBelongsToLesson(recording, lesson)) options.push({ key: recording.id, title: `${lesson.title} · ${recording.title}`, selection: { kind: mode, ...selection, audioId: recording.id, sha256: recording.sha256 } })
        }
      }
    }
  }
  const resource = mode === 'mistake' ? mistakes : catalog
  const choice = options.find(option => option.key === selected)
  async function start(selection: TutoringSelection) {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setError('')
    const key = JSON.stringify(selection)
    if (request.current?.key !== key) request.current = { key, id: crypto.randomUUID() }
    try {
      await startTutoring(sessionId, selection, request.current.id)
      request.current = undefined
      setMode(undefined)
      setSelected('')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('menuUnavailable'))
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  return <section className={css.panel} aria-label={t('learningTutoring')}>
    <div className={css.actions}>{(['passage', 'audio', 'mistake'] as const).map(kind => <Button key={kind} size="sm" disabled={busy} aria-pressed={mode === kind} variant={mode === kind ? 'primary' : 'outline'} onClick={() => { setMode(kind); setSelected(''); setError('') }}>{t(choices[kind])}</Button>)}</div>
    {mode && <div className={css.card}>
      <label>{t('learningChoose')}<select value={choice?.key ?? ''} disabled={busy} onChange={event => { setSelected(event.target.value); setError('') }}>
        <option value="">{t('learningChoose')}</option>
        {options.map(option => <option key={option.key} value={option.key}>{option.title}</option>)}
      </select></label>
      {choice && <Button size="sm" disabled={busy} onClick={() => void start(choice.selection)}>{t(busy ? 'learningStarting' : 'learningStart')}</Button>}
      {!options.length && resource.status === 'live' && <p>{t('learningEmpty')}</p>}
      {(error || resource.failure) && <p role="alert">{error || resource.failure?.message} <Button variant="outline" size="sm" onClick={() => { setError(''); setRefresh(value => value + 1) }}>{t('learningRefresh')}</Button></p>}
      <Button size="sm" variant="ghost" onClick={openKnowledge}>{t('contentChoose')}</Button>
    </div>}
  </section>
}
