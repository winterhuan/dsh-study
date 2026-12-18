import type { WorkbookPage } from './schema.ts';
import type { WorkbookPreflight } from './intake-schema.ts';
import type { WorkbookStore } from './store.ts';
/** Measure upright grayscale previews; perceptual similarity is only an adjacent-photo warning. */
export declare function workbookPreflight(store: WorkbookStore, page: WorkbookPage, previous: {
    page: WorkbookPage;
    result: WorkbookPreflight;
}[], canonical: Map<string, string>): Promise<WorkbookPreflight>;
//# sourceMappingURL=preflight.d.ts.map