/** Sidebar material selection defers the learning-mode decision until a lesson is chosen. */
import { useEffect, useRef, useState } from 'react'
import { Button, SegmentedControl } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type { StudentSessionId } from '../types.ts'
import type { TutoringSelection } from '../tutoring/schema.ts'
import type { KnowledgeGeneration } from '../knowledge/schema.ts'
import { audioBelongsToLesson } from '../knowledge/audio-schema.ts'
import { knowledgeAddress } from './resource.ts'
import { mistakeAddress } from './mistakes-resource.ts'
import { requestKnowledgeSection } from './knowledge-intent.ts'
import { matchesListeningResume } from './listening-recovery.ts'
import { readListeningResume, removeListeningResume } from './listening-resume.ts'
import type { TranscriptSummary } from '../knowledge/schema.ts'
import type { Translate } from './locales.ts'
import css from './workbench.module.css'

const choices = { passage: 'learningPassage', audio: 'learningAudio', mistake: 'learningMistake' } as const
function transcriptLabel(summary: TranscriptSummary | undefined, t: Translate): string {
  if (!summary || summary.state === 'none') return t('listeningTranscriptMissing')
  if (summary.state === 'draft') return t('listeningTranscriptDraft')
  if (summary.state === 'stale') return t('listeningTranscriptStale')
  return t('listeningTranscriptReady').replace('{n}', String(summary.segments))
}
export function LearningPanel({ sessionId, workspace, visible, useResource, startTutoring, submitCourse, openKnowledge, openCourse, openKnowledgeLesson, done, notify, working, t }: Pick<PropsRuntime<'student.desk'>, 'sessionId' | 'workspace' | 'visible' | 'useResource'> & {
  startTutoring(sessionId: StudentSessionId, selection: TutoringSelection, requestId: string): Promise<void>
  submitCourse(sessionId: StudentSessionId, selection: KnowledgeGeneration, requestId: string): Promise<void>
  openKnowledge(): void; openCourse(id: string): void; openKnowledgeLesson?(sessionId: StudentSessionId, bookId: string, lessonId: string, audioId?: string): void; done(): void; notify(message: string, success: boolean): void
  working: boolean; t: Translate
}) {
  const [kind, setKind] = useState<'passage' | 'audio' | 'mistake'>('passage')
  const [bookId, setBookId] = useState(''), [lessonId, setLessonId] = useState(''), [generation, setGeneration] = useState(false)
  const [query, setQuery] = useState(''), [subject, setSubject] = useState('all')
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [refresh, setRefresh] = useState(0), [busy, setBusy] = useState(false), [error, setError] = useState('')
  const lock = useRef(false), request = useRef<{ key: string; id: string } | undefined>(undefined)
  const catalog = useResource<'student-knowledge'>(visible && kind !== 'mistake' ? knowledgeAddress(sessionId, { kind: 'catalog' }, refresh) : '')
  const mistakes = useResource<'student-mistakes'>(visible && kind === 'mistake' ? mistakeAddress(sessionId, refresh) : '')
  const books = catalog.value?.kind === 'catalog' ? catalog.value.books.filter(item => item.book.enabled !== false) : []
  const book = books.find(item => item.book.id === bookId)
  const lesson = book?.index?.lessons.find(item => item.id === lessonId)
  const resource = kind === 'mistake' ? mistakes : catalog
  const disabled = busy || working || resource.status !== 'live'
  const valid = book?.indexState === 'current' && !!lesson && lesson.pageIds.every(id => book.pages.some(page => page.id === id && page.status === 'confirmed' && page.hasContent))
  const selection = book?.index && lesson ? { bookId, lessonId, indexSha256: book.index.review.candidateSha256 } : undefined
  const key = JSON.stringify([bookId, lessonId])
  const search = query.trim().toLocaleLowerCase()
  const matches = (text: string, value: string) => (subject === 'all' || subject === value) && text.toLocaleLowerCase().includes(search)
  async function start(value: TutoringSelection | KnowledgeGeneration) {
    if (lock.current) return
    lock.current = true; setBusy(true); setError('')
    const signature = JSON.stringify(value)
    if (request.current?.key !== signature) request.current = { key: signature, id: crypto.randomUUID() }
    try {
      if (!('kind' in value)) await submitCourse(sessionId, value, request.current.id)
      else await startTutoring(sessionId, value, request.current.id)
      request.current = undefined; notify(t('wbSent'), true); done()
    } catch (reason) { setError(reason instanceof Error ? reason.message : t('menuUnavailable')) }
    finally { lock.current = false; setBusy(false) }
  }
  const resume = readListeningResume(sessionId, workspace)
  const audio = (kind === 'audio' || resume) ? books.flatMap(item => item.indexState === 'current' ? (item.audio ?? []).flatMap(recording => {
    const summary = item.transcripts?.[recording.id]
    return item.index!.lessons.filter(row => row.pageIds.every(id => item.pages.some(page => page.id === id && page.status === 'confirmed' && page.hasContent)) && audioBelongsToLesson(recording, row)).map(row => ({
      recording, row, book: item, summary,
      resume: resume && summary?.state === 'reviewed' && matchesListeningResume(resume, {
        bookId: item.book.id, lessonId: row.id, indexSha256: item.index!.review.candidateSha256,
        audioId: recording.id, sha256: recording.sha256, revision: summary.revision, total: summary.segments,
      }) ? resume : undefined,
    }))
  }) : []) : []
  useEffect(() => {
    if (resume && catalog.status === 'live' && catalog.value?.kind === 'catalog' && !audio.some(item => item.resume)) removeListeningResume(resume)
  }, [catalog.value, catalog.status, resume?.updatedAt])
  const mistakeRows = mistakes.value?.rows ?? []
  const batchSubjectById = new Map<string, string>()
  if (kind === 'mistake') {
    for (const row of mistakeRows) {
      if (row.value && 'subject' in row.value) batchSubjectById.set(row.value.id, row.value.subject)
    }
  }
  const questions = kind === 'mistake'
    ? mistakeRows
      .flatMap(row => row.value && 'stem' in row.value && row.value.confirmed ? [{ question: row.value, revision: row.revision }] : [])
      .filter(({ question }) => matches(question.number + ' ' + question.stem, batchSubjectById.get(question.batchId) ?? ''))
      .sort((a, b) => b.revision - a.revision)
    : []
  return <div className={css.stack}>
    <header className={css.between}><Button size="sm" variant="ghost" disabled={busy} onClick={() => {
      setError('')
      if (generation) setGeneration(false)
      else if (lessonId) setLessonId('')
      else if (bookId) setBookId('')
      else done()
    }}>{t('wbBack')}</Button><h2>{t(generation ? 'wbGenerate' : lesson ? 'wbMode' : book ? 'wbSelectLesson' : 'wbSelf')}</h2></header>
    {error && <p role="alert">{error}</p>}
    {resource.failure && <p role="alert">{resource.failure.message}</p>}
    {resource.status !== 'live' && resource.status !== 'failed' && <div className={css.loading} aria-busy="true" aria-label={t('menuLoading')}><span /></div>}
    {!bookId && <>
      <SegmentedControl id="workbench-materials" label={t('wbMaterials')} value={kind} onChange={value => { setKind(value); setQuery(''); setSubject('all'); setError('') }} options={Object.entries(choices).map(([value, label]) => ({ value: value as typeof kind, label: t(label) }))} />
      <input type="search" className={css.input} aria-label={t('learningFilter')} placeholder={t('learningFilter')} value={query} onChange={event => setQuery(event.target.value)} />
      <div className={css.filters} role="group" aria-label={t('wbFilters')}>{(['all', 'chinese', 'math', 'english'] as const).map(value => <Button key={value} size="sm" variant={subject === value ? 'primary' : 'ghost'} aria-pressed={subject === value} onClick={() => setSubject(value)}>{t(value === 'all' ? 'wbAll' : value)}</Button>)}</div>
      {kind === 'passage' && books.filter(item => matches(item.book.title + ' ' + item.index?.lessons.map(row => row.title).join(' '), item.book.subject)).map(item => <Button key={item.book.id} variant="outline" className={css.choice} onClick={() => setBookId(item.book.id)}><strong>{item.book.title}</strong>{item.indexState !== 'current' && <small>{t('wbStale')}</small>}</Button>)}
      {kind === 'audio' && audio.some(item => !item.summary || item.summary.state !== 'reviewed') && <p className={css.notice} role="status">{t('listeningPendingBanner').replace('{n}', String(audio.filter(item => !item.summary || item.summary.state !== 'reviewed').length))}</p>}
      {kind === 'audio' && audio.filter(item => matches(item.book.book.title + item.row.title + item.recording.title, item.book.book.subject)).map(({ book: item, row, recording, summary, resume }) => <article className={css.card} key={recording.id + row.id}><h3>{recording.title}</h3><p>{item.book.title} · {row.title} · {t(item.book.subject)}</p>
        <small className={css.muted}>{transcriptLabel(summary, t)}{resume ? ' · ' + t('listeningResume').replace('{n}', String(resume.index + 1)) : ''}</small>
        {(!summary || summary.state !== 'reviewed') && <small className={css.muted}>{t('listeningWhole')}</small>}
        <div className={css.between}><Button size="sm" disabled={disabled} onClick={() => void start({ kind: 'audio', bookId: item.book.id, lessonId: row.id, indexSha256: item.index!.review.candidateSha256, audioId: recording.id, sha256: recording.sha256 })}>{t('listeningStart')}</Button>
          {openKnowledgeLesson && <Button size="sm" variant="ghost" onClick={() => openKnowledgeLesson(sessionId, item.book.id, row.id, recording.id)}>{t('listeningReviewSentences')}</Button>}</div>
      </article>)}
      {kind === 'mistake' && questions.map(({ question, revision }) => <article className={css.card} key={question.id}><h3>{question.number}</h3><p>{question.stem}</p><Button size="sm" disabled={disabled} onClick={() => void start({ kind: 'mistake', mistakeId: question.id, revision })}>{t('learningMistake')}</Button></article>)}
      {resource.status === 'live' && (kind === 'passage' ? !books.some(item => matches(item.book.title + ' ' + item.index?.lessons.map(row => row.title).join(' '), item.book.subject)) : kind === 'audio' ? !audio.some(item => matches(item.book.book.title + item.row.title + item.recording.title, item.book.book.subject)) : !questions.length) && <div className={css.section}><p>{t(search ? 'learningNoMatch' : 'learningEmpty')}</p>{!search && <Button size="sm" variant="primary" onClick={() => { if (kind === 'passage') requestKnowledgeSection('manage'); else if (kind === 'mistake') requestKnowledgeSection('mistakes'); else requestKnowledgeSection('shelf'); openKnowledge() }}>{t(kind === 'passage' ? 'listeningOpenManage' : 'wbManage')}</Button>}</div>}
    </>}
    {bookId && !lessonId && <>
      <h3>{book?.book.title}</h3>
      {book?.indexState === 'current' ? book.index!.lessons.filter(row => !row.supplemental).map(row => <Button key={row.id} variant="outline" className={css.choice} onClick={() => setLessonId(row.id)}>{row.title}</Button>) : <p role="status">{t('wbStale')}</p>}
    </>}
    {lessonId && <>
      <p className={css.muted}>{book?.book.title}</p><h3>{lesson?.title}</h3>
      {!valid && <p role="status">{t('wbStale')}</p>}
      {generation ? <form className={css.form} onSubmit={event => { event.preventDefault(); if (valid && selection) void start({ bookId, indexSha256: selection.indexSha256, target: { lessonId }, mode: 'course', ...(drafts[key]?.trim() ? { requirement: drafts[key].trim() } : {}) }) }}>
        <label>{t('teachingRequest')}<textarea maxLength={2000} value={drafts[key] ?? ''} onChange={event => setDrafts(previous => ({ ...previous, [key]: event.target.value }))} /></label>
        <Button variant="primary" type="submit" disabled={disabled || !valid}>{t('wbSubmitCourse')}</Button>
      </form> : <div className={css.stack}>
        <Button className={css.choice + ' ' + css.choiceRecommended} variant="outline" disabled={disabled || !valid} onClick={() => { if (selection) void start({ kind: 'passage', ...selection }) }}><span className={css.badge}>{t('wbRecommended')}</span><strong>{t('wbInteractive')}</strong><small>{t('wbInteractiveHelpDetail')}</small></Button>
        {(book?.book.subject === 'english' || book?.book.subject === 'chinese') && valid && lesson && !lesson.supplemental && lesson.pageIds.length > 0 && lesson.pageIds.length <= 20 && <section aria-label={t(book.book.subject === 'chinese' ? 'chineseRoleplay' : 'roleplay')}><h3>{t(book.book.subject === 'chinese' ? 'chineseRoleplay' : 'roleplay')}</h3>{(['script', 'blind'] as const).map(mode => <Button key={mode} variant="outline" disabled={disabled} onClick={() => { if (selection) void start({ kind: 'roleplay', mode, ...selection }) }}>{t(book.book.subject === 'chinese' ? (mode === 'script' ? 'chineseRoleplayScript' : 'chineseRoleplayBlind') : (mode === 'script' ? 'roleplayScript' : 'roleplayBlind'))}</Button>)}</section>}
        {book?.book.subject === 'english' && valid && lesson && !lesson.supplemental && lesson.pageIds.length > 0 && lesson.pageIds.length <= 20 && <div className={css.filters}>
          <Button variant="outline" disabled={disabled} onClick={() => { if (selection) void start({ kind: 'recitation', ...selection }) }}>{t('englishReciteAction')}</Button>
          <Button variant="outline" disabled={disabled} onClick={() => { if (selection) void start({ kind: 'writing', ...selection }) }}>{t('englishWritingAction')}</Button>
        </div>}
        {book?.book.subject === 'chinese' && valid && lesson && !lesson.supplemental && lesson.pageIds.length > 0 && lesson.pageIds.length <= 20 && <div className={css.filters}>
          <Button variant="outline" disabled={disabled} onClick={() => { if (selection) void start({ kind: 'recitation', ...selection }) }}>{t('chineseReciteAction')}</Button>
          <Button variant="outline" disabled={disabled} onClick={() => { if (selection) void start({ kind: 'writing', ...selection }) }}>{t('chineseWritingAction')}</Button>
        </div>}
        {book?.book.subject === 'math' && valid && lesson && !lesson.supplemental && lesson.pageIds.length > 0 && lesson.pageIds.length <= 20 && <div className={css.filters}>
          <Button variant="outline" disabled={disabled} onClick={() => { if (selection) void start({ kind: 'math-example', ...selection }) }}>{t('mathExampleAction')}</Button>
          <Button variant="outline" disabled={disabled} onClick={() => { if (selection) void start({ kind: 'math-variant', ...selection }) }}>{t('mathVariantAction')}</Button>
        </div>}
        <Button className={css.choice} variant="outline" disabled={disabled || !valid} onClick={() => setGeneration(true)}><strong>{t('wbGenerate')}</strong><small>{t('wbGenerateHelpDetail')}</small></Button>
      </div>}
      {!!book?.courses?.some(course => course.chapterId === lessonId) && <section className={css.stack}><h3>{t('wbExisting')}</h3>{book.courses.filter(course => course.chapterId === lessonId).map(course => <Button key={course.id} variant="ghost" onClick={() => openCourse(course.id)}>{course.title}</Button>)}</section>}
    </>}
    <footer className={css.between}><Button size="sm" variant="ghost" disabled={busy} onClick={() => { setRefresh(value => value + 1); setError('') }}>{t('wbRefresh')}</Button><Button size="sm" variant="ghost" onClick={openKnowledge}>{t('wbManage')}</Button></footer>
  </div>
}
