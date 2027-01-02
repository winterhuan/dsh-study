/** Unified main-panel page shell with consistent header, navigation bar, macOS top clearance and paper/desk ground. */
import type { ReactNode } from 'react'
import { cx } from './cx.ts'
import styles from './components.module.css'

export type PageMaxWidth = 'md' | 'lg' | 'xl' | 'full'

export interface PageShellProps {
  /** Main page title displayed in the header. */
  title?: ReactNode | undefined
  /** Optional subtitle below the title. */
  subtitle?: ReactNode | undefined
  /** Optional eyebrow label above the title. */
  eyebrow?: ReactNode | undefined
  /** Optional breadcrumb trail above the title. */
  breadcrumb?: ReactNode | undefined
  /** Right-aligned header actions (buttons, workspace picker, status). */
  actions?: ReactNode | undefined
  /** Optional top navigation tabs bar rendered beneath the page header. */
  navigation?: ReactNode | undefined
  /** Optional secondary toolbar row above the body content. */
  toolbar?: ReactNode | undefined
  /** Maximum content width constraint. Defaults to `'xl'`. */
  maxWidth?: PageMaxWidth | undefined
  /** Background style: `'desk'` (warm neutral ground) or `'paper'`. Defaults to `'desk'`. */
  ground?: 'desk' | 'paper' | undefined
  /** Optional aria-label for the scrollable region. */
  ariaLabel?: string | undefined
  /** Optional extra class on the root container. */
  className?: string | undefined
  children?: ReactNode | undefined
}

const WIDTH_CLASS: Record<PageMaxWidth, string | undefined> = {
  md: styles.pageWidthMd,
  lg: styles.pageWidthLg,
  xl: styles.pageWidthXl,
  full: styles.pageWidthFull,
}

/** Shared outer shell for Knowledge Library, Exams, Mistakes, Reading, and Textbooks pages. */
export function PageShell({
  title,
  subtitle,
  eyebrow,
  breadcrumb,
  actions,
  navigation,
  toolbar,
  maxWidth = 'xl',
  ground = 'desk',
  ariaLabel,
  className,
  children,
}: PageShellProps) {
  const hasHeader = title !== undefined || subtitle !== undefined || eyebrow !== undefined || breadcrumb !== undefined || actions !== undefined
  return (
    <div
      className={cx('study-surface', styles.pageShell, ground === 'paper' && styles.pageShellPaper, className)}
      aria-label={ariaLabel}
    >
      <div className={cx(styles.pageInner, WIDTH_CLASS[maxWidth])}>
        {hasHeader && (
          <header className={styles.pageHeader}>
            <div className={styles.pageHeading}>
              {breadcrumb && <div className={styles.pageBreadcrumb}>{breadcrumb}</div>}
              {eyebrow && <div className={styles.pageEyebrow}>{eyebrow}</div>}
              {title !== undefined && <h1 className={styles.pageTitle}>{title}</h1>}
              {subtitle !== undefined && <p className={styles.pageSubtitle}>{subtitle}</p>}
            </div>
            {actions && <div className={styles.pageActions}>{actions}</div>}
          </header>
        )}
        {navigation && <div className={styles.pageNavRow}>{navigation}</div>}
        {toolbar && <div className={styles.pageToolbar}>{toolbar}</div>}
        <div className={styles.pageBody}>{children}</div>
      </div>
    </div>
  )
}
