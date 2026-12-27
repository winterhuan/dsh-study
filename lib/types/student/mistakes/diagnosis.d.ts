import type { KnowledgeBook } from '../knowledge/schema.ts';
import type { LearningStatus } from '../profile/schema.ts';
import { type Capture, type ErrorTag, type Mistake, type MistakeLink } from './schema.ts';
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
/** Bounded progress snapshot for a workspace-scoped background diagnosis. */
export interface MistakeDiagnosisJob {
    id: string;
    status: 'running' | 'stopping' | 'completed' | 'stopped' | 'failed';
    items: MistakeBatchDiagnosisItem[];
    completedChunks: number;
    totalChunks: number;
    failedChunks: number;
    error?: string;
}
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
/** Validate batch attribution output from a model against the exact requested mistakes and live concept catalog. */
export declare function parseBatchDiagnosis(value: unknown, requested: ReadonlyArray<{
    id: string;
    revision: number;
    subject: string;
    hasWrongAnswer?: boolean;
}>, catalog: readonly ConceptCatalogEntry[]): MistakeBatchDiagnosisItem[];
/** Deterministically aggregate confirmed mistakes by textbook concept and attach prerequisite chains. */
export declare function deriveWeakConcepts(params: {
    questions: ReadonlyArray<{
        value: Mistake;
        revision: number;
    }>;
    batchById: ReadonlyMap<string, Capture>;
    books: readonly KnowledgeBook[];
    subject?: Capture['subject'] | undefined;
    mistakeStates?: Record<string, LearningStatus> | undefined;
}): WeakConceptReport;
//# sourceMappingURL=diagnosis.d.ts.map