/** Step progress indicator for multi-step review, textbook intake, and exam workflows. */
import type { ReactNode } from 'react'
import { cx } from './cx.ts'
import styles from './components.module.css'

export type StepStatus = 'completed' | 'current' | 'upcoming'

export interface StepItem {
  readonly id: string
  readonly label: ReactNode
  readonly description?: ReactNode | undefined
  readonly status: StepStatus
}

export interface StepIndicatorProps {
  steps: readonly StepItem[]
  onSelect?: ((id: string) => void) | undefined
  ariaLabel?: string | undefined
  className?: string | undefined
}

/** Accessible horizontal stepper highlighting completed, current, and upcoming workflow stages. */
export function StepIndicator({ steps, onSelect, ariaLabel, className }: StepIndicatorProps) {
  return (
    <ol className={cx(styles.stepper, className)} aria-label={ariaLabel}>
      {steps.map((step, index) => {
        const statusClass = step.status === 'current'
          ? styles.stepCurrent
          : step.status === 'completed'
            ? styles.stepCompleted
            : undefined
        const content = (
          <>
            <span className={styles.stepIndex} aria-hidden="true">
              {step.status === 'completed' ? '✓' : index + 1}
            </span>
            <span className={styles.stepText}>
              <span className={styles.stepLabel}>{step.label}</span>
              {step.description !== undefined && <span className={styles.stepDesc}>{step.description}</span>}
            </span>
          </>
        )
        return (
          <li key={step.id} className={cx(styles.stepItem, statusClass)} aria-current={step.status === 'current' ? 'step' : undefined}>
            {onSelect ? (
              <button
                type="button"
                className={cx(styles.stepBtn, styles.stepBtnInteractive)}
                onClick={() => onSelect(step.id)}
              >
                {content}
              </button>
            ) : (
              <span className={styles.stepBtn}>{content}</span>
            )}
            {index < steps.length - 1 && <span className={styles.stepDivider} aria-hidden="true" />}
          </li>
        )
      })}
    </ol>
  )
}
