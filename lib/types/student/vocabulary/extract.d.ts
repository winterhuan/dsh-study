/** Conservative candidates for a parent to check. */
import { type VocabularySource } from './schema.ts';
/** Candidate vocabulary term extracted from lesson Markdown for parent review. */
export interface ExtractedVocabularyCandidate {
    term: string;
    reading?: string;
    meaning?: string;
    source: VocabularySource;
    alreadySaved?: boolean;
}
/** Extract glosses and isolated words, retaining original adjacent context. */
export declare function extractVocabularyFromMarkdown(markdown: string, meta: VocabularySource): ExtractedVocabularyCandidate[];
//# sourceMappingURL=extract.d.ts.map