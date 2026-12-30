import type { DatabaseSync } from 'node:sqlite';
import { type Mistake } from '../mistakes/schema.ts';
import type { MistakeStore } from '../mistakes/store.ts';
import type { SchoolCommand, SchoolPage, SchoolPaper } from './school-schema.ts';
/** The latest revision is current. Older transcriptions and regrades remain available for audit. */
export declare class SchoolPaperStore {
    private readonly db;
    private readonly photos;
    constructor(db: DatabaseSync, photos: MistakeStore & {
        retained?(id: string): Mistake | undefined;
    });
    list(owner: string): SchoolPaper[];
    paper(owner: string, id: string): SchoolPaper;
    /** Prepare practice material only after every page is reviewed. School marks and totals stay untouched. */
    practice(owner: string, id: string): string;
    create(owner: string, command: Extract<SchoolCommand, {
        action: 'create' | 'adopt';
    }>): SchoolPaper;
    upload(owner: string, id: string, pageId: string, bytes: Buffer): Promise<SchoolPaper>;
    page(owner: string, id: string, pageId: string): SchoolPage;
    save(owner: string, reviewer: string, command: Extract<SchoolCommand, {
        action: 'review';
    }>, reviewed?: boolean, maxReplyBytes?: number): SchoolPage;
    private publish;
}
//# sourceMappingURL=school-store.d.ts.map