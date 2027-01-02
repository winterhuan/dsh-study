/** Dossier presentation keeps judgments, original evidence and parent observations distinct. */
import { HistoryFilters, HistoryStats } from './history.tsx'
import type { HistoryScope } from '../profile/history.ts'
import { WeeklyReview } from './weekly-review.tsx'
import { WritingPortfolio } from './writing-portfolio.tsx'
import { useEffect, useRef, useState } from 'react'
import { Button, SegmentedControl } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PersonalProfile, ProfileCommand, LearningProfileView, LearningTopic, LearningStatus, LearningEvidence, LearningActivityKind } from '../profile/schema.ts'
import type { StudentSessionId } from '../types.ts'
import type { Translate } from './locales.ts'
import { buildWeeklyDioramaHighlight } from './weekly-review-explainer.ts'
import { Badge, normalizeSubjectKey, subjectBadgeTone } from './design-system/components/Badge.tsx'
import { cx } from './design-system/components/cx.ts'
import css from './workbench.module.css'

/** Authorized profile mutations and session navigation supplied by the workbench. */
export interface ProfileActions {
  recoverAssessment?(sessionId: StudentSessionId, prompt: string): Promise<void>
  update(sessionId: StudentSessionId, command: ProfileCommand): Promise<PersonalProfile>
  openSession(sessionId: StudentSessionId): Promise<void>
}

type CopyKey = Parameters<Translate>[0]
const statusKeys: Record<LearningStatus, CopyKey> = { unknown: 'wbUnknown', weak: 'wbWeak', assisted: 'wbAssisted', uncertain: 'wbUncertain', progress: 'wbProgressState', stable: 'wbStable', review: 'wbReview' }
/** Map a descriptive learning status to its localized label. */
export function statusLabel(status: LearningStatus, t: Translate): string { return t(statusKeys[status]) }

const ACTIVITY_LABELS: Record<LearningActivityKind, CopyKey> = {
  listening: 'wbActListening', recitation: 'wbActRecitation', roleplay: 'wbActRoleplay', writing: 'wbActWriting',
  vocabulary: 'wbActVocabulary', 'chinese-wordbook': 'wbActChineseWordbook', 'math-notebook': 'wbActMathNotebook',
}
/** Map a specialized activity stream kind to its localized badge label. */
export function activityLabel(kind: LearningActivityKind, t: Translate): string { return t(ACTIVITY_LABELS[kind]) }

type Tone = 'error' | 'warn' | 'info' | 'success' | 'neutral'
const FOCUS_STATUSES = new Set<LearningStatus>(['weak', 'assisted', 'review', 'uncertain'])
const STATUS_TONES: Record<LearningStatus, Tone> = { weak: 'error', assisted: 'warn', review: 'warn', uncertain: 'warn', progress: 'info', stable: 'success', unknown: 'neutral' }
const BADGE_CLASSES: Record<Tone, string> = { success: `${css.badge} ${css.badgeSuccess}`, warn: `${css.badge} ${css.badgeWarn}`, error: `${css.badge} ${css.badgeError}`, info: `${css.badge} ${css.badgeInfo}`, neutral: css.badge }
const EN_TAG_KEYS: Record<string, CopyKey> = { spelling: 'tagSpelling', grammar: 'tagGrammar', vocabulary: 'tagVocabulary', comprehension: 'tagComprehension', listening: 'tagListening' }
const ZH_CAT_KEYS = { 'char-read': 'zhCatCharRead', 'char-write': 'zhCatCharWrite', word: 'zhCatWord', polyphone: 'zhCatPolyphone', sentence: 'zhCatSentence' } as const
const ZH_TAG_KEYS: Record<string, CopyKey> = { pinyin: 'tagPinyin', typo: 'tagTypo', polyphone: 'tagPolyphone', 'word-usage': 'tagWordUsage', recitation: 'tagRecitation', sentence: 'tagSentence', reading: 'tagReading' }
const MATH_CAT_KEYS = { formula: 'mathCatFormula', unit: 'mathCatUnit', method: 'mathCatMethod', pitfall: 'mathCatPitfall' } as const
const MATH_TAG_KEYS: Record<string, CopyKey> = { calculation: 'tagCalculation', concept: 'tagConcept', 'reading-condition': 'tagReadingCondition', modeling: 'tagModeling', 'unit-format': 'tagUnitFormat', 'geometry-visual': 'tagGeometryVisual', verification: 'tagVerification' }
const EVIDENCE_SOURCE_KEYS: Record<LearningEvidence['source'], CopyKey> = { classroom: 'wbOfficial', exam: 'wbExam', school: 'wbSchoolExam', standalone: 'wbStandalone', workbook: 'wbWorkbooks', practice: 'wbQuickPractice', conversation: 'wbInteractive' }

