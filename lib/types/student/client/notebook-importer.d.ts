/** Shared textbook candidate importer and compact filter/action controls for subject notebook panels. */
import { type ReactNode } from 'react';
import type { KnowledgeBook } from '../knowledge/schema.ts';
import type { Translate } from './locales.ts';
/** Minimal candidate shape extracted from a textbook for batch import. */
export interface ImportCandidate {
    alreadySaved?: boolean | undefined;
}
/** Parameterized textbook extraction and batch-import dialog shared across subject notebooks. */
export declare function NotebookImporter<Candidate extends ImportCandidate>({ books, subject, busy, shell, hideWhenEmpty, requireBookChoice, closeOnSave, countStyle, keyOf, extract, save, onImported, renderCandidate, labels, t, }: {
    books: KnowledgeBook[] | undefined;
    subject: 'chinese' | 'math' | 'english';
    busy: boolean;
    shell: 'toggle' | 'details';
    hideWhenEmpty?: boolean;
    requireBookChoice?: boolean;
    closeOnSave?: boolean;
    countStyle?: 'dot' | 'parens';
    keyOf: (c: Candidate) => string;
    extract: (bookId: string, lessonId?: string) => Promise<Candidate[]>;
    save: (items: Candidate[], requestId: string) => Promise<void>;
    onImported: () => void;
    renderCandidate: (c: Candidate, ctx: {
        checked: boolean;
        disabled: boolean;
        toggle: (next: boolean) => void;
        update: (patch: Partial<Candidate>) => void;
    }) => ReactNode;
    labels: {
        title: string;
        help: string;
        bookLabel: string;
        extract: string;
        empty: string;
        importSelected: string;
        errorFallback?: string;
    };
    t: Translate;
}): import("react").JSX.Element | null;
/** Shared textbook and lesson filter select pair for notebook panels. */
export declare function NotebookBookLessonFilters({ bookOptions, lessonOptions, bookFilter, lessonFilter, onBookChange, onLessonChange, t, className }: {
    bookOptions: readonly (readonly [string, string])[];
    lessonOptions: readonly (readonly [string, string])[];
    bookFilter: string;
    lessonFilter: string;
    onBookChange: (bookId: string) => void;
    onLessonChange: (lessonId: string) => void;
    t: Translate;
    className?: string;
}): import("react").JSX.Element | null;
/** Inline two-step delete confirmation button pair for notebook entries. */
export declare function NotebookRemoveButton({ confirming, busy, confirmVariant, onRequest, onConfirm, onCancel, t }: {
    confirming: boolean;
    busy: boolean;
    confirmVariant?: 'primary' | 'outline';
    onRequest: () => void;
    onConfirm: () => void;
    onCancel: () => void;
    t: Translate;
}): import("react").JSX.Element;
/** Progressive list "Show more / Show all" footer shared across notebook panels. */
export declare function ProgressiveListFooter({ paged, t }: {
    paged: {
        hasMore: boolean;
        visibleCount: number;
        total: number;
        showMore: () => void;
        showAll: () => void;
    };
    t: Translate;
}): import("react").JSX.Element | null;
//# sourceMappingURL=notebook-importer.d.ts.map