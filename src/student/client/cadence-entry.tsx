/** Compact workbench home entry card for daily/weekly/monthly review cadence and three-subject focus pills. */
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { CadencePeriod, CadenceView } from '../types.ts'
import type { Translate } from './locales.ts'
import { Badge } from './design-system/components/Badge.tsx'
import { cx } from './design-system/components/cx.ts'
import css from './workbench.module.css'

/** Localized title copy keys for daily, weekly and monthly cadence windows. */
export const PERIOD_TITLE_KEYS: Record<CadencePeriod, Parameters<Translate>[0]> = {
  daily: 'cadDaily',
  weekly: 'cadWeekly',
  monthly: 'cadMonthly',
}
const PERIOD_SHORT_KEYS: Record<CadencePeriod, Parameters<Translate>[0]> = { daily: 'cadDailyShort', weekly: 'cadWeeklyShort', monthly: 'cadMonthlyShort' }

/** Accessible horizontal progress bar shared by cadence cards and the full cadence panel. */
export function CadenceProgressBar({ label, pct }: { label: string; pct: number }) {
  return <div className={css.cadenceBar} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}><span style={{ width: `${pct}%` }} /></div>
}

function CadenceSummaryBody({ data, t }: { data: CadenceView; t: Translate }) {
  const recommended = data.periods[data.recommendedPeriod]
  const pct = recommended.totalItems > 0 ? Math.round((recommended.doneItems / recommended.totalItems) * 100) : 0
  const mathTodo = data.disciplines.math.uncorrected + data.disciplines.math.redoneAwaitingVariant
  const { english: en, chinese: zh } = data.disciplines
  return <>
    <CadenceProgressBar label={t(PERIOD_TITLE_KEYS[data.recommendedPeriod])} pct={pct} />
    <div className={css.evidenceMeta}>
      <Badge tone={mathTodo > 0 ? 'warn' : 'math'} size="sm">
        {t('cadMathPill').replace('{n}', String(mathTodo))}
      </Badge>
      <Badge tone={en.todayDone ? 'success' : (en.gapDays ?? 0) >= 2 ? 'danger' : 'english'} size="sm">
        {en.todayDone ? t('cadEnglishPillDone').replace('{n}', String(en.streakDays)) : t('cadEnglishPillTodo')}
      </Badge>
      <Badge tone="chinese" size="sm">
        {t('cadChinesePill').replace('{n}', String(zh.monthCount))}
      </Badge>
    </div>
  </>
}

/** Compact workbench home card highlighting the recommended review cycle, quick switches, and three-subject rhythm. */
export function CadenceEntry({ data, open, t }: { data: CadenceView; open(period: CadencePeriod): void; t: Translate }) {
  const recommended = data.periods[data.recommendedPeriod]
  return <article className={cx('study-surface', css.cadenceCard)} aria-label={t('cadTitle')}>
    <div className={css.between}>
      <div className={css.cadenceHead}>
        <h3>{t('cadTitle')}</h3>
        <Badge tone="accent" size="sm">{t('cadRecommended')} · {t(PERIOD_TITLE_KEYS[data.recommendedPeriod])}</Badge>
      </div>
      <small className="study-tabular">{t('cadProgress').replace('{done}', String(recommended.doneItems)).replace('{total}', String(recommended.totalItems))}</small>
    </div>
    <CadenceSummaryBody data={data} t={t} />
    <div className={css.cadenceChips}>
      {(['daily', 'weekly', 'monthly'] as const).map(period => {
        const item = data.periods[period]
        return <Button key={period} size="sm" variant={period === data.recommendedPeriod ? 'primary' : 'outline'} onClick={() => open(period)}>{t(PERIOD_SHORT_KEYS[period])} · {item.doneItems}/{item.totalItems}</Button>
      })}
    </div>
  </article>
}

/** Single-tap compact cadence glance strip for the streamlined Today workbench view. */
export function CadenceStrip({ data, open, t }: { data: CadenceView; open(period: CadencePeriod): void; t: Translate }) {
  const recommended = data.periods[data.recommendedPeriod]
  return <button type="button" className={css.cadenceStrip} aria-label={t('cadTitle')} onClick={() => open(data.recommendedPeriod)}>
    <div className={css.between}>
      <strong>{t(PERIOD_TITLE_KEYS[data.recommendedPeriod])}{recommended.totalItems > 0 && ' · ' + recommended.doneItems + '/' + recommended.totalItems}</strong>
      <small>{t('wbCadenceOpen')}</small>
    </div>
    {recommended.totalItems > 0 && <CadenceSummaryBody data={data} t={t} />}
  </button>
}
