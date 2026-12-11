/** Family review links each comparison to the original submitted answers. */
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { LearningEvidence, LearningTopic } from '../profile/schema.ts'
import type { WeeklyReview as Review } from '../profile/review.ts'
import type { Translate } from './locales.ts'
import css from './workbench.module.css'

/** Render bounded historical changes; missing evidence never becomes an achievement. */
export function WeeklyReview({ review, partial, available, open, practice, t }: { review: Review; partial: boolean; available: boolean; open(row: LearningEvidence): void; practice(topic: LearningTopic): void; t: Translate }) {
  return <section className={css.stack} aria-label={t('wkTitle')}>
    <article className={css.card}>
      <div className={css.between}>
        <h3>{t('wkTitle')}</h3>
        <span className={css.badge}>{new Date(review.from).toLocaleDateString()} – {new Date(review.to).toLocaleDateString()}</span>
      </div>
      <p>{t('wkCount').replace('{n}', String(review.count))}</p>
      {partial && <p className={css.muted} role="status">{t('recentPartial')}</p>}
    </article>

    {!review.count ? <p className={css.notice}>{t('wkEmpty')}</p> : <>
      {(['improvements', 'difficulties'] as const).map(kind => {
        const isImprovement = kind === 'improvements'
        return <section className={css.section} key={kind}>
          <div className={css.between}>
            <h3>{t(isImprovement ? 'wkProgress' : 'wkDifficulty')}</h3>
            <span className={`${css.badge} ${isImprovement ? css.badgeSuccess : css.badgeWarn}`}>{review[kind].length}</span>
          </div>
          {!review[kind].length && <p className={css.muted}>{t(isImprovement ? 'wkNoProgress' : 'wkNoDifficulty')}</p>}
          {review[kind].map(row => <article className={css.topicCard} data-tone={isImprovement ? 'success' : 'warn'} key={row.topic.id}>
            <div className={css.between}>
              <strong>{row.topic.title}</strong>
              <span className={`${css.badge} ${isImprovement ? css.badgeSuccess : css.badgeWarn}`}>{t(isImprovement ? 'wkProgress' : 'wkDifficulty')}</span>
            </div>
            <small>{t(isImprovement ? 'wkImproved' : 'wkRepeated')}</small>
            <div className={css.compareGrid}>
              {[row.before, row.after].map((evidence, index) => <div className={css.compareStep} data-stage={index === 1 ? (isImprovement ? 'after' : 'difficulty') : 'before'} key={evidence.id}>
                <div className={css.between}>
                  <small>{t(index === 0 ? 'wkBefore' : 'wkAfter')}</small>
                  <small>{new Date(evidence.at!).toLocaleString()}</small>
                </div>
                <p>{evidence.question}</p>
                <small>{t('contentAnswer')}: {evidence.answer || t('recentRecording')}</small>
                <div><Button size="sm" variant="ghost" onClick={() => open(evidence)}>{t('wbOriginal')}</Button></div>
              </div>)}
            </div>
          </article>)}
        </section>
      })}

      <section className={css.section}>
        <h3>{t('wkSuggestion')}</h3>
        {review.suggestion ? <article className={css.onboardingCard}>
          <strong>{review.suggestion.topic.title}</strong>
          <p>{t('wkPracticeHelp')}</p>
          <div className={css.between}>
            <Button size="sm" variant="primary" disabled={!available || !review.suggestion.topic.selection} onClick={() => { if (review.suggestion) practice(review.suggestion.topic) }}>{t('wbPractice')}</Button>
            <Button size="sm" variant="ghost" onClick={() => { if (review.suggestion) open(review.suggestion.evidence) }}>{t('wbOriginal')}</Button>
          </div>
        </article> : <p className={css.muted}>{t('wkNoSuggestion')}</p>}
      </section>
    </>}
    <small className={css.muted}>{t('wkScope')}</small>
  </section>
}
