import type { DatabaseSync, SQLOutputValue } from 'node:sqlite';
import { type PointTarget } from '../records/learning.ts';
import type { Mistake, MistakeLink } from './schema.ts';
export declare function intakeQuestion(db: DatabaseSync, owner: string, value: Mistake, questionId: string): void;
export declare function resolveAnswer(db: DatabaseSync, owner: string, q: Mistake, mode: 'manual' | 'source' | 'migration', explicit?: string): {
    id: string;
    questionId: string;
    owner: string;
};
export declare function readCitations(db: DatabaseSync, id: string): {
    indexSha256?: string | number | bigint | NodeJS.NonSharedUint8Array;
    conceptId?: string | number | bigint | NodeJS.NonSharedUint8Array;
    lessonId?: string | number | bigint | NodeJS.NonSharedUint8Array;
    bookId: SQLOutputValue | undefined;
    pageId: SQLOutputValue | undefined;
    contentSha256: SQLOutputValue | undefined;
    label: SQLOutputValue | undefined;
}[];
/** Check the entire source, including the reviewed content. A legacy label alone grants no link. */
export declare function reviewedTargets(db: DatabaseSync, owner: string, id: string, links: MistakeLink[]): PointTarget[];
export declare function saveCitations(db: DatabaseSync, owner: string, questionId: string, value: Mistake, mode: 'manual' | 'source' | 'migration'): void;
//# sourceMappingURL=answer.d.ts.map