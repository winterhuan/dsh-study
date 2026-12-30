/** Schema changes that require rebuilding parent tables run inside the workspace transaction. */
import type { DatabaseSync } from 'node:sqlite';
/** Caller rolls back every module if any decoder, integrity check or constraint fails. */
export declare function beginWorkspace(db: DatabaseSync): {
    upgrading: boolean;
    references: {
        format: 1;
        bookId: string;
        pages: {
            id: string;
            sha256: string;
            contentSha256: string;
            contentPath: string;
            position: number;
        }[];
        lessons: {
            id: string;
            unit: string;
            title: string;
            pageIds: string[];
            supplemental: boolean;
        }[];
        concepts: {
            id: string;
            name: string;
            definition: string;
            example: string;
            foundation: string;
            sources: {
                lessonId: string;
                pageId: string;
            }[];
            related: string[];
        }[];
        review: {
            model: string;
            candidateSha256: string;
            at: string;
            requests: string[];
            minimumScore: number;
            threshold: number;
            uncontestedMinimumScore?: number | undefined;
            adjudications?: string[] | undefined;
        };
    }[];
    initialized: boolean;
};
export declare function finishWorkspace(db: DatabaseSync, initialized: boolean): void;
//# sourceMappingURL=upgrade.d.ts.map