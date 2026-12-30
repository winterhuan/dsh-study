import { useMemo } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { Mistake, MistakeBatchDiagnosisItem, MistakeDiagnosisJob } from '../types.ts'
import type { KnowledgeBook } from '../knowledge/schema.ts'
import { skillHint } from '../knowledge/skills.ts'
import { linkCandidates } from '../mistakes/suggestions.ts'
import type { Translate } from './mistakes-copy.ts'
import css from './mistakes.module.css'

const reasons = {
  zh: { noCatalog: '暂无可用教材目录', noCandidate: '未检索到对应知识点', extension: '可能为拓展题，教材暂无匹配', omitted: '模型未返回该题', invalidConcept: '返回的知识点不在该题候选中', insufficient: '模型未选出有依据的知识点', pendingCheck: '待归因', possibleConcept: '可核对' },
  en: { noCatalog: 'No current textbook catalog', noCandidate: 'No matching skill found', extension: 'Possible extension task, no textbook match', omitted: 'Model omitted this question', invalidConcept: 'Concept outside this question’s candidates', insufficient: 'No supported match selected', pendingCheck: 'Pending attribution', possibleConcept: 'Review candidate' },
}

type Row = { q: Mistake; revision: number; subject: string; stale: boolean }
export function WorkbookPoints({ q }: { q: Mistake }) {
  return q.workbookSource?.points ? <span>{q.workbookSource.points.map(point => point.name).join(' · ')}</span> : null
}
type Props = { rows: Row[]; books: KnowledgeBook[]; job: MistakeDiagnosisJob | undefined; disabled: boolean; t: Translate; apply(item: MistakeBatchDiagnosisItem): void }

function ReviewRow({ q, revision, subject, stale, books, t, job, disabled, apply }: Row & Omit<Props, 'rows'>) {
  const labels = reasons[t('reviewLocale') === 'en' ? 'en' : 'zh']
  const hint = useMemo(() => skillHint(subject, q.stem, q.reference), [subject, q.stem, q.reference])
  const candidate = useMemo(() => hint && linkCandidates(books, subject, q.stem, q.reference, q.links, true)[0], [books, subject, q, revision, hint])
  const last = job?.misses?.find(m => m.mistakeId === q.id && m.revision === revision)
  const active = books.some(b => b.book.subject === subject && b.book.enabled !== false && b.indexState === 'current')
  const reason = !active ? 'noCatalog' : candidate ? 'possibleConcept' : hint ? hint.extension ? 'extension' : 'noCandidate' : last?.reason ?? 'pendingCheck'
  return <p className={css.notice}>
    <WorkbookPoints q={q}/>{q.workbookSource?.points && ' · '}
    {q.number} · {q.stem.trim().slice(-48)} · {labels[reason]}{candidate ? ` · ${candidate.label}` : hint ? ` · ${hint.name}` : ''}
    {last && last.reason !== reason && !['noCandidate', 'noCatalog', 'extension'].includes(last.reason) && ` · ${labels[last.reason]}`}
    {candidate && <Button size="sm" variant="outline" disabled={disabled || q.links.length >= 20 || stale} onClick={() => apply({ mistakeId: q.id, revision, links: [candidate], errorTags: [], diagnosis: '' })}>{t('applyBatchDiagnosis')}</Button>}
  </p>
}

/** Re-evaluate against the current catalog locally, without a paid model request. */
export default function ConceptCheck({ rows, ...props }: Props) {
  return <details>
    <summary>{props.t('conceptCheck')} · {rows.length}</summary>
    {rows.map(row => <ReviewRow key={row.q.id} {...row} {...props} />)}
  </details>
}
