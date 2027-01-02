/** Accessible paper disclosure panel replacing stacked raw `<details>` blocks. */
import { type ReactNode } from 'react';
export interface DisclosureProps {
    summary: ReactNode;
    subtitle?: ReactNode | undefined;
    badge?: ReactNode | undefined;
    defaultOpen?: boolean | undefined;
    open?: boolean | undefined;
    onOpenChange?: ((open: boolean) => void) | undefined;
    variant?: 'paper' | 'subtle' | undefined;
    className?: string | undefined;
    children: ReactNode;
}
/** Collapsible disclosure surface supporting both controlled and uncontrolled usage. */
export declare function Disclosure({ summary, subtitle, badge, defaultOpen, open: controlledOpen, onOpenChange, variant, className, children, }: DisclosureProps): import("react").JSX.Element;
//# sourceMappingURL=Disclosure.d.ts.map