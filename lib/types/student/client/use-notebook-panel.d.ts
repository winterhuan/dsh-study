import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots';
import type { StudentSessionId, TutoringSelection } from '../types.ts';
import type { Translate } from './locales.ts';
/** Minimal source reference stored on notebook panel entries. */
export interface PanelSourceRef {
    bookId: string;
    lessonId: string;
    pageId: string;
    contentSha256: string;
    indexSha256?: string | undefined;
}
/** Minimal entry shape rendered in Vocabulary, Chinese Wordbook, and Math Notebook panels. */
export interface PanelNotebookEntry<Source extends PanelSourceRef = PanelSourceRef> {
    id: string;
    revision: number;
    sources: Source[];
}
/** Shared localization keys for notebook learning status badges. */
export declare const NOTEBOOK_STATUS_BADGES: {
    readonly unknown: "wordsUnknown";
    readonly weak: "wordsWeak";
    readonly assisted: "wordsAssisted";
    readonly uncertain: "wordsUncertain";
    readonly review: "wordsReview";
    readonly progress: "wordsProgress";
    readonly stable: "wordsStable";
};
/** CSS tone class for a notebook entry's descriptive learning status badge. */
export declare function notebookBadgeTone(status: string): string;
/** Manage list loading, catalog source matching, filtering, selection grouping, CAS mutations, and practice dispatch for one notebook panel. */
export declare function useNotebookPanel<Source extends PanelSourceRef, Entry extends PanelNotebookEntry<Source>>(options: {
    subject: 'english' | 'chinese' | 'math';
    useResource: PropsRuntime<'student.desk'>['useResource'];
    sessionId: StudentSessionId;
    visible: boolean;
    active: boolean;
    emptyFallbackKey: 'wordsEmpty' | 'zhWordsEmpty' | 'mathNoteEmpty';
    searchText?: (entry: Entry) => string;
    extraFilter?: (entry: Entry) => boolean;
    listEntries: () => Promise<Entry[]>;
    updateEntry: (entry: Entry, requestId: string) => Promise<Entry | undefined>;
    removeEntry: (entry: Entry, requestId: string) => Promise<void>;
    startTutoring?: ((sessionId: StudentSessionId, selection: TutoringSelection, requestId: string) => Promise<void>) | undefined;
    notify: (message: string, success: boolean) => void;
    t: Translate;
}): {
    entries: Entry[];
    shown: Entry[];
    setEntries: import("react").Dispatch<import("react").SetStateAction<Entry[]>>;
    refresh: number;
    setRefresh: import("react").Dispatch<import("react").SetStateAction<number>>;
    query: string;
    setQuery: import("react").Dispatch<import("react").SetStateAction<string>>;
    bookFilter: string;
    setBookFilter: import("react").Dispatch<import("react").SetStateAction<string>>;
    lessonFilter: string;
    setLessonFilter: import("react").Dispatch<import("react").SetStateAction<string>>;
    selected: string[];
    setSelected: import("react").Dispatch<import("react").SetStateAction<string[]>>;
    toggleSelected: (id: string, checked: boolean) => void;
    canCheck: (entry: Entry, info?: {
        source: Source;
        book: import("../types.ts").KnowledgeBook | undefined;
        current: boolean;
        label: string;
    }, requireIndexSha?: boolean) => boolean;
    editing: string | undefined;
    setEditing: import("react").Dispatch<import("react").SetStateAction<string | undefined>>;
    removing: string | undefined;
    setRemoving: import("react").Dispatch<import("react").SetStateAction<string | undefined>>;
    busy: boolean;
    setBusy: import("react").Dispatch<import("react").SetStateAction<boolean>>;
    error: string;
    setError: import("react").Dispatch<import("react").SetStateAction<string>>;
    books: import("../types.ts").KnowledgeBook[] | undefined;
    sourceIndexSha: (source: Source) => string | false;
    isCurrentSource: (source: Source) => boolean;
    sourceOf: (entry: Entry) => {
        source: Source;
        book: import("../types.ts").KnowledgeBook | undefined;
        current: boolean;
        label: string;
    };
    bookOptions: [string, string][];
    lessonOptions: [string, string][];
    chosen: Entry[];
    group: {
        source: Source;
        book: import("../types.ts").KnowledgeBook | undefined;
        current: boolean;
        label: string;
    } | undefined;
    sameGroup: boolean;
    save: (entry: Entry) => Promise<void>;
    remove: (entry: Entry) => Promise<void>;
    practiceSelection: (selection: TutoringSelection, clearSelection?: boolean) => Promise<void>;
};
//# sourceMappingURL=use-notebook-panel.d.ts.map