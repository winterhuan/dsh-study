import type { HistoryScope } from '../profile/history.ts'
import type { LearningProfileView, LearningTopic } from '../profile/schema.ts'
import type { Translate } from './locales.ts'
import css from './workbench.module.css'

export function HistoryFilters({ lessons, topics, scope, select, t }: {
  lessons: LearningTopic[]; topics: LearningTopic[]; scope: HistoryScope; select(scope:HistoryScope):void; t:Translate
}) {
  const choices = lessons.flatMap(row => row.textbook && row.selection?.kind==='passage' && (!scope.subject || row.subject===scope.subject)
    ? [{bookId:row.selection.bookId,book:row.textbook.title,unit:row.textbook.unit,lessonId:row.selection.lessonId,title:row.title}] : [])
  const points = new Map<string, string>()
  for (const {knowledgePoint: point} of topics) {
    if (point && (!scope.subject || point.subject===scope.subject)) points.set(point.id,point.name)
  }
  const books = new Map(choices.map(l=>[l.bookId,l.book]))
  const current = choices.filter(l=>l.bookId===scope.bookId)
  const units = new Set(current.map(l=>l.unit).filter(Boolean))
  return <div className={css.filters}>
    <select aria-label={t('wbFilters')} value={scope.subject??''} onChange={e=>select({subject:e.target.value||undefined})}>
      <option value="">{t('wbAllSubjects')}</option>
      {(['math','english','chinese','other'] as const).map(s=><option key={s} value={s}>{t(s)}</option>)}
    </select>
    <select aria-label={t('wbAllBooks')} value={scope.bookId??''} onChange={e=>select({subject:scope.subject,bookId:e.target.value||undefined})}>
      <option value="">{t('wbAllBooks')}</option>
      {[...books].map(([id,title])=><option key={id} value={id}>{title}</option>)}
    </select>
    {scope.bookId && <>
      <select aria-label={t('wbAllUnits')} value={scope.unit??''} onChange={e=>select({...scope,unit:e.target.value||undefined,lessonId:undefined})}>
        <option value="">{t('wbAllUnits')}</option>
        {[...units].map(unit=><option key={unit} value={unit}>{unit}</option>)}
      </select>
      <select aria-label={t('wbAllLessons')} value={scope.lessonId??''} onChange={e=>select({...scope,lessonId:e.target.value||undefined})}>
        <option value="">{t('wbAllLessons')}</option>
        {current.filter(l=>!scope.unit||l.unit===scope.unit).map(l=><option key={l.lessonId} value={l.lessonId}>{l.title}</option>)}
      </select>
    </>}
    <select aria-label={t('wbAllPoints')} value={scope.pointId??''} onChange={e=>select({...scope,pointId:e.target.value||undefined})}>
      <option value="">{t('wbAllPoints')}</option>
      {[...points].sort((a,b)=>a[1].localeCompare(b[1])).map(([id,name])=><option key={id} value={id}>{name}</option>)}
    </select>
  </div>
}

const rate = (correct:number,total:number) => total ? `${correct}/${total} (${Math.round(correct*1000/total)/10}%)` : '—'

export function HistoryStats({ data, t }: { data: NonNullable<LearningProfileView['history']>; t: Translate }) {
  if (!data.total) return <small>{t('wbNoGraded')}</small>
  return <section className={css.card} aria-label={t('wbAccuracy')}>
    <div className={css.between}>
      <strong className="study-tabular">{t('wbAccuracy')} · {rate(data.correct, data.total)}</strong>
      <small className="study-tabular">{t('wbWrongCount')} {data.wrong} · {t('wbPartial')} {data.partial}</small>
    </div>
    <small className="study-tabular">{t('wbCorrectedCount')} {data.corrected} · {t('wbConsolidatedCount')} {data.consolidated}</small>
    {data.latestAt !== null && <small>{t('wbLatestAnswer')} {new Date(data.latestAt).toLocaleDateString()}</small>}
    {!!(data.recent || data.previous) && <div className={css.historyMetricRow}>
      <small className={css.historyMetricPill}>{t('wbLatestSeven')} {rate(data.recentCorrect, data.recent)}</small>
      <small className={css.historyMetricPill}>{t('wbPriorSeven')} {rate(data.previousCorrect, data.previous)}</small>
    </div>}
  </section>
}
