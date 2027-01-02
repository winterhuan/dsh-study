/** Tabular-numeral statistic tile and responsive metric grid. */
import type { ReactNode } from 'react'
import { cx } from './cx.ts'
import styles from './components.module.css'

export interface MetricTileProps {
  label: ReactNode
  value: ReactNode
  unit?: ReactNode | undefined
  detail?: ReactNode | undefined
  /** Highlight when used as an active filter metric. */
  active?: boolean | undefined
  onClick?: (() => void) | undefined
  className?: string | undefined
}

/** Compact metric tile supporting both static readout and interactive filter-button states. */
export function MetricTile({
  label,
  value,
  unit,
  detail,
  active = false,
  onClick,
  className,
}: MetricTileProps) {
  const content = (
    <>
      <span className={styles.metricLabel}>{label}</span>
      <span className={styles.metricValueRow}>
        <strong className={styles.metricValue}>{value}</strong>
        {unit !== undefined && <span className={styles.metricUnit}>{unit}</span>}
      </span>
      {detail !== undefined && <span className={styles.metricDetail}>{detail}</span>}
    </>
  )
  const tileClass = cx(
    styles.metricTile,
    onClick && styles.metricClickable,
    active && styles.metricActive,
    className,
  )
  if (onClick) {
    return (
      <button type="button" className={tileClass} aria-pressed={active} onClick={onClick}>
        {content}
      </button>
    )
  }
  return <div className={tileClass}>{content}</div>
}

export interface MetricGridProps {
  columns?: 2 | 3 | 4 | undefined
  className?: string | undefined
  children: ReactNode
}

const COLS_CLASS: Record<2 | 3 | 4, string | undefined> = {
  2: styles.metricCols2,
  3: styles.metricCols3,
  4: styles.metricCols4,
}

/** Responsive grid container for `MetricTile` cards. */
export function MetricGrid({ columns = 3, className, children }: MetricGridProps) {
  return <div className={cx(styles.metricGrid, COLS_CLASS[columns], className)}>{children}</div>
}
