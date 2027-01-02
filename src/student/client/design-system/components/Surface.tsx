/** Paper & Desk card surface primitive for the Warm Study Desk design system. */
import type { HTMLAttributes, ReactNode } from 'react'
import { cx } from './cx.ts'
import styles from './components.module.css'

export type SurfaceVariant = 'paper' | 'desk' | 'elevated' | 'subtle' | 'focus' | 'callout'
export type SurfaceTone = 'neutral' | 'accent' | 'success' | 'warn' | 'danger' | 'parent'
export type SurfacePadding = 'none' | 'sm' | 'md' | 'lg'
export type SurfaceElement = 'div' | 'section' | 'article' | 'aside'

export interface SurfaceProps extends HTMLAttributes<HTMLElement> {
  /** Surface elevation/material variant. Defaults to `'paper'`. */
  variant?: SurfaceVariant | undefined
  /** Optional semantic tint applied on top of the surface. */
  tone?: SurfaceTone | undefined
  /** Internal padding scale. Defaults to `'md'`. */
  padding?: SurfacePadding | undefined
  /** Highlight border and shadow gently on hover. */
  interactive?: boolean | undefined
  /** Semantic HTML container element. Defaults to `'div'`. */
  as?: SurfaceElement | undefined
  children?: ReactNode | undefined
}

const VARIANT_CLASS: Record<SurfaceVariant, string | undefined> = {
  paper: styles.surfacePaper,
  desk: styles.surfaceDesk,
  elevated: styles.surfaceElevated,
  subtle: styles.surfaceSubtle,
  focus: styles.surfaceFocus,
  callout: styles.surfaceCallout,
}

const TONE_CLASS: Record<SurfaceTone, string | undefined> = {
  neutral: undefined,
  accent: styles.surfaceToneAccent,
  success: styles.surfaceToneSuccess,
  warn: styles.surfaceToneWarn,
  danger: styles.surfaceToneDanger,
  parent: styles.surfaceToneParent,
}

const PAD_CLASS: Record<SurfacePadding, string | undefined> = {
  none: styles.padNone,
  sm: styles.padSm,
  md: styles.padMd,
  lg: styles.padLg,
}

/** Unified paper/desk surface card replacing ad-hoc `.card`/`.panel`/`.section` wrappers. */
export function Surface({
  variant = 'paper',
  tone = 'neutral',
  padding = 'md',
  interactive = false,
  as = 'div',
  className,
  children,
  ...rest
}: SurfaceProps) {
  const Tag = as
  return (
    <Tag
      className={cx(
        styles.surface,
        VARIANT_CLASS[variant],
        TONE_CLASS[tone],
        PAD_CLASS[padding],
        interactive && styles.surfaceInteractive,
        className,
      )}
      {...rest}
    >
      {children}
    </Tag>
  )
}
