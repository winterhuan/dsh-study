import type { DatabaseSync } from 'node:sqlite';
import type { MistakeStore } from '../mistakes/store.ts';
import { type BankCommand } from './schema.ts';
type Start = Extract<BankCommand, {
    action: 'start';
}>;
type Change = Extract<BankCommand, {
    action: 'submit' | 'save' | 'grade';
}>;
export declare function viewActivity(db: DatabaseSync, owner: string, id: string): {
    id: string;
    revision: number;
    source: string;
    status: string;
    score: number | null;
    startedAt: number;
    items: {
        answerId: string;
        questionId: string;
        materials: {
            pageId: string;
            number: number;
            photoId: string | null;
            primary: boolean;
        }[];
        stem: string;
        response: string | null;
        judgment: string;
        score: number | null;
        reference: string | null;
        explanation: string | null;
        feedback: string | null;
        mistakeId: string | null;
    }[];
};
/** A request ID identifies a retry of this particular launch, never the next practice round. */
export declare function startActivity(db: DatabaseSync, owner: string, session: string, input: Start): {
    id: string;
    revision: number;
    source: string;
    status: string;
    score: number | null;
    startedAt: number;
    items: {
        answerId: string;
        questionId: string;
        materials: {
            pageId: string;
            number: number;
            photoId: string | null;
            primary: boolean;
        }[];
        stem: string;
        response: string | null;
        judgment: string;
        score: number | null;
        reference: string | null;
        explanation: string | null;
        feedback: string | null;
        mistakeId: string | null;
    }[];
};
/** A regrade only changes assessment columns. The original response remains immutable. */
export declare function changeActivity(db: DatabaseSync, mistakes: MistakeStore, owner: string, input: Change): {
    id: string;
    revision: number;
    source: string;
    status: string;
    score: number | null;
    startedAt: number;
    items: {
        answerId: string;
        questionId: string;
        materials: {
            pageId: string;
            number: number;
            photoId: string | null;
            primary: boolean;
        }[];
        stem: string;
        response: string | null;
        judgment: string;
        score: number | null;
        reference: string | null;
        explanation: string | null;
        feedback: string | null;
        mistakeId: string | null;
    }[];
};
export {};
//# sourceMappingURL=activity.d.ts.map