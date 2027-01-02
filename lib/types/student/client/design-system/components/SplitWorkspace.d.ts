/** Responsive container-query workspace layout for 2-column and 3-column desk surfaces. */
import type { ReactNode } from 'react';
export type SplitVariant = 'sidebar-left' | 'sidebar-right' | 'two-col' | 'three-col';
export type SplitGap = 'sm' | 'md' | 'lg';
export interface SplitWorkspaceProps {
    /** Column layout pattern. Defaults to `'sidebar-left'`. */
    variant?: SplitVariant | undefined;
    /** Left rail content (used by `'sidebar-left'` and `'three-col'`). */
    sidebar?: ReactNode | undefined;
    /** Primary content column. */
    children: ReactNode;
    /** Right inspector/companion rail (used by `'sidebar-right'` and `'three-col'`). */
    aside?: ReactNode | undefined;
    /** Keep side rails sticky while scrolling main content on wide layouts. */
    stickyRails?: boolean | undefined;
    /** Override left rail width CSS value (e.g. `'196px'`). */
    leftWidth?: string | undefined;
    /** Override right rail width CSS value (e.g. `'280px'`). */
    rightWidth?: string | undefined;
    /** Gap scale between columns. Defaults to `'md'`. */
    gap?: SplitGap | undefined;
    className?: string | undefined;
}
/** Container-query-driven responsive workspace splitting books/lists, main paper, and inspectors. */
export declare function SplitWorkspace({ variant, sidebar, children, aside, stickyRails, leftWidth, rightWidth, gap, className, }: SplitWorkspaceProps): import("react").JSX.Element;
//# sourceMappingURL=SplitWorkspace.d.ts.map