/** Consistent section heading bar with optional eyebrow, count badge, subtitle, and right action slot. */
import type { ReactNode } from 'react'
import { Badge } from './Badge.tsx'
import { cx } from './cx.ts'
import styles from './components.module.css'

export interface SectionHeaderProps {
  title: ReactNode
  subtitle?: ReactNode | undefined
  eyebrow?: ReactNode | undefined
  count?: number | string | undefined
  action?: ReactNode | undefined
  level?: 2 | 3 | 4 | undefined
  className?: string | undefined
}

/** Section header replacing inconsistent flex/heading pairs across cards and workspaces. */
export function SectionHeader({
  title,
  subtitle,
  eyebrow,
  count,
  action,
  level = 3,
  className,
}: SectionHeaderProps) {
  const Heading = level === 2 ? 'h2' : level === 4 ? 'h4' : 'h3'
  const levelClass = level === 2 ? styles.sectionLevel2 : level === 4 ? styles.sectionLevel4 : styles.sectionLevel3
  return (
    <div className={cx(styles.sectionHeader, className)}>
      <div className={styles.sectionHeaderCopy}>
        {eyebrow && <div className={styles.pageEyebrow}>{eyebrow}</div>}
        <div className={styles.sectionTitleRow}>
          <Heading className={cx(styles.sectionTitle, levelClass)}>{title}</Heading>
          {count !== undefined && <Badge tone="neutral">{count}</Badge>}
        </div>
        {subtitle && <p className={styles.sectionSubtitle}>{subtitle}</p>}
      </div>
      {action && <div className={styles.sectionAction}>{action}</div>}
    </div>
  )
}
