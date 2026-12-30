/** Concept catalog projection, batch attribution validation, and weak-concept aggregation for mistakes. */
import { z } from 'zod';
import type { KnowledgeBook } from '../knowledge/schema.ts';
import type { LearningStatus } from '../profile/schema.ts';
import { type Capture, type ErrorTag, type Mistake, type MistakeLink, type MistakeRecord } from './schema.ts';
/** One verified textbook concept entry that vision recognition or batch attribution may select by ID. */
export interface ConceptCatalogEntry {
    bookId: string;
    bookTitle: string;
    conceptId: string;
    name: string;
    lessonId: string;
    lessonTitle: string;
    definition: string;
    link: MistakeLink;
}
/** Validated draft attribution returned by batch mistake diagnosis; never saved until human confirmation. */
export interface MistakeBatchDiagnosisItem {
    mistakeId: string;
    revision: number;
    links: MistakeLink[];
    errorTags: ErrorTag[];
    diagnosis: string;
}
declare const missSchema: z.ZodObject<{
    mistakeId: z.ZodString;
    revision: z.ZodNumber;
    reason: z.ZodEnum<{
        extension: "extension";
        omitted: "omitted";
        noCatalog: "noCatalog";
        noCandidate: "noCandidate";
        invalidConcept: "invalidConcept";
        insufficient: "insufficient";
    }>;
    skill: z.ZodOptional<z.ZodString>;
}, z.core.$strict>;
/** Reason a specific revision could not be linked. */
export type DiagnosisMiss = z.infer<typeof missSchema>;
/** Bounded progress snapshot for a workspace-scoped background diagnosis. */
export interface MistakeDiagnosisJob {
    id: string;
    status: 'running' | 'stopping' | 'completed' | 'stopped' | 'interrupted' | 'failed';
    items: MistakeBatchDiagnosisItem[];
    misses?: DiagnosisMiss[] | undefined;
    completedChunks: number;
    totalChunks: number;
    failedChunks: number;
    error?: string | undefined;
}
/** Minimal revision-bound source snapshot persisted so a batch can resume after Host restart. */
export interface MistakeDiagnosisInput {
    id: string;
    revision: number;
    subject: string;
    number: string;
    stem: string;
    actualWrongAnswer?: string | undefined;
}
/** One bounded subject-specific group sent as a single model request. */
export interface MistakeDiagnosisChunk {
    subject: string;
    group: MistakeDiagnosisInput[];
}
/** Durable progress and exact batch inputs for one workspace's active attribution job. */
export interface StoredMistakeDiagnosisJob {
    snapshot: MistakeDiagnosisJob;
    mistakeIds: string[];
    chunks: MistakeDiagnosisChunk[];
    nextChunk: number;
}
export declare const storedMistakeDiagnosisJobSchema: z.ZodObject<{
    snapshot: z.ZodObject<{
        id: z.ZodString;
        status: z.ZodEnum<{
            running: "running";
            failed: "failed";
            completed: "completed";
            interrupted: "interrupted";
            stopping: "stopping";
            stopped: "stopped";
        }>;
        misses: z.ZodOptional<z.ZodArray<z.ZodObject<{
            mistakeId: z.ZodString;
            revision: z.ZodNumber;
            reason: z.ZodEnum<{
                extension: "extension";
                omitted: "omitted";
                noCatalog: "noCatalog";
                noCandidate: "noCandidate";
                invalidConcept: "invalidConcept";
                insufficient: "insufficient";
            }>;
            skill: z.ZodOptional<z.ZodString>;
        }, z.core.$strict>>>;
        items: z.ZodArray<z.ZodObject<{
            mistakeId: z.ZodString;
            revision: z.ZodNumber;
            links: z.ZodArray<z.ZodObject<{
                bookId: z.ZodString;
                pageId: z.ZodString;
                lessonId: z.ZodOptional<z.ZodString>;
                conceptId: z.ZodOptional<z.ZodString>;
                indexSha256: z.ZodOptional<z.ZodString>;
                contentSha256: z.ZodString;
                label: z.ZodString;
            }, z.core.$strict>>;
            errorTags: z.ZodArray<z.ZodEnum<{
                polyphone: "polyphone";
                sentence: "sentence";
                pinyin: "pinyin";
                reading: "reading";
                recitation: "recitation";
                vocabulary: "vocabulary";
                listening: "listening";
                concept: "concept";
                spelling: "spelling";
                grammar: "grammar";
                comprehension: "comprehension";
                typo: "typo";
                "word-usage": "word-usage";
                calculation: "calculation";
                "reading-condition": "reading-condition";
                modeling: "modeling";
                "unit-format": "unit-format";
                "geometry-visual": "geometry-visual";
                verification: "verification";
            }>>;
            diagnosis: z.ZodString;
        }, z.core.$strict>>;
        completedChunks: z.ZodNumber;
        totalChunks: z.ZodNumber;
        failedChunks: z.ZodNumber;
        error: z.ZodOptional<z.ZodString>;
    }, z.core.$strict>;
    mistakeIds: z.ZodArray<z.ZodString>;
    chunks: z.ZodArray<z.ZodObject<{
        subject: z.ZodEnum<{
            chinese: "chinese";
            math: "math";
            english: "english";
        }>;
        group: z.ZodArray<z.ZodObject<{
            id: z.ZodString;
            revision: z.ZodNumber;
            subject: z.ZodEnum<{
                chinese: "chinese";
                math: "math";
                english: "english";
            }>;
            number: z.ZodString;
            stem: z.ZodString;
            actualWrongAnswer: z.ZodOptional<z.ZodString>;
        }, z.core.$strict>>;
    }, z.core.$strict>>;
    nextChunk: z.ZodNumber;
}, z.core.$strict>;
/** One textbook prerequisite concept derived deterministically from the reviewed concept graph. */
export interface WeakConceptPrerequisite {
    conceptId: string;
    name: string;
    lessonTitle: string;
}
/** Aggregated weakness summary for one textbook concept across confirmed mistakes. */
export interface WeakConceptSummary {
    key: string;
    bookId: string;
    bookTitle: string;
    lessonId: string;
    lessonTitle: string;
    conceptId: string;
    conceptName: string;
    subject: Capture['subject'];
    groupKey: string;
    mistakeCount: number;
    unconsolidatedCount: number;
    latestRevision: number;
    mistakes: Array<{
        mistakeId: string;
        revision: number;
    }>;
    topErrorTags: Array<{
        tag: ErrorTag;
        count: number;
    }>;
    sampleDiagnosis: string;
    prerequisites: WeakConceptPrerequisite[];
}
/** Aggregate view of diagnosed weak concepts and unattributed confirmed mistakes in the active scope. */
export interface WeakConceptReport {
    concepts: WeakConceptSummary[];
    attributedMistakeCount: number;
    unattributedMistakeIds: string[];
}
/** Build a compact, verified list of current textbook concepts for one subject. */
export declare function buildSubjectConceptCatalog(books: readonly KnowledgeBook[], subject: string): ConceptCatalogEntry[];
/** Resolve untrusted model-proposed concept IDs strictly against the verified subject concept catalog. */
export declare function resolveConceptLinks(catalog: readonly ConceptCatalogEntry[], proposedIds: readonly string[], existingLinks?: readonly MistakeLink[]): MistakeLink[];
/** Merge a concise model diagnosis into a mistake's note field without duplicating or truncating user notes. */
export declare function mergeDiagnosisNote(existingNote: string, diagnosis: string): string;
/** Allowed error tags for one subject. */
export declare function subjectErrorTags(subject: string): readonly ErrorTag[];
/** Read a complete trailing JSON object from a structured model reply, ignoring any short prose prefix. */
export declare function trailingJsonObject(text: string): unknown | undefined;
/** Validate batch attribution output from a model against the exact requested mistakes and live concept catalog. */
export declare function parseBatchDiagnosis(value: unknown, requested: ReadonlyArray<{
    id: string;
    revision: number;
    subject: string;
    hasWrongAnswer?: boolean;
    candidates?: ConceptCatalogEntry[];
}>, catalog: readonly ConceptCatalogEntry[], misses?: DiagnosisMiss[]): MistakeBatchDiagnosisItem[];
/** Deterministically aggregate confirmed mistakes by textbook concept and attach prerequisite chains. */
export declare function deriveWeakConcepts(params: {
    questions: ReadonlyArray<{
        value: Mistake;
        revision: number;
        record?: MistakeRecord;
    }>;
    batchById: ReadonlyMap<string, Capture>;
    books: readonly KnowledgeBook[];
    subject?: Capture['subject'] | undefined;
    mistakeStates?: Record<string, LearningStatus> | undefined;
}): WeakConceptReport;
export {};
//# sourceMappingURL=diagnosis.d.ts.map