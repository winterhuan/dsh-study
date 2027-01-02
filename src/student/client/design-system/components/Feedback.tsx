/** Unified feedback primitives: LoadingSpinner, EmptyState, InlineNotice, and ConfirmBanner. */
import type { ReactNode } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { cx } from './cx.ts'
import styles from './components.module.css'

export interface LoadingSpinnerProps {
  label?: string | undefined
  size?: 'sm' | 'md' | undefined
  className?: string | undefined
}

/** Accessible loading spinner replacing duplicated `.loading` keyframes across CSS modules. */
export function LoadingSpinner({ label, size = 'md', className }: LoadingSpinnerProps) {
  return (
    <div className={cx(styles.loadingWrap, className)} role="status" aria-live="polite" aria-busy="true">
      <span className={cx(styles.spinner, size === 'sm' ? styles.spinnerSm : styles.spinnerMd)} aria-hidden="true" />
      {label && <span>{label}</span>}
    </div>
  )
}

export interface EmptyStateProps {
  icon?: ReactNode | undefined
  title: ReactNode
  description?: ReactNode | undefined
  action?: ReactNode | undefined
  compact?: boolean | undefined
  className?: string | undefined
}

/** Calm paper-inset empty state guiding learners or parents to the next step. */
export function EmptyState({ icon, title, description, action, compact = false, className }: EmptyStateProps) {
  return (
    <div className={cx(styles.emptyState, compact && styles.emptyCompact, className)}>
      {icon !== undefined && <div className={styles.emptyIcon} aria-hidden="true">{icon}</div>}
      <h3 className={styles.emptyTitle}>{title}</h3>
      {description !== undefined && <p className={styles.emptyDesc}>{description}</p>}
      {action !== undefined && <div className={styles.emptyAction}>{action}</div>}
    </div>
  )
}

export type NoticeTone = 'neutral' | 'info' | 'success' | 'warn' | 'danger' | 'parent'

export interface InlineNoticeProps {
  tone?: NoticeTone | undefined
  title?: ReactNode | undefined
  children?: ReactNode | undefined
  action?: ReactNode | undefined
  role?: 'status' | 'alert' | 'note' | undefined
  className?: string | undefined
}

const NOTICE_CLASS: Record<NoticeTone, string | undefined> = {
  neutral: undefined,
  info: styles.noticeInfo,
  success: styles.noticeSuccess,
  warn: styles.noticeWarn,
  danger: styles.noticeDanger,
  parent: styles.noticeParent,
}

/** Inline semantic banner for status hints, errors, parent notices, and intake reminders. */
export function InlineNotice({
  tone = 'info',
  title,
  children,
  action,
  role,
  className,
}: InlineNoticeProps) {
  const effectiveRole = role ?? (tone === 'danger' ? 'alert' : 'status')
  return (
    <div className={cx(styles.notice, NOTICE_CLASS[tone], className)} role={effectiveRole}>
      <div className={styles.noticeBody}>
        {title !== undefined && <div className={styles.noticeTitle}>{title}</div>}
        {children !== undefined && <div>{children}</div>}
      </div>
      {action !== undefined && <div className={styles.noticeActions}>{action}</div>}
    </div>
  )
}

export interface ConfirmBannerProps {
  tone?: 'warn' | 'danger' | undefined
  title: ReactNode
  description?: ReactNode | undefined
  confirmLabel: string
  cancelLabel: string
  onConfirm: () => void
  onCancel: () => void
  busy?: boolean | undefined
  className?: string | undefined
}

/** Inline confirmation strip avoiding jarring modal interrupts for routine destructive or switch actions. */
export function ConfirmBanner({
  tone = 'warn',
  title,
  description,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
  busy = false,
  className,
}: ConfirmBannerProps) {
  return (
    <div className={cx(styles.confirmBanner, tone === 'danger' && styles.confirmBannerDanger, className)} role="alert">
      <div className={styles.noticeBody}>
        <div className={styles.noticeTitle}>{title}</div>
        {description !== undefined && <div>{description}</div>}
      </div>
      <div className={styles.confirmActions}>
        <Button size="sm" variant="primary" disabled={busy} onClick={onConfirm}>
          {confirmLabel}
        </Button>
        <Button size="sm" variant="outline" disabled={busy} onClick={onCancel}>
          {cancelLabel}
        </Button>
      </div>
    </div>
  )
}
