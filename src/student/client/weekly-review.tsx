/** Family review links each comparison to the original submitted answers. */
import { lazy, Suspense, useMemo, useState } from 'react'
import { Button, Modal } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { LearningEvidence, LearningTopic } from '../profile/schema.ts'
import type { WeeklyReview as Review } from '../profile/review.ts'
import type { TtsReply, TtsRequest } from '../tts/config.ts'
import type { RenderExplainerMp4Reply, RenderExplainerMp4Request } from '../video/schema.ts'
import type { RewardView } from '../rewards/schema.ts'
import type { Translate } from './locales.ts'
import { buildWeeklyDioramaHighlight, buildWeeklyReviewExplainer, type WeeklyDioramaHighlight } from './weekly-review-explainer.ts'
import { Badge } from './design-system/components/Badge.tsx'
import { cx } from './design-system/components/cx.ts'
import cardCss from '../../client/teaching-card.module.css'
import css from './workbench.module.css'

const LazyExplainerPlayer = lazy(() => import('../../client/ExplainerCard.tsx').then(mod => ({ default: mod.ExplainerPlayer })))

/** Render bounded historical changes; missing evidence never becomes an achievement. */
export function WeeklyReview({
  review,
  learnerName,
  partial,
  available,
  open,
  practice,
  synthesizeSpeech,
  exportMp4,
  rewards,
  diorama,
  t,
}: {
  review: Review
  learnerName?: string | undefined
  partial: boolean
  available: boolean
  open(row: LearningEvidence): void
  practice(topic: LearningTopic): void
  synthesizeSpeech?: ((request: TtsRequest, signal: AbortSignal) => Promise<TtsReply>) | undefined
  exportMp4?: ((request: RenderExplainerMp4Request, signal: AbortSignal) => Promise<RenderExplainerMp4Reply>) | undefined
  rewards?: RewardView | undefined
  diorama?: WeeklyDioramaHighlight | null | undefined
  t: Translate
}) {
  const [movieOpen, setMovieOpen] = useState(false)
  const resolvedDiorama = useMemo(
    () => (diorama !== undefined
      ? diorama
      : rewards
        ? buildWeeklyDioramaHighlight(rewards, { from: review.from, to: review.to })
        : null),
    [diorama, rewards, review.from, review.to],
  )
  const movieMeta = useMemo(
    () => (movieOpen && review.count > 0 ? buildWeeklyReviewExplainer(review, learnerName, resolvedDiorama) : null),
    [movieOpen, review, learnerName, resolvedDiorama],
  )
  return <section className={cx('study-surface', css.stack)} aria-label={t('wkTitle')}>
    <article className={css.card}>
      <div className={css.between}>
        <h3>{t('wkTitle')}</h3>
        <Badge tone="parent" size="sm">{new Date(review.from).toLocaleDateString()} – {new Date(review.to).toLocaleDateString()}</Badge>
      </div>
      <div className={css.between}>
        <p>{t('wkCount').replace('{n}', String(review.count))}</p>
        {review.count > 0 && (
          <Button type="button" size="sm" variant="outline" onClick={() => setMovieOpen(true)}>
            {t('wkMovieBtn')}
          </Button>
        )}
      </div>
      {partial && <p className={css.muted} role="status">{t('recentPartial')}</p>}
    </article>
    {movieMeta && (
      <Modal open={movieOpen} onClose={() => setMovieOpen(false)} title={t('wkMovieTitle')} closeLabel={t('openmaicClose')} className={cardCss.modal}>
        <Suspense fallback={<p className={css.muted}>{t('menuLoading')}</p>}>
          <LazyExplainerPlayer
            meta={movieMeta}
            callId={`weekly-review-${review.from}-${review.to}`}
            t={t}
            hideExpand
            synthesizeSpeech={synthesizeSpeech}
            exportMp4={exportMp4}
          />
        </Suspense>
      </Modal>
    )}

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
