/** Protected entity storage with document projections for the existing Student client. */
import { LearningRewardStore } from '../rewards/store.ts';
import { LearningProfileStore } from '../profile/store.ts';
import type { OpenmaicInputObservation } from '../openmaic/feedback-schema.ts';
import type { StudyFiles } from '../files/read.ts';
import type { StoredMistakeDiagnosisJob } from '../mistakes/diagnosis.ts';
import { MistakeStore } from '../mistakes/store.ts';
import { type KnowledgeIndex } from '../knowledge/schema.ts';
import { LessonAudioStore } from '../knowledge/audio-store.ts';
import { SchoolPaperStore } from '../exams/school-store.ts';
import { ExamStore } from '../exams/store.ts';
import { WorkbookStore } from '../workbooks/store.ts';
import { type HistoryScope } from '../profile/history.ts';
import type { LearningEvidence } from '../profile/schema.ts';
import type { StudentSessionId } from '../types.ts';
import type { KnowledgeBook } from '../knowledge/schema.ts';
import { QuestionBank } from '../bank/store.ts';
import type { GraphCommand } from '../knowledge/graph-schema.ts';
import { KnowledgePointCatalog } from '../knowledge/catalog.ts';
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
/** Upgrade older records to relational v5 storage and prevent older clients from reopening it. */
export declare class StudentRecordStore {
    readonly path: string;
    readonly workspace: string;
    private readonly db;
    private readonly documents;
    private readonly courses;
    private readonly readCache;
    private readVersion;
    readonly mistakes: MistakeStore;
    readonly audio: LessonAudioStore;
    readonly learningProfile: LearningProfileStore;
    readonly learningRewards: LearningRewardStore;
    readonly school: SchoolPaperStore;
    readonly exams: ExamStore;
    readonly bank: QuestionBank;
    readonly workbooks: WorkbookStore;
    readonly knowledgePoints: KnowledgePointCatalog;
    readonly vocabulary: VocabularyStore;
    readonly chineseWordbook: ChineseWordbookStore;
    readonly mathNotebook: MathNotebookStore;
    readonly practice: PracticeStore;
    readonly cadence: CadenceStore;
    readonly reading: ReadingStore;
    constructor(path: string, workspace?: string, priorDirectories?: readonly KnowledgeIndex[]);
    transaction<T>(fn: () => T): T;
    scopedEvidence(rows: LearningEvidence[], books: KnowledgeBook[], filter: HistoryScope): LearningEvidence[];
    answerEvidence(session: StudentSessionId, contexts: LearningEvidence[]): LearningEvidence[];
    graph(command: GraphCommand): {
        nodes: {
            id: string;
            subject: "chinese" | "math" | "english";
            name: string;
            aliases: string[];
            questions: number;
            correct: number;
            wrong: number;
            partial: number;
            retry: number;
        }[];
        edges: {
            from: string;
            to: string;
            type: "related" | "is_a" | "requires";
        }[];
        mistakePointIds: string[];
        focus: {
            id: string;
            definition: string;
            example: string;
            explanation: string;
            lessons: {
                bookId: string;
                book: string;
                unitId: number | null;
                unit: string | null;
                lessonId: string;
                lesson: string;
            }[];
            questions: {
                id: string;
                stem: string;
                type: string;
                reference: string | null;
                explanation: string | null;
                answers: {
                    id: string;
                    source: string;
                    judgment: "correct" | "wrong" | "partial";
                    response: string | null;
                    answeredAt: number | null;
                    mistakeId: string | null;
                }[];
            }[];
            offset: number;
        } | null;
    };
    private migrateLinks;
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
    interactive(id: string): Record<string, unknown> | undefined;
    interactiveCards(): Record<string, unknown>[];
    /** All cached classroom evidence for the active learner; sidebar card limits do not discard history. */
    interactiveEvidence(): {
        admission: string;
        answers: import("zod").infer<typeof import("./classroom.ts").classroomAnswersSchema>;
    }[];
    saveInteractive(id: string, column: 'lesson' | 'result', value: unknown, observations?: OpenmaicInputObservation[]): void;
    /** Drop cached upload image payloads once a course has reached ready state. */
    clearInteractiveImages(id: string): void;
    /** Read or save bounded provider job metadata for the admitted course. */
    job(id: string, payload?: unknown): unknown;
    /** Claim the original question capture once for its course. */
    questionCapture(key: string, payload?: unknown): unknown;
    diagnosisJob(): {
        snapshot: {
            id: string;
            status: "running" | "failed" | "completed" | "interrupted" | "stopping" | "stopped";
            items: {
                mistakeId: string;
                revision: number;
                links: {
                    bookId: string;
                    pageId: string;
                    contentSha256: string;
                    label: string;
                    lessonId?: string | undefined;
                    conceptId?: string | undefined;
                    indexSha256?: string | undefined;
                }[];
                errorTags: ("polyphone" | "sentence" | "pinyin" | "reading" | "recitation" | "vocabulary" | "listening" | "concept" | "spelling" | "grammar" | "comprehension" | "typo" | "word-usage" | "calculation" | "reading-condition" | "modeling" | "unit-format" | "geometry-visual" | "verification")[];
                diagnosis: string;
            }[];
            completedChunks: number;
            totalChunks: number;
            failedChunks: number;
            misses?: {
                mistakeId: string;
                revision: number;
                reason: "extension" | "omitted" | "noCatalog" | "noCandidate" | "invalidConcept" | "insufficient";
                skill?: string | undefined;
            }[] | undefined;
            error?: string | undefined;
        };
        mistakeIds: string[];
        chunks: {
            subject: "chinese" | "math" | "english";
            group: {
                id: string;
                revision: number;
                subject: "chinese" | "math" | "english";
                number: string;
                stem: string;
                actualWrongAnswer?: string | undefined;
            }[];
        }[];
        nextChunk: number;
    } | undefined;
    saveDiagnosis(owner: string, job: StoredMistakeDiagnosisJob): void;
    close(): void;
    verifyIntegrity(): void;
    get initialized(): boolean;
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