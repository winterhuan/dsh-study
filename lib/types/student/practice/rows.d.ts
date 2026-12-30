import type { DatabaseSync } from 'node:sqlite';
import { type PersistedPracticeAttempt, type VerifiedPracticeRecordInput } from './schema.ts';
export declare class PracticeRows {
    private readonly db;
    constructor(db: DatabaseSync);
    insert(owner: string, item: PersistedPracticeAttempt, input?: VerifiedPracticeRecordInput): `${string}-${string}-${string}-${string}-${string}`;
    private read;
    private readonly query;
    find(owner: string, requestId: string): {
        id: string;
        sessionId: string;
        at: number;
        title: string;
        question: string;
        answer: string;
        recording: boolean;
        outcome: "unknown" | "correct" | "incorrect";
        hint: "unknown" | "independent" | "assisted";
        feedback: string;
        selection: {
            bookId: string;
            lessonId: string;
            indexSha256: string;
            kind: "passage";
            practice?: {
                conceptId?: string | undefined;
            } | undefined;
        } | {
            bookId: string;
            lessonId: string;
            indexSha256: string;
            kind: "roleplay";
            mode: "script" | "blind";
        } | {
            bookId: string;
            lessonId: string;
            indexSha256: string;
            kind: "recitation";
            resumeContentSha256?: string | undefined;
        } | {
            bookId: string;
            lessonId: string;
            indexSha256: string;
            kind: "writing";
        } | {
            bookId: string;
            lessonId: string;
            indexSha256: string;
            kind: "math-example";
        } | {
            bookId: string;
            lessonId: string;
            indexSha256: string;
            kind: "math-variant";
        } | {
            bookId: string;
            lessonId: string;
            indexSha256: string;
            kind: "lesson-explainer";
        } | {
            bookId: string;
            lessonId: string;
            indexSha256: string;
            kind: "audio";
            audioId: string;
            sha256: string;
            resumeRevision?: number | undefined;
        } | {
            kind: "mistakes";
            questions: {
                mistakeId: string;
                revision: number;
                priorAttempt?: {
                    answer: string;
                    usedHint?: boolean | undefined;
                    note?: string | undefined;
                } | undefined;
            }[];
            group: {
                bookId: string;
                lessonId: string;
                conceptId?: string | undefined;
            };
        } | {
            kind: "vocabulary";
            bookId: string;
            lessonId: string;
            indexSha256: string;
            entryIds: string[];
            mode: "listen-phonics" | "spell" | "context";
        } | {
            kind: "chinese-wordbook";
            bookId: string;
            lessonId: string;
            indexSha256: string;
            entryIds: string[];
            mode: "sentence" | "recognize" | "dictate";
        } | {
            kind: "math-notebook";
            bookId: string;
            lessonId: string;
            indexSha256: string;
            entryIds: string[];
            mode: "recall" | "flaw" | "apply";
        } | {
            kind: "mistake";
            mistakeId: string;
            revision: number;
            priorAttempt?: {
                answer: string;
                usedHint?: boolean | undefined;
                note?: string | undefined;
            } | undefined;
            explainMode?: "standard" | "explainer" | undefined;
        };
        requestHash?: string | undefined;
        targetId?: string | undefined;
        conceptId?: string | undefined;
    } | undefined;
    list(owner: string, limit: number): {
        id: string;
        sessionId: string;
        at: number;
        title: string;
        question: string;
        answer: string;
        recording: boolean;
        outcome: "unknown" | "correct" | "incorrect";
        hint: "unknown" | "independent" | "assisted";
        feedback: string;
        selection: {
            bookId: string;
            lessonId: string;
            indexSha256: string;
            kind: "passage";
            practice?: {
                conceptId?: string | undefined;
            } | undefined;
        } | {
            bookId: string;
            lessonId: string;
            indexSha256: string;
            kind: "roleplay";
            mode: "script" | "blind";
        } | {
            bookId: string;
            lessonId: string;
            indexSha256: string;
            kind: "recitation";
            resumeContentSha256?: string | undefined;
        } | {
            bookId: string;
            lessonId: string;
            indexSha256: string;
            kind: "writing";
        } | {
            bookId: string;
            lessonId: string;
            indexSha256: string;
            kind: "math-example";
        } | {
            bookId: string;
            lessonId: string;
            indexSha256: string;
            kind: "math-variant";
        } | {
            bookId: string;
            lessonId: string;
            indexSha256: string;
            kind: "lesson-explainer";
        } | {
            bookId: string;
            lessonId: string;
            indexSha256: string;
            kind: "audio";
            audioId: string;
            sha256: string;
            resumeRevision?: number | undefined;
        } | {
            kind: "mistakes";
            questions: {
                mistakeId: string;
                revision: number;
                priorAttempt?: {
                    answer: string;
                    usedHint?: boolean | undefined;
                    note?: string | undefined;
                } | undefined;
            }[];
            group: {
                bookId: string;
                lessonId: string;
                conceptId?: string | undefined;
            };
        } | {
            kind: "vocabulary";
            bookId: string;
            lessonId: string;
            indexSha256: string;
            entryIds: string[];
            mode: "listen-phonics" | "spell" | "context";
        } | {
            kind: "chinese-wordbook";
            bookId: string;
            lessonId: string;
            indexSha256: string;
            entryIds: string[];
            mode: "sentence" | "recognize" | "dictate";
        } | {
            kind: "math-notebook";
            bookId: string;
            lessonId: string;
            indexSha256: string;
            entryIds: string[];
            mode: "recall" | "flaw" | "apply";
        } | {
            kind: "mistake";
            mistakeId: string;
            revision: number;
            priorAttempt?: {
                answer: string;
                usedHint?: boolean | undefined;
                note?: string | undefined;
            } | undefined;
            explainMode?: "standard" | "explainer" | undefined;
        };
        requestHash?: string | undefined;
        targetId?: string | undefined;
        conceptId?: string | undefined;
    }[];
}
//# sourceMappingURL=rows.d.ts.map