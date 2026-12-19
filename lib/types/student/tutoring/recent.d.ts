/** Bounded native-message summaries; replay never runs teaching or writes learning results. */
import { Service, type Context } from '@deepseek-ai/cordis';
import type { Session, SessionEvent } from '@deepseek-ai/dsh-session';
import { z } from 'zod';
declare const entry: z.ZodObject<{
    id: z.ZodString;
    seq: z.ZodNumber;
    at: z.ZodNumber;
    title: z.ZodString;
    question: z.ZodString;
    answer: z.ZodString;
    feedback: z.ZodString;
    recording: z.ZodBoolean;
    attempt: z.ZodOptional<z.ZodBoolean>;
    targetId: z.ZodOptional<z.ZodString>;
    material: z.ZodOptional<z.ZodObject<{
        owner: z.ZodObject<{
            learnerId: z.ZodString;
            termId: z.ZodString;
        }, z.core.$strip>;
        title: z.ZodOptional<z.ZodString>;
        selection: z.ZodDiscriminatedUnion<[z.ZodObject<{
            bookId: z.ZodString;
            lessonId: z.ZodString;
            indexSha256: z.ZodString;
            kind: z.ZodLiteral<"passage">;
            practice: z.ZodOptional<z.ZodObject<{
                conceptId: z.ZodOptional<z.ZodString>;
            }, z.core.$strict>>;
        }, z.core.$strict>, z.ZodObject<{
            bookId: z.ZodString;
            lessonId: z.ZodString;
            indexSha256: z.ZodString;
            kind: z.ZodLiteral<"roleplay">;
            mode: z.ZodDefault<z.ZodEnum<{
                script: "script";
                blind: "blind";
            }>>;
        }, z.core.$strict>, z.ZodObject<{
            bookId: z.ZodString;
            lessonId: z.ZodString;
            indexSha256: z.ZodString;
            kind: z.ZodLiteral<"recitation">;
            resumeContentSha256: z.ZodOptional<z.ZodString>;
        }, z.core.$strict>, z.ZodObject<{
            bookId: z.ZodString;
            lessonId: z.ZodString;
            indexSha256: z.ZodString;
            kind: z.ZodLiteral<"writing">;
        }, z.core.$strict>, z.ZodObject<{
            bookId: z.ZodString;
            lessonId: z.ZodString;
            indexSha256: z.ZodString;
            kind: z.ZodLiteral<"math-example">;
        }, z.core.$strict>, z.ZodObject<{
            bookId: z.ZodString;
            lessonId: z.ZodString;
            indexSha256: z.ZodString;
            kind: z.ZodLiteral<"math-variant">;
        }, z.core.$strict>, z.ZodObject<{
            bookId: z.ZodString;
            lessonId: z.ZodString;
            indexSha256: z.ZodString;
            kind: z.ZodLiteral<"lesson-explainer">;
        }, z.core.$strict>, z.ZodObject<{
            bookId: z.ZodString;
            lessonId: z.ZodString;
            indexSha256: z.ZodString;
            kind: z.ZodLiteral<"audio">;
            audioId: z.ZodString;
            sha256: z.ZodString;
            resumeRevision: z.ZodOptional<z.ZodNumber>;
        }, z.core.$strict>, z.ZodObject<{
            kind: z.ZodLiteral<"mistakes">;
            questions: z.ZodArray<z.ZodObject<{
                mistakeId: z.ZodString;
                revision: z.ZodNumber;
                priorAttempt: z.ZodOptional<z.ZodObject<{
                    answer: z.ZodString;
                    usedHint: z.ZodOptional<z.ZodBoolean>;
                    note: z.ZodOptional<z.ZodString>;
                }, z.core.$strict>>;
            }, z.core.$strict>>;
            group: z.ZodObject<{
                bookId: z.ZodString;
                lessonId: z.ZodString;
                conceptId: z.ZodOptional<z.ZodString>;
            }, z.core.$strict>;
        }, z.core.$strict>, z.ZodObject<{
            kind: z.ZodLiteral<"vocabulary">;
            bookId: z.ZodString;
            lessonId: z.ZodString;
            indexSha256: z.ZodString;
            entryIds: z.ZodArray<z.ZodString>;
            mode: z.ZodDefault<z.ZodEnum<{
                "listen-phonics": "listen-phonics";
                spell: "spell";
                context: "context";
            }>>;
        }, z.core.$strict>, z.ZodObject<{
            kind: z.ZodLiteral<"chinese-wordbook">;
            bookId: z.ZodString;
            lessonId: z.ZodString;
            indexSha256: z.ZodString;
            entryIds: z.ZodArray<z.ZodString>;
            mode: z.ZodDefault<z.ZodEnum<{
                sentence: "sentence";
                recognize: "recognize";
                dictate: "dictate";
            }>>;
        }, z.core.$strict>, z.ZodObject<{
            kind: z.ZodLiteral<"math-notebook">;
            bookId: z.ZodString;
            lessonId: z.ZodString;
            indexSha256: z.ZodString;
            entryIds: z.ZodArray<z.ZodString>;
            mode: z.ZodDefault<z.ZodEnum<{
                recall: "recall";
                flaw: "flaw";
                apply: "apply";
            }>>;
        }, z.core.$strict>, z.ZodObject<{
            kind: z.ZodLiteral<"mistake">;
            mistakeId: z.ZodString;
            revision: z.ZodNumber;
            priorAttempt: z.ZodOptional<z.ZodObject<{
                answer: z.ZodString;
                usedHint: z.ZodOptional<z.ZodBoolean>;
                note: z.ZodOptional<z.ZodString>;
            }, z.core.$strict>>;
            explainMode: z.ZodOptional<z.ZodEnum<{
                standard: "standard";
                explainer: "explainer";
            }>>;
        }, z.core.$strict>], "kind">;
    }, z.core.$strip>>;
}, z.core.$strip>;
/** A detached excerpt with a stable native message identity. */
export type RecentEntry = z.infer<typeof entry>;
declare module '@deepseek-ai/cordis' {
    interface Context {
        studentRecent: StudentRecent;
    }
}
/** Owns projection readiness; consumers read through this service after session preparation. */
export declare class StudentRecent extends Service {
    static inject: string[];
    private handle;
    constructor(ctx: Context);
    [Service.init](): Promise<void>;
    /** Check whether the native inbox admitted this request. */
    accepted(session: Session, requestId: string): boolean;
    /** Read detached recent excerpts without retaining the observed session.
     * @param session - Live or query-prepared session.
     * @returns At most twenty native learning messages.
     */
    entries(session: Session): RecentEntry[];
    /** All actual attempts are required for longitudinal judgments; text is bounded per submission. */
    attempts(session: Session): RecentEntry[];
    /** Read recent excerpts by replaying a SessionQuery observation in the Host.
     * @param events - validated raw events from one live-preferred observation.
     * @returns At most twenty native learning messages detached from the observation.
     */
    entriesFromEvents(events: readonly SessionEvent[]): RecentEntry[];
    /** Read evidence and activity excerpts from one replay.
     * @param events - validated raw events from one live-preferred observation.
     * @returns Submitted answers and the last twenty learning messages.
     */
    evidenceFromEvents(events: readonly SessionEvent[]): {
        attempts: {
            id: string;
            seq: number;
            at: number;
            title: string;
            question: string;
            answer: string;
            feedback: string;
            recording: boolean;
            attempt?: boolean | undefined;
            targetId?: string | undefined;
            material?: {
                owner: {
                    learnerId: string;
                    termId: string;
                };
                selection: {
                    bookId: string;
                    lessonId: string;
                    indexSha256: string;
                    kind: "passage";
                    practice?: {
                        conceptId?: string | undefined;
                    } | undefined;
                } | {
                    bookId: string;
                    lessonId: string;
                    indexSha256: string;
                    kind: "roleplay";
                    mode: "script" | "blind";
                } | {
                    bookId: string;
                    lessonId: string;
                    indexSha256: string;
                    kind: "recitation";
                    resumeContentSha256?: string | undefined;
                } | {
                    bookId: string;
                    lessonId: string;
                    indexSha256: string;
                    kind: "writing";
                } | {
                    bookId: string;
                    lessonId: string;
                    indexSha256: string;
                    kind: "math-example";
                } | {
                    bookId: string;
                    lessonId: string;
                    indexSha256: string;
                    kind: "math-variant";
                } | {
                    bookId: string;
                    lessonId: string;
                    indexSha256: string;
                    kind: "lesson-explainer";
                } | {
                    bookId: string;
                    lessonId: string;
                    indexSha256: string;
                    kind: "audio";
                    audioId: string;
                    sha256: string;
                    resumeRevision?: number | undefined;
                } | {
                    kind: "mistakes";
                    questions: {
                        mistakeId: string;
                        revision: number;
                        priorAttempt?: {
                            answer: string;
                            usedHint?: boolean | undefined;
                            note?: string | undefined;
                        } | undefined;
                    }[];
                    group: {
                        bookId: string;
                        lessonId: string;
                        conceptId?: string | undefined;
                    };
                } | {
                    kind: "vocabulary";
                    bookId: string;
                    lessonId: string;
                    indexSha256: string;
                    entryIds: string[];
                    mode: "listen-phonics" | "spell" | "context";
                } | {
                    kind: "chinese-wordbook";
                    bookId: string;
                    lessonId: string;
                    indexSha256: string;
                    entryIds: string[];
                    mode: "sentence" | "recognize" | "dictate";
                } | {
                    kind: "math-notebook";
                    bookId: string;
                    lessonId: string;
                    indexSha256: string;
                    entryIds: string[];
                    mode: "recall" | "flaw" | "apply";
                } | {
                    kind: "mistake";
                    mistakeId: string;
                    revision: number;
                    priorAttempt?: {
                        answer: string;
                        usedHint?: boolean | undefined;
                        note?: string | undefined;
                    } | undefined;
                    explainMode?: "standard" | "explainer" | undefined;
                };
                title?: string | undefined;
            } | undefined;
        }[];
        recent: {
            id: string;
            seq: number;
            at: number;
            title: string;
            question: string;
            answer: string;
            feedback: string;
            recording: boolean;
            attempt?: boolean | undefined;
            targetId?: string | undefined;
            material?: {
                owner: {
                    learnerId: string;
                    termId: string;
                };
                selection: {
                    bookId: string;
                    lessonId: string;
                    indexSha256: string;
                    kind: "passage";
                    practice?: {
                        conceptId?: string | undefined;
                    } | undefined;
                } | {
                    bookId: string;
                    lessonId: string;
                    indexSha256: string;
                    kind: "roleplay";
                    mode: "script" | "blind";
                } | {
                    bookId: string;
                    lessonId: string;
                    indexSha256: string;
                    kind: "recitation";
                    resumeContentSha256?: string | undefined;
                } | {
                    bookId: string;
                    lessonId: string;
                    indexSha256: string;
                    kind: "writing";
                } | {
                    bookId: string;
                    lessonId: string;
                    indexSha256: string;
                    kind: "math-example";
                } | {
                    bookId: string;
                    lessonId: string;
                    indexSha256: string;
                    kind: "math-variant";
                } | {
                    bookId: string;
                    lessonId: string;
                    indexSha256: string;
                    kind: "lesson-explainer";
                } | {
                    bookId: string;
                    lessonId: string;
                    indexSha256: string;
                    kind: "audio";
                    audioId: string;
                    sha256: string;
                    resumeRevision?: number | undefined;
                } | {
                    kind: "mistakes";
                    questions: {
                        mistakeId: string;
                        revision: number;
                        priorAttempt?: {
                            answer: string;
                            usedHint?: boolean | undefined;
                            note?: string | undefined;
                        } | undefined;
                    }[];
                    group: {
                        bookId: string;
                        lessonId: string;
                        conceptId?: string | undefined;
                    };
                } | {
                    kind: "vocabulary";
                    bookId: string;
                    lessonId: string;
                    indexSha256: string;
                    entryIds: string[];
                    mode: "listen-phonics" | "spell" | "context";
                } | {
                    kind: "chinese-wordbook";
                    bookId: string;
                    lessonId: string;
                    indexSha256: string;
                    entryIds: string[];
                    mode: "sentence" | "recognize" | "dictate";
                } | {
                    kind: "math-notebook";
                    bookId: string;
                    lessonId: string;
                    indexSha256: string;
                    entryIds: string[];
                    mode: "recall" | "flaw" | "apply";
                } | {
                    kind: "mistake";
                    mistakeId: string;
                    revision: number;
                    priorAttempt?: {
                        answer: string;
                        usedHint?: boolean | undefined;
                        note?: string | undefined;
                    } | undefined;
                    explainMode?: "standard" | "explainer" | undefined;
                };
                title?: string | undefined;
            } | undefined;
        }[];
    };
    /** Resolve material from the original rendered aid, turn, audio or recitation request, never from the latest inbox. */
    materialFor(session: Session, source: {
        kind: 'aid';
        callId: string;
    } | {
        kind: 'turn';
        turnId: string;
    } | {
        kind: 'listening';
        requestId: string;
    } | {
        kind: 'recitation';
        requestId: string;
    }): {
        owner: {
            learnerId: string;
            termId: string;
        };
        selection: {
            bookId: string;
            lessonId: string;
            indexSha256: string;
            kind: "passage";
            practice?: {
                conceptId?: string | undefined;
            } | undefined;
        } | {
            bookId: string;
            lessonId: string;
            indexSha256: string;
            kind: "roleplay";
            mode: "script" | "blind";
        } | {
            bookId: string;
            lessonId: string;
            indexSha256: string;
            kind: "recitation";
            resumeContentSha256?: string | undefined;
        } | {
            bookId: string;
            lessonId: string;
            indexSha256: string;
            kind: "writing";
        } | {
            bookId: string;
            lessonId: string;
            indexSha256: string;
            kind: "math-example";
        } | {
            bookId: string;
            lessonId: string;
            indexSha256: string;
            kind: "math-variant";
        } | {
            bookId: string;
            lessonId: string;
            indexSha256: string;
            kind: "lesson-explainer";
        } | {
            bookId: string;
            lessonId: string;
            indexSha256: string;
            kind: "audio";
            audioId: string;
            sha256: string;
            resumeRevision?: number | undefined;
        } | {
            kind: "mistakes";
            questions: {
                mistakeId: string;
                revision: number;
                priorAttempt?: {
                    answer: string;
                    usedHint?: boolean | undefined;
                    note?: string | undefined;
                } | undefined;
            }[];
            group: {
                bookId: string;
                lessonId: string;
                conceptId?: string | undefined;
            };
        } | {
            kind: "vocabulary";
            bookId: string;
            lessonId: string;
            indexSha256: string;
            entryIds: string[];
            mode: "listen-phonics" | "spell" | "context";
        } | {
            kind: "chinese-wordbook";
            bookId: string;
            lessonId: string;
            indexSha256: string;
            entryIds: string[];
            mode: "sentence" | "recognize" | "dictate";
        } | {
            kind: "math-notebook";
            bookId: string;
            lessonId: string;
            indexSha256: string;
            entryIds: string[];
            mode: "recall" | "flaw" | "apply";
        } | {
            kind: "mistake";
            mistakeId: string;
            revision: number;
            priorAttempt?: {
                answer: string;
                usedHint?: boolean | undefined;
                note?: string | undefined;
            } | undefined;
            explainMode?: "standard" | "explainer" | undefined;
        };
        title?: string | undefined;
    } | undefined;
}
export {};
//# sourceMappingURL=recent.d.ts.map