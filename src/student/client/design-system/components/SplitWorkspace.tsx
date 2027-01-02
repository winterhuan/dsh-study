/** Responsive container-query workspace layout for 2-column and 3-column desk surfaces. */
import type { CSSProperties, ReactNode } from 'react'
import { cx } from './cx.ts'
import styles from './components.module.css'

export type SplitVariant = 'sidebar-left' | 'sidebar-right' | 'two-col' | 'three-col'
export type SplitGap = 'sm' | 'md' | 'lg'

export interface SplitWorkspaceProps {
  /** Column layout pattern. Defaults to `'sidebar-left'`. */
  variant?: SplitVariant | undefined
  /** Left rail content (used by `'sidebar-left'` and `'three-col'`). */
  sidebar?: ReactNode | undefined
  /** Primary content column. */
  children: ReactNode
  /** Right inspector/companion rail (used by `'sidebar-right'` and `'three-col'`). */
  aside?: ReactNode | undefined
  /** Keep side rails sticky while scrolling main content on wide layouts. */
  stickyRails?: boolean | undefined
  /** Override left rail width CSS value (e.g. `'196px'`). */
  leftWidth?: string | undefined
  /** Override right rail width CSS value (e.g. `'280px'`). */
  rightWidth?: string | undefined
  /** Gap scale between columns. Defaults to `'md'`. */
  gap?: SplitGap | undefined
  className?: string | undefined
}

const VARIANT_CLASS: Record<SplitVariant, string | undefined> = {
  'sidebar-left': styles.splitSidebarLeft,
  'sidebar-right': styles.splitSidebarRight,
  'two-col': styles.splitTwoCol,
  'three-col': styles.splitThreeCol,
}

const GAP_CLASS: Record<SplitGap, string | undefined> = {
  sm: styles.splitGapSm,
  md: styles.splitGapMd,
  lg: styles.splitGapLg,
}

/** Container-query-driven responsive workspace splitting books/lists, main paper, and inspectors. */
export function SplitWorkspace({
  variant = 'sidebar-left',
  sidebar,
  children,
  aside,
  stickyRails = false,
  leftWidth,
  rightWidth,
  gap = 'md',
  className,
}: SplitWorkspaceProps) {
  const styleVars: CSSProperties = {
    ...(leftWidth ? { '--study-split-left': leftWidth } as CSSProperties : {}),
    ...(rightWidth ? { '--study-split-right': rightWidth } as CSSProperties : {}),
  }
  return (
    <div className={cx(styles.splitHost, className)}>
      <div className={cx(styles.splitGrid, VARIANT_CLASS[variant], GAP_CLASS[gap])} style={styleVars}>
        {sidebar !== undefined && (
          <div className={cx(stickyRails && styles.splitSticky)}>{sidebar}</div>
        )}
        <div>{children}</div>
        {aside !== undefined && (
          <aside className={cx(styles.splitAside, stickyRails && styles.splitSticky)}>{aside}</aside>
        )}
      </div>
    </div>
  )
}