const badgeClass = (tone: Tone) => BADGE_CLASSES[tone]
const subjectName = (subject: string, t: Translate) => (subject === 'chinese' || subject === 'math' || subject === 'english' || subject === 'other') ? t(subject) : subject
const formatCounts = (counts: Record<string, number>, labels: Record<string, CopyKey>, fallback: CopyKey, t: Translate) =>
  Object.entries(counts).filter(([, n]) => n > 0).map(([key, n]) => `${t(labels[key] ?? fallback)} ${n}`).join(' · ')
const formatCategoryCounts = <K extends string>(keys: readonly K[], counts: Record<K, number>, labels: Record<K, CopyKey>, t: Translate) =>
  keys.filter(key => counts[key] > 0).map(key => `${t(labels[key])} ${counts[key]}`).join(' · ')
const topicSubtitle = (row: LearningTopic, t: Translate) =>
  [subjectName(row.subject, t), row.activityKind ? activityLabel(row.activityKind, t) : '', row.lessonTitle, t('wbCount').replace('{n}', String(row.evidenceCount))].filter(Boolean).join(' · ')

/** Parent-facing learning profile dossier showing knowledge mastery, evidence records, weekly review, and basic info. */
export function LearningProfile({ sessionId, data, available, actions, topicId, courseId = '', evidenceId = '', selectTopic, page, setPage, setFilters, recordsEntry, practice, openCourse, openExamAttempt, openExams, openMistakes, openManageBooks, openBank, openKnowledgeLesson, openRewards, synthesizeSpeech, exportExplainerMp4, notify, t }: {
  openBank?(target: { questionIds?: string[]; pointId?: string }): void
  recordsEntry?: number
  setFilters?(filters: Pick<import('../profile/service.ts').ProfileQuery, 'source' | 'outcome' | 'unassessedOnly' | 'scope'>): void
  sessionId: StudentSessionId; data: LearningProfileView | undefined; available: boolean; actions: ProfileActions
  topicId: string; courseId?: string; evidenceId?: string; selectTopic(id: string): void; page: number; setPage(page: number): void
  practice(topic: LearningTopic): Promise<void>; openCourse(id: string): void; openExamAttempt?(sessionId: StudentSessionId, attemptId: string): void; openExams?(): void; openMistakes?(): void; openManageBooks?(): void; openKnowledgeLesson?(sessionId: StudentSessionId, bookId: string, lessonId: string, audioId?: string): void; openRewards?(): void; synthesizeSpeech?: ((sessionId: StudentSessionId, request: import('../tts/config.ts').TtsRequest, signal: AbortSignal) => Promise<import('../tts/config.ts').TtsReply>) | undefined; exportExplainerMp4?: ((sessionId: StudentSessionId, request: import('../video/schema.ts').RenderExplainerMp4Request, signal: AbortSignal) => Promise<import('../video/schema.ts').RenderExplainerMp4Reply>) | undefined; notify(message: string, success: boolean): void; t: Translate
}) {
  const [tab, setTab] = useState<'knowledge' | 'records' | 'basic' | 'weekly' | 'parent'>('knowledge')
  const [subject, setSubject] = useState('all')
  const [stateFilter, setStateFilter] = useState<'all' | 'focus' | 'good'>('all')
  const [historyScope, setHistoryScope] = useState<HistoryScope>({})
  const [sourceFilter, setSourceFilter] = useState<'all' | LearningEvidence['source']>('all')
  const [outcomeFilter, setOutcomeFilter] = useState<'all' | LearningEvidence['outcome'] | 'unassessed'>('all')
  useEffect(() => { if (recordsEntry) { setHistoryScope({}); setTab('records'); setSourceFilter('all'); setOutcomeFilter('all') } }, [recordsEntry])
  const [draft, setDraft] = useState<{ fields: PersonalProfile['fields']; revision: number } | undefined>(undefined)
  const [lessonId, setLessonId] = useState('')
  const [saved, setSaved] = useState<PersonalProfile | undefined>(undefined)
  const [note, setNote] = useState('')
  const noteRequest = useRef<{ text: string; id: string } | undefined>(undefined)
  const lock = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  if (!data) return <div className={css.loading} aria-busy="true" aria-label={t('wbProfile')}><span /></div>

  const profile = saved && saved.revision > data.profile.revision ? saved : data.profile
  const lessons = data.topics.filter(row => row.textbook).sort((a, b) => a.textbook!.title.localeCompare(b.textbook!.title) || a.textbook!.order - b.textbook!.order)
  const selectedLesson = lessons.find(row => row.id === lessonId)
  const fields = draft?.fields ?? profile.fields
  const topic = data.topics.find(item => item.id === topicId)
  const conflict = draft && draft.revision !== profile.revision
  const dirty = !!draft && (['name', 'grade', 'progress', 'goal'] as const).some(key => draft.fields[key] !== profile.fields[key])
  const focusCount = data.topics.filter(row => FOCUS_STATUSES.has(row.status)).length
  const stableCount = data.topics.filter(row => row.status === 'stable').length
  const filteredTopics = data.topics.filter(row =>
    (subject === 'all' || row.subject === subject)
    && (stateFilter !== 'focus' || FOCUS_STATUSES.has(row.status))
    && (stateFilter !== 'good' || row.status === 'progress' || row.status === 'stable'))
  const isScopedEvidence = !!(topicId || courseId || evidenceId)
  function filter(source: typeof sourceFilter, outcome: typeof outcomeFilter, scope = historyScope) {
    setHistoryScope(scope)
    setSourceFilter(source); setOutcomeFilter(outcome); setPage(0)
    setFilters?.({ ...(Object.values(scope).some(Boolean) ? { scope } : {}), ...(source !== 'all' ? { source } : {}), ...(outcome === 'unassessed' ? { unassessedOnly: true } : outcome !== 'all' ? { outcome } : {}) })
  }
  const showAllRecords = () => { selectTopic(''); filter('all', 'all', {}); setTab('records') }
  const hasFilter = !isScopedEvidence && (sourceFilter !== 'all' || outcomeFilter !== 'all' || Object.values(historyScope).some(Boolean))
  const needsAssessment = (row: LearningEvidence) => row.source === 'conversation' && !!row.selection && row.assessed === false
  const filteredEvidence = isScopedEvidence ? data.evidence : data.evidence.filter(row => {
    if (sourceFilter !== 'all' && row.source !== sourceFilter) return false
    if (outcomeFilter === 'unassessed') return needsAssessment(row)
    if (outcomeFilter === 'unknown' && needsAssessment(row)) return false
    return outcomeFilter === 'all' || row.outcome === outcomeFilter
  })

  async function recoverAssessment(row: LearningEvidence) {
    const attemptId = row.id.startsWith(row.sessionId + '/') ? row.id.slice(row.sessionId.length + 1) : row.id
    await actions.recoverAssessment?.(row.sessionId, t('wbRecoverAssessmentPrompt').replace('{id}', attemptId))
  }
  async function run(action: () => Promise<void>) {
    if (lock.current) return
    lock.current = true; setBusy(true); setError('')
    try { await action() } catch (reason) { setError(reason instanceof Error ? reason.message : t('wbProfileFailed')) }
    finally { lock.current = false; setBusy(false) }
  }

  return <div className={cx('study-surface', css.stack)}>
    <section className={css.profileHero} aria-label={t('wbProfile')}>
      <div className={css.between}>
        <div className={css.identityRow}>
          <h2>{profile.fields.name || t('wbLearner')}</h2>
          {profile.fields.grade && <small className={css.gradePill}>{profile.fields.grade}</small>}
        </div>
        {profile.fields.progress && <Badge tone="parent" size="sm">{profile.fields.progress.slice(0, 28)}{profile.fields.progress.length > 28 ? '…' : ''}</Badge>}
      </div>
      {profile.fields.goal && <p className={css.profileGoal}>{t('wbGoal')}: {profile.fields.goal}</p>}
      <div className={css.statGrid}>
        <div className={css.statTile}><strong>{focusCount}</strong><small>{t('wbStatFocus')}</small></div>
        <div className={css.statTile}><strong>{stableCount}</strong><small>{t('wbStatStable')}</small></div>
        <div className={css.statTile}><strong>{data.allEvidenceTotal ?? data.total}</strong><small>{t('wbStatTotal')}</small></div>
      </div>
    </section>

    <SegmentedControl
      id="learning-profile-tabs" label={t('wbProfile')}
      value={courseId || evidenceId ? 'records' : topicId ? 'knowledge' : tab}
      onChange={value => { setTab(value); selectTopic(''); setPage(0) }}
      options={[{ value: 'knowledge', label: t('wbTopics') }, { value: 'records', label: t('wbRecords') }, { value: 'weekly', label: t('wkTab') }, { value: 'parent', label: t('wbParentTab') }, { value: 'basic', label: t('wbBasic') }]}
    />
    {error && <p role="alert">{error}</p>}

    {tab === 'parent' && !isScopedEvidence && (() => {
      const overview = data.parentOverview
      const awaitingExams = data.examSummary?.awaitingReview ?? []
      const hasAnyTodo = !!overview && (overview.awaitingExams > 0 || overview.openMistakeBatches > 0 || overview.unconfirmedMistakes > 0 || overview.pendingTextbookPages > 0 || overview.pendingAudioTranscripts > 0 || overview.unassessedAttempts > 0)
      return <section className={css.stack} aria-label={t('wbParentOverviewTitle')}>
        <article className={css.card}>
          <div className={css.between}>
            <h3>{t('wbParentOverviewTitle')}</h3>
            <Badge tone="parent" size="sm">{t('wbParentTab')}</Badge>
          </div>
          <p className={css.muted}>{t('wbParentOverviewHelp')}</p>
          {!hasAnyTodo && <p className={css.notice}>{t('wbParentAllClear')}</p>}
          {overview && overview.awaitingExams > 0 && <div className={css.section}>
            <div className={css.todoRow}>
              <strong>{t('wbParentExams').replace('{n}', String(overview.awaitingExams))}</strong>
              {openExams && <Button size="sm" variant="outline" onClick={openExams}>{t('wbParentGoExams')}</Button>}
            </div>
            {awaitingExams.map(item => <div className={css.between} key={item.attemptId}><small>{item.title} · {item.code}</small>{openExamAttempt && <Button size="sm" variant="ghost" onClick={() => openExamAttempt(item.sourceSessionId, item.attemptId)}>{t(item.state === 'awaiting-pages' ? 'wbExamAwaitingPages' : 'wbExamReview')}</Button>}</div>)}
          </div>}
          {overview && (overview.openMistakeBatches > 0 || overview.unconfirmedMistakes > 0) && <div className={css.todoRow}>
            <strong>{t('wbParentMistakes').replace('{b}', String(overview.openMistakeBatches)).replace('{q}', String(overview.unconfirmedMistakes))}</strong>
            {openMistakes && <Button size="sm" variant="outline" onClick={openMistakes}>{t('wbParentGoMistakes')}</Button>}
          </div>}
          {overview && overview.pendingTextbookPages > 0 && <div className={css.todoRow}>
            <strong>{t('wbParentPages').replace('{n}', String(overview.pendingTextbookPages))}</strong>
            {openManageBooks && <Button size="sm" variant="outline" onClick={openManageBooks}>{t('wbParentGoBooks')}</Button>}
          </div>}
          {overview && overview.pendingAudioTranscripts > 0 && <div className={css.section}>
            <div className={css.todoRow}>
              <strong>{t('wbParentAudio').replace('{n}', String(overview.pendingAudioTranscripts))}</strong>
            </div>
            {overview.pendingAudio.slice(0, 5).map(item => <div className={css.between} key={`${item.bookId}:${item.audioId}`}><small>{item.bookTitle} · {item.lessonTitle} · {item.title}</small>{openKnowledgeLesson && <Button size="sm" variant="ghost" onClick={() => openKnowledgeLesson(sessionId, item.bookId, item.lessonId, item.audioId)}>{t('wbParentGoAudio')}</Button>}</div>)}
          </div>}
          {overview && overview.unassessedAttempts > 0 && <div className={css.todoRow}>
            <strong>{t('wbParentUnassessed').replace('{n}', String(overview.unassessedAttempts))}</strong>
            <Button size="sm" variant="outline" onClick={() => { selectTopic(''); filter('all', 'unassessed'); setTab('records') }}>{t('wbParentGoRecords')}</Button>
          </div>}
        </article>
        <div className={css.filters}>
          <Button size="sm" variant="outline" onClick={() => setTab('weekly')}>{t('wbParentGoWeekly')}</Button>
          <Button size="sm" variant="outline" onClick={() => setTab('basic')}>{t('wbNotes')}</Button>
          {openRewards && <Button size="sm" variant="outline" onClick={openRewards}>{t('wbParentGoRewards')}</Button>}
        </div>
      </section>
    })()}

    {tab === 'weekly' && !isScopedEvidence && data.weekly && (
      <WeeklyReview
        review={data.weekly} learnerName={profile.fields.name} partial={data.partial} available={available && !busy} rewards={data.rewards}
        diorama={buildWeeklyDioramaHighlight(data.rewards, { from: data.weekly.from, to: data.weekly.to })} t={t}
        synthesizeSpeech={synthesizeSpeech ? (request, signal) => synthesizeSpeech(sessionId, request, signal) : undefined}
        exportMp4={exportExplainerMp4 ? (request, signal) => exportExplainerMp4(sessionId, request, signal) : undefined}
        practice={selected => { void run(() => practice(selected)) }}
        open={row => row.exam && openExamAttempt ? openExamAttempt(row.sessionId, row.exam.attemptId) : row.courseId ? openCourse(row.courseId) : void run(() => actions.openSession(row.sessionId))}
      />
    )}

    {tab === 'basic' && !isScopedEvidence ? <>
      <p className={css.parentBanner}>{t('wbParentNotice')}</p>
      <form className={cx(css.card, css.form)} onSubmit={event => {
        event.preventDefault(); void run(async () => {
          const result = await actions.update(sessionId, { action: 'save', revision: draft?.revision ?? profile.revision, fields })
          setSaved(result); setDraft(undefined); notify(t('wbSaved'), true)
        })
      }}>
        {(['name', 'grade'] as const).map(name => <label key={name}>{t(name === 'name' ? 'wbName' : 'wbGrade')}<input className={css.input} name={name} maxLength={40} value={fields[name]} disabled={busy} onChange={event => setDraft({ revision: draft?.revision ?? profile.revision, fields: { ...fields, [name]: event.target.value } })} /></label>)}
        {(['progress', 'goal'] as const).map(name => <label key={name}>{t(name === 'progress' ? 'wbProgress' : 'wbGoal')}<textarea name={name} rows={3} maxLength={500} value={fields[name]} disabled={busy} onChange={event => setDraft({ revision: draft?.revision ?? profile.revision, fields: { ...fields, [name]: event.target.value } })} /></label>)}
        {conflict && <div className={css.notice} role="alert"><p>{t('wbConflict')}</p><Button variant="outline" size="sm" onClick={() => setDraft({ fields, revision: profile.revision })}>{t('wbRebase')}</Button></div>}
        <div className={css.between}>
          <Button variant="primary" type="submit" disabled={!available || busy || !!conflict}>{t('wbSave')}</Button>
          {dirty && <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => setDraft(undefined)}>{t('wbDiscardChanges')}</Button>}
        </div>
      </form>
      {!!lessons.length && <section className={css.card}>
        <label>{t('wbLessonPlan')}<select className={css.input} value={selectedLesson?.id ?? ''} onChange={event => setLessonId(event.target.value)}>
          <option value="">{t('wbSelectLesson')}</option>
          {lessons.map(row => <option key={row.id} value={row.id}>{row.textbook!.title} · {row.title}{profile.completedLessons?.[row.id] ? ' · ' + t('wbCompleted') : profile.currentLessons?.[row.subject] === row.id ? ' · ' + t('wbAssigned') : ''}</option>)}
        </select></label>
        <small>{t('wbAssignmentHelp')}</small>
        {selectedLesson && <div className={css.filters}>{(['active', 'done', 'clear'] as const).map(state => <Button key={state} size="sm" variant="outline" disabled={!available || busy || dirty} onClick={() => void run(async () => {
          setSaved(await actions.update(sessionId, { action: 'lesson-progress', revision: profile.revision, id: selectedLesson.id, subject: selectedLesson.subject, state }))
          notify(t('wbSaved'), true)
        })}>{t(state === 'active' ? 'wbSetCurrent' : state === 'done' ? 'wbLessonDone' : 'wbClearProgress')}</Button>)}</div>}
      </section>}

      <section className={css.stack}>
        <div className={css.between}><h3>{t('wbNotes')}</h3><small className="study-tabular">{t('wbNotesCount').replace('{n}', String(profile.notes.length))}</small></div>
        <form className={cx(css.card, css.form)} onSubmit={event => {
          event.preventDefault(); void run(async () => {
            const text = note.trim()
            if (!text) return
            if (noteRequest.current?.text !== text) noteRequest.current = { text, id: crypto.randomUUID() }
            setSaved(await actions.update(sessionId, { action: 'note', ...noteRequest.current }))
            noteRequest.current = undefined; setNote(''); notify(t('wbNoteSaved'), true)
          })
        }}>
          <textarea aria-label={t('wbNotes')} rows={3} maxLength={1000} required disabled={busy} placeholder={t('wbNotePlaceholder')} value={note} onChange={event => setNote(event.target.value)} />
          <Button variant="primary" type="submit" disabled={!available || busy || !note.trim()}>{t('wbAddNote')}</Button>
        </form>
        {[...profile.notes].reverse().map(row => <article className={css.card} key={row.id}><p>{row.text}</p><small>{t('wbParentNote')} · {row.at === null ? t('wbTimeUnknown') : new Date(row.at).toLocaleString()}</small></article>)}
      </section>
    </> : <>
      {tab === 'knowledge' && !isScopedEvidence && <>
        <div className={css.section}>
          <div className={css.filters} role="group" aria-label={t('wbFilters')}>
            {(['all', 'chinese', 'math', 'english'] as const).map(value => <Button key={value} size="sm" variant={subject === value ? 'primary' : 'ghost'} aria-pressed={subject === value} onClick={() => setSubject(value)}>{t(value === 'all' ? 'wbAll' : value)}</Button>)}
          </div>
          {data.topics.length > 0 && <div className={css.filters} role="group" aria-label={t('wbTopics')}>
            {(['all', 'focus', 'good'] as const).map(value => <Button key={value} size="sm" variant={stateFilter === value ? 'outline' : 'ghost'} aria-pressed={stateFilter === value} onClick={() => setStateFilter(value)}>{t(value === 'all' ? 'wbStateAll' : value === 'focus' ? 'wbStateFocus' : 'wbStateGood')}</Button>)}
          </div>}
        </div>
        {data.english && (subject === 'all' || subject === 'english') && (
          <article className={cx(css.card, css.subjectCard)} data-subject="english" aria-label={t('wbEnglish')}>
            <div className={css.between}><strong>{t('wbEnglish')}</strong><Badge tone="english" size="sm">{t('english')}</Badge></div>
            <small>{t('wbEnglishListening').replace('{n}', String(data.english.listeningAttempts)).replace('{m}', String(data.english.listeningLessons))}</small>
            {data.english.practiceAttempts !== undefined && <small>{t('wbEnglishPractice').replace('{n}', String(data.english.practiceAttempts)).replace('{m}', String(data.english.practiceLessons ?? 0))}</small>}
            {((data.english.roleplayAttempts ?? 0) > 0 || (data.english.vocabularyAttempts ?? 0) > 0) && <small>{t('wbEnglishActivity').replace('{r}', String(data.english.roleplayAttempts ?? 0)).replace('{v}', String(data.english.vocabularyAttempts ?? 0))}</small>}
            <small>{t('wbEnglishWords').replace('{n}', String(data.english.vocabulary))}</small>
            {data.english.mistakeTags && Object.keys(data.english.mistakeTags).length > 0 && <small>{t('wbEnglishMistakes')}：{formatCounts(data.english.mistakeTags, EN_TAG_KEYS, 'tagListening', t)}</small>}
            {!!data.english.writingPortfolio?.length && <WritingPortfolio subject="english" entries={data.english.writingPortfolio} openSession={id => { void run(() => actions.openSession(id)) }} t={t} />}
          </article>
        )}
        {data.chinese && (subject === 'all' || subject === 'chinese') && (
          <article className={cx(css.card, css.subjectCard)} data-subject="chinese" aria-label={t('wbChinese')}>
            <div className={css.between}><strong>{t('wbChinese')}</strong><Badge tone="chinese" size="sm">{t('chinese')}</Badge></div>
            <small>{t('wbChineseReading').replace('{n}', String(data.chinese.readingAttempts)).replace('{m}', String(data.chinese.readingLessons))}</small>
            <small>{t('wbChineseWords').replace('{n}', String(data.chinese.wordbook))}{data.chinese.wordbook > 0 && `（${formatCategoryCounts(['char-read', 'char-write', 'word', 'polyphone', 'sentence'] as const, data.chinese.wordbookByCategory, ZH_CAT_KEYS, t)}）`}</small>
            {Object.keys(data.chinese.mistakeTags).length > 0 && <small>{t('wbChineseMistakes')}：{formatCounts(data.chinese.mistakeTags, ZH_TAG_KEYS, 'tagReading', t)}</small>}
            {!!data.chinese.writingPortfolio?.length && <WritingPortfolio entries={data.chinese.writingPortfolio} openSession={id => { void run(() => actions.openSession(id)) }} t={t} />}
          </article>
        )}
        {data.math && (subject === 'all' || subject === 'math') && (
          <article className={cx(css.card, css.subjectCard)} data-subject="math" aria-label={t('wbMath')}>
            <div className={css.between}><strong>{t('wbMath')}</strong><Badge tone="math" size="sm">{t('math')}</Badge></div>
            <small>{t('wbMathPractice').replace('{n}', String(data.math.practiceAttempts)).replace('{m}', String(data.math.practiceLessons))}</small>
            <small>{t('wbMathNotebook').replace('{n}', String(data.math.notebook))}{data.math.notebook > 0 && `（${formatCategoryCounts(['formula', 'unit', 'method', 'pitfall'] as const, data.math.notebookByCategory, MATH_CAT_KEYS, t)}）`}</small>
            {Object.keys(data.math.mistakeTags).length > 0 && <small>{t('wbMathMistakes')}：{formatCounts(data.math.mistakeTags, MATH_TAG_KEYS, 'tagVerification', t)}</small>}
          </article>
        )}
        {filteredTopics.map(row => {
          const tone = STATUS_TONES[row.status]
          const subj = normalizeSubjectKey(row.subject)
          return <article className={css.topicCard} data-tone={tone} data-subject={subj} key={row.id}>
            <button type="button" className={css.topicTrigger} onClick={() => { selectTopic(row.id); setPage(0) }}>
              <div className={css.between}>
                <strong>{row.title}</strong>
                <div className={css.filters}>
                  {subj !== 'other' && <Badge tone={subjectBadgeTone(row.subject)} size="sm">{subjectName(row.subject, t)}</Badge>}
                  <span className={badgeClass(tone)}>{statusLabel(row.status, t)}</span>
                </div>
              </div>
              <small>{topicSubtitle(row, t)}</small>
              {row.latestAt !== null && <small>{t('wbLatestAt')} · {new Date(row.latestAt).toLocaleDateString()}</small>}
            </button>
            {row.prerequisites && row.prerequisites.length > 0 && <div className={css.section}>
              <small>{t('wbPrereqTitle')}：{row.prerequisites.map(pre => `${pre.title}（${statusLabel(pre.status, t)}）`).join(' · ')}</small>
              <div className={css.filters}>{row.prerequisites.filter(pre => pre.selectable).map(pre => {
                const target = data.topics.find(item => item.id === pre.topicId)
                return target ? <Button key={pre.topicId} size="sm" variant="ghost" disabled={!available || busy} onClick={() => void run(() => practice(target))}>{t('wbPrereqPractice')}：{pre.title}</Button> : null
              })}</div>
            </div>}
            {row.selection && <div className={css.between}>
              <Button size="sm" variant={FOCUS_STATUSES.has(row.status) ? 'outline' : 'ghost'} disabled={!available || busy} onClick={() => void run(() => practice(row))}>{t('wbPractice')}</Button>
              <Button size="sm" variant="ghost" onClick={() => { selectTopic(row.id); setPage(0) }}>{t('wbEvidence')}</Button>
            </div>}
          </article>
        })}
        {!data.topics.length && <p className={css.notice}>{t('wbNoEvidence')}</p>}
        {data.topics.length > 0 && !filteredTopics.length && <div className={css.notice}><p>{t('wbFilterEmpty')}</p><Button size="sm" variant="outline" onClick={() => { setSubject('all'); setStateFilter('all') }}>{t('wbClearFilter')}</Button></div>}
        <p className={css.muted}>{t('wbTopicScope')}</p>
      </>}

      {(isScopedEvidence || tab === 'records') && <>
        {data.history && <HistoryStats data={data.history} t={t} />}
        {topicId && topic && <article className={css.card} data-tone={STATUS_TONES[topic.status]}>
          <div className={css.between}><h3>{topic.title}</h3><span className={badgeClass(STATUS_TONES[topic.status])}>{statusLabel(topic.status, t)}</span></div>
          <small>{topicSubtitle(topic, t)}</small>
          {topic.knowledgePoint && openBank && <Button size="sm" variant="outline" onClick={() => openBank({ pointId: topic.knowledgePoint!.id })}>{t('menuBank')}</Button>}
          {topic.selection ? <div className={css.filters}><Button variant="primary" size="sm" disabled={!available || busy} onClick={() => void run(() => practice(topic))}>{t('wbPractice')}</Button><Button variant="ghost" size="sm" onClick={showAllRecords}>{t('wbShowAllRecords')}</Button></div> : <p className={css.muted}>{t('wbSourceChanged')}</p>}
        </article>}

        {(courseId || evidenceId) && !topicId && <div className={css.filterBanner}><span>{t('wbFilterContext')}</span><Button size="sm" variant="ghost" onClick={showAllRecords}>{t('wbShowAllRecords')}</Button></div>}

        {!isScopedEvidence && tab === 'records' && <div className={css.section}>
          {(data.unassessedCount ?? 0) > 0 && <p className={css.notice} role="status">{t('wbUnassessedNotice').replace('{n}', String(data.unassessedCount))}</p>}
          <div className={css.between}><small className="study-tabular">{t('wbLoaded').replace('{n}', String(filteredEvidence.length))}</small><small className="study-tabular">{t('wbCount').replace('{n}', String(data.total))}</small></div>
          {setFilters && <HistoryFilters lessons={lessons} topics={data.topics} scope={historyScope} select={scope => filter(sourceFilter, outcomeFilter, scope)} t={t} />}
          {(data.evidence.length > 0 || hasFilter) && <div className={css.filters}>
            <select aria-label={t('wbRecords')} value={sourceFilter} onChange={event => filter(event.target.value as typeof sourceFilter, outcomeFilter)}>
              <option value="all">{t('wbSourceAll')}</option><option value="conversation">{t('wbInteractive')}</option><option value="classroom">{t('wbOfficial')}</option>
              <option value="exam">{t('wbExam')}</option><option value="school">{t('wbSchoolExam')}</option><option value="standalone">{t('wbStandalone')}</option><option value="workbook">{t('wbWorkbooks')}</option><option value="practice">{t('wbQuickPractice')}</option>
            </select>
            <select aria-label={t('wbTopics')} value={outcomeFilter} onChange={event => filter(sourceFilter, event.target.value as typeof outcomeFilter)}>
              <option value="all">{t('wbOutcomeAll')}</option><option value="correct">{t('wbCorrect')}</option><option value="incorrect">{t('wbIncorrect')}</option>
              <option value="unknown">{t('wbVerifiedUnknown')}</option><option value="unassessed">{t('wbFilterUnassessed')}</option>
            </select>
          </div>}
        </div>}

        {!data.evidence.length && !hasFilter && <p className={css.notice}>{t(evidenceId ? 'rwMissing' : 'wbNoEvidence')}</p>}
        {hasFilter && !filteredEvidence.length && <div className={css.notice}><p>{t('wbFilterEmpty')}</p><Button size="sm" variant="outline" onClick={() => filter('all', 'all', {})}>{t('wbClearFilter')}</Button></div>}

        {filteredEvidence.map(row => {
          const unsaved = needsAssessment(row)
          const tone: Tone = unsaved ? 'warn' : row.outcome === 'correct' ? 'success' : row.outcome === 'incorrect' ? 'error' : 'neutral'
          const outcomeText = t(row.judgment === 'partial' ? 'wbPartial' : row.outcome === 'correct' ? 'wbCorrect' : row.outcome === 'incorrect' ? 'wbIncorrect' : unsaved ? 'wbUnassessedPending' : 'wbVerifiedUnknown')
          return <article className={css.evidenceCard} data-tone={tone} key={row.id}>
            <div className={css.between}><small>{row.at === null ? t('wbTimeUnknown') : new Date(row.at).toLocaleString()}</small><span className={badgeClass(tone)}>{outcomeText}</span></div>
            <h3>{row.question || row.title}</h3>
            <p className={css.evidenceAnswer}>{t('contentAnswer')} · {row.answer || (row.answerId && !row.recording ? t('wbUnknownAnswer') : '')}</p>
            {row.correction && <p>{t('wbCorrection')} · {row.correction}</p>}
            <div className={css.evidenceMeta}>
              <span className={css.badge}>{t(EVIDENCE_SOURCE_KEYS[row.source])}</span>
              <span className={css.badge}>{t(row.hint === 'independent' ? 'wbIndependent' : row.hint === 'assisted' ? 'wbHelped' : 'wbHintUnknown')}</span>
              {row.grade !== undefined && <span className={css.badge}>{t(row.source === 'exam' ? 'wbExamScore' : 'contentScore')}: {row.grade ?? t('contentPending')}{row.exam ? ` / ${row.exam.maxPoints}` : ''}</span>}
            </div>
            {row.exam && <small>{row.exam.code} · {row.grade ?? 0} / {row.exam.maxPoints}</small>}
            {row.feedback && <details><summary>{t(row.source === 'classroom' ? 'wbOfficial' : unsaved ? 'recentFeedback' : 'wbTutor')}</summary><p>{row.feedback}</p></details>}
            {row.recording && <small>{t('recentRecording')}</small>}
            <div className={css.between}>
              {row.questionId && openBank && <Button size="sm" variant="outline" onClick={() => openBank({ questionIds: [row.questionId!] })}>{t('menuBank')}</Button>}
              {!row.workspaceRecord && <Button size="sm" variant="ghost" onClick={() => row.exam ? openExamAttempt?.(row.sessionId, row.exam.attemptId) : row.courseId ? openCourse(row.courseId) : void run(() => actions.openSession(row.sessionId))}>{t('wbOriginal')}</Button>}
              {unsaved && actions.recoverAssessment && <Button size="sm" variant="outline" disabled={busy} onClick={() => void run(() => recoverAssessment(row))}>{t('wbRecoverAssessment')}</Button>}
            </div>
          </article>
        })}

        {data.total > 30 && <div className={css.between}>
          <Button size="sm" variant="ghost" disabled={page === 0 || !available} onClick={() => setPage(page - 1)}>{t('wbPrevious')}</Button>
          <small className="study-tabular">{t('wbPage').replace('{n}', String(page + 1))}</small>
          <Button size="sm" variant="ghost" disabled={(page + 1) * 30 >= data.total || !available} onClick={() => setPage(page + 1)}>{t('wbNext')}</Button>
        </div>}
      </>}
    </>}
  </div>
}
