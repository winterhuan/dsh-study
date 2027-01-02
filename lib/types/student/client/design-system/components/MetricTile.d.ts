/** Tabular-numeral statistic tile and responsive metric grid. */
import type { ReactNode } from 'react';
export interface MetricTileProps {
    label: ReactNode;
    value: ReactNode;
    unit?: ReactNode | undefined;
    detail?: ReactNode | undefined;
    /** Highlight when used as an active filter metric. */
    active?: boolean | undefined;
    onClick?: (() => void) | undefined;
    className?: string | undefined;
}
/** Compact metric tile supporting both static readout and interactive filter-button states. */
export declare function MetricTile({ label, value, unit, detail, active, onClick, className, }: MetricTileProps): import("react").JSX.Element;
export interface MetricGridProps {
    columns?: 2 | 3 | 4 | undefined;
    className?: string | undefined;
    children: ReactNode;
}
/** Responsive grid container for `MetricTile` cards. */
export declare function MetricGrid({ columns, className, children }: MetricGridProps): import("react").JSX.Element;
//# sourceMappingURL=MetricTile.d.ts.map