/** The existing right sidebar selects short activities and links back to their conversation evidence. */
import { useRef, useState } from 'react'
import { z } from 'zod'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type { StudentSessionId } from '../types.ts'
import { selectionSchema, type ActivitySelection, type LearningOverview } from '../learning/activity-schema.ts'
import type { LearningActions } from './learning-actions.ts'
import { knowledgeAddress, studentResourceAddress } from './resource.ts'
import { mistakeAddress } from './mistakes-resource.ts'
import { audioBelongsToLesson } from '../knowledge/audio-schema.ts'
import type { Translate } from './locales.ts'
import css from './learning.module.css'

const overviewSchema: z.ZodType<LearningOverview> = z.object({ owner: z.object({ learnerId: z.string(), termId: z.string() }), activities: z.array(z.object({ id: z.string(), title: z.string(), sessionId: z.string(), state: z.enum(['active', 'paused', 'ended']), revision: z.number(), updatedAt: z.number() })), recommendations: z.array(z.object({ id: z.string(), activityId: z.string(), sessionId: z.string(), title: z.string(), reason: z.enum(['error', 'hint', 'listening']), questionId: z.string().optional(), attemptId: z.string().optional(), segmentId: z.string().optional(), source: z.enum(['parent', 'teacher', 'self']), at: z.number() })) })

