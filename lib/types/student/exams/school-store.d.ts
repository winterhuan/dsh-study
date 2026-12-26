import type { DatabaseSync } from 'node:sqlite';
import type { MistakeStore } from '../mistakes/store.ts';
import { type SchoolCommand, type SchoolPage, type SchoolPaper } from './school-schema.ts';
/** The latest revision is current. Older transcriptions and regrades remain available for audit. */
export declare class SchoolPaperStore {
    private readonly db;
    private readonly photos;
    constructor(db: DatabaseSync, photos: MistakeStore);
    list(owner: string): SchoolPaper[];
    paper(owner: string, id: string): SchoolPaper;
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