import type { CadencePeriod, CadenceView } from '../types.ts';
import type { Translate } from './locales.ts';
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