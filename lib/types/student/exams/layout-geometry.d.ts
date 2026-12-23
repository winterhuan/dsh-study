/** Single source of truth for printed A4 exam page layouts and per-question crop geometry. */
import type { ExamQuestion } from './schema.ts';
/** Printed A4 grid layout variant shared between CSS rendering and server/client crop coordinates. */
export type ExamPageLayout = 'standard' | 'mental' | 'dictation' | 'recitation';
/** Fixed A4 body bounds and layout row/column counts matching the printed exam stylesheet. */
export declare const EXAM_LAYOUT_GEOMETRY: {
    readonly bodyTop: 0.14;
    readonly bodyBottom: 0.89;
    readonly padX: 0.02;
    readonly padY: 0.015;
    readonly standard: {
        readonly cols: 1;
        readonly fixedRows: 3;
    };
    readonly dictation: {
        readonly cols: 2;
        readonly fixedRows: 3;
    };
    readonly recitation: {
        readonly cols: 1;
        readonly fixedRows: 4;
    };
    readonly mental: {
        readonly cols: 3;
        readonly maxRowStep: 0.115;
    };
};
/** Determine which A4 grid layout a page slice uses for both printing and photo cropping. */
export declare function detectExamPageLayout(slice: readonly ExamQuestion[]): ExamPageLayout;
/** Compute normalized (0-1) crop coordinates for one question slot inside an upright A4 page photo. */
export declare function computeExamSlotRect(layout: ExamPageLayout, sliceLength: number, offset: number): {
    x: number;
    y: number;
    width: number;
    height: number;
};
/** Generate the A4 print CSS grid rules directly from EXAM_LAYOUT_GEOMETRY so print and crop stay coupled. */
export declare function examPrintGridCss(): string;
//# sourceMappingURL=layout-geometry.d.ts.map