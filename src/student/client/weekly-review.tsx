/** Family review links each comparison to the original submitted answers. */
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { LearningEvidence, LearningTopic } from '../profile/schema.ts'
import type { WeeklyReview as Review } from '../profile/review.ts'
import type { Translate } from './locales.ts'
import css from './workbench.module.css'

/** Render bounded historical changes; missing evidence never becomes an achievement. */
export function WeeklyReview({ review, partial, available, open, practice, t }: { review: Review; partial: boolean; available: boolean; open(row: LearningEvidence): void; practice(topic: LearningTopic): void; t: Translate }) {
  return <section className={css.stack} aria-label={t('wkTitle')}>
    <h3>{t('wkTitle')}</h3><small>{new Date(review.from).toLocaleDateString()} – {new Date(review.to).toLocaleDateString()}</small>
    <p>{t('wkCount').replace('{n}', String(review.count))}</p>
    {partial && <p role="status">{t('recentPartial')}</p>}
    {!review.count ? <p>{t('wkEmpty')}</p> : <>
      {(['improvements', 'difficulties'] as const).map(kind => <section className={css.stack} key={kind}>
        <h3>{t(kind === 'improvements' ? 'wkProgress' : 'wkDifficulty')}</h3>
        {!review[kind].length && <p>{t(kind === 'improvements' ? 'wkNoProgress' : 'wkNoDifficulty')}</p>}
        {review[kind].map(row => <article className={css.card} key={row.topic.id}><h3>{row.topic.title}</h3>
          <p>{t(kind === 'improvements' ? 'wkImproved' : 'wkRepeated')}</p>
          {[row.before, row.after].map((evidence, index) => <div key={evidence.id}><small>{t(index === 0 ? 'wkBefore' : 'wkAfter')} · {new Date(evidence.at!).toLocaleString()}</small><p>{evidence.question}</p><p>{evidence.answer || t('recentRecording')}</p><Button size="sm" variant="ghost" onClick={() => open(evidence)}>{t('wbOriginal')}</Button></div>)}
        </article>)}
      </section>)}
      <section className={css.stack}><h3>{t('wkSuggestion')}</h3>
        {review.suggestion ? <article className={css.card}><h3>{review.suggestion.topic.title}</h3><p>{t('wkPracticeHelp')}</p>
          <div className={css.between}><Button size="sm" variant="outline" disabled={!available || !review.suggestion.topic.selection} onClick={() => { if (review.suggestion) practice(review.suggestion.topic) }}>{t('wbPractice')}</Button><Button size="sm" variant="ghost" onClick={() => { if (review.suggestion) open(review.suggestion.evidence) }}>{t('wbOriginal')}</Button></div>
        </article> : <p>{t('wkNoSuggestion')}</p>}
      </section>
    </>}
    <small>{t('wkScope')}</small>
  </section>
}
