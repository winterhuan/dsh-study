import type { WorkbookMaterial, WorkbookPage, WorkbookReply, WorkbookSummary } from '../../workbooks/schema.ts';
export type ReadScan = (pageId: string, photoId: string, signal: AbortSignal) => Promise<WorkbookReply['image']>;
/** Loading one source must leave the question and the unsaved response mounted. */
type ScanLabels = {
    primary: string;
    extra: string;
    hide: string;
    unavailable: string;
    retry: string;
    loading: string;
};
export declare function QuestionMaterials({ materials, read, zh, labels }: {
    materials: WorkbookMaterial[];
    read: ReadScan;
} & ({
    zh: boolean;
    labels?: never;
} | {
    labels: ScanLabels;
    zh?: never;
})): import("react").JSX.Element | null;
export declare function AssignMaterials({ page, pages, zh, save }: {
    page: WorkbookPage;
    pages: WorkbookSummary[];
    zh: boolean;
    save: (index: number, pageIds: string[]) => void;
}): import("react").JSX.Element | null;
export {};
//# sourceMappingURL=materials.d.ts.map