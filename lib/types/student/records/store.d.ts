/** Protected entity storage with document projections for the existing Student client. */
import { LearningRewardStore } from '../rewards/store.ts';
import { LearningProfileStore } from '../profile/store.ts';
import type { StudyFiles } from '../files/read.ts';
import { MistakeStore } from '../mistakes/store.ts';
import { LessonAudioStore } from '../knowledge/audio-store.ts';
import { SchoolPaperStore } from '../exams/school-store.ts';
import { ExamStore } from '../exams/store.ts';
import { WorkbookStore } from '../workbooks/store.ts';
import { VocabularyStore } from '../vocabulary/store.ts';
import { ChineseWordbookStore } from '../chinese-wordbook/store.ts';
import { MathNotebookStore } from '../math-notebook/store.ts';
import { PracticeStore } from '../practice/store.ts';
import { CadenceStore } from '../cadence/store.ts';
import { ReadingStore } from '../reading/store.ts';
/** Observed versions prevent stale operations from replacing newer entities. */
export interface RecordChange {
    path: string;
    body: string;
    expected: string | null;
}
interface Row {
    path: string;
    body: string;
    revision: number;
}
/** Fresh v2 database; prior versions are rejected without changing their records. */
export declare class StudentRecordStore {
    readonly path: string;
    readonly workspace: string;
    private readonly db;
    private readonly documents;
    private readonly readCache;
    private readVersion;
    readonly mistakes: MistakeStore;
    readonly audio: LessonAudioStore;
    readonly learningProfile: LearningProfileStore;
    readonly learningRewards: LearningRewardStore;
    readonly school: SchoolPaperStore;
    readonly exams: ExamStore;
    readonly workbooks: WorkbookStore;
    readonly vocabulary: VocabularyStore;
    readonly chineseWordbook: ChineseWordbookStore;
    readonly mathNotebook: MathNotebookStore;
    readonly practice: PracticeStore;
    readonly cadence: CadenceStore;
    readonly reading: ReadingStore;
    constructor(path: string, workspace?: string);
    private runMigrationOnce;
    /** Merge legacy term-settings profile fields into learning_profiles once and drop the duplicate copy. */
    private unifyProfile;
    /** Remove only the superseded learning data on first use by the new Host. */
    cutover(): void;
    /** Save the selected material with its course before contacting the provider. */
    admitInteractive(id: string, admission: unknown, source: string, lesson: unknown, images?: {
        filename: string;
        data: string;
    }[]): void;
    /** The current profile is optional. Unprofiled courses use a workspace-specific identity. */
    courseOwner(): {
        learnerId: string;
        termId: string;
    };
    interactive(id: string): Record<string, import("node:sqlite").SQLOutputValue> | undefined;
    private interactiveOwned;
    interactiveCards(): Record<string, import("node:sqlite").SQLOutputValue>[];
    /** All cached classroom evidence for the active learner; sidebar card limits do not discard history. */
    interactiveEvidence(): Record<string, import("node:sqlite").SQLOutputValue>[];
    saveInteractive(id: string, column: 'lesson' | 'result', value: unknown): void;
    /** Drop cached upload image payloads once a course has reached ready state. */
    clearInteractiveImages(id: string): void;
    /** Keep the current workspace's recoverable attribution job inside its protected database. */
    diagnosisJob(payload?: unknown): unknown;
    close(): void;
    verifyIntegrity(): void;
    get initialized(): boolean;
    /** Read or save bounded provider job metadata for the admitted course. */
    job(id: string, payload?: unknown): unknown;
    /** Claim the original question capture once for its course. */
    questionCapture(key: string, payload?: unknown): unknown;
    /** Lightweight change token reflecting both local and cross-connection SQLite commits. */
    changeToken(): string;
    /** Toggle SQLite query_only mode so read-only verification and guardrails fail immediately on any write. */
    setQueryOnly(enabled: boolean): void;
    read(path: string): Row | undefined;
    private listRevisionPaths;
    rows(prefix?: string): Row[];
    commit(changes: readonly RecordChange[], snapshot?: readonly {
        path: string;
        revision: number;
    }[]): void;
    chapterCoursesByBook(): Map<string, {
        id: string;
        chapterId: string;
        title: string;
        state: string;
    }[]>;
    chapterCourses(bookId: string): {
        id: string;
        chapterId: string;
        title: string;
        state: string;
    }[];
    files(source: StudyFiles): StudyFiles;
}
/** Content fingerprints and stable workspace keys share SHA-256. */
export declare function recordHash(body: string): string;
/** Only entity metadata enters SQLite; textbook bytes remain workspace files. */
export declare function formalRecordPath(path: string): boolean;
export {};
//# sourceMappingURL=store.d.ts.map