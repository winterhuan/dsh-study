/** Unified main-panel page shell with consistent header, navigation bar, macOS top clearance and paper/desk ground. */
import type { ReactNode } from 'react';
export type PageMaxWidth = 'md' | 'lg' | 'xl' | 'full';
export interface PageShellProps {
    /** Main page title displayed in the header. */
    title?: ReactNode | undefined;
    /** Optional subtitle below the title. */
    subtitle?: ReactNode | undefined;
    /** Optional eyebrow label above the title. */
    eyebrow?: ReactNode | undefined;
    /** Optional breadcrumb trail above the title. */
    breadcrumb?: ReactNode | undefined;
    /** Right-aligned header actions (buttons, workspace picker, status). */
    actions?: ReactNode | undefined;
    /** Optional top navigation tabs bar rendered beneath the page header. */
    navigation?: ReactNode | undefined;
    /** Optional secondary toolbar row above the body content. */
    toolbar?: ReactNode | undefined;
    /** Maximum content width constraint. Defaults to `'xl'`. */
    maxWidth?: PageMaxWidth | undefined;
    /** Background style: `'desk'` (warm neutral ground) or `'paper'`. Defaults to `'desk'`. */
    ground?: 'desk' | 'paper' | undefined;
    /** Optional aria-label for the scrollable region. */
    ariaLabel?: string | undefined;
    /** Optional extra class on the root container. */
    className?: string | undefined;
    children?: ReactNode | undefined;
}
/** Shared outer shell for Knowledge Library, Exams, Mistakes, Reading, and Textbooks pages. */
export declare function PageShell({ title, subtitle, eyebrow, breadcrumb, actions, navigation, toolbar, maxWidth, ground, ariaLabel, className, children, }: PageShellProps): import("react").JSX.Element;
//# sourceMappingURL=PageShell.d.ts.map