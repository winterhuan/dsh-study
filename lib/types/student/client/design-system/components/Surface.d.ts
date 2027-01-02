/** Paper & Desk card surface primitive for the Warm Study Desk design system. */
import type { HTMLAttributes, ReactNode } from 'react';
export type SurfaceVariant = 'paper' | 'desk' | 'elevated' | 'subtle' | 'focus' | 'callout';
export type SurfaceTone = 'neutral' | 'accent' | 'success' | 'warn' | 'danger' | 'parent';
export type SurfacePadding = 'none' | 'sm' | 'md' | 'lg';
export type SurfaceElement = 'div' | 'section' | 'article' | 'aside';
export interface SurfaceProps extends HTMLAttributes<HTMLElement> {
    /** Surface elevation/material variant. Defaults to `'paper'`. */
    variant?: SurfaceVariant | undefined;
    /** Optional semantic tint applied on top of the surface. */
    tone?: SurfaceTone | undefined;
    /** Internal padding scale. Defaults to `'md'`. */
    padding?: SurfacePadding | undefined;
    /** Highlight border and shadow gently on hover. */
    interactive?: boolean | undefined;
    /** Semantic HTML container element. Defaults to `'div'`. */
    as?: SurfaceElement | undefined;
    children?: ReactNode | undefined;
}
/** Unified paper/desk surface card replacing ad-hoc `.card`/`.panel`/`.section` wrappers. */
export declare function Surface({ variant, tone, padding, interactive, as, className, children, ...rest }: SurfaceProps): import("react").JSX.Element;
//# sourceMappingURL=Surface.d.ts.map