import type { CadencePeriod, CadenceView } from '../types.ts';
import type { Translate } from './locales.ts';
/** Localized title copy keys for daily, weekly and monthly cadence windows. */
export declare const PERIOD_TITLE_KEYS: Record<CadencePeriod, Parameters<Translate>[0]>;
/** Accessible horizontal progress bar shared by cadence cards and the full cadence panel. */
export declare function CadenceProgressBar({ label, pct }: {
    label: string;
    pct: number;
}): import("react").JSX.Element;
/** Compact workbench home card highlighting the recommended review cycle, quick switches, and three-subject rhythm. */
export declare function CadenceEntry({ data, open, t }: {
    data: CadenceView;
    open(period: CadencePeriod): void;
    t: Translate;
}): import("react").JSX.Element;
/** Single-tap compact cadence glance strip for the streamlined Today workbench view. */
export declare function CadenceStrip({ data, open, t }: {
    data: CadenceView;
    open(period: CadencePeriod): void;
    t: Translate;
}): import("react").JSX.Element;
//# sourceMappingURL=cadence-entry.d.ts.map