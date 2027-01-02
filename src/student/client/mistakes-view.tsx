/** Human confirmation is the only path from recognition candidates to the notebook. */
import { useEffect, useMemo, useRef, useState } from 'react'
import { HistoricalMistake } from './mistake-intake.tsx'
import ConceptCheck, { WorkbookPoints } from './concept-check.tsx'
import { Button, MarkdownText, Modal } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { ResourceSnapshot } from '@deepseek-ai/dsh-client-resources/client'
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type { Mistake, MistakeCommand, MistakeReply, MistakeRow, MistakeLink, Capture, StudentSessionId, ErrorTag, MistakeExamRequest, ExamVersionReceipt, MistakeBatchDiagnosisItem, MistakeDiagnosisJob } from '../types.ts'
import type { LearningStatus } from '../profile/schema.ts'
import type { LinkSuggestion } from '../mistakes/suggestions.ts'
import type { TutoringSelection } from '../tutoring/schema.ts'
import { CHINESE_ERROR_TAGS, ENGLISH_ERROR_TAGS, MATH_ERROR_TAGS, mistakeLinkKey } from '../mistakes/schema.ts'
import { deriveWeakConcepts, mergeDiagnosisNote } from '../mistakes/diagnosis.ts'
import { knowledgeLinks } from '../knowledge/links.ts'
import { useBeforeUnloadGuard } from './client-utils.tsx'
import { useProgressiveList } from './use-progressive-list.ts'
import { MistakeSuggestions } from './mistake-suggestions.tsx'
import { mistakeAddress, type MistakeResource } from './mistakes-resource.ts'
import { MistakePreview, MistakeSources } from './mistakes-source.tsx'
import { knowledgeAddress, type KnowledgeResource } from './resource.ts'
import { splitPageAnnotations } from './knowledge/annotations.ts'
import { NS, type Translate } from './mistakes-copy.ts'
import css from './mistakes.module.css'

const ERROR_TAG_KEYS = {
  spelling: 'tag_spelling', grammar: 'tag_grammar', vocabulary: 'tag_vocabulary', comprehension: 'tag_comprehension', listening: 'tag_listening',
  pinyin: 'tag_pinyin', typo: 'tag_typo', polyphone: 'tag_polyphone', 'word-usage': 'tag_word-usage', recitation: 'tag_recitation', sentence: 'tag_sentence', reading: 'tag_reading',
  calculation: 'tag_calculation', concept: 'tag_concept', 'reading-condition': 'tag_reading-condition', modeling: 'tag_modeling', 'unit-format': 'tag_unit-format', 'geometry-visual': 'tag_geometry-visual', verification: 'tag_verification',
} as const satisfies Record<ErrorTag, Parameters<Translate>[0]>

/** Mutations retain Host revision checks; notices live outside the notebook panel. */
export interface MistakeActions {
  suggest?(question: Mistake, revision: number, signal: AbortSignal): Promise<LinkSuggestion[]>
  diagnoseBatch?(mistakeIds: string[], signal: AbortSignal): Promise<MistakeDiagnosisJob>
  diagnosisStatus?(signal: AbortSignal): Promise<MistakeDiagnosisJob | undefined>
  stopDiagnosis?(): Promise<MistakeDiagnosisJob | undefined>
  openExamAttempt?(attemptId: string): void
  createMistakeExam?(request: MistakeExamRequest): Promise<ExamVersionReceipt>
  addMathPitfall?(question: Mistake, link: MistakeLink): Promise<void>
  practiceGroup?(selection: Extract<TutoringSelection, { kind: 'mistakes' }>, requestId: string): Promise<void>
  explainMistake?(id: string, revision: number, requestId: string): Promise<void>
  practice?(id: string, revision: number, requestId: string): Promise<void>
  openSession(id: string): Promise<void>; command(request: MistakeCommand): Promise<MistakeReply>; notify(message: string, success: boolean): void
}
import { requestKnowledgeSection } from './knowledge-intent.ts'
type Props = PropsRuntime<'student.mistakes'> & PropsLocale<typeof NS> & { active?: boolean; openMistakeId?:string; mistakeStates?: Record<string, LearningStatus> | undefined; mistakeActions: (session: StudentSessionId) => MistakeActions }
type MistakeStage = 'redo' | 'correct' | 'check' | 'consolidated'
const mistakeStage = (s: LearningStatus | undefined): MistakeStage => !s || s === 'unknown' ? 'redo' : s === 'stable' ? 'consolidated' : s === 'progress' || s === 'review' ? 'check' : 'correct'
const STAGE_LABELS: Record<MistakeStage, Parameters<Translate>[0]> = { redo: 'stageRedo', correct: 'stageCorrect', check: 'stageCheck', consolidated: 'stageConsolidated' }
const question = (row: MistakeRow): row is MistakeRow & { value: Mistake } => row.value !== null && row.key.startsWith('question/')
const capture = (row: MistakeRow): row is MistakeRow & { value: Capture } => row.value !== null && row.key.startsWith('batch/')
const recognitionKeys = { received: 'received', running: 'recognizing', ready: 'recognized', failed: 'recognitionFailed' } as const
const notebooks = ['math', 'chinese', 'english', 'other'] as const
const PAGE_SIZE = 30
const sameLink = (a: MistakeLink, b: MistakeLink) => mistakeLinkKey(a) === mistakeLinkKey(b)
const diagnosisFinished = (status: MistakeDiagnosisJob['status']) => status === 'completed' || status === 'stopped' || status === 'interrupted' || status === 'failed'
const linkItemKey = (link: MistakeLink, index: number) => `${link.bookId}:${link.pageId}:${link.lessonId}:${link.conceptId ?? ''}:${index}`
const hasRunningPage = (b: Capture) => b.pages.some(page => page.state === 'running')
const batchReadyToFinish = (b: Capture) => !b.closed && b.pages.length > 0 && !hasRunningPage(b)
const toggleList = (list: string[], id: string, checked: boolean) => checked ? [...new Set([...list, id])] : list.filter(v => v !== id)
const buildMistakeExamRequest = (title: string, mode: 'redo' | 'variant', mistakeIds: string[], ids?: { requestId: string; paperId: string }): MistakeExamRequest => ({
  requestId: ids?.requestId ?? crypto.randomUUID(), paperId: ids?.paperId ?? crypto.randomUUID(),
  title, mode, firstMode: 'paper', rules: { kind: 'quiz', feedback: 'per-question', timeLimitMinutes: null, hintsAllowed: true }, mistakeIds, pointsPerQuestion: 10,
})
const Text = ({ text, t }: { text: string; t: Translate }) => <MarkdownText text={text} omitHtml labels={{ code: { copyLabel: t('copy'), copiedLabel: t('copied') }, footnotes: t('original') }} pathImages={{ resolve: () => undefined }} />

function LinkedPage({ session, link, active, useResource, t }: { session: StudentSessionId; link: MistakeLink; active: boolean; useResource: (address: string) => ResourceSnapshot<KnowledgeResource>; t: Translate }) {
  const [open, setOpen] = useState(false)
  const catalog = useResource(active && open ? knowledgeAddress(session, { kind: 'catalog' }) : '')
  const page = catalog.value?.kind === 'catalog' ? catalog.value.books.find(b => b.book.id === link.bookId)?.pages.find(p => p.id === link.pageId) : undefined
  const resource = useResource(active && open && page ? knowledgeAddress(session, { kind: 'page', bookId: link.bookId, pageId: page.id, revision: page.revision }) : '')
  const value = resource.value?.kind === 'page' ? resource.value : undefined, body = splitPageAnnotations(value?.markdown ?? '')
  const mdProps = { omitHtml: true, labels: { code: { copyLabel: t('copy'), copiedLabel: t('copied') }, footnotes: t('original') }, pathImages: { resolve: (path: string) => value?.images?.[path] } }
  return <details onToggle={e => setOpen(e.currentTarget.open)}><summary>{t('openBook')} · {link.label}</summary>{open && (value ? <>
    <MarkdownText text={body.text} {...mdProps} />
    {body.annotation && <details><summary>{t('pronunciation')}</summary><MarkdownText text={body.annotation} {...mdProps} /></details>}
  </> : <p>{resource.failure?.message ?? t('noText')}</p>)}</details>
}

function QuestionSources({ q, batch, sessionId, active, useResource, onOpenAttempt, onRegions, t }: {
  q: Mistake; batch?: Capture; sessionId: StudentSessionId; active: boolean; useResource: (address: string) => ResourceSnapshot<MistakeResource>
  onOpenAttempt?: (attemptId: string) => void; onRegions?: (regions: Mistake['regions']) => void; t: Translate
}) {
  if (q.examSource) {
    const fallback: Capture = batch ?? { id: q.batchId, title: q.examSource.paperId, subject: 'other', date: '', closed: true, pages: [] }
    return <section className={css.notice}>
      {t('examQuestionSource')} · {q.examSource.paperId} · {t('number')} {q.number}
      <Button size="sm" variant="ghost" onClick={() => onOpenAttempt?.(q.examSource!.attemptId)}>{t('openSourceAttempt')}</Button>
      <MistakeSources key={q.id} session={sessionId} batch={fallback} regions={q.regions} examSource={q.examSource} useResource={useResource} active={active} t={t} />
    </section>
  }
  return batch ? <MistakeSources key={q.id} session={sessionId} batch={batch} regions={q.regions} {...(onRegions && !q.schoolSource && !q.workbookSource ? { onRegions } : {})} useResource={useResource} active={active} t={t} /> : null
}

