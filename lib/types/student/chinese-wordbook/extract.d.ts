/** Conservative Chinese wordbook candidate extraction from confirmed textbook Markdown. */
import { type ChineseWordCategory, type ChineseWordSource } from './schema.ts';
/** One unconfirmed Chinese candidate extracted from a textbook page for parent review. */
export interface ExtractedChineseWordCandidate {
    term: string;
    category: ChineseWordCategory;
    pinyin?: string;
    meaning?: string;
    source: ChineseWordSource;
    alreadySaved?: boolean;
}
/** Extract conservative Chinese character, word, polyphone and sentence candidates with original context. */
export declare function extractChineseWordsFromMarkdown(markdown: string, meta: ChineseWordSource): ExtractedChineseWordCandidate[];
//# sourceMappingURL=extract.d.ts.map