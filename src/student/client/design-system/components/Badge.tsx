/** Unified semantic Badge, SubjectSpine, and subject normalization helpers. */
import type { ReactNode } from 'react'
import { cx } from './cx.ts'
import styles from './Badge.module.css'

export type SubjectKey = 'chinese' | 'math' | 'english' | 'other'
export type BadgeTone = 'neutral' | 'accent' | 'success' | 'warn' | 'danger' | 'parent' | 'chinese' | 'math' | 'english'

/** Normalize arbitrary subject strings (Chinese/English labels or codes) to a canonical subject key. */
export function normalizeSubjectKey(subject?: string | null): SubjectKey {
  const value = subject?.trim().toLowerCase() ?? ''
  if (!value) return 'other'
  if (value.includes('chinese') || value.includes('语文') || value.includes('阅读') || value.includes('作文')) return 'chinese'
  if (value.includes('math') || value.includes('数学') || value.includes('算术')) return 'math'
  if (value.includes('english') || value.includes('英语')) return 'english'
  return 'other'
}

/** Map a subject key or raw label to its corresponding Badge tone. */
export function subjectBadgeTone(subject?: string | null): BadgeTone {
  const key = normalizeSubjectKey(subject)
  return key === 'other' ? 'neutral' : key
}

const TONE_CLASS: Record<BadgeTone, string | undefined> = {
  neutral: styles.toneNeutral,
  accent: styles.toneAccent,
  success: styles.toneSuccess,
  warn: styles.toneWarn,
  danger: styles.toneDanger,
  parent: styles.toneParent,
  chinese: styles.toneChinese,
  math: styles.toneMath,
  english: styles.toneEnglish,
}

export interface BadgeProps {
  tone?: BadgeTone | undefined
  size?: 'sm' | 'md' | undefined
  /** Show a subtle leading status dot. */
  dot?: boolean | undefined
  className?: string | undefined
  children: ReactNode
}

/** Semantic pill badge used across workbenches, bookshelves, mistakes, exams, and teaching aids. */
export function Badge({ tone = 'neutral', size = 'sm', dot = false, className, children }: BadgeProps) {
  return (
    <span className={cx(styles.badge, size === 'md' ? styles.badgeMd : styles.badgeSm, TONE_CLASS[tone], className)}>
      {dot && <span className={styles.badgeDot} aria-hidden="true" />}
      {children}
    </span>
  )
}

export interface SubjectSpineProps {
  /** Subject code or display label (e.g. `'chinese'`, `'数学'`, `'english'`). */
  subject?: string | null | undefined
  size?: 'sm' | 'md' | 'lg' | undefined
  className?: string | undefined
}

const SPINE_SUBJECT_CLASS: Record<SubjectKey, string | undefined> = {
  chinese: styles.spineChinese,
  math: styles.spineMath,
  english: styles.spineEnglish,
  other: undefined,
}

const SPINE_SIZE_CLASS: Record<'sm' | 'md' | 'lg', string | undefined> = {
  sm: styles.spineSm,
  md: styles.spineMd,
  lg: styles.spineLg,
}

/** Mini book-spine indicator giving consistent subject identity on shelves, sidebars, and notebook tabs. */
export function SubjectSpine({ subject, size = 'md', className }: SubjectSpineProps) {
  const key = normalizeSubjectKey(subject)
  return (
    <span
      className={cx(styles.spine, SPINE_SIZE_CLASS[size], SPINE_SUBJECT_CLASS[key], className)}
      data-subject={key}
      aria-hidden="true"
    />
  )
}
