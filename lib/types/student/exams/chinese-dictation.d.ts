import type { ChineseWordEntry } from '../chinese-wordbook/schema.ts';
import type { Mistake } from '../mistakes/schema.ts';
import { type RecitationSegment } from '../tutoring/recitation.ts';
import { type ChineseDictationPaperRequest, type ExamConcept, type ExamQuestion, type ExamVersion } from './schema.ts';
/** Assemble and validate a deterministic dictation or recitation ExamVersion with sealed exam rules and pagination. */
export declare function buildDictationExamVersion(input: {
    paperId: string;
    title: string;
    bookId: string;
    firstMode: ExamVersion['firstMode'];
}, subject: 'chinese' | 'english', scopeTitle: string, questions: ExamQuestion[]): ExamVersion;
/**
 * Deterministically construct an editable Chinese dictation or recitation ExamVersion without invoking a model.
 * @param input - Validated parent request specifying wordbook or lesson source and print grid style.
 * @param scope - Verified lesson title and concept reference bound to the current textbook revision.
 * @param items - Confirmed Chinese wordbook entries (for wordbook dictation) or segmented passage lines (for recitation).
 * @returns Validated ExamVersion draft ready for parent inspection, sealing and A4 grid printing.
 */
export declare function buildChineseDictationDraft(input: ChineseDictationPaperRequest, scope: {
    scopeTitle: string;
    concept: ExamConcept;
    entryConcepts?: ReadonlyMap<string, ExamConcept>;
}, items: {
    entries?: readonly ChineseWordEntry[];
    segments?: readonly RecitationSegment[];
    mistakes?: readonly Mistake[];
}): ExamVersion;
//# sourceMappingURL=chinese-dictation.d.ts.map