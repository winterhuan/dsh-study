/** Unified search, filter chip, and select toolbar shared by mistakes, bank, exams, and notebooks. */
import type { ReactNode } from 'react'
import { cx } from './cx.ts'
import styles from './components.module.css'

export interface FilterChipProps {
  label: ReactNode
  count?: number | string | undefined
  active?: boolean | undefined
  onClick: () => void
  className?: string | undefined
}

/** Toggleable filter chip with optional tabular count badge. */
export function FilterChip({ label, count, active = false, onClick, className }: FilterChipProps) {
  return (
    <button
      type="button"
      className={cx(styles.chip, active && styles.chipActive, className)}
      aria-pressed={active}
      onClick={onClick}
    >
      <span>{label}</span>
      {count !== undefined && <span className={styles.chipCount}>{count}</span>}
    </button>
  )
}

export interface FilterBarProps {
  /** Optional controlled search input rendered at the leading position. */
  search?: {
    value: string
    onChange: (value: string) => void
    placeholder?: string | undefined
    ariaLabel?: string | undefined
  } | undefined
  /** Additional dropdowns or compact inputs beside the search input. */
  controls?: ReactNode | undefined
  /** Optional row of `FilterChip` items rendered below the search/controls row. */
  chips?: ReactNode | undefined
  /** Optional trailing actions (e.g. clear filters, sort toggle). */
  trailing?: ReactNode | undefined
  className?: string | undefined
}

/** Standard two-row filter bar separating search/select controls from quick-toggle filter chips. */
export function FilterBar({ search, controls, chips, trailing, className }: FilterBarProps) {
  const hasTopRow = search !== undefined || controls !== undefined || trailing !== undefined
  return (
    <div className={cx(styles.filterBar, className)}>
      {hasTopRow && (
        <div className={styles.filterRow}>
          {search && (
            <div className={styles.filterSearch}>
              <input
                type="search"
                className="study-field-input"
                value={search.value}
                onChange={event => search.onChange(event.target.value)}
                placeholder={search.placeholder}
                aria-label={search.ariaLabel ?? search.placeholder}
              />
            </div>
          )}
          {controls && <div className={styles.filterControls}>{controls}</div>}
          {trailing && <div className={styles.filterControls}>{trailing}</div>}
        </div>
      )}
      {chips && <div className={styles.filterChips}>{chips}</div>}
    </div>
  )
}