/** Subject browsing remains mounted behind intake and question dialogs. */
export function MistakePanel(props: Props) { return <MistakeNotebook key={props.sessionId} {...props} /> }
function MistakeNotebook({ active = true, openMistakeId, sessionId, bookId, pageIds, mistakeStates, useResource, t, mistakeActions }: Props) {
  const [refresh, setRefresh] = useState(0), [mode, setMode] = useState<'notebook' | 'pending'>('notebook')
  const [query, setQuery] = useState(''), [subject, setSubject] = useState<Capture['subject'] | undefined>(undefined), [id, setId] = useState<string | undefined>(undefined)
  const [edit, setEdit] = useState<{ q: Mistake; revision: number; original: string } | undefined>(undefined), [search, setSearch] = useState('')
  const [error, setError] = useState(''), [busy, setBusy] = useState(false), [confirm, setConfirm] = useState<MistakeCommand | undefined>(undefined)
  const [leaving, setLeaving] = useState<'close' | 'cancel' | undefined>(undefined), [saved, setSaved] = useState<Mistake | undefined>(undefined), [focusField, setFocusField] = useState<string | undefined>(undefined)
  const [detailsOpen, setDetailsOpen] = useState(false), [linkOpen, setLinkOpen] = useState(false), [checkedPhotos, setCheckedPhotos] = useState(false)
  const [queue, setQueue] = useState<string[]>([]), [intakeId, setIntakeId] = useState<string | undefined>(undefined), [selectedIds, setSelectedIds] = useState<string[]>([])
  const [filter, setFilter] = useState<'all' | 'unlinked' | 'partial' | 'staleFilter'>('all'), [tagFilter, setTagFilter] = useState<ErrorTag | ''>(''), [stageFilter, setStageFilter] = useState<MistakeStage | ''>('')
  const [group, setGroup] = useState(''), [practiceIds, setPracticeIds] = useState<string[]>([]), [showAllWeak, setShowAllWeak] = useState(false)
  const [diagnosisJob, setDiagnosisJob] = useState<MistakeDiagnosisJob | undefined>(undefined), [batchDiag, setBatchDiag] = useState<MistakeBatchDiagnosisItem[] | undefined>(undefined), [batchDiagPicked, setBatchDiagPicked] = useState<string[]>([])
  const [last, setLast] = useState<MistakeResource | undefined>(undefined)
  const diagAbort = useRef<AbortController | undefined>(undefined), groupRequest = useRef<{ key: string; id: string } | undefined>(undefined)
  const examPaperRequest = useRef<{ key: string; requestId: string; paperId: string } | undefined>(undefined), practiceRequest = useRef<{ id: string; request: string } | undefined>(undefined)
  const inFlight = useRef(false), form = useRef<HTMLDivElement>(null)
  const api = mistakeActions(sessionId), retry = () => setRefresh(n => n + 1)
  useEffect(() => () => diagAbort.current?.abort(), [])
  const diagnosing = diagnosisJob?.status === 'running' || diagnosisJob?.status === 'stopping'
  function showDiagnosisResult(job: MistakeDiagnosisJob) {
    setDiagnosisJob(job)
    if (!diagnosisFinished(job.status)) return
    setBatchDiag(job.items.length ? job.items : undefined)
    setBatchDiagPicked(job.items.map(item => item.mistakeId))
    if (!job.items.length && job.error) api.notify?.(job.error, false)
    else if (!job.items.length && job.failedChunks) api.notify?.(t('diagnosisPartial').replace('{n}', String(job.failedChunks)), false)
    else if (!job.items.length) api.notify?.(t('batchDiagnosisEmpty'), false)
  }
  async function followDiagnosis(signal: AbortSignal) {
    while (!signal.aborted && api.diagnosisStatus) {
      await new Promise<void>(resolve => {
        const finish = () => { clearTimeout(timer); signal.removeEventListener('abort', finish); resolve() }
        const timer = setTimeout(finish, 1000)
        signal.addEventListener('abort', finish, { once: true })
      })
      if (signal.aborted) return
      try {
        const job = await api.diagnosisStatus(signal)
        if (signal.aborted) return
        if (!job) return
        setDiagnosisJob(job)
        if (diagnosisFinished(job.status)) { showDiagnosisResult(job); return }
      } catch (reason) {
        if (!signal.aborted) api.notify?.(reason instanceof Error ? reason.message : t('failed'), false)
        return
      }
    }
  }
  useEffect(() => {
    if (!api.diagnosisStatus) return
    const ctl = new AbortController(); diagAbort.current = ctl
    void api.diagnosisStatus(ctl.signal).then(job => {
      if (ctl.signal.aborted || !job) return
      setDiagnosisJob(job)
      if (diagnosisFinished(job.status)) showDiagnosisResult(job)
      else void followDiagnosis(ctl.signal)
    }).catch(reason => { if (!ctl.signal.aborted) api.notify?.(reason instanceof Error ? reason.message : t('failed'), false) })
    return () => ctl.abort()
  }, [sessionId])
  useEffect(() => { if (!focusField) return; form.current?.querySelector<HTMLElement>(`[data-field="${focusField}"]`)?.focus(); setFocusField(undefined) }, [focusField])

  const resource = useResource<'student-mistakes'>(active ? mistakeAddress(sessionId, refresh) : '')
  useEffect(() => { if (resource.value) setLast(resource.value) }, [resource.value])
  const value = resource.value ?? last
  const catalog = useResource<'student-knowledge'>(active ? knowledgeAddress(sessionId, { kind: 'catalog' }, refresh) : '')
  const rows = value?.rows ?? [], catalogBooks = catalog.value?.kind === 'catalog' ? catalog.value.books : undefined
  const links = useMemo(() => catalogBooks ? knowledgeLinks(catalogBooks) : [], [catalogBooks])
  const linkKeySet = useMemo(() => new Set(links.map(mistakeLinkKey)), [links])
  const catalogReady = !!catalogBooks && !catalog.failure
  const batches = rows.filter(capture), questions = rows.filter(question)
  const batchById = new Map(batches.map(row => [row.value.id, row.value] as const))
  const selected = id ? questions.find(r => r.value.id === id) : undefined
  const sourceOwned = !!selected?.record && selected.record.source !== 'standalone'
  useEffect(()=>{
    if (openMistakeId && active && !edit) { setMode('notebook');setId(openMistakeId);setIntakeId(undefined);setQueue([]) }
  },[openMistakeId,active])
  const batchTargetId = edit?.q.batchId ?? saved?.batchId ?? selected?.value.batchId ?? id
  const batch = batchTargetId ? batches.find(r => r.value.id === batchTargetId) : undefined
  const linkSubject = batch?.value.subject ?? subject
  const subjectLinks = useMemo(() => {
    if (!catalogBooks) return []
    const bookIds = new Set(catalogBooks.filter(book => book.book.subject === linkSubject).map(book => book.book.id))
    return links.filter(link => bookIds.has(link.bookId))
  }, [catalogBooks, links, linkSubject])
  const dirty = !!edit && JSON.stringify(edit.q) !== edit.original
  useBeforeUnloadGuard(dirty)

  async function run(action: () => Promise<void>) {
    if (inFlight.current) return
    inFlight.current = true; setBusy(true); setError('')
    try { await action(); retry() }
    catch (e) { const message = e instanceof Error ? e.message : t('failed'); setError(message); api.notify?.(message, false); retry() }
    finally { inFlight.current = false; setBusy(false) }
  }
  const clearEditor = () => { setEdit(undefined); setSaved(undefined); setError('') }
  const close = () => { if (busy) return; if (dirty) { setLeaving('close'); return }; clearEditor(); setId(undefined); setQueue([]); setIntakeId(undefined) }
  const [checkedSource, setCheckedSource] = useState(false)
  const start = (q: Mistake, revision: number) => { setCheckedSource(false); setId(q.id); setEdit({ q: structuredClone(q), revision, original: JSON.stringify(q) }); setSearch(''); setSaved(undefined); setDetailsOpen(false); setLinkOpen(q.links.length > 0); setError('') }
  const openBatchManager = (batchId: string) => { clearEditor(); setIntakeId(batchId); setQueue([]); setId(batchId); setSelectedIds([]) }
  const openCandidateReview = (batchId: string, list: Array<MistakeRow & { value: Mistake }>, target: MistakeRow & { value: Mistake }) => { setIntakeId(batchId); setQueue(list.map(i => i.value.id)); start(target.value, target.revision) }
  const openQuestion = (q: Mistake, revision: number, editing: boolean) => { setQueue([]); setIntakeId(undefined); if (editing) start(q, revision); else { clearEditor(); setId(q.id) } }
  const batchCandidatesOf = (batchId: string) => questions.filter(q => q.value.batchId === batchId && !q.value.confirmed)
  const isBatchEmpty = (b: Capture) => !b.pages.length && !questions.some(q => q.value.batchId === b.id)
  const hasRecognitionEdits = (b: Capture) => questions.some(q => q.value.batchId === b.id && (q.value.confirmed || !b.pages.some(p => p.requestId === q.operationId)))
  const startBatchReview = (batchRow: MistakeRow & { value: Capture }) => {
    const list = sortBatchCandidates(batchRow.value, batchCandidatesOf(batchRow.value.id))
    if (list.length) { setSelectedIds([]); openCandidateReview(batchRow.value.id, list, list[0]!) } else openBatchManager(batchRow.value.id)
  }
  const finishBatchDirect = (batchRow: MistakeRow & { value: Capture }) => void run(async () => {
    await api.command({ action: 'finish', id: batchRow.value.id, revision: batchRow.revision, operationId: crypto.randomUUID() })
    clearEditor(); setId(undefined); setQueue([]); setIntakeId(undefined); api.notify?.(t('finished'), true)
  })
  const needsReview = (q: Mistake) => !q.confirmed && q.regions.some(r => r.pageId !== q.regions[0]?.pageId || (r.width === 1 && r.height === 1))
  const canQuickCollect = (q: Mistake) => Boolean(!needsReview(q) && q.stem.trim() && q.judgment !== 'unknown' && (q.regions.length > 0 || q.examSource) && (!catalogReady || q.links.every(link => linkKeySet.has(mistakeLinkKey(link)))))
  const latestBatchRevision = (reply: MistakeReply | undefined, batchId: string, fallback: number) => reply?.rows?.find(row => row.key === `batch/${batchId}`)?.revision ?? fallback
  async function maybeAutoFinishBatch(batchRow: MistakeRow & { value: Capture }, batchRev: number, shouldFinish: boolean, fallbackKey?: Parameters<Translate>[0]): Promise<boolean> {
    if (shouldFinish) { await api.command({ action: 'finish', id: batchRow.value.id, revision: batchRev, operationId: crypto.randomUUID() }); api.notify?.(t('autoFinished'), true); return true }
    if (fallbackKey) api.notify?.(t(fallbackKey), true)
    return false
  }
  function collectBatchAll(batchRow: MistakeRow & { value: Capture }) {
    const all = batchCandidatesOf(batchRow.value.id), ready = all.filter(q => canQuickCollect(q.value))
    if (!ready.length) return
    void run(async () => {
      let batchRev = batchRow.revision
      for (const item of ready) {
        const reply = await api.command({ action: 'save', question: { ...item.value, confirmed: true }, revision: item.revision, operationId: crypto.randomUUID() })
        batchRev = latestBatchRevision(reply, batchRow.value.id, batchRev)
      }
      await maybeAutoFinishBatch(batchRow, batchRev, ready.length === all.length && batchReadyToFinish(batchRow.value), 'saved')
      setSelectedIds(ids => ids.filter(v => !ready.some(item => item.value.id === v)))
    })
  }
  function quickCollectOne(item: MistakeRow & { value: Mistake }, batchRow: MistakeRow & { value: Capture }) {
    if (!canQuickCollect(item.value)) { setIntakeId(batchRow.value.id); start(item.value, item.revision); return }
    const remaining = batchCandidatesOf(batchRow.value.id).filter(q => q.value.id !== item.value.id)
    void run(async () => {
      const reply = await api.command({ action: 'save', question: { ...item.value, confirmed: true }, revision: item.revision, operationId: crypto.randomUUID() })
      await maybeAutoFinishBatch(batchRow, latestBatchRevision(reply, batchRow.value.id, batchRow.revision), !remaining.length && batchReadyToFinish(batchRow.value), 'saved')
      setSelectedIds(ids => ids.filter(v => v !== item.value.id))
    })
  }
  function quickDismissOne(item: MistakeRow & { value: Mistake }, batchRow: MistakeRow & { value: Capture }) {
    const remaining = batchCandidatesOf(batchRow.value.id).filter(q => q.value.id !== item.value.id)
    const hasConfirmed = questions.some(q => q.value.batchId === batchRow.value.id && q.value.confirmed)
    void run(async () => {
      const reply = await api.command({ action: 'delete', id: item.value.id, revision: item.revision, operationId: crypto.randomUUID() })
      await maybeAutoFinishBatch(batchRow, latestBatchRevision(reply, batchRow.value.id, batchRow.revision), !remaining.length && hasConfirmed && batchReadyToFinish(batchRow.value), 'removed')
      setSelectedIds(ids => ids.filter(v => v !== item.value.id))
    })
  }
  const create = (source: Capture, pageId: string) => { setIntakeId(source.id); start({ id: crypto.randomUUID(), batchId: source.id, number: '', stem: '', answer: '', reference: '', note: '', judgment: 'unknown', errorTags: [], grading: 'parent', confirmed: false, links: [], regions: [{ pageId, x: 0, y: 0, width: 1, height: 1 }] }, 0) }
  const changed = edit && (selected ? selected.revision !== edit.revision : edit.revision !== 0)
  const update = (next: Partial<Mistake>) => {
    if (next.regions) setCheckedSource(false)
    if (edit) setEdit({ ...edit, q: { ...edit.q, ...next } })
  }
  const invalid = (message: string, field: string) => { if (field === 'regions' || field === 'note' || field === 'number') setDetailsOpen(true); setError(message); setFocusField(field) }
  function validate(confirmed: boolean) {
    if (!edit) return false
    if (confirmed && !edit.q.stem.trim()) { invalid(t('validationStem'), 'stem'); return false }
    if (confirmed && edit.q.judgment === 'unknown') { invalid(t('validationJudgment'), 'judgment'); return false }
    if (confirmed && needsReview(edit.q) && !checkedSource) { setError(t('checkRegions')); return false }
    if (new Set(edit.q.regions.map(r => JSON.stringify(r))).size !== edit.q.regions.length) { invalid(t('duplicateRegion'), 'regions'); return false }
    if ((!selected?.record && !edit.q.regions.length && !edit.q.examSource && !edit.q.workbookSource) || edit.q.regions.some(r => r.width <= 0 || r.height <= 0 || r.x < 0 || r.y < 0 || r.x + r.width > 1.001 || r.y + r.height > 1.001)) { invalid(t('validationSource'), 'regions'); return false }
    return true
  }
  const nextWhileEditing = edit && intakeId ? questions.find(q => queue.includes(q.value.id) && q.value.id !== edit.q.id && !q.value.confirmed && q.value.batchId === intakeId) : undefined
  function save(confirmed: boolean) {
    if (!edit || changed || !validate(confirmed)) return
    if (confirmed && catalogReady && edit.q.links.some(link => !linkKeySet.has(mistakeLinkKey(link)))) { setLinkOpen(true); setError(t('staleResolve')); return }
    const q = { ...edit.q, confirmed: confirmed || edit.q.confirmed }
    if (q.note.length > 8000) { invalid(t('validationNote'), 'note'); return }
    const nextItem = confirmed ? nextWhileEditing : undefined, wasConfirmed = edit.q.confirmed, currentIntake = intakeId, currentBatch = batch
    const otherUnconfirmed = currentBatch ? batchCandidatesOf(currentBatch.value.id).filter(item => item.value.id !== q.id) : []
    const canAutoFinish = Boolean(confirmed && currentIntake && currentBatch && !otherUnconfirmed.length && batchReadyToFinish(currentBatch.value))
    void run(async () => {
      const reply = await api.command({ action: 'save', question: q, revision: edit.revision, operationId: crypto.randomUUID() })
      setSelectedIds(ids => ids.filter(v => v !== q.id))
      if (nextItem) { api.notify?.(t('saved'), true); setQueue(items => items.filter(item => item !== q.id)); start(nextItem.value, nextItem.revision) }
      else if (currentBatch && await maybeAutoFinishBatch(currentBatch, latestBatchRevision(reply, currentBatch.value.id, currentBatch.revision), canAutoFinish)) { clearEditor(); setId(undefined); setQueue([]); setIntakeId(undefined) }
      else if (confirmed && wasConfirmed && !currentIntake) { api.notify?.(t('saved'), true); clearEditor() }
      else { api.notify?.(t(q.confirmed ? 'saved' : 'savedDraft'), true); setEdit(undefined); setSaved(q) }
    })
  }
  function dismissCandidate() {
    if (!edit || changed || edit.q.confirmed || edit.revision <= 0) return
    const targetId = edit.q.id, targetRevision = edit.revision, nextItem = nextWhileEditing, currentIntake = intakeId
    void run(async () => {
      await api.command({ action: 'delete', id: targetId, revision: targetRevision, operationId: crypto.randomUUID() })
      setSelectedIds(ids => ids.filter(v => v !== targetId)); api.notify?.(t('removed'), true)
      if (nextItem) { setQueue(items => items.filter(item => item !== targetId)); start(nextItem.value, nextItem.revision) }
      else if (currentIntake) { setEdit(undefined); setSaved({ ...edit.q, confirmed: true }) }
      else { clearEditor(); setId(undefined) }
    })
  }
  const returnIntake = () => { const target = intakeId ?? batch?.value.id; clearEditor(); setId(target); setQueue([]) }
  const confirmed = questions.filter(q => q.value.confirmed), subjectCounts: Record<Capture['subject'], number> = { math: 0, chinese: 0, english: 0, other: 0 }
  for (const q of confirmed) { const s = batchById.get(q.value.batchId)?.subject; if (s) subjectCounts[s] += 1 }
  const openBatches = batches.filter(b => !b.value.closed)
  const stale = (q: Mistake) => catalogReady && q.links.some(link => !linkKeySet.has(mistakeLinkKey(link)))
  const groupKey = (link: MistakeLink) => JSON.stringify([link.bookId, link.lessonId, link.conceptId ?? ''])
  const { practiceLinks, practiceLinkKeySet } = useMemo(() => {
    if (!catalogBooks) return { practiceLinks: [] as MistakeLink[], practiceLinkKeySet: new Set<string>() }
    const enabled = new Set(catalogBooks.filter(b => b.book.enabled !== false).map(b => b.book.id))
    const list = links.filter(link => enabled.has(link.bookId))
    return { practiceLinks: list, practiceLinkKeySet: new Set(list.map(mistakeLinkKey)) }
  }, [catalogBooks, links])
  const linkedLessonKeys = new Set<string>(), linkedConceptKeys = new Set<string>()
  for (const row of confirmed) {
    if (subject && batchById.get(row.value.batchId)?.subject !== subject) continue
    for (const link of row.value.links) {
      if (!link.lessonId || !practiceLinkKeySet.has(mistakeLinkKey(link))) continue
      linkedLessonKeys.add(`${link.bookId}\0${link.lessonId}`)
      if (link.conceptId) linkedConceptKeys.add(`${link.bookId}\0${link.lessonId}\0${link.conceptId}`)
    }
  }
  const groupMap = new Map<string, MistakeLink>()
  for (const link of practiceLinks) if (link.lessonId && (link.conceptId ? linkedConceptKeys.has(`${link.bookId}\0${link.lessonId}\0${link.conceptId}`) : linkedLessonKeys.has(`${link.bookId}\0${link.lessonId}`))) groupMap.set(groupKey(link), link)
  const groups = [...groupMap.entries()], groupLink = groups.find(([key]) => key === group)?.[1]
  const availableTags: readonly ErrorTag[] = subject === 'math' ? MATH_ERROR_TAGS : subject === 'chinese' ? CHINESE_ERROR_TAGS : subject === 'english' ? ENGLISH_ERROR_TAGS : []
  const weakReport = useMemo(() => catalogReady && catalogBooks ? deriveWeakConcepts({ questions: confirmed, batchById, books: catalogBooks, subject, mistakeStates }) : { concepts: [], attributedMistakeCount: 0, unattributedMistakeIds: [] }, [catalogReady, catalogBooks, confirmed, batchById, subject, mistakeStates])
  const questionById = new Map(questions.map(row => [row.value.id, row] as const))
  function startBatchDiagnosis() {
    if (!api.diagnoseBatch || diagnosing || busy) return
    const tried = new Set([...diagnosisJob?.items ?? [], ...diagnosisJob?.misses ?? []].filter(item => questionById.get(item.mistakeId)?.revision === item.revision).map(item => item.mistakeId))
    const targetIds = [...weakReport.unattributedMistakeIds].sort((a, b) => Number(tried.has(a)) - Number(tried.has(b))).slice(0, 20)
    if (!targetIds.length) return
    diagAbort.current?.abort()
    const startSignal = new AbortController().signal, poll = new AbortController()
    diagAbort.current = poll
    setError('')
    void api.diagnoseBatch(targetIds, startSignal)
      .then(job => {
        if (poll.signal.aborted) return
        setDiagnosisJob(job)
        if (diagnosisFinished(job.status)) showDiagnosisResult(job)
        else void followDiagnosis(poll.signal)
      })
      .catch(reason => { if (poll.signal.aborted) return; const msg = reason instanceof Error ? reason.message : t('failed'); setError(msg); api.notify?.(msg, false) })
  }
  function stopBatchDiagnosis() {
    if (!api.stopDiagnosis) return
    const poll = diagAbort.current
    void api.stopDiagnosis().then(job => { if (job && !poll?.signal.aborted) setDiagnosisJob(job) }).catch(reason => { if (!poll?.signal.aborted) api.notify?.(reason instanceof Error ? reason.message : t('failed'), false) })
  }
  function applyBatchDiagnosis() {
    applySuggestions(batchDiag?.filter(item => batchDiagPicked.includes(item.mistakeId)) ?? [], true)
  }
  function applySuggestions(chosen: MistakeBatchDiagnosisItem[], batch: boolean) {
    if (!chosen.length) return
    void run(async () => {
      let applied = 0, stale = 0
      for (const item of chosen) {
        const current = questionById.get(item.mistakeId)
        if (!current) continue
        if (current.revision !== item.revision || item.links.some(link => !practiceLinkKeySet.has(mistakeLinkKey(link)))) { stale += 1; continue }
        const mergedLinks = [...current.value.links], seenLinks = new Set(mergedLinks.map(mistakeLinkKey))
        for (const link of item.links) { const k = mistakeLinkKey(link); if (!seenLinks.has(k) && mergedLinks.length < 20) { seenLinks.add(k); mergedLinks.push(link) } }
        await api.command({ action: 'save', revision: current.revision, operationId: crypto.randomUUID(), question: { ...current.value, links: mergedLinks, errorTags: [...new Set([...current.value.errorTags, ...item.errorTags])].slice(0, 5), note: item.diagnosis ? mergeDiagnosisNote(current.value.note, item.diagnosis) : current.value.note } })
        applied += 1
      }
      if (batch) { setBatchDiag(undefined); setBatchDiagPicked([]) }
      if (applied) api.notify?.(t('batchDiagnosisApplied').replace('{n}', String(applied)), true)
      if (stale) api.notify?.(t('diagnosisStale'), false)
    })
  }
  const normalizedQuery = query.toLocaleLowerCase()
  const filtered = confirmed.filter(r => {
    if (groupLink && !r.value.links.some(link => link.bookId === groupLink.bookId && link.lessonId === groupLink.lessonId && (!groupLink.conceptId || link.conceptId === groupLink.conceptId) && practiceLinkKeySet.has(mistakeLinkKey(link)))) return false
    if ((filter === 'unlinked' && r.value.links.length) || (filter === 'partial' && r.value.judgment !== 'partial') || (filter === 'staleFilter' && !stale(r.value))) return false
    if ((tagFilter && !r.value.errorTags.includes(tagFilter)) || (stageFilter && mistakeStage(mistakeStates?.[r.value.id]) !== stageFilter)) return false
    if (bookId && !r.value.links.some(l => l.bookId === bookId && (!pageIds?.length || pageIds.includes(l.pageId)))) return false
    const sourceBatch = batchById.get(r.value.batchId)
    return (!subject || sourceBatch?.subject === subject) && (!normalizedQuery || (r.value.stem + r.value.answer + (sourceBatch?.title ?? '')).toLocaleLowerCase().includes(normalizedQuery))
  }).sort((a, b) => b.revision - a.revision)
  function sortBatchCandidates(batchValue: Capture, list: Array<MistakeRow & { value: Mistake }>) {
    const pageOrder = new Map(batchValue.pages.map((page, index) => [page.id, index] as const))
    return [...list].sort((a, b) => {
      const ra = a.value.regions[0], rb = b.value.regions[0]
      const pa = ra ? (pageOrder.get(ra.pageId) ?? Number.MAX_SAFE_INTEGER) : Number.MAX_SAFE_INTEGER
      const pb = rb ? (pageOrder.get(rb.pageId) ?? Number.MAX_SAFE_INTEGER) : Number.MAX_SAFE_INTEGER
      if (pa !== pb) return pa - pb
      if (ra && rb && Math.abs(ra.y - rb.y) > 0.02) return ra.y - rb.y
      if (ra && rb && ra.x !== rb.x) return ra.x - rb.x
      return a.revision - b.revision
    })
  }
  const paged = useProgressiveList(filtered, [subject, query, filter, tagFilter, stageFilter, group, bookId], PAGE_SIZE)
  const pending = openBatches.filter(b => (!subject || b.value.subject === subject) && b.value.title.toLocaleLowerCase().includes(normalizedQuery))
  const candidates = batch ? batchCandidatesOf(batch.value.id).filter(q => !saved?.confirmed || q.value.id !== saved.id) : []
  const next = questions.find(q => queue.includes(q.value.id) && q.value.id !== saved?.id && !q.value.confirmed && q.value.batchId === intakeId)
  const selectSubject = (value?: Capture['subject']) => { setSubject(value); setQuery(''); setFilter('all'); setTagFilter(''); setStageFilter(''); setGroup(''); setPracticeIds([]); setMode('notebook') }
  const confirmAction = (request: MistakeCommand) => { setCheckedPhotos(false); setConfirm(request) }
  const mutate = async () => { if (!confirm) return; const req = confirm; await run(async () => { await api.command(req); setConfirm(undefined); clearEditor(); setId(req.action === 'delete' ? intakeId : undefined); api.notify?.(t(req.action === 'delete' ? 'removed' : 'finished'), true) }) }
  const confirmBatch = confirm?.action === 'finish' || confirm?.action === 'clean-empty' ? batches.find(row => row.value.id === confirm.id)?.value : undefined
  const emptyBatch = confirmBatch && isBatchEmpty(confirmBatch), finishBlocked = confirmBatch && batchCandidatesOf(confirmBatch.id).length > 0
  const visibleOpenBatches = openBatches.filter(b => !subject || b.value.subject === subject)
  const canDirectFinishSaved = Boolean(saved?.confirmed && intakeId && batch && !candidates.length && batchReadyToFinish(batch.value))
  const queueIndex = edit && queue.length > 1 ? queue.indexOf(edit.q.id) + 1 : 0
  const dialogFooter = saved ? <div className={css.toolbar}>
    {intakeId && (next ? <Button disabled={busy} onClick={() => start(next.value, next.revision)}>{t('reviewNext')}</Button> : canDirectFinishSaved && batch ? <Button disabled={busy} onClick={() => finishBatchDirect(batch)}>{t('finishIntakeDirect')}</Button> : <Button onClick={returnIntake}>{t(candidates.length ? 'returnIntake' : 'finishNow')}</Button>)}
    <Button variant="outline" onClick={close}>{t('returnNotebook')}</Button>{intakeId && <Button variant="outline" onClick={returnIntake}>{t('manageBatch')}</Button>}
  </div> : edit ? <div className={css.toolbar}>
    <Button variant="outline" disabled={busy} onClick={() => { if (dirty) setLeaving('cancel'); else setEdit(undefined) }}>{t('cancel')}</Button>
    {!edit.q.confirmed && edit.revision > 0 && <Button variant="ghost" disabled={busy || !!changed} onClick={dismissCandidate}>{t('notMistakeDelete')}</Button>}
    {!edit.q.confirmed && <Button variant="outline" disabled={busy || !!changed} onClick={() => save(false)}>{t('draft')}</Button>}
    <span className={css.footerSpacer} />
    <Button disabled={busy || !!changed} onClick={() => save(true)}>{edit.q.confirmed ? t('save') : nextWhileEditing ? `${t('confirmAndNext')}${queueIndex > 0 ? ` (${queueIndex}/${queue.length})` : ''}` : t('confirmAndFinish')}</Button>
  </div> : undefined

  return <section className={`${css.root} study-surface`} aria-label={t(bookId ? 'related' : 'shelf')}>
    <div className={css.shelfHeader}><div><h2>{t(bookId ? 'related' : 'subjectNotebook')}</h2>{!bookId && <p className={css.notice}>{t('shelfHint')}</p>}</div><span>{t('allScope')} · {value ? confirmed.length : '—'} {t('collected')}</span>
      {!bookId && value && <HistoricalMistake key={sessionId} subject={subject} busy={busy} t={t} save={(command,done)=>void run(async()=>{
        const {saved}=await api.command(command)
        if(!saved?.value||!('stem' in saved.value)) throw new Error(t('failed'))
        selectSubject(command.subject)
        done()
        api.notify?.(t('saved'),true)
        setId(saved.value.id)
      })}/>}
      <Button variant="outline" size="sm" disabled={busy} onClick={retry}>{t('refresh')}</Button></div>
    {resource.failure && <div className={css.readNotice} role="alert">{resource.failure.message || t('readFailed')} <Button variant="outline" size="sm" onClick={retry}>{t('refresh')}</Button></div>}
    {!value ? !resource.failure && <div role="status" aria-label={t('loading')}>{[0, 1, 2, 3].map(n => <div className={css.skeleton} key={n} />)}</div> : <>
      {!bookId && !!visibleOpenBatches.length && <section className={css.inlineReviewSection} aria-label={t('pendingSection')}>
        {visibleOpenBatches.map(row => {
          const batchCandidates = sortBatchCandidates(row.value, batchCandidatesOf(row.value.id)), readyCount = batchCandidates.filter(q => canQuickCollect(q.value)).length, batchModel = row.value.pages.find(page => page.model)?.model
          return <article className={css.inlineBatchCard} key={row.key}>
            <div className={css.inlineBatchHead}>
              <div className={css.inlineBatchTitle}><h3>{t('pendingSection')} · {row.value.title}</h3><span className={css.notice}>{t(row.value.subject)} · {row.value.pages.length} {t('photo')} · {batchCandidates.length} {t('awaiting')}{batchModel ? ` · ${batchModel.provider} / ${batchModel.model}` : ''}</span></div>
              <div className={css.toolbar}>
                {readyCount > 0 && <Button size="sm" disabled={busy} onClick={() => collectBatchAll(row)}>{t('collectAll')} · {readyCount}</Button>}
                {!batchCandidates.length && !hasRunningPage(row.value) && row.value.pages.length > 0 && <Button size="sm" disabled={busy} onClick={() => finishBatchDirect(row)}>{t('finishIntakeDirect')}</Button>}
                {isBatchEmpty(row.value) && <Button size="sm" variant="outline" disabled={busy} onClick={() => confirmAction({ action: 'clean-empty', id: row.value.id, revision: row.revision, operationId: crypto.randomUUID() })}>{t('cleanEmpty')}</Button>}
                <Button size="sm" variant="outline" onClick={() => openBatchManager(row.value.id)}>{t('manageBatch')}</Button>
              </div>
            </div>
            {!!batchCandidates.length && <div className={css.inlineCandidateList}>{batchCandidates.map(qRow => {
              const ok = canQuickCollect(qRow.value), judgmentTone = qRow.value.judgment === 'wrong' ? 'error' : qRow.value.judgment === 'partial' ? 'warn' : undefined
              return <div className={css.inlineCandidateRow} key={qRow.key}>
                <button className={css.previewButton} aria-label={`${t('edit')} · ${qRow.value.number || t('noNumber')}`} onClick={() => openCandidateReview(row.value.id, batchCandidates, qRow)}><MistakePreview {...{ active, t }} session={sessionId} batch={row.value} q={qRow.value} useResource={useResource<'student-mistakes'>} /></button>
                <div className={css.questionBody}>
                  <div className={css.stemExcerpt}><Text text={qRow.value.stem.slice(0, 300)} t={t} /></div>
                  {qRow.value.answer && <div className={css.inlineAnswer}>{t('answer')} · {qRow.value.answer.slice(0, 140)}</div>}
                  {qRow.value.note && <div className={css.inlineAnswer}>{qRow.value.note.slice(0, 160)}</div>}
                  <div className={css.metadata}>{qRow.value.number && <span>{qRow.value.number}</span>}<span data-tone={judgmentTone}>{t(qRow.value.judgment)}</span>{qRow.value.links.filter(l => l.conceptId).map((link, idx) => <span data-tone="info" key={`${link.conceptId}:${idx}`}>{link.label.split(' · ').at(-1)}</span>)}{qRow.value.errorTags.map(tag => <span key={tag}>{t(ERROR_TAG_KEYS[tag])}</span>)}{!ok && <span data-tone="warn">{t(needsReview(qRow.value) ? 'checkRegions' : 'needsFixHint')}</span>}</div>
                </div>
                <div className={css.rowActions}>
                  <Button size="sm" disabled={busy} onClick={() => quickCollectOne(qRow, row)}>{t(ok ? 'collectOne' : 'edit')}</Button>
                  {ok && <Button size="sm" variant="outline" disabled={busy} onClick={() => openCandidateReview(row.value.id, batchCandidates, qRow)}>{t('edit')}</Button>}
                  <Button size="sm" variant="ghost" disabled={busy} onClick={() => quickDismissOne(qRow, row)}>{t('dismissShort')}</Button>
                </div>
              </div>
            })}</div>}
          </article>
        })}
      </section>}
      <div className={!bookId ? css.workspace : undefined}>
        {!bookId && <nav className={css.subjects} aria-label={t('subjectNotebook')}>
          <button aria-current={!subject} onClick={() => selectSubject()}><span>{t('allQuestions')}</span><span className={css.subjectCount}>{confirmed.length}</span></button>
          {notebooks.filter(s => s !== 'other' || batches.some(b => b.value.subject === s)).map(s => <button key={s} aria-current={subject === s} aria-label={`${t(`${s}Notebook`)} ${subjectCounts[s]} ${t('collected')}`} onClick={() => selectSubject(s)}><span className={css.subjectBook} data-subject={s} aria-hidden="true" /><span>{t(s)}</span><span className={css.subjectCount}>{subjectCounts[s]}</span></button>)}
        </nav>}
        <div className={css.panel}>
          {!bookId && mode === 'notebook' && catalogReady && confirmed.length > 0 && (weakReport.concepts.length > 0 || (weakReport.unattributedMistakeIds.length > 0 && !!api.diagnoseBatch)) && <section className={css.weakCard} aria-label={t('weakConceptsTitle')}>
            <div className={css.panelHead}>
              <div><h3>{t('weakConceptsTitle')}</h3><span className={css.notice}>{weakReport.concepts.length > 0 ? t('weakConceptsSummary').replace('{n}', String(weakReport.concepts.length)) : t('weakConceptsEmpty')}{weakReport.unattributedMistakeIds.length > 0 ? ` · ${t('weakUnattributed').replace('{n}', String(weakReport.unattributedMistakeIds.length))}` : ''}</span></div>
              {api.diagnoseBatch && weakReport.unattributedMistakeIds.length > 0 && <div className={css.toolbar}>{diagnosing ? <Button size="sm" variant="outline" disabled={diagnosisJob?.status === 'stopping'} onClick={stopBatchDiagnosis}>{t(diagnosisJob?.status === 'stopping' ? 'diagnosisStopping' : 'diagnosisStop')}</Button> : <Button size="sm" variant={weakReport.concepts.length ? 'outline' : 'primary'} disabled={busy} onClick={startBatchDiagnosis}>{t(diagnosisJob?.status === 'interrupted' || diagnosisJob?.status === 'stopped' ? 'diagnosisContinue' : 'diagnoseBatch')} · {Math.min(20, weakReport.unattributedMistakeIds.length)}</Button>}</div>}
            </div>
            {diagnosing && diagnosisJob && <p className={css.notice} role="status">{t(diagnosisJob.status === 'stopping' ? 'diagnosisStopping' : 'diagnosingBatch')} · {diagnosisJob.completedChunks}/{diagnosisJob.totalChunks}</p>}
            {diagnosisJob?.status === 'stopped' && <p className={css.readNotice} role="status">{t('diagnosisStopped')}</p>}
            {diagnosisJob?.status === 'interrupted' && <p className={css.readNotice} role="status">{t('diagnosisInterrupted')}</p>}
            {diagnosisJob?.failedChunks ? <p className={css.readNotice} role="status">{t('diagnosisPartial').replace('{n}', String(diagnosisJob.failedChunks))}</p> : null}
            {catalogBooks && weakReport.unattributedMistakeIds.length > 0 && <ConceptCheck t={t} books={catalogBooks} job={diagnosisJob} disabled={busy || diagnosing} apply={item => applySuggestions([item], false)} rows={weakReport.unattributedMistakeIds.map(id => {
              const { value: q, revision } = questionById.get(id)!
              return { q, revision, subject: batchById.get(q.batchId)?.subject ?? 'other', stale: stale(q) }
            })} />}
            {batchDiag && batchDiag.length > 0 && <div className={css.diagReviewBox}>
              <div className={css.panelHead}><strong>{t('diagnoseBatchTitle')}</strong><div className={css.toolbar}><Button size="sm" disabled={busy || !batchDiagPicked.length} onClick={applyBatchDiagnosis}>{t('applyBatchDiagnosis')} · {batchDiagPicked.length}</Button><Button size="sm" variant="ghost" disabled={busy} onClick={() => { setBatchDiag(undefined); setBatchDiagPicked([]) }}>{t('cancel')}</Button></div></div>
              {batchDiag.map(item => { const current = questionById.get(item.mistakeId), q = current?.value, stale = !current || current.revision !== item.revision; return <label className={css.diagReviewRow} key={item.mistakeId}><input type="checkbox" checked={batchDiagPicked.includes(item.mistakeId)} disabled={busy || stale} onChange={e => setBatchDiagPicked(ids => toggleList(ids, item.mistakeId, e.target.checked))} /><div className={css.weakInfo}><strong>{q ? `${q.number ? `${q.number} · ` : ''}${q.stem.slice(0, 72)}` : item.mistakeId}</strong>{stale && <span className={css.readNotice}>{t('diagnosisStale')}</span>}{item.diagnosis && <span className={css.notice}>{item.diagnosis}</span>}<div className={css.metadata}>{item.links.map((link, idx) => <span data-tone="info" key={`${link.conceptId ?? link.pageId}:${idx}`}>{link.label.split(' · ').at(-1)}</span>)}{item.errorTags.map(tag => <span key={tag}>{t(ERROR_TAG_KEYS[tag])}</span>)}</div></div></label> })}
            </div>}
            {weakReport.concepts.length > 0 && <div className={css.weakList}>
              {(showAllWeak ? weakReport.concepts : weakReport.concepts.slice(0, 5)).map(item => {
                const activeGroup = group === item.groupKey
                return <div className={css.weakRow} data-active={activeGroup ? 'true' : undefined} key={item.key}>
                  <div className={css.weakInfo}>
                    <div className={css.weakTitleRow}><strong>{item.conceptName}</strong><span className={css.notice}>{item.bookTitle}{item.lessonTitle ? ` · ${item.lessonTitle}` : ''}</span></div>
                    <div className={css.metadata}><span data-tone={item.unconsolidatedCount > 0 ? 'error' : 'success'}>{item.mistakeCount} {t('questionsUnit')}</span>{mistakeStates !== undefined && item.unconsolidatedCount > 0 && <span data-tone="warn">{t('weakUnconsolidated').replace('{n}', String(item.unconsolidatedCount))}</span>}{item.topErrorTags.map(entry => <span key={entry.tag}>{t(ERROR_TAG_KEYS[entry.tag])} · {entry.count}</span>)}{item.prerequisites.length > 0 && <span data-tone="info">{t('weakPrereqPrefix')} · {item.prerequisites.map(p => p.name).join(' / ')}</span>}</div>
                    {item.sampleDiagnosis && <span className={css.notice}>{item.sampleDiagnosis}</span>}
                  </div>
                  <div className={css.toolbar}>
                    <Button size="sm" variant={activeGroup ? 'primary' : 'outline'} onClick={() => { setGroup(activeGroup ? '' : item.groupKey); setPracticeIds([]) }}>{t(activeGroup ? 'weakClearConcept' : 'weakFilterConcept')}</Button>
                    {api.practiceGroup && <Button size="sm" variant="outline" disabled={busy} onClick={() => void run(() => api.practiceGroup!({ kind: 'mistakes', group: { bookId: item.bookId, lessonId: item.lessonId, conceptId: item.conceptId }, questions: item.mistakes.slice(0, 5) }, crypto.randomUUID()))}>{t('weakPracticeConcept')}</Button>}
                    {(item.subject === 'math' || item.subject === 'english') && api.createMistakeExam && <Button size="sm" variant="ghost" disabled={busy} onClick={() => void run(async () => { await api.createMistakeExam!(buildMistakeExamRequest(`${item.conceptName} · ${t('weakExamConcept')}`, 'redo', item.mistakes.slice(0, 20).map(m => m.mistakeId))); api.notify?.(t('mathExamCreated'), true) })}>{t('weakExamConcept')}</Button>}
                  </div>
                </div>
              })}
              {weakReport.concepts.length > 5 && <div className={css.toolbar}><Button size="sm" variant="ghost" onClick={() => setShowAllWeak(v => !v)}>{showAllWeak ? t('close') : `${t('showAll')} · ${weakReport.concepts.length}`}</Button></div>}
            </div>}
          </section>}
          <div className={css.filterCard}>
            <div className={css.panelHead}><h3>{t(mode === 'pending' ? 'pendingIntake' : subject ? `${subject}Notebook` : 'allQuestions')}</h3><span className={css.notice}>{mode === 'notebook' ? `${filtered.length} ${t('matches')}` : `${pending.length} ${t('batchesUnit')}`}</span></div>
            <div className={css.searchRow}>
              <input aria-label={t('search')} placeholder={t('search')} value={query} onChange={e => setQuery(e.target.value)} />
              {mode === 'notebook' && api.practiceGroup && <label className={css.groupSelect}><span>{t('practiceGroup')}</span><select aria-label={t('practiceGroup')} value={groupLink ? group : ''} disabled={busy || !catalogReady} onChange={e => { setGroup(e.target.value); setPracticeIds([]) }}><option value="">{t('allQuestions')}</option>{groups.map(([key, link]) => <option key={key} value={key}>{link.label}</option>)}</select></label>}
            </div>
            {mode === 'notebook' && <div className={css.toolbar}>{(['all', 'unlinked', 'partial', 'staleFilter'] as const).map(key => <Button key={key} size="sm" variant={filter === key ? 'primary' : 'outline'} disabled={key === 'staleFilter' && !catalogReady} onClick={() => setFilter(key)}>{t(key === 'all' ? 'allQuestions' : key)}</Button>)}
              {availableTags.length > 0 && <select aria-label={t('errorTagFilter')} value={tagFilter} onChange={e => { setTagFilter(e.target.value as ErrorTag | ''); setPracticeIds([]) }}><option value="">{t('allTags')}</option>{availableTags.map(tag => <option key={tag} value={tag}>{t(ERROR_TAG_KEYS[tag])}</option>)}</select>}
              {mistakeStates !== undefined && <select aria-label={t('stageFilter')} value={stageFilter} onChange={e => { setStageFilter(e.target.value as MistakeStage | ''); setPracticeIds([]) }}><option value="">{t('stageAll')}</option>{(['redo', 'correct', 'check', 'consolidated'] as const).map(stage => <option key={stage} value={stage}>{t(STAGE_LABELS[stage])}</option>)}</select>}
              {groupLink && api.practiceGroup && <Button size="sm" disabled={busy || !practiceIds.some(id => filtered.some(row => row.value.id === id))} onClick={() => void run(async () => {
                const selection: Extract<TutoringSelection, { kind: 'mistakes' }> = { kind: 'mistakes', group: { bookId: groupLink.bookId, lessonId: groupLink.lessonId!, ...(groupLink.conceptId ? { conceptId: groupLink.conceptId } : {}) }, questions: filtered.filter(row => practiceIds.includes(row.value.id)).map(row => ({ mistakeId: row.value.id, revision: row.revision })) }
                const key = JSON.stringify(selection)
                if (groupRequest.current?.key !== key) groupRequest.current = { key, id: crypto.randomUUID() }
                await api.practiceGroup!(selection, groupRequest.current.id); groupRequest.current = undefined; setPracticeIds([])
              })}>{t('practiceSelected')}</Button>}
              {(subject === 'math' || subject === 'english') && api.createMistakeExam && (['redo', 'variant'] as const).map(examMode => <Button key={examMode} size="sm" variant={examMode === 'redo' ? 'outline' : 'ghost'} disabled={busy || !practiceIds.some(id => filtered.some(row => row.value.id === id))} onClick={() => void run(async () => {
                const chosenIds = filtered.filter(row => practiceIds.includes(row.value.id)).map(row => row.value.id).slice(0, 20)
                if (!chosenIds.length) return
                const title = `${t(subject === 'english' ? 'englishNotebook' : 'mathNotebook')} · ${tagFilter ? t(ERROR_TAG_KEYS[tagFilter]) : t(examMode === 'redo' ? 'mathExamRedo' : 'mathExamVariant')}`
                const reqKey = JSON.stringify({ examMode, chosenIds, title })
                if (examPaperRequest.current?.key !== reqKey) examPaperRequest.current = { key: reqKey, requestId: crypto.randomUUID(), paperId: crypto.randomUUID() }
                await api.createMistakeExam!(buildMistakeExamRequest(title, examMode, chosenIds, examPaperRequest.current))
                examPaperRequest.current = undefined; setPracticeIds([]); api.notify?.(t('mathExamCreated'), true)
              })}>{t(examMode === 'redo' ? 'mathExamRedo' : 'mathExamVariant')}</Button>)}
            </div>}
          </div>
          {mode === 'pending' ? pending.length ? pending.map(row => {
            const batchCandidates = batchCandidatesOf(row.value.id)
            return <article className={css.row} key={row.key}>
              <h3>{row.value.title}</h3><span>{row.value.pages.length} {t('photo')} · {batchCandidates.length} {t('awaiting')}</span>
              <div className={css.toolbar}>
                {batchCandidates.length > 0 && <Button onClick={() => startBatchReview(row)}>{t('startReview')} · {batchCandidates.length}</Button>}
                {!batchCandidates.length && !hasRunningPage(row.value) && row.value.pages.length > 0 && <Button disabled={busy} onClick={() => finishBatchDirect(row)}>{t('finishIntakeDirect')}</Button>}
                <Button variant="outline" onClick={() => openBatchManager(row.value.id)}>{t('manageBatch')}</Button>
                {isBatchEmpty(row.value) && <Button variant="outline" onClick={() => confirmAction({ action: 'clean-empty', id: row.value.id, revision: row.revision, operationId: crypto.randomUUID() })}>{t('cleanEmpty')}</Button>}
              </div>
            </article>
          }) : <p>{t('noPending')}</p> : filtered.length ? <div className={css.questionList}>{paged.visible.map(row => {
            const source = batchById.get(row.value.batchId), stage = mistakeStates !== undefined ? mistakeStage(mistakeStates[row.value.id]) : undefined
            const judgmentTone = row.value.judgment === 'wrong' ? 'error' : row.value.judgment === 'partial' ? 'warn' : undefined
            const stageTone = stage === 'consolidated' ? 'success' : stage === 'check' ? 'info' : undefined
            return <article className={css.questionRow} key={row.key}>
              <button className={css.previewButton} aria-label={`${t('viewQuestion')} · ${row.value.number || t('noNumber')}`} onClick={() => openQuestion(row.value, row.revision, false)}>{source && <MistakePreview {...{ active, t }} session={sessionId} batch={source} q={row.value} useResource={useResource<'student-mistakes'>} />}</button>
              <div className={css.questionBody}>{(groupLink || ((subject === 'math' || subject === 'english') && api.createMistakeExam)) && <label className={css.practiceChoice}><input type="checkbox" checked={practiceIds.includes(row.value.id)} disabled={busy || (!practiceIds.includes(row.value.id) && practiceIds.length >= (groupLink ? 5 : 20))} onChange={e => setPracticeIds(ids => toggleList(ids, row.value.id, e.target.checked))} />{t(groupLink ? 'selectPractice' : 'mathExamSelect')}</label>}<div className={css.stemExcerpt}><Text text={row.value.stem.slice(0, 500)} t={t} /></div><small>{source?.title} · {row.value.number || t('noNumber')}{row.value.regions.length > 1 && ` · ${row.value.regions.length} ${t('sourceRegion')}`}</small>
                <div className={css.metadata}><span data-tone={judgmentTone}>{t(row.value.judgment)}</span>{stage && <span data-tone={stageTone}>{t(STAGE_LABELS[stage])}</span>}<span>{t(!row.value.links.length ? 'unlinked' : !catalogReady ? 'catalogUnknown' : stale(row.value) ? 'stale' : 'linkedCount')}</span>{row.value.errorTags.map(tag => <span key={tag}>{t(ERROR_TAG_KEYS[tag])}</span>)}</div>
              </div><div className={css.rowActions}><Button size="sm" variant="outline" onClick={() => openQuestion(row.value, row.revision, false)}>{t('viewQuestion')}</Button><Button size="sm" variant="ghost" onClick={() => openQuestion(row.value, row.revision, true)}>{t('edit')}</Button></div>
            </article>
          })}{paged.hasMore && <div className={css.toolbar}><Button variant="outline" size="sm" onClick={paged.showMore}>{t('showMore')} · {paged.visibleCount}/{paged.total}</Button><Button variant="ghost" size="sm" onClick={paged.showAll}>{t('showAll')}</Button></div>}</div> : <div className={css.empty}><p>{t(query || filter !== 'all' || tagFilter || stageFilter ? 'noMatches' : 'empty')}</p>{(query || filter !== 'all' || tagFilter || stageFilter) && <Button variant="outline" onClick={() => { setQuery(''); setFilter('all'); setTagFilter(''); setStageFilter('') }}>{t('clearFilters')}</Button>}</div>}
        </div>
      </div>
    </>}
    <Modal open={active && !!id} title={t(saved ? 'saved' : edit ? 'edit' : selected ? 'viewQuestion' : 'pendingIntake')} closeLabel={t('close')} onClose={close} className={css.dialog} contentClassName={css.dialogContent} footer={dialogFooter}>
      <div className={`${css.root} study-surface`} ref={form}>
        {error && <p role="alert">{error}</p>}
        {saved ? <div className={css.success} role="status"><h3>{canDirectFinishSaved ? t('intakeAllReviewed') : saved.confirmed ? `${t('collectedInto')} ${t(`${batch?.value.subject ?? subject ?? 'other'}Notebook`)}` : t('savedDraft')}</h3><p>{t(saved.confirmed ? 'savedHint' : 'draftOutside')}</p>{intakeId && <p>{t(candidates.length ? 'intakeBlocked' : 'intakeComplete')}</p>}</div> : edit ? <>
          {batch && <div className={css.reviewHeader}><strong>{batch.value.title}{edit.q.number ? ` · ${edit.q.number}` : ''}</strong>{queueIndex > 0 && <span className={css.reviewProgress}>{queueIndex} / {queue.length}</span>}</div>}
          {changed && <div role="alert"><p>{t('changed')}</p>{selected && <details open><summary>{t('useCurrent')}</summary>{(['stem', 'answer', 'reference', 'note'] as const).map(field => <section key={field}><h3>{t(field)}</h3><Text text={selected.value[field]} t={t} /></section>)}</details>}<Button variant="outline" onClick={() => setEdit(undefined)}>{t('useCurrent')}</Button>{selected && <Button variant="outline" onClick={() => setEdit({ ...edit, revision: selected.revision })}>{t('useDraft')}</Button>}</div>}
          <div className={css.compare}>
            <QuestionSources q={edit.q} {...(batch ? { batch: batch.value } : {})} sessionId={sessionId} active={active} useResource={useResource<'student-mistakes'>} {...(api.openExamAttempt ? { onOpenAttempt: api.openExamAttempt } : {})} onRegions={regions => update({ regions })} t={t} />
            <div className={css.fields}>
              {needsReview(edit.q) && <label><span><input type="checkbox" checked={checkedSource} onChange={e => setCheckedSource(e.target.checked)} /> {t('checkedSource')}</span></label>}
              {sourceOwned && <p className={css.notice}>{t('sourceReadOnly')}</p>}
              <label>{t('stem')}<textarea readOnly={sourceOwned} data-field="stem" rows={4} maxLength={8000} value={edit.q.stem} onChange={e => update({ stem: e.target.value })} /></label>
              <label>{t('answer')}<textarea readOnly={sourceOwned} data-field="answer" rows={2} maxLength={8000} value={edit.q.answer} onChange={e => update({ answer: e.target.value })} /></label>
              {edit.q.responseEvidence && <section className={css.notice}>
                <h3>{t('firstResponse')}</h3>
                {edit.q.responseEvidence.firstResponseStatus === 'visible' ? <Text text={edit.q.responseEvidence.firstResponse ?? ''} t={t} /> : <p>{t('responseUnknown')}</p>}
                {edit.q.responseEvidence.correctedResponse && <><h3>{t('correctedResponse')}</h3><Text text={edit.q.responseEvidence.correctedResponse} t={t} /></>}
              </section>}
              <div className={css.compactRow}><label>{t('judgment')}<select disabled={sourceOwned} data-field="judgment" value={edit.q.judgment} onChange={e => update({ judgment: e.target.value as Mistake['judgment'] })}>{(['unknown', 'wrong', 'partial'] as const).map(k => <option key={k} value={k}>{t(k)}</option>)}</select></label></div>
              {(batch?.value.subject === 'math' || batch?.value.subject === 'chinese' || batch?.value.subject === 'english') && <fieldset><legend>{t('errorTags')}</legend><div className={css.tagGrid}>{(batch.value.subject === 'math' ? MATH_ERROR_TAGS : batch.value.subject === 'chinese' ? CHINESE_ERROR_TAGS : ENGLISH_ERROR_TAGS).map((tag: ErrorTag) => <label className={css.tagChip} key={tag}><input type="checkbox" checked={edit.q.errorTags.includes(tag)} disabled={!edit.q.errorTags.includes(tag) && edit.q.errorTags.length >= 5} onChange={e => update({ errorTags: e.target.checked ? [...edit.q.errorTags, tag] : edit.q.errorTags.filter(item => item !== tag) })} /><span>{t(ERROR_TAG_KEYS[tag])}</span></label>)}</div></fieldset>}
              <details className={css.collapseSection} open={linkOpen} onToggle={e => setLinkOpen(e.currentTarget.open)}>
                <summary><span>{t('optionalLink')}</span><span className={css.notice}>{edit.q.links.length ? `${t('linkedSummary')} · ${edit.q.links.length}` : t('unlinked')}</span></summary>
                <div className={css.collapseBody}>
                  {api.suggest && catalogReady && <MistakeSuggestions key={JSON.stringify([edit.q.id, edit.q.stem, edit.revision])} question={edit.q} revision={edit.revision} suggest={api.suggest} choose={link => update({ links: [...edit.q.links, link] })} preview={link => <LinkedPage session={sessionId} link={link} useResource={useResource<'student-knowledge'>} {...{ active, t }} />} t={t} />}
                  {!catalogReady && <p role="status">{t(catalog.failure ? 'linkUnavailable' : 'loading')}</p>}
                  {edit.q.links.map((link, index) => <div key={linkItemKey(link, index)}><span>{link.label} {catalogReady && !linkKeySet.has(mistakeLinkKey(link)) && t('stale')}</span><Button size="sm" variant="outline" onClick={() => update({ links: edit.q.links.filter((_, n) => n !== index) })}>{t('remove')}</Button></div>)}
                  <label>{t('linkSearch')}<input value={search} onChange={e => setSearch(e.target.value)} /></label>
                  {(search ? subjectLinks.filter(link => link.label.toLocaleLowerCase().includes(search.toLocaleLowerCase())) : subjectLinks).slice(0, 30).map((link, index) => <div className={css.linkChoice} key={linkItemKey(link, index)}><LinkedPage session={sessionId} link={link} useResource={useResource<'student-knowledge'>} {...{ active, t }} /><Button variant="outline" size="sm" disabled={!catalogReady || edit.q.links.some(l => sameLink(l, link)) || edit.q.links.length >= 20} onClick={() => update({ links: [...edit.q.links, link] })}>{t('link')}</Button></div>)}
                </div>
              </details>
              <details className={css.collapseSection} open={detailsOpen} onToggle={e => setDetailsOpen(e.currentTarget.open)}>
                <summary><span>{t('moreDetails')}</span></summary>
                <div className={css.collapseBody}>
                  <div className={css.compactRow}>
                    <label>{t('number')}<input readOnly={sourceOwned} data-field="number" maxLength={40} value={edit.q.number} onChange={e => update({ number: e.target.value })} /></label>
                    <label>{t('reviewer')}<select value={edit.q.grading} onChange={e => update({ grading: e.target.value as Mistake['grading'] })}>{(['teacher', 'parent', 'self'] as const).map(k => <option key={k} value={k}>{t(k)}</option>)}</select></label>
                  </div>
                  <label>{t('reference')}<textarea readOnly={!!edit.q.examSource} data-field="reference" rows={2} maxLength={8000} value={edit.q.reference} onChange={e => update({ reference: e.target.value })} /></label>
                  <WorkbookPoints q={edit.q}/>
                  <label>{t('reasonLabel')}<input data-field="errorReason" maxLength={2000} value={edit.q.errorReason??''} onChange={e=>update({errorReason:e.target.value})}/></label>
                  <label>{t('note')}<textarea data-field="note" rows={2} maxLength={8000} value={edit.q.note} onChange={e => update({ note: e.target.value })} /></label>
                  {!!edit.q.regions.length && !sourceOwned && !edit.q.workbookSource && !edit.q.schoolSource && !edit.q.examSource && <details data-field="regions"><summary>{t('preciseCrop')}</summary>{edit.q.regions.map((region, index) => <fieldset key={`${region.pageId}:${index}`}><legend>{t('sourceRegion')} {index + 1}</legend>{(['x', 'y', 'width', 'height'] as const).map(axis => <label key={axis}>{t(axis)}<input type="number" min={axis === 'width' || axis === 'height' ? .001 : 0} max={1} step={.01} value={region[axis]} onChange={e => update({ regions: edit.q.regions.map((r, n) => n === index ? { ...r, [axis]: Number(e.target.value) } : r) })} /></label>)}</fieldset>)}</details>}
                </div>
              </details>
            </div>
          </div>
        </> : selected ? <>
          <h3>{batch?.value.title} · {selected.value.number || t('noNumber')}</h3><div className={css.toolbar}>{selected.value.confirmed && <>
            <Button size="sm" variant="outline" onClick={()=>requestKnowledgeSection('graph',{sessionId,mistakeId:selected.value.id})}>{t('reviewLocale')==='zh'?'查看知识图谱':'View knowledge graph'}</Button>
            <Button size="sm" variant="outline" onClick={()=>requestKnowledgeSection('bank',{sessionId,mistakeId:selected.value.id})}>{t('reviewLocale')==='zh'?'核对知识点与订正':'Review points and correct'}</Button>
          </>}{selected.value.confirmed && api.practice && <Button disabled={busy} onClick={() => void run(async () => { if (practiceRequest.current?.id !== selected.value.id) practiceRequest.current = { id: selected.value.id, request: crypto.randomUUID() }; await api.practice!(selected.value.id, selected.revision, practiceRequest.current.request); practiceRequest.current = undefined; close() })}>{t('practice')}</Button>}{selected.value.confirmed && api.explainMistake && <Button variant="outline" disabled={busy} onClick={() => void run(async () => { await api.explainMistake!(selected.value.id, selected.revision, crypto.randomUUID()); close() })}>{t('explainAnimated')}</Button>}{selected.value.confirmed && batch?.value.subject === 'math' && api.addMathPitfall && <Button variant="outline" disabled={busy} onClick={() => void run(async () => { const validLink = selected.value.links.find(link => link.lessonId && practiceLinks.some(current => sameLink(current, link))) ?? selected.value.links.find(link => !!link.lessonId); if (!validLink) throw new Error(t('mathPitfallNeedLink')); await api.addMathPitfall!(selected.value, validLink); api.notify?.(t('mathPitfallAdded'), true) })}>{t('mathPitfallAdd')}</Button>}<Button onClick={() => start(selected.value, selected.revision)}>{t('edit')}</Button><Button variant="outline" onClick={() => confirmAction({ action: 'delete', id: selected.value.id, revision: selected.revision, operationId: crypto.randomUUID() })}>{t('remove')}</Button></div>
          <div className={css.compare}><QuestionSources q={selected.value} {...(batch ? { batch: batch.value } : {})} sessionId={sessionId} active={active} useResource={useResource<'student-mistakes'>} {...(api.openExamAttempt ? { onOpenAttempt: api.openExamAttempt } : {})} t={t} /><div className={css.fields}>{!!selected.value.errorTags.length && <div className={css.metadata}>{selected.value.errorTags.map(tag => <span key={tag}>{t(ERROR_TAG_KEYS[tag])}</span>)}</div>}{selected.value.responseEvidence && <section><h3>{t('firstResponse')}</h3>{selected.value.responseEvidence.firstResponseStatus === 'visible' ? <Text text={selected.value.responseEvidence.firstResponse ?? ''} t={t} /> : <p>{t('responseUnknown')}</p>}{selected.value.responseEvidence.correctedResponse && <><h3>{t('correctedResponse')}</h3><Text text={selected.value.responseEvidence.correctedResponse} t={t} /></>}</section>}{(['stem', 'answer', 'reference', 'note'] as const).filter(field => selected.value[field] || field === 'stem' || field === 'answer').map(field => <section key={field}><h3>{t(field)}</h3><Text text={selected.value[field]} t={t} /></section>)}
            {!!selected.record?.points.length && <section><h3>{t('reviewLocale')==='zh'?'知识点':'Knowledge points'}</h3>
              {selected.record.points.map(p=><Button key={p.id} size="sm" variant="outline" onClick={()=>requestKnowledgeSection('graph',{sessionId,pointId:p.id})}>{p.name}</Button>)}
            </section>}
            {selected.record?.reviewStatus==='no-match' ? <p>{t('reviewLocale')==='zh'?'已确认暂无对应知识点':'Reviewed without a match'}</p>
              : !selected.record?.points.length && !selected.value.links.length && <p>{t('unlinked')}</p>}{selected.value.links.map((link, index) => <div key={linkItemKey(link, index)}>{catalogReady && !links.some(l => sameLink(l, link)) && <p>{t('stale')}</p>}<LinkedPage session={sessionId} link={link} useResource={useResource<'student-knowledge'>} {...{ active, t }} /></div>)}</div></div>
        </> : batch ? <>
          <h3>{batch.value.title}</h3><p className={css.notice}>{t('intakeFlow')}</p>
          {!batch.value.pages.length && <p>{t('emptyIntake')}</p>}
          {!batch.value.closed && <div className={css.toolbar}>
            {!!candidates.length && <Button disabled={busy} onClick={() => startBatchReview(batch)}>{t('startReview')} · {candidates.length}</Button>}
            {!batch.value.pages.length ? <Button variant="outline" disabled={busy || !!candidates.length} onClick={() => confirmAction({ action: 'clean-empty', id: batch.value.id, revision: batch.revision, operationId: crypto.randomUUID() })}>{t('cleanEmpty')}</Button> : <Button variant={candidates.length ? 'outline' : 'primary'} disabled={busy || !!candidates.length || hasRunningPage(batch.value)} onClick={() => finishBatchDirect(batch)}>{t('finishIntakeDirect')}</Button>}
            <Button variant="outline" disabled={busy || !batch.value.pages.length || hasRunningPage(batch.value) || hasRecognitionEdits(batch.value)} onClick={() => void run(async () => { await api.command({ action: 'recognize-paper', id: batch.value.id, pageIds: batch.value.pages.map(page => page.id), revision: batch.revision, operationId: crypto.randomUUID() }) })}>{t('retry')}</Button>
          </div>}
          {!!candidates.length && <p>{t('intakeBlocked')}</p>}
          {hasRecognitionEdits(batch.value) && <p className={css.notice}>{t('recognitionEdited')}</p>}
          <p>{t('paperHint')}</p>
          {batch.value.pages.map((page, index) => <div className={css.row} key={page.id}>
            <SourceDisclosure session={sessionId} batch={batch.value} pageId={page.id} index={index} useResource={useResource<'student-mistakes'>} {...{ active, t }} />
            <p role="status">{t(recognitionKeys[page.state])}{page.model && <> · {page.model.provider} / {page.model.model}</>}{page.startedAt && <> · {t('started')} <time dateTime={new Date(page.startedAt).toISOString()}>{new Date(page.startedAt).toLocaleTimeString()}</time></>}</p>{page.error && <p role="alert">{page.error}</p>}
            <div className={css.toolbar}>{page.sessionId ? <Button variant="outline" onClick={() => void run(() => api.openSession(page.sessionId!))}>{t('openSession')}</Button> : page.state !== 'received' && <span>{t('legacySession')}</span>}{!batch.value.closed && <Button variant="outline" onClick={() => create(batch.value, page.id)}>{t('manual')}</Button>}</div>
          </div>)}
          {!!questions.filter(q => q.value.batchId === batch.value.id).length && <fieldset><legend>{t('selectCandidates')}</legend>{questions.filter(q => q.value.batchId === batch.value.id).map(q => <div className={css.candidate} key={q.key}>{!q.value.confirmed && <input type="checkbox" aria-label={`${t('selectCandidates')} · ${q.value.number || t('noNumber')}`} checked={selectedIds.includes(q.value.id)} onChange={e => setSelectedIds(ids => toggleList(ids, q.value.id, e.target.checked))} />}<Button variant="outline" onClick={() => { if (q.value.confirmed) { setIntakeId(batch.value.id); clearEditor(); setId(q.value.id) } else openCandidateReview(batch.value.id, candidates, q) }}>{q.value.number || t('noNumber')} · {q.value.stem.slice(0, 100)} · {t(q.value.confirmed ? 'title' : 'unknown')}</Button></div>)}</fieldset>}
          {!!selectedIds.length && <Button disabled={busy || !candidates.some(q => selectedIds.includes(q.value.id))} onClick={() => { const chosen = candidates.filter(q => selectedIds.includes(q.value.id)); if (chosen[0]) openCandidateReview(batch.value.id, chosen, chosen[0]) }}>{t('reviewSelected')} · {selectedIds.length}</Button>}
        </> : <p>{t('removed')}</p>}
      </div>
    </Modal>
    <Modal open={active && !!leaving} title={t('discardPrompt')} closeLabel={t('continueEdit')} onClose={() => setLeaving(undefined)} footer={<div className={css.toolbar}><Button variant="outline" onClick={() => { clearEditor(); if (leaving === 'close') { setId(undefined); setQueue([]); setIntakeId(undefined) }; setLeaving(undefined) }}>{t('discard')}</Button><Button onClick={() => setLeaving(undefined)}>{t('continueEdit')}</Button></div>} />
    <Modal open={active && !!confirm} title={t(confirmBatch ? emptyBatch ? 'cleanEmpty' : 'finish' : 'remove')} closeLabel={t('cancel')} onClose={() => { if (!busy) setConfirm(undefined) }} footer={<div className={css.toolbar}><Button disabled={busy || !!finishBlocked || (!!confirmBatch && !checkedPhotos)} onClick={() => void mutate()}>{t(confirmBatch ? emptyBatch ? 'cleanEmpty' : 'finish' : 'remove')}</Button><Button variant="outline" disabled={busy} onClick={() => setConfirm(undefined)}>{t('cancel')}</Button></div>}>
      <div className={`${css.root} study-surface`}><p>{t(confirmBatch ? emptyBatch ? 'cleanEmptyPrompt' : 'finishPrompt' : 'deletePrompt')}</p>{confirmBatch && <label><span><input type="checkbox" checked={checkedPhotos} onChange={e => setCheckedPhotos(e.target.checked)} /> {t('checkPhotos')}</span></label>}{finishBlocked && <p role="alert">{t('intakeBlocked')}</p>}{error && <p role="alert">{error}</p>}</div>
    </Modal>
  </section>
}
function SourceDisclosure({ session, batch, pageId, index, active, useResource, t }: { session: StudentSessionId; batch: Capture; pageId: string; index: number; active: boolean; useResource: (address: string) => ResourceSnapshot<MistakeResource>; t: Translate }) {
  const [open, setOpen] = useState(false)
  return <details onToggle={e => setOpen(e.currentTarget.open)}><summary>{t('original')} · {index + 1}</summary>{open && <MistakeSources session={session} batch={batch} regions={[{ pageId, x: 0, y: 0, width: 1, height: 1 }]} {...{ active, useResource, t }} />}</details>
}
