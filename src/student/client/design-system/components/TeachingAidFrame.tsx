/** Unified warm-paper frame for all 6 inline conversation teaching aids. */
import type { KeyboardEventHandler, ReactNode } from 'react'
import { Badge, type BadgeTone } from './Badge.tsx'
import { cx } from './cx.ts'
import styles from './components.module.css'

export interface TeachingAidFrameProps {
  /** Teaching-aid category label (e.g. "互动讲义", "专项练习", "动画微课", "3D 实验"). */
  kindLabel?: ReactNode | undefined
  /** Semantic tone for the category pill. Defaults to `'accent'`. */
  kindTone?: BadgeTone | undefined
  /** Card heading title. */
  title?: ReactNode | undefined
  /** Secondary metadata text beside or beneath the title. */
  subtitle?: ReactNode | undefined
  /** Extra status badges displayed in the header. */
  badges?: ReactNode | undefined
  /** Right-aligned header actions (expand, read aloud, export, reset). */
  headerActions?: ReactNode | undefined
  /** Optional status/notice banner placed between header and stage. */
  notice?: ReactNode | undefined
  /** Optional footer bar (check answer, submit to teacher, progress). */
  footer?: ReactNode | undefined
  /** Optional keyboard navigation support on the card container. */
  tabIndex?: number | undefined
  onKeyDown?: KeyboardEventHandler<HTMLDivElement> | undefined
  ariaLabel?: string | undefined
  className?: string | undefined
  children: ReactNode
}

/** Shared outer shell giving Openmaic, Widget, Slide, PracticePack, Explainer, and Lab3D cards one cohesive look. */
export function TeachingAidFrame({
  kindLabel,
  kindTone = 'accent',
  title,
  subtitle,
  badges,
  headerActions,
  notice,
  footer,
  tabIndex,
  onKeyDown,
  ariaLabel,
  className,
  children,
}: TeachingAidFrameProps) {
  const hasHeader = kindLabel !== undefined || title !== undefined || subtitle !== undefined || badges !== undefined || headerActions !== undefined
  return (
    <div
      className={cx('study-surface', styles.aidFrame, className)}
      tabIndex={tabIndex}
      onKeyDown={onKeyDown}
      aria-label={ariaLabel}
    >
      {hasHeader && (
        <header className={styles.aidHeader}>
          <div className={styles.aidTitleGroup}>
            {kindLabel !== undefined && <Badge tone={kindTone}>{kindLabel}</Badge>}
            {title !== undefined && <span className={styles.aidTitle}>{title}</span>}
            {subtitle !== undefined && <span className={styles.aidSubtitle}>{subtitle}</span>}
            {badges}
          </div>
          {headerActions !== undefined && <div className={styles.aidActions}>{headerActions}</div>}
        </header>
      )}
      {notice}
      <div className={styles.aidStage}>{children}</div>
      {footer !== undefined && <footer className={styles.aidFooter}>{footer}</footer>}
    </div>
  )
}
