/** Parent-selected textbook scope and editable question drafts. */
import { useEffect, useRef, useState } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { KnowledgeBook } from '../types.ts'
import type { ExamGenerationRequest, ExamQuestion, ExamVersion } from '../types.ts'
import type { ExamTranslate } from './exams-copy.ts'
import type { StudentSessionId } from '../types.ts'
import type { AudioActions } from './knowledge/audio.tsx'
import css from './exams.module.css'
import type { AudioTranscript } from '../knowledge/transcript.ts'

export const examKindKeys = { 'single-choice': 'singleChoice', 'true-false': 'trueFalse', fill: 'fill', calculation: 'calculation' } as const
/** Build a complete request from the confirmed index shown to the parent. */
export function ExamSetup({ books, busy, generate, onManageBooks, retryGeneration = false, t }: { books: KnowledgeBook[]; busy: boolean; generate(request: ExamGenerationRequest): void; onManageBooks?: () => void; retryGeneration?: boolean; t: ExamTranslate }) {
  const [bookId, setBookId] = useState(''), [lessonId, setLessonId] = useState(''), [conceptIds, setConceptIds] = useState<string[] | undefined>(undefined)
  const [title, setTitle] = useState(''), [kind, setKind] = useState<'quiz' | 'exam'>('quiz'), [mode, setMode] = useState<'online' | 'paper'>('online')
  const [count, setCount] = useState(5), [points, setPoints] = useState(50), [minutes, setMinutes] = useState(0), [hints, setHints] = useState(true)
  const [kinds, setKinds] = useState<ExamQuestion['kind'][]>(['single-choice', 'fill'])
  const identity = useRef<{ paperId: string; requestId: string; key: string; lastRequest?: ExamGenerationRequest }>({ paperId: crypto.randomUUID(), requestId: crypto.randomUUID(), key: '' })
  const available = books.filter(book => book.book.enabled !== false && book.indexState === 'current' && book.index)
  const book = available.find(item => item.book.id === bookId) ?? available[0]
  const lessons = book?.index?.lessons.filter(lesson => !lesson.supplemental && lesson.pageIds.every(id => book.pages.some(page => page.id === id && page.status === 'confirmed' && page.hasContent))) ?? []
  const lesson = lessons.find(item => item.id === lessonId) ?? lessons[0]
  const concepts = book?.index?.concepts.filter(concept => concept.sources.some(source => source.lessonId === lesson?.id)) ?? []
  const selected = (conceptIds ?? concepts.map(concept => concept.id)).filter(id => concepts.some(concept => concept.id === id))
  if (!book) return <div className={css.summary}><p className={css.note}>{t('noBook')}</p>{onManageBooks && <div className={css.actions}><Button size="sm" variant="primary" onClick={onManageBooks}>{t('openManageBooks')}</Button></div>}</div>
  return <form className={css.setup} onSubmit={event => {
    event.preventDefault()
    if (!lesson || !book.index) return
    const fields = { title: title.trim() || `${lesson.title} · ${t(kind)}`, subject: book.book.subject, bookId: book.book.id, firstMode: mode, scopeTitle: lesson.title, indexSha256: book.index.review.candidateSha256,
      lessonIds: [lesson.id], conceptIds: selected, rules: { kind, feedback: kind === 'quiz' ? 'per-question' as const : 'after-submit' as const, timeLimitMinutes: minutes || null, hintsAllowed: kind === 'quiz' && hints }, questionKinds: kinds, questionCount: count, totalPoints: points }
    const key = JSON.stringify(fields)
    if (identity.current.key && identity.current.key !== key) identity.current = { paperId: crypto.randomUUID(), requestId: crypto.randomUUID(), key }
    identity.current.key = key
    const request = { ...fields, paperId: identity.current.paperId, requestId: identity.current.requestId }
    identity.current.lastRequest = request
    generate(request)
  }}>
    <section className={css.stack}>
      <label>{t('titleLabel')}<input maxLength={200} value={title} placeholder={lesson?.title} onChange={event => setTitle(event.target.value)} /></label>
      <div className={css.choice}>{(['quiz', 'exam'] as const).map(value => <label key={value}><input type="radio" name="exam-kind" checked={kind === value} onChange={() => setKind(value)} />{t(value)}</label>)}</div><p className={css.note}>{t(kind === 'quiz' ? 'quizHelp' : 'examHelp')}</p>
      <label>{t('book')}<select value={book.book.id} onChange={event => { setBookId(event.target.value); setLessonId(''); setConceptIds(undefined) }}>{available.map(item => <option key={item.book.id} value={item.book.id}>{item.book.title} · {t(item.book.subject)}</option>)}</select></label>
      <label>{t('lesson')}<select value={lesson?.id ?? ''} onChange={event => { setLessonId(event.target.value); setConceptIds(undefined) }}>{lessons.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
      <fieldset><legend>{t('concepts')}</legend><div className={css.choice}>{concepts.map(concept => <label key={concept.id}><input type="checkbox" checked={selected.includes(concept.id)} onChange={() => setConceptIds(selected.includes(concept.id) ? selected.filter(id => id !== concept.id) : [...selected, concept.id])} />{concept.name}</label>)}</div>{!concepts.length && <p>{t('noConcept')}</p>}</fieldset>
      <fieldset><legend>{t('kinds')}</legend><div className={css.choice}>{(Object.keys(examKindKeys) as ExamQuestion['kind'][]).map(value => <label key={value}><input type="checkbox" checked={kinds.includes(value)} onChange={() => setKinds(kinds.includes(value) ? kinds.filter(kind => kind !== value) : [...kinds, value])} />{t(examKindKeys[value])}</label>)}</div></fieldset>
      <div className={css.fields}><label>{t('count')}<input type="number" min={1} max={50} required value={count} onChange={event => setCount(Number(event.target.value))} /></label><label>{t('total')}<input type="number" min={count} max={10000} step={1} required value={points} onChange={event => setPoints(Number(event.target.value))} /></label><label>{t('minutes')}<input type="number" min={0} max={600} value={minutes} onChange={event => setMinutes(Number(event.target.value))} /></label></div>
      {kind === 'quiz' && <label className={css.choice}><input type="checkbox" checked={hints} onChange={event => setHints(event.target.checked)} />{t('hintAllowed')}</label>}
      <fieldset><legend>{t('firstMode')}</legend><div className={css.choice}>{(['online', 'paper'] as const).map(value => <label key={value}><input type="radio" name="exam-mode" checked={mode === value} onChange={() => setMode(value)} />{t(value)}</label>)}</div></fieldset>
    </section>
    <aside className={css.summary}><p>{t('intro')}</p><p className={css.note}>{t('studentPrint')}</p><Button type="submit" disabled={busy || !lesson || !selected.length || !kinds.length}>{t(busy ? 'generating' : 'generate')}</Button>{retryGeneration && identity.current.lastRequest && <Button type="button" variant="outline" disabled={busy} onClick={() => { const request = { ...identity.current.lastRequest!, requestId: crypto.randomUUID() }; identity.current.requestId = request.requestId; identity.current.lastRequest = request; generate(request) }}>{t('retryGeneration')}</Button>}</aside>
  </form>
}
export function questionAnswerRules(question: ExamQuestion) {
  return question.answerRules ?? { caseSensitive: question.caseSensitive, ignoreSpaces: question.normalizeSpaces, ignorePunctuation: false, ignoreHyphen: false, contractionInsensitive: false }
}
/** All answer and rule edits appear exclusively in the scoring-guide tab. */
export function ExamDraftEditor({ version, book, change, t, disabled = false, sessionId, transcript }: { sessionId?: StudentSessionId; transcript?: AudioActions['transcript']; version: ExamVersion; book?: KnowledgeBook; change(value: ExamVersion): void; t: ExamTranslate; disabled?: boolean }) {
  const update = (question: ExamQuestion) => {
    const questions = version.questions.map(item => item.id === question.id ? question : item)
    change({ ...version, questions, totalPoints: Math.round(questions.reduce((sum, item) => sum + item.maxPoints, 0) * 100) / 100 })
  }
  const updateRules = (question: ExamQuestion, patch: Partial<ReturnType<typeof questionAnswerRules>>) => {
    const rules = { ...questionAnswerRules(question), ...patch }
    update({ ...question, caseSensitive: rules.caseSensitive, normalizeSpaces: rules.ignoreSpaces, answerRules: rules })
  }
  return <div className={css.stack}><label>{t('titleLabel')}<input disabled={disabled} maxLength={200} value={version.title} onChange={event => change({ ...version, title: event.target.value })} /></label>{version.questions.map((question, index) => {
    const rules = questionAnswerRules(question)
    return <article className={css.question} key={question.id}>
    <h3>{t('question')} {index + 1} · {t(examKindKeys[question.kind])}</h3>
    {version.subject === 'english' && book && <QuestionAudioBinding key={question.id} question={question} book={book} update={update} t={t} disabled={disabled} sessionId={sessionId} transcript={transcript} />}
    <label>{t('prompt')}<textarea disabled={disabled} rows={3} value={question.prompt} maxLength={4000} onChange={event => update({ ...question, prompt: event.target.value })} /></label>
    {question.kind === 'single-choice' && <label>{t('options')}<textarea disabled={disabled} rows={4} value={question.options.join('\n')} onChange={event => update({ ...question, options: event.target.value.split('\n') })} /></label>}
    <div className={css.fields}><label>{t('answer')}<textarea disabled={disabled} rows={2} value={question.acceptedAnswers.join('\n')} onChange={event => update({ ...question, acceptedAnswers: event.target.value.split('\n') })} /></label><label>{t('points')}<input disabled={disabled} type="number" min={0.01} max={1000} step={0.01} value={question.maxPoints} onChange={event => update({ ...question, maxPoints: Number(event.target.value) })} /></label></div>
    <fieldset><legend>{t('answerRules')}</legend><div className={css.choice}>
      <label><input type="checkbox" disabled={disabled} checked={!rules.caseSensitive} onChange={event => updateRules(question, { caseSensitive: !event.target.checked })} />{t('ruleIgnoreCase')}</label>
      <label><input type="checkbox" disabled={disabled} checked={rules.ignoreSpaces} onChange={event => updateRules(question, { ignoreSpaces: event.target.checked })} />{t('ruleIgnoreSpaces')}</label>
      <label><input type="checkbox" disabled={disabled} checked={rules.ignorePunctuation} onChange={event => updateRules(question, { ignorePunctuation: event.target.checked })} />{t('ruleIgnorePunctuation')}</label>
      <label><input type="checkbox" disabled={disabled} checked={rules.ignoreHyphen} onChange={event => updateRules(question, { ignoreHyphen: event.target.checked })} />{t('ruleIgnoreHyphen')}</label>
      <label><input type="checkbox" disabled={disabled} checked={rules.contractionInsensitive} onChange={event => updateRules(question, { contractionInsensitive: event.target.checked })} />{t('ruleIgnoreContractions')}</label>
    </div><small className={css.note}>{t('answerRulesHelp')}</small></fieldset>
    <label>{t('rubric')}<textarea disabled={disabled} rows={2} value={question.rubric} onChange={event => update({ ...question, rubric: event.target.value })} /></label><label>{t('hint')}<textarea disabled={disabled} rows={2} value={question.hint} onChange={event => update({ ...question, hint: event.target.value })} /></label>
    <label>{t('concept')}<select disabled={disabled} value={question.concepts[0]!.conceptId} onChange={event => {
      const concept = book?.index?.concepts.find(item => item.id === event.target.value), source = concept?.sources[0], page = book?.pages.find(page => page.id === source?.pageId)
      if (concept && source && page?.contentSha256 && book?.index) update({ ...question, concepts: [{ bookId: book.book.id, indexSha256: book.index.review.candidateSha256, conceptId: concept.id, conceptTitle: concept.name, lessonId: source.lessonId, pageId: source.pageId, contentSha256: page.contentSha256 }] })
    }}>{book?.index?.concepts.map(concept => <option key={concept.id} value={concept.id}>{concept.name}</option>) ?? <option value={question.concepts[0]!.conceptId}>{question.concepts[0]!.conceptTitle}</option>}</select></label>
  </article>
  })}</div>
}

/** Optional English listening prompt, edited only in the parent draft. */
function QuestionAudioBinding({ question, book, update, t, disabled, sessionId, transcript }: {
  question: ExamQuestion; book: KnowledgeBook; update(question: ExamQuestion): void; t: ExamTranslate; disabled: boolean;
  sessionId: StudentSessionId | undefined; transcript: AudioActions['transcript'];
}) {
  const legacy = question.audio
  const prompt = question.audioPrompt ?? (legacy ? { kind: 'recording' as const, audioId: legacy.audioId, sha256: legacy.sha256, startSeconds: legacy.segmentStart, endSeconds: legacy.segmentEnd, showText: false } : undefined)
  const recordings = book.audio ?? []
  const recording = recordings.find(row => row.id === prompt?.audioId && row.sha256 === prompt.sha256)
  const [reviewed, setReviewed] = useState<AudioTranscript | null>(null), [error, setError] = useState('')
  useEffect(() => {
    setReviewed(null); setError('')
    if (!recording || !sessionId || !transcript) return
    const controller = new AbortController()
    void transcript(sessionId, { action: 'read', bookId: book.book.id, audioId: recording.id, sha256: recording.sha256 }, controller.signal).then(value => {
      if (!controller.signal.aborted && value?.state === 'reviewed' && value.audioId === recording.id && value.sha256 === recording.sha256) setReviewed(value)
    }).catch(() => { if (!controller.signal.aborted) setError(t('listeningLoadFailed')) })
    return () => controller.abort()
  }, [recording, sessionId, transcript, book.book.id, t])
  function change(audioPrompt: ExamQuestion['audioPrompt']) {
    const { audio: _audio, audioPrompt: _prompt, ...rest } = question
    update({ ...rest, ...(audioPrompt ? { audioPrompt } : {}) })
  }
  return <fieldset><legend>{t('listeningOptional')}</legend>
    <label>{t('listeningKind')}<select disabled={disabled} value={prompt?.kind ?? ''} onChange={event => {
      if (event.target.value === 'tts') change({ kind: 'tts', text: '', showText: false })
      else if (event.target.value === 'recording') change({ kind: 'recording', showText: false })
      else change(undefined)
    }}><option value="">{t('listeningNone')}</option><option value="tts">{t('listeningTts')}</option><option value="recording">{t('listeningRecording')}</option></select></label>
    {prompt?.kind === 'recording' && <>
      <label>{t('listeningBind')}<select disabled={disabled} value={prompt.audioId ?? ''} onChange={event => {
        const selected = recordings.find(row => row.id === event.target.value)
        change({ ...prompt, audioId: selected?.id, sha256: selected?.sha256 })
      }}><option value="">{t('choose')}</option>{recordings.map(row => <option key={row.id} value={row.id}>{row.title}</option>)}</select></label>
      {reviewed && <label>{t('listeningSegment')}<select disabled={disabled} value={reviewed.segments.find(row => row.start === prompt.startSeconds && row.end === prompt.endSeconds)?.id ?? ''} onChange={event => {
        const segment = reviewed.segments.find(row => row.id === event.target.value)
        change({ ...prompt, startSeconds: segment?.start, endSeconds: segment?.end })
      }}><option value="">{t('listeningWhole')}</option>{reviewed.segments.map(row => <option key={row.id} value={row.id}>{row.start}–{row.end}s · {row.text}</option>)}</select></label>}
      {(['startSeconds', 'endSeconds'] as const).map(field => <label key={field}>{t(field === 'startSeconds' ? 'listeningStart' : 'listeningEnd')}<input type="number" min={0} step={0.1} disabled={disabled} value={prompt[field] ?? ''} onChange={event => change({ ...prompt, [field]: event.target.value === '' ? undefined : Number(event.target.value) })} /></label>)}
    </>}
    {error && <p role="alert">{error}</p>}
    {prompt && <><label>{t('listeningText')}<textarea disabled={disabled} maxLength={1200} value={prompt.text ?? ''} onChange={event => change({ ...prompt, text: event.target.value || undefined })} /></label><label><input type="checkbox" disabled={disabled} checked={prompt.showText} onChange={event => change({ ...prompt, showText: event.target.checked })} />{t('listeningShowText')}</label></>}
  </fieldset>
}
