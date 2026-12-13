/** Deterministic builder for English four-line/lined vocabulary dictation and mistake re-dictation drafts. */
import type { VocabularyEntry } from '../vocabulary/schema.ts';
import type { Mistake } from '../mistakes/schema.ts';
import { type EnglishDictationPaperRequest, type ExamConcept, type ExamVersion } from './schema.ts';
/**
 * Deterministically construct an editable English dictation/spelling ExamVersion without invoking a model.
 * Strictly hides target English spellings in student prompts while preserving optional TTS prompts and wordbook linkage.
 */
export declare function buildEnglishDictationDraft(input: EnglishDictationPaperRequest, scope: {
    scopeTitle: string;
    concept: ExamConcept;
}, items: {
    entries?: readonly VocabularyEntry[];
    mistakes?: readonly Mistake[];
}): ExamVersion;
//# sourceMappingURL=english-dictation.d.ts.map