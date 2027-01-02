/** Accessible paper disclosure panel replacing stacked raw `<details>` blocks. */
import { useId, useState, type ReactNode } from 'react'
import { cx } from './cx.ts'
import styles from './components.module.css'

export interface DisclosureProps {
  summary: ReactNode
  subtitle?: ReactNode | undefined
  badge?: ReactNode | undefined
  defaultOpen?: boolean | undefined
  open?: boolean | undefined
  onOpenChange?: ((open: boolean) => void) | undefined
  variant?: 'paper' | 'subtle' | undefined
  className?: string | undefined
  children: ReactNode
}

/** Collapsible disclosure surface supporting both controlled and uncontrolled usage. */
export function Disclosure({
  summary,
  subtitle,
  badge,
  defaultOpen = false,
  open: controlledOpen,
  onOpenChange,
  variant = 'paper',
  className,
  children,
}: DisclosureProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen)
  const isControlled = controlledOpen !== undefined
  const isOpen = isControlled ? controlledOpen : uncontrolledOpen
  const bodyId = useId()

  function toggle() {
    const next = !isOpen
    if (!isControlled) setUncontrolledOpen(next)
    onOpenChange?.(next)
  }

  return (
    <div className={cx(styles.disclosure, variant === 'subtle' && styles.disclosureSubtle, className)}>
      <button
        type="button"
        className={styles.disclosureTrigger}
        aria-expanded={isOpen}
        aria-controls={bodyId}
        onClick={toggle}
      >
        <span className={styles.disclosureHeading}>
          <span className={styles.disclosureTitle}>{summary}</span>
          {badge}
          {subtitle && <span className={styles.disclosureSubtitle}>{subtitle}</span>}
        </span>
        <span
          className={cx(styles.disclosureChevron, isOpen && styles.disclosureChevronOpen)}
          aria-hidden="true"
        >
          ▸
        </span>
      </button>
      {isOpen && (
        <div id={bodyId} className={styles.disclosureBody}>
          {children}
        </div>
      )}
    </div>
  )
}
