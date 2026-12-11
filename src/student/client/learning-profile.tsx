/** Dossier presentation keeps judgments, original evidence and parent observations distinct. */
import { WeeklyReview } from './weekly-review.tsx'
import { useRef, useState } from 'react'
import { Button, SegmentedControl } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PersonalProfile, ProfileCommand, LearningProfileView, LearningTopic, LearningStatus } from '../profile/schema.ts'
import type { StudentSessionId } from '../types.ts'
import type { Translate } from './locales.ts'
import css from './workbench.module.css'

export interface ProfileActions {
  update(sessionId: StudentSessionId, command: ProfileCommand): Promise<PersonalProfile>
  openSession(sessionId: StudentSessionId): Promise<void>
}
const statusKeys = { unknown: 'wbUnknown', weak: 'wbWeak', assisted: 'wbAssisted', uncertain: 'wbUncertain', progress: 'wbProgressState', stable: 'wbStable', review: 'wbReview' } as const
export function statusLabel(status: LearningStatus, t: Translate): string { return t(statusKeys[status]) }

export function LearningProfile({ sessionId, data, available, actions, topicId, courseId = '', evidenceId = '', selectTopic, page, setPage, practice, openCourse, openExamAttempt, notify, t }: {
  sessionId: StudentSessionId; data: LearningProfileView | undefined; available: boolean; actions: ProfileActions
  topicId: string; courseId?: string; evidenceId?: string; selectTopic(id: string): void; page: number; setPage(page: number): void
  practice(topic: LearningTopic): Promise<void>; openCourse(id: string): void; openExamAttempt?(sessionId: StudentSessionId, attemptId: string): void; notify(message: string, success: boolean): void; t: Translate
}) {
  const [tab, setTab] = useState<'knowledge' | 'records' | 'basic' | 'weekly'>('knowledge'), [subject, setSubject] = useState('all')
  const [draft, setDraft] = useState<{ fields: PersonalProfile['fields']; revision: number } | undefined>(undefined)
  const [saved, setSaved] = useState<PersonalProfile | undefined>(undefined), [note, setNote] = useState('')
  const noteRequest = useRef<{ text: string; id: string } | undefined>(undefined)
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), lock = useRef(false)
  if (!data) return <div className={css.loading} aria-busy="true" aria-label={t('wbProfile')}><span /></div>
  const profile = saved && saved.revision > data.profile.revision ? saved : data.profile
  const fields = draft?.fields ?? profile.fields
  const topic = data.topics.find(item => item.id === topicId)
  const conflict = draft && draft.revision !== profile.revision
  async function run(action: () => Promise<void>) {
    if (lock.current) return
    lock.current = true; setBusy(true); setError('')
    try { await action() } catch (reason) { setError(reason instanceof Error ? reason.message : t('wbProfileFailed')) }
    finally { lock.current = false; setBusy(false) }
  }
  return <div className={css.stack}>
    <SegmentedControl id="learning-profile-tabs" label={t('wbProfile')} value={courseId || evidenceId ? 'records' : topicId ? 'knowledge' : tab} onChange={value => { setTab(value); selectTopic(''); setPage(0) }} options={[{ value: 'knowledge', label: t('wbTopics') }, { value: 'records', label: t('wbRecords') }, { value: 'basic', label: t('wbBasic') }, { value: 'weekly', label: t('wkTab') }]} />
    {error && <p role="alert">{error}</p>}
    {tab === 'weekly' && !topicId && !courseId && !evidenceId && data.weekly && <WeeklyReview review={data.weekly} partial={data.partial} available={available && !busy} t={t} practice={topic => { void run(() => practice(topic)) }} open={row => row.courseId ? openCourse(row.courseId) : void run(() => actions.openSession(row.sessionId))} />}
    {tab === 'basic' && !topicId && !courseId && !evidenceId ? <>
      <form className={css.form} onSubmit={event => { event.preventDefault(); void run(async () => {
        const result = await actions.update(sessionId, { action: 'save', revision: draft?.revision ?? profile.revision, fields })
        setSaved(result); setDraft(undefined); notify(t('wbSaved'), true)
      }) }}>
        {(['name', 'grade', 'progress', 'goal'] as const).map(name => <label key={name}>{t(({ name: 'wbName', grade: 'wbGrade', progress: 'wbProgress', goal: 'wbGoal' } as const)[name])}
          <textarea name={name} rows={name === 'goal' || name === 'progress' ? 3 : 1} maxLength={name === 'name' || name === 'grade' ? 40 : 500} value={fields[name]} disabled={busy} onChange={event => setDraft({ revision: draft?.revision ?? profile.revision, fields: { ...fields, [name]: event.target.value } })} />
        </label>)}
        {conflict && <div className={css.notice} role="alert"><p>{t('wbConflict')}</p><Button variant="outline" size="sm" onClick={() => setDraft({ fields, revision: profile.revision })}>{t('wbRebase')}</Button></div>}
        <Button type="submit" disabled={!available || busy || !!conflict}>{t('wbSave')}</Button>
      </form>
      <section className={css.stack}><h3>{t('wbNotes')}</h3>
        {[...profile.notes].reverse().map(row => <article className={css.card} key={row.id}><p>{row.text}</p><small>{t('wbParentNote')} · {row.at === null ? t('wbTimeUnknown') : new Date(row.at).toLocaleString()}</small></article>)}
        <form className={css.form} onSubmit={event => { event.preventDefault(); void run(async () => {
          const text = note.trim()
          if (!text) return
          if (noteRequest.current?.text !== text) noteRequest.current = { text, id: crypto.randomUUID() }
          setSaved(await actions.update(sessionId, { action: 'note', ...noteRequest.current }))
          noteRequest.current = undefined; setNote(''); notify(t('wbNoteSaved'), true)
        }) }}><label>{t('wbNotes')}<textarea maxLength={1000} required disabled={busy} value={note} onChange={event => setNote(event.target.value)} /></label><Button type="submit" disabled={!available || busy || !note.trim()}>{t('wbAddNote')}</Button></form>
      </section>
    </> : <>
      {tab === 'knowledge' && !topicId && !courseId && !evidenceId && <>
        <div className={css.filters} role="group" aria-label={t('wbFilters')}>{(['all', 'chinese', 'math', 'english'] as const).map(value => <Button key={value} size="sm" variant={subject === value ? 'primary' : 'ghost'} aria-pressed={subject === value} onClick={() => setSubject(value)}>{t(value === 'all' ? 'wbAll' : value)}</Button>)}</div>
        {data.english && (subject === 'all' || subject === 'english') && <article className={css.card} aria-label={t('wbEnglish')}><strong>{t('wbEnglish')}</strong><small>{t('wbEnglishListening').replace('{n}', String(data.english.listeningAttempts)).replace('{m}', String(data.english.listeningLessons))}</small><small>{t('wbEnglishWords').replace('{n}', String(data.english.vocabulary))}</small></article>}
        {data.topics.filter(row => subject === 'all' || row.subject === subject).map(row => <Button key={row.id} variant="outline" className={css.choice} onClick={() => { selectTopic(row.id); setPage(0) }}><strong>{row.title}</strong><small>{row.lessonTitle} · {statusLabel(row.status, t)}</small><small>{t('wbCount').replace('{n}', String(row.evidenceCount))}</small></Button>)}
        {!data.topics.length && <p>{t('wbNoEvidence')}</p>}<p className={css.muted}>{t('wbTopicScope')}</p>
      </>}
      {(topicId || courseId || evidenceId || tab === 'records') && <>
        {topicId && <><Button variant="ghost" size="sm" onClick={() => { selectTopic(''); setPage(0) }}>{t('wbBack')}</Button><h3>{topic?.title}</h3>{topic && <p>{statusLabel(topic.status, t)} · {t('wbCount').replace('{n}', String(topic.evidenceCount))}</p>}
          {topic?.selection ? <Button disabled={!available || busy} onClick={() => void run(() => practice(topic))}>{t('wbPractice')}</Button> : <p>{t('wbSourceChanged')}</p>}</>}
        {!data.evidence.length && <p>{t(evidenceId ? 'rwMissing' : 'wbNoEvidence')}</p>}
        {data.evidence.map(row => <article className={css.evidence} key={row.id}>
          <div className={css.between}><small>{row.at === null ? t('wbTimeUnknown') : new Date(row.at).toLocaleString()}</small><span className={css.badge}>{t(row.outcome === 'correct' ? 'wbCorrect' : row.outcome === 'incorrect' ? 'wbIncorrect' : 'wbUnassessed')}</span></div>
          <small>{t(row.source === 'classroom' ? 'wbOfficial' : row.source === 'exam' ? 'wbExam' : 'wbInteractive')}</small><h3>{row.question || row.title}</h3><p>{t('contentAnswer')}: {row.answer}</p>
          {row.exam && <small>{row.exam.code} · v{row.exam.versionId.slice(0, 8)} · {row.grade ?? 0} / {row.exam.maxPoints}</small>}
          <small>{t(row.hint === 'independent' ? 'wbIndependent' : row.hint === 'assisted' ? 'wbHelped' : 'wbHintUnknown')}</small>
          {row.grade !== undefined && <p>{t(row.source === 'exam' ? 'wbExamScore' : 'contentScore')}: {row.grade ?? t('contentPending')}{row.exam ? ` / ${row.exam.maxPoints}` : ''}</p>}
          {row.feedback && <details><summary>{t(row.source === 'classroom' ? 'wbOfficial' : row.outcome === 'unknown' ? 'recentFeedback' : 'wbTutor')}</summary><p>{row.feedback}</p></details>}
          {row.recording && <small>{t('recentRecording')}</small>}
          {row.exam ? <Button size="sm" variant="ghost" onClick={() => openExamAttempt?.(row.sessionId, row.exam!.attemptId)}>{t('wbOriginal')}</Button> : <Button size="sm" variant="ghost" onClick={() => row.courseId ? openCourse(row.courseId) : void run(() => actions.openSession(row.sessionId))}>{t('wbOriginal')}</Button>}
        </article>)}
        <div className={css.between}><Button size="sm" variant="ghost" disabled={page === 0 || !available} onClick={() => setPage(page - 1)}>{t('wbPrevious')}</Button><small>{t('wbPage').replace('{n}', String(page + 1))}</small><Button size="sm" variant="ghost" disabled={(page + 1) * 30 >= data.total || !available} onClick={() => setPage(page + 1)}>{t('wbNext')}</Button></div>
      </>}
    </>}
  </div>
}