export function LearningPanel({ sessionId, visible, useResource, api, t }: Pick<PropsRuntime<'student.desk'>, 'sessionId' | 'visible' | 'useResource'> & { api: LearningActions; t: Translate }) {
  const [refresh, setRefresh] = useState(0), [mode, setMode] = useState<ActivitySelection['kind']>(), [selected, setSelected] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('')
  const lock = useRef(false), request = useRef<{ key: string; id: string }>()
  const resource = useResource<'student'>(visible ? studentResourceAddress(sessionId, { kind: 'learning-overview' }) + `&refresh=${refresh}` : '')
  const raw = resource.value?.data
  const data = raw && typeof raw === 'object' && 'activities' in raw && 'recommendations' in raw ? overviewSchema.parse(raw) : undefined
  const catalog = useResource<'student-knowledge'>(visible && mode && mode !== 'mistake' ? knowledgeAddress(sessionId, { kind: 'catalog' }, refresh) : '')
  const mistakes = useResource<'student-mistakes'>(visible && mode === 'mistake' ? mistakeAddress(sessionId, refresh) : '')
  const options: { title: string; selection: ActivitySelection }[] = []
  if (catalog.value?.kind === 'catalog') for (const book of catalog.value.books) if (book.index && book.indexState === 'current' && book.book.enabled !== false) for (const lesson of book.index.lessons) {
    if (lesson.supplemental || !lesson.pageIds.every(id => book.pages.some(page => page.id === id && page.status === 'confirmed' && page.hasContent))) continue
    const selection = { bookId: book.book.id, lessonId: lesson.id, indexSha256: book.index.review.candidateSha256 }
    if (mode === 'passage') options.push({ title: `${book.book.title} · ${lesson.title}`, selection: { kind: 'passage', ...selection } })
    if (mode === 'audio') for (const audio of book.audio ?? []) if (audioBelongsToLesson(audio, lesson)) options.push({ title: `${lesson.title} · ${audio.title}`, selection: { kind: 'audio', ...selection, audioId: audio.id, sha256: audio.sha256 } })
  }
  for (const row of mistakes.value?.rows ?? []) if (row.key.startsWith('question/') && row.value && 'stem' in row.value && row.value.confirmed) options.push({ title: `${row.value.number} ${row.value.stem.slice(0, 100)}`, selection: { kind: 'mistake', mistakeId: row.value.id, revision: row.revision } })
  async function run(key: string, task: (requestId: string) => Promise<unknown>) {
    if (lock.current) return
    lock.current = true; setBusy(true); setError('')
    if (request.current?.key !== key) request.current = { key, id: crypto.randomUUID() }
    try { await task(request.current.id); request.current = undefined; setRefresh(v => v + 1) }
    catch (reason) { setError(reason instanceof Error ? reason.message : t('menuUnavailable')) }
    finally { lock.current = false; setBusy(false) }
  }
  const latest = data?.activities.find(a => a.state !== 'ended')
  return <section className={css.panel} aria-label={t('learningContinue')}>
    {latest && <div className={css.card}><h3>{latest.title}</h3><Button disabled={busy} onClick={() => void run(`resume:${latest.id}`, async requestId => {
      await api.command(latest.sessionId as StudentSessionId, { action: 'resume', id: latest.id, requestId, revision: latest.revision })
      await api.open(latest.sessionId, latest.id)
    })}>{t('learningContinue')}</Button></div>}
    <div className={css.actions}>{(['passage', 'audio', 'mistake'] as const).map(kind => <Button key={kind} size="sm" variant={mode === kind ? 'primary' : 'outline'} onClick={() => { setMode(kind); setSelected(''); setError('') }}>{t(kind === 'passage' ? 'learningPassage' : kind === 'audio' ? 'learningAudio' : 'learningMistake')}</Button>)}</div>
    {mode && <div className={css.card}><p>{t('learningChooseHelp')}</p><label>{t('learningChoose')}<select value={selected} disabled={busy} onChange={e => setSelected(e.target.value)}><option value="">{t('learningChoose')}</option>{options.map(option => <option key={JSON.stringify(option.selection)} value={JSON.stringify(option.selection)}>{option.title}</option>)}</select></label>
      {selected && <><p>{options.find(o => JSON.stringify(o.selection) === selected)?.title}</p><p className={css.muted}>{t('learningGoal')}</p><Button disabled={busy} onClick={() => void run(selected, async requestId => { await api.start(sessionId, selectionSchema.parse(JSON.parse(selected)), requestId); setMode(undefined) })}>{t('learningStart')}</Button></>}
      {!options.length && (catalog.status === 'live' || mistakes.status === 'live') && <p>{t('learningEmpty')}</p>}
      <Button size="sm" variant="ghost" onClick={api.openKnowledge}>{t('contentChoose')}</Button>
    </div>}
    {(error || resource.failure || catalog.failure || mistakes.failure) && <p role="alert">{error || resource.failure?.message || catalog.failure?.message || mistakes.failure?.message}<Button variant="outline" size="sm" onClick={() => setRefresh(v => v + 1)}>{t('learningRefresh')}</Button></p>}
    {!!data?.recommendations.length && <><h3>{t('learningRecommendation')}</h3>{data.recommendations.map(rec => <div className={css.card} key={rec.id}><p>{rec.title}</p><p>{t(rec.reason === 'hint' ? 'learningReasonHint' : rec.reason === 'error' ? 'learningReasonError' : 'learningReasonListening')}</p><p className={css.muted}>{t(rec.source === 'parent' ? 'learningParent' : rec.source === 'teacher' ? 'learningTeacher' : 'learningSource')}</p><div className={css.actions}>
      <Button size="sm" disabled={busy} onClick={() => void run(rec.id, async requestId => { const value = await api.command(sessionId, { action: 'recommendation', requestId, evidenceId: rec.id }); if ('activity' in value) await api.open(sessionId, value.activity.id) })}>{t('learningPractice')}</Button>
      <Button size="sm" variant="ghost" onClick={() => void run(`evidence:${rec.id}`, () => api.open(rec.sessionId, rec.activityId, rec.attemptId))}>{t('learningEvidence')}</Button><Button size="sm" variant="ghost" disabled={busy} onClick={() => void run(`dismiss:${rec.id}`, requestId => api.command(sessionId, { action: 'dismiss', requestId, evidenceId: rec.id }))}>{t('learningDismiss')}</Button>
    </div></div>)}</>}
    {!!data?.activities.length && <details><summary>{t('learningHistory')}</summary><div className={css.history}>{data.activities.slice(0, 10).map(a => <Button key={a.id} size="sm" variant="ghost" onClick={() => void run(`history:${a.id}`, () => api.open(a.sessionId, a.id))}>{a.title} · {t(a.state === 'ended' ? 'learningEnded' : a.state === 'paused' ? 'learningPaused' : 'learningActive')}</Button>)}</div></details>}
  </section>
}
