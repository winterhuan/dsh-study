/** Protected SQLite owner for Study papers, attempts, source photos and corrections. */
import type { DatabaseSync } from 'node:sqlite';
import { type Mistake } from '../mistakes/schema.ts';
import { MistakeStore } from '../mistakes/store.ts';
import { type ExamAttemptView, type ExamCommand, type ExamCommandResult, type ExamPaperCard, type ExamPhoto, type ExamVersion, type ExamVersionReceipt, type ReviewedAnswer } from './schema.ts';
/** Structured domain error raised by ExamStore for invalid, missing, conflicting, or unavailable operations. */
export declare class ExamError extends Error {
    readonly code: 'invalid' | 'missing' | 'conflict' | 'unavailable';
    constructor(code: 'invalid' | 'missing' | 'conflict' | 'unavailable', message: string);
}
/** Durable SQLite store for Study exam versions, attempts, photos, reviews, hints, and mistake links. */
export declare class ExamStore {
    private readonly db;
    readonly workspace: string;
    private readonly mistakes;
    constructor(db: DatabaseSync, workspace: string, mistakes?: MistakeStore & {
        retained?(id: string): Mistake | undefined;
    });
    private transaction;
    private run;
    private version;
    private attemptVersion;
    private attemptRow;
    private questionHintCount;
    private toAttempt;
    list(owner: string): {
        papers: ExamPaperCard[];
        attempts: ExamAttemptView[];
    };
    /** List unconfirmed exam attempts with their owning session IDs for authorized home and parent summaries. */
    pendingSummaries(owner: string): Array<{
        attemptId: string;
        code: string;
        title: string;
        subject: string;
        mode: 'online' | 'paper';
        state: 'in-progress' | 'awaiting-pages' | 'submitted' | 'review';
        sourceSessionId: string;
        startedAt: number;
    }>;
    getAttempt(id: string, owner?: string): ExamAttemptView;
    getAttemptForPhone(locator: string, owner: string): {
        attemptId: string;
        code: string;
        title: string;
        paperId: string;
        versionId: string;
        versionNumber: number;
        state: "review" | "confirmed" | "submitted" | "in-progress" | "awaiting-pages";
        expectedPageCount: number;
        pages: {
            id: string;
            attemptId: string;
            pageNumber: number;
            sha256: string;
            mediaType: "image/jpeg" | "image/png" | "image/webp";
            state: "received" | "rejected" | "selected";
            createdAt: number;
        }[];
    };
    getVersion(id: string, owner?: string, attemptId?: string): ExamVersionReceipt;
    confirmed(owner: string): {
        attempt: ExamAttemptView;
        sourceSessionId: string;
        version: {
            paperId: string;
            title: string;
            subject: "other" | "chinese" | "math" | "english";
            bookId: string;
            firstMode: "online" | "paper";
            scopeTitle: string;
            rules: {
                kind: "quiz" | "exam";
                feedback: "per-question" | "after-submit";
                timeLimitMinutes: number | null;
                hintsAllowed: boolean;
            };
            questions: {
                id: string;
                kind: "fill" | "recitation" | "calculation" | "single-choice" | "true-false" | "mental-math" | "written-calculation" | "word-problem" | "dictation" | "short-answer";
                prompt: string;
                options: string[];
                maxPoints: number;
                acceptedAnswers: string[];
                hint: string;
                normalizeSpaces: boolean;
                caseSensitive: boolean;
                rubric: string;
                concepts: {
                    bookId: string;
                    indexSha256: string;
                    lessonId: string;
                    conceptId: string;
                    conceptTitle: string;
                    pageId?: string | undefined;
                    contentSha256?: string | undefined;
                }[];
                bankQuestionId?: string | undefined;
                answerRules?: {
                    caseSensitive: boolean;
                    ignoreSpaces: boolean;
                    ignorePunctuation: boolean;
                    ignoreHyphen: boolean;
                    contractionInsensitive: boolean;
                    normalizeMathOperators?: boolean | undefined;
                    normalizeTrailingZeros?: boolean | undefined;
                    normalizeRemainder?: boolean | undefined;
                    equivalentFractionDecimal?: boolean | undefined;
                    normalizeUnitAlias?: boolean | undefined;
                } | undefined;
                audio?: {
                    bookId: string;
                    audioId: string;
                    sha256: string;
                    title: string;
                    segmentStart?: number | undefined;
                    segmentEnd?: number | undefined;
                } | undefined;
                audioPrompt?: {
                    kind: "recording" | "tts";
                    showText: boolean;
                    audioId?: string | undefined;
                    sha256?: string | undefined;
                    startSeconds?: number | undefined;
                    endSeconds?: number | undefined;
                    text?: string | undefined;
                } | undefined;
                chineseSheet?: {
                    style: "tianzi" | "pinyin-tianzi" | "recitation-lines";
                    pinyin?: string | undefined;
                    cue?: string | undefined;
                    gridCount?: number | undefined;
                    wordbookEntryId?: string | undefined;
                } | undefined;
                englishSheet?: {
                    style: "four-line" | "lined";
                    mode: "listen-spell" | "meaning-spell" | "context-cloze";
                    cue?: string | undefined;
                    lineCount?: number | undefined;
                    wordbookEntryId?: string | undefined;
                } | undefined;
                passageId?: string | undefined;
                mistakeRef?: {
                    mistakeId: string;
                    revision: number;
                    mode: "redo" | "variant";
                } | undefined;
                mathDiagram?: {
                    kind: "number-line";
                    min: number;
                    max: number;
                    step: number;
                    marks: number[];
                    hops: {
                        from: number;
                        to: number;
                        label?: string | undefined;
                    }[];
                    caption?: string | undefined;
                } | {
                    kind: "grid-shape";
                    rows: number;
                    cols: number;
                    cells: [number, number][];
                    unitLabel: string;
                    caption?: string | undefined;
                } | {
                    kind: "clock";
                    hour: number;
                    minute: number;
                    showNumbers: boolean;
                    caption?: string | undefined;
                } | {
                    kind: "labeled-shape";
                    shape: "rect" | "square" | "triangle" | "trapezoid" | "parallelogram";
                    labels: {
                        top?: string | undefined;
                        right?: string | undefined;
                        bottom?: string | undefined;
                        left?: string | undefined;
                        height?: string | undefined;
                    };
                    caption?: string | undefined;
                } | {
                    kind: "bar-model";
                    rows: {
                        label: string;
                        segments: {
                            value: number;
                            text: string;
                            unknown: boolean;
                        }[];
                    }[];
                    totalLabel?: string | undefined;
                    caption?: string | undefined;
                } | {
                    kind: "bar-chart";
                    items: {
                        label: string;
                        value: number;
                    }[];
                    title?: string | undefined;
                    yLabel?: string | undefined;
                    caption?: string | undefined;
                } | undefined;
                textbookAsset?: {
                    bookId: string;
                    pageId: string;
                    assetPath: string;
                    caption?: string | undefined;
                } | undefined;
                workbookRef?: {
                    workbookId: string;
                    pageId: string;
                    pageNumber: number;
                    mode: "written" | "oral" | "visual";
                    questionIndex?: number | undefined;
                    photoId?: string | undefined;
                    knowledgePointIds?: string[] | undefined;
                    printedPage?: string | undefined;
                } | undefined;
                subItems?: {
                    id: string;
                    prompt: string;
                    acceptedAnswers: string[];
                }[] | undefined;
                rubricSteps?: {
                    label: string;
                    points: number;
                }[] | undefined;
            }[];
            totalPoints: number;
            passages?: {
                id: string;
                title: string;
                content: string;
                sourceLessonId?: string | undefined;
            }[] | undefined;
            pageRanges?: {
                start: number;
                end: number;
            }[] | undefined;
        };
    }[];
    command(owner: string, learnerId: string, termId: string, sourceSessionId: string, reviewer: string, input: ExamCommand): ExamCommandResult;
    private saveDraft;
    private persistDraft;
    /** Return the set of question IDs for which the learner requested at least one hint in this attempt. */
    hintedQuestionIds(attemptId: string): Set<string>;
    beginGeneration(requestId: string, inputHash: string): ExamVersionReceipt | undefined;
    reserveGeneration(requestId: string, inputHash: string): ExamVersionReceipt | undefined;
    commitGeneratedDraft(owner: string, requestId: string, inputHash: string, input: ExamVersion): ExamVersionReceipt;
    /** Mark a failed or canceled generation reservation so callers can distinguish aborted work from live runs. */
    failGeneration(requestId: string): void;
    beginTranscription(owner: string, requestId: string, attemptId: string, revision: number, allowRetry?: boolean): {
        cached?: ExamAttemptView;
        version: ExamVersion;
        photos: ExamPhoto[];
    };
    /** Keep a failed model result reserved until the parent explicitly starts a new request. */
    failTranscription(requestId: string, attemptId: string): void;
    private seal;
    private newVersion;
    private start;
    private answer;
    private hint;
    private requiresReview;
    private submit;
    private prepareReview;
    /** Commit one transcription only while the selected photos and answer revision still match. */
    saveTranscription(owner: string, requestId: string, attemptId: string, revision: number, answers: ReviewedAnswer[]): ExamAttemptView;
    /** Selected page coverage is required for both manual review and model transcription. */
    assertPages(version: ExamVersion, photos: ExamPhoto[], message?: string): void;
    private review;
    private confirm;
    private correct;
    uploadPhoto(attemptId: string, pageNumber: number, photoId: string, bytes: Buffer): Promise<ExamPhoto[]>;
    selectPhoto(owner: string, requestId: string, attemptId: string, page: number, photoId: string, revision: number): ExamAttemptView;
    private photoLookup;
    private verifyPhotoMeta;
    private finalizePhoto;
    photo(attemptId: string, photoId: string): {
        bytes: Buffer<ArrayBufferLike>;
        sha256: string;
        mediaType: string;
    };
    /** Asynchronously read a retained exam photo without blocking the event loop. */
    photoAsync(attemptId: string, photoId: string): Promise<{
        bytes: Buffer<ArrayBufferLike>;
        sha256: string;
        mediaType: string;
    }>;
    /** Validate a structured mistake source against the confirmed attempt's current paper record. */
    validateMistakeSource(owner: string, source: {
        paperId: string;
        versionId: string;
        attemptId: string;
        questionId: string;
        photos: string[];
    }): {
        attempt: ExamAttemptView;
        question: {
            id: string;
            kind: "fill" | "recitation" | "calculation" | "single-choice" | "true-false" | "mental-math" | "written-calculation" | "word-problem" | "dictation" | "short-answer";
            prompt: string;
            options: string[];
            maxPoints: number;
            acceptedAnswers: string[];
            hint: string;
            normalizeSpaces: boolean;
            caseSensitive: boolean;
            rubric: string;
            concepts: {
                bookId: string;
                indexSha256: string;
                lessonId: string;
                conceptId: string;
                conceptTitle: string;
                pageId?: string | undefined;
                contentSha256?: string | undefined;
            }[];
            bankQuestionId?: string | undefined;
            answerRules?: {
                caseSensitive: boolean;
                ignoreSpaces: boolean;
                ignorePunctuation: boolean;
                ignoreHyphen: boolean;
                contractionInsensitive: boolean;
                normalizeMathOperators?: boolean | undefined;
                normalizeTrailingZeros?: boolean | undefined;
                normalizeRemainder?: boolean | undefined;
                equivalentFractionDecimal?: boolean | undefined;
                normalizeUnitAlias?: boolean | undefined;
            } | undefined;
            audio?: {
                bookId: string;
                audioId: string;
                sha256: string;
                title: string;
                segmentStart?: number | undefined;
                segmentEnd?: number | undefined;
            } | undefined;
            audioPrompt?: {
                kind: "recording" | "tts";
                showText: boolean;
                audioId?: string | undefined;
                sha256?: string | undefined;
                startSeconds?: number | undefined;
                endSeconds?: number | undefined;
                text?: string | undefined;
            } | undefined;
            chineseSheet?: {
                style: "tianzi" | "pinyin-tianzi" | "recitation-lines";
                pinyin?: string | undefined;
                cue?: string | undefined;
                gridCount?: number | undefined;
                wordbookEntryId?: string | undefined;
            } | undefined;
            englishSheet?: {
                style: "four-line" | "lined";
                mode: "listen-spell" | "meaning-spell" | "context-cloze";
                cue?: string | undefined;
                lineCount?: number | undefined;
                wordbookEntryId?: string | undefined;
            } | undefined;
            passageId?: string | undefined;
            mistakeRef?: {
                mistakeId: string;
                revision: number;
                mode: "redo" | "variant";
            } | undefined;
            mathDiagram?: {
                kind: "number-line";
                min: number;
                max: number;
                step: number;
                marks: number[];
                hops: {
                    from: number;
                    to: number;
                    label?: string | undefined;
                }[];
                caption?: string | undefined;
            } | {
                kind: "grid-shape";
                rows: number;
                cols: number;
                cells: [number, number][];
                unitLabel: string;
                caption?: string | undefined;
            } | {
                kind: "clock";
                hour: number;
                minute: number;
                showNumbers: boolean;
                caption?: string | undefined;
            } | {
                kind: "labeled-shape";
                shape: "rect" | "square" | "triangle" | "trapezoid" | "parallelogram";
                labels: {
                    top?: string | undefined;
                    right?: string | undefined;
                    bottom?: string | undefined;
                    left?: string | undefined;
                    height?: string | undefined;
                };
                caption?: string | undefined;
            } | {
                kind: "bar-model";
                rows: {
                    label: string;
                    segments: {
                        value: number;
                        text: string;
                        unknown: boolean;
                    }[];
                }[];
                totalLabel?: string | undefined;
                caption?: string | undefined;
            } | {
                kind: "bar-chart";
                items: {
                    label: string;
                    value: number;
                }[];
                title?: string | undefined;
                yLabel?: string | undefined;
                caption?: string | undefined;
            } | undefined;
            textbookAsset?: {
                bookId: string;
                pageId: string;
                assetPath: string;
                caption?: string | undefined;
            } | undefined;
            workbookRef?: {
                workbookId: string;
                pageId: string;
                pageNumber: number;
                mode: "written" | "oral" | "visual";
                questionIndex?: number | undefined;
                photoId?: string | undefined;
                knowledgePointIds?: string[] | undefined;
                printedPage?: string | undefined;
            } | undefined;
            subItems?: {
                id: string;
                prompt: string;
                acceptedAnswers: string[];
            }[] | undefined;
            rubricSteps?: {
                label: string;
                points: number;
            }[] | undefined;
        };
        answer: {
            questionId: string;
            response: string;
            status: "blank" | "pending" | "correct" | "partial" | "unreadable" | "incorrect";
            score: number | null;
            reason: string;
            responseEvidence?: {
                firstResponseStatus: "visible" | "not-recorded" | "unclear";
                firstResponse: string | null;
                correctedResponse: string | null;
                marking?: "none" | "unclear" | "correct" | "wrong" | undefined;
            } | undefined;
        };
        number: string;
    };
    photos(attemptId: string): ExamPhoto[];
    pageCount(version: ExamVersion): number;
    private assertReview;
    private writeMistakeAssociations;
    private attemptCode;
    private recoverPhotoWrites;
}
//# sourceMappingURL=store.d.ts.map