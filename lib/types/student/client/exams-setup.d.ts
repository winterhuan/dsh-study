import type { ChineseDictationPaperRequest, ChineseWordEntry, EnglishDictationPaperRequest, ExamGenerationRequest, ExamQuestion, ExamVersion, KnowledgeBook, Mistake, RecitationSegment, VocabularyEntry } from '../types.ts';
import type { ExamTranslate } from './exams-copy.ts';
import type { StudentSessionId } from '../types.ts';
import type { AudioActions } from './knowledge/audio.tsx';
export declare const examKindKeys: {
    readonly 'single-choice': "singleChoice";
    readonly 'true-false': "trueFalse";
    readonly fill: "fill";
    readonly calculation: "calculation";
    readonly 'mental-math': "mentalMath";
    readonly 'written-calculation': "writtenCalculation";
    readonly 'word-problem': "wordProblem";
    readonly dictation: "dictation";
    readonly recitation: "recitation";
    readonly 'short-answer': "shortAnswer";
};
/** Build a complete request from the confirmed index shown to the parent. */
export declare function ExamSetup({ books, busy, generate, createMentalMathDraft, createChineseSheet, listChineseWordbook, listChinesePassages, listChineseMistakes, createEnglishSheet, listEnglishWordbook, listEnglishMistakes, learnerGrade, onManageBooks, retryGeneration, t }: {
    books: KnowledgeBook[];
    busy: boolean;
    generate(request: ExamGenerationRequest): void;
    createMentalMathDraft?(version: ExamVersion): void;
    createChineseSheet?(request: ChineseDictationPaperRequest): void;
    listChineseWordbook?(bookId: string): Promise<ChineseWordEntry[]>;
    listChinesePassages?(bookId: string, lessonId: string): Promise<RecitationSegment[]>;
    listChineseMistakes?(): Promise<Mistake[]>;
    createEnglishSheet?(request: EnglishDictationPaperRequest): void;
    listEnglishWordbook?(bookId: string): Promise<VocabularyEntry[]>;
    listEnglishMistakes?(): Promise<Mistake[]>;
    learnerGrade?: string | undefined;
    onManageBooks?: () => void;
    retryGeneration?: boolean;
    t: ExamTranslate;
}): import("react").JSX.Element;
export declare function questionAnswerRules(question: ExamQuestion): {
    caseSensitive: boolean;
    ignoreSpaces: boolean;
    ignorePunctuation: boolean;
    ignoreHyphen: boolean;
    contractionInsensitive: boolean;
    normalizeMathOperators: boolean;
    normalizeTrailingZeros: boolean;
    normalizeRemainder: boolean;
    equivalentFractionDecimal: boolean;
    normalizeUnitAlias: boolean;
};
/** All answer and rule edits appear exclusively in the scoring-guide tab. */
export declare function ExamDraftEditor({ version, book, change, t, disabled, sessionId, transcript }: {
    sessionId?: StudentSessionId;
    transcript?: AudioActions['transcript'];
    version: ExamVersion;
    book?: KnowledgeBook;
    change(value: ExamVersion): void;
    t: ExamTranslate;
    disabled?: boolean;
}): import("react").JSX.Element;
//# sourceMappingURL=exams-setup.d.ts.map