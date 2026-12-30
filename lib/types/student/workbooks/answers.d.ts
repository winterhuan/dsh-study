import type { DatabaseSync, SQLOutputValue } from 'node:sqlite';
import type { WorkbookPage, WorkbookQuestion } from './schema.ts';
type Result = WorkbookPage['results'][number];
type Row = Record<string, SQLOutputValue>;
export interface Activity {
    id?: string;
    session: string;
    operation: 'draft' | 'submit' | 'grade' | 'retake';
    indices: Set<number>;
}
export declare function beginActivity(db: DatabaseSync, owner: string, section: string, session: string | null, mode: string, status: string, at: number | null, date: string): `${string}-${string}-${string}-${string}-${string}`;
export declare function storeResponse(db: DatabaseSync, attempt: string, id: string, questionId: string, position: number, q: WorkbookQuestion, round: number, source: string, sequence: number | null, at: number | null): void;
export declare function storeLinks(db: DatabaseSync, id: string, result: Result): void;
export declare function response(row: Row, a?: Row): {
    responseEvidence?: {
        marking?: string | number | bigint | NodeJS.NonSharedUint8Array;
        firstResponseStatus: string | number | bigint | NodeJS.NonSharedUint8Array;
        firstResponse: SQLOutputValue | undefined;
        correctedResponse: SQLOutputValue | undefined;
    };
    skillHint?: string | number | bigint | NodeJS.NonSharedUint8Array;
    number: SQLOutputValue | undefined;
    prompt: SQLOutputValue | undefined;
    reference: string | number | bigint | NodeJS.NonSharedUint8Array;
    response: string | number | bigint | NodeJS.NonSharedUint8Array;
    teacher: string | number | bigint | NodeJS.NonSharedUint8Array;
    status: string | number | bigint | NodeJS.NonSharedUint8Array;
};
export declare function readResult(a: Row, links: Row[]): {
    index: SQLOutputValue | undefined;
    round: SQLOutputValue | undefined;
    at: SQLOutputValue | undefined;
    sessionId: SQLOutputValue | undefined;
    sourceId: SQLOutputValue | undefined;
    online: boolean;
    question: {
        responseEvidence?: {
            marking?: string | number | bigint | NodeJS.NonSharedUint8Array;
            firstResponseStatus: string | number | bigint | NodeJS.NonSharedUint8Array;
            firstResponse: SQLOutputValue | undefined;
            correctedResponse: SQLOutputValue | undefined;
        };
        skillHint?: string | number | bigint | NodeJS.NonSharedUint8Array;
        number: SQLOutputValue | undefined;
        prompt: SQLOutputValue | undefined;
        reference: string | number | bigint | NodeJS.NonSharedUint8Array;
        response: string | number | bigint | NodeJS.NonSharedUint8Array;
        teacher: string | number | bigint | NodeJS.NonSharedUint8Array;
        status: string | number | bigint | NodeJS.NonSharedUint8Array;
    };
    links: {
        indexSha256?: string | number | bigint | NodeJS.NonSharedUint8Array;
        conceptId?: string | number | bigint | NodeJS.NonSharedUint8Array;
        lessonId?: string | number | bigint | NodeJS.NonSharedUint8Array;
        bookId: SQLOutputValue | undefined;
        pageId: SQLOutputValue | undefined;
        label: SQLOutputValue | undefined;
        contentSha256: SQLOutputValue | undefined;
    }[];
};
export {};
//# sourceMappingURL=answers.d.ts.map