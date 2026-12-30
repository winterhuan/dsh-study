/** Unscored school papers preserve separate page transcriptions and parent decisions. */
import { z } from 'zod';
import { type Capture } from '../mistakes/schema.ts';
/** One question on an already completed paper. */
export declare const schoolQuestionSchema: z.ZodObject<{
    id: z.ZodString;
    number: z.ZodString;
    stem: z.ZodString;
    answer: z.ZodString;
    reference: z.ZodDefault<z.ZodString>;
    responseEvidence: z.ZodOptional<z.ZodObject<{
        firstResponseStatus: z.ZodEnum<{
            visible: "visible";
            "not-recorded": "not-recorded";
            unclear: "unclear";
        }>;
        firstResponse: z.ZodNullable<z.ZodString>;
        correctedResponse: z.ZodNullable<z.ZodString>;
        marking: z.ZodOptional<z.ZodEnum<{
            none: "none";
            unclear: "unclear";
            correct: "correct";
            wrong: "wrong";
        }>>;
    }, z.core.$strict>>;
    parts: z.ZodOptional<z.ZodArray<z.ZodObject<{
        prompt: z.ZodString;
        answer: z.ZodString;
        reference: z.ZodString;
        judgment: z.ZodEnum<{
            unknown: "unknown";
            blank: "blank";
            correct: "correct";
            wrong: "wrong";
            partial: "partial";
        }>;
        responseEvidence: z.ZodOptional<z.ZodObject<{
            firstResponseStatus: z.ZodEnum<{
                visible: "visible";
                "not-recorded": "not-recorded";
                unclear: "unclear";
            }>;
            firstResponse: z.ZodNullable<z.ZodString>;
            correctedResponse: z.ZodNullable<z.ZodString>;
            marking: z.ZodOptional<z.ZodEnum<{
                none: "none";
                unclear: "unclear";
                correct: "correct";
                wrong: "wrong";
            }>>;
        }, z.core.$strict>>;
    }, z.core.$strict>>>;
    regions: z.ZodArray<z.ZodObject<{
        pageId: z.ZodString;
        x: z.ZodNumber;
        y: z.ZodNumber;
        width: z.ZodNumber;
        height: z.ZodNumber;
    }, z.core.$strict>>;
    judgment: z.ZodEnum<{
        unknown: "unknown";
        blank: "blank";
        correct: "correct";
        wrong: "wrong";
        partial: "partial";
    }>;
}, z.core.$strict>;
/** One transcribed school-paper question with page regions and a parent judgment. */
export type SchoolQuestion = z.infer<typeof schoolQuestionSchema>;
/** Reserve the full page order before accepting the first upload. */
export declare const schoolCommandSchema: z.ZodDiscriminatedUnion<[z.ZodObject<{
    action: z.ZodLiteral<"list">;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"practice">;
    id: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"create">;
    id: z.ZodString;
    title: z.ZodString;
    subject: z.ZodEnum<{
        other: "other";
        chinese: "chinese";
        math: "math";
        english: "english";
    }>;
    date: z.ZodString;
    pageIds: z.ZodArray<z.ZodString>;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"adopt">;
    id: z.ZodString;
    revision: z.ZodNumber;
    pageIds: z.ZodArray<z.ZodString>;
}, z.core.$strict>, z.ZodObject<{
    data: z.ZodString;
    id: z.ZodString;
    pageId: z.ZodString;
    action: z.ZodLiteral<"upload">;
}, z.core.$strict>, z.ZodObject<{
    id: z.ZodString;
    pageId: z.ZodString;
    action: z.ZodLiteral<"page">;
}, z.core.$strict>, z.ZodObject<{
    id: z.ZodString;
    pageId: z.ZodString;
    action: z.ZodLiteral<"image">;
}, z.core.$strict>, z.ZodObject<{
    revision: z.ZodNumber;
    id: z.ZodString;
    pageId: z.ZodString;
    action: z.ZodLiteral<"transcribe">;
}, z.core.$strict>, z.ZodObject<{
    revision: z.ZodNumber;
    operationId: z.ZodString;
    questions: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        number: z.ZodString;
        stem: z.ZodString;
        answer: z.ZodString;
        reference: z.ZodDefault<z.ZodString>;
        responseEvidence: z.ZodOptional<z.ZodObject<{
            firstResponseStatus: z.ZodEnum<{
                visible: "visible";
                "not-recorded": "not-recorded";
                unclear: "unclear";
            }>;
            firstResponse: z.ZodNullable<z.ZodString>;
            correctedResponse: z.ZodNullable<z.ZodString>;
            marking: z.ZodOptional<z.ZodEnum<{
                none: "none";
                unclear: "unclear";
                correct: "correct";
                wrong: "wrong";
            }>>;
        }, z.core.$strict>>;
        parts: z.ZodOptional<z.ZodArray<z.ZodObject<{
            prompt: z.ZodString;
            answer: z.ZodString;
            reference: z.ZodString;
            judgment: z.ZodEnum<{
                unknown: "unknown";
                blank: "blank";
                correct: "correct";
                wrong: "wrong";
                partial: "partial";
            }>;
            responseEvidence: z.ZodOptional<z.ZodObject<{
                firstResponseStatus: z.ZodEnum<{
                    visible: "visible";
                    "not-recorded": "not-recorded";
                    unclear: "unclear";
                }>;
                firstResponse: z.ZodNullable<z.ZodString>;
                correctedResponse: z.ZodNullable<z.ZodString>;
                marking: z.ZodOptional<z.ZodEnum<{
                    none: "none";
                    unclear: "unclear";
                    correct: "correct";
                    wrong: "wrong";
                }>>;
            }, z.core.$strict>>;
        }, z.core.$strict>>>;
        regions: z.ZodArray<z.ZodObject<{
            pageId: z.ZodString;
            x: z.ZodNumber;
            y: z.ZodNumber;
            width: z.ZodNumber;
            height: z.ZodNumber;
        }, z.core.$strict>>;
        judgment: z.ZodEnum<{
            unknown: "unknown";
            blank: "blank";
            correct: "correct";
            wrong: "wrong";
            partial: "partial";
        }>;
    }, z.core.$strict>>;
    id: z.ZodString;
    pageId: z.ZodString;
    action: z.ZodLiteral<"review">;
}, z.core.$strict>], "action">;
/** Validated school-paper import, page review and image operation. */
export type SchoolCommand = z.infer<typeof schoolCommandSchema>;
/** The original page review remains independent of later practice attempts. */
export interface SchoolPaper {
    batch: Capture;
    pageIds: string[];
    reviewed: string[];
    pending: string[];
}
/** Latest parent-reviewed transcription and the judgments retained for earlier revisions. */
export interface SchoolPage {
    pageId: string;
    revision: number;
    reviewed: boolean;
    questions: SchoolQuestion[];
    history: {
        at: number;
        judgments: SchoolQuestion['judgment'][];
    }[];
}
/** School paper projection returned by list, page, image and mutation commands. */
export interface SchoolReply {
    versionId?: string;
    papers?: SchoolPaper[];
    paper?: SchoolPaper;
    page?: SchoolPage;
    image?: {
        data: string;
        mediaType: string;
    };
}
/** Runtime shape check for the JSON reply from a school-paper command. */
export declare const schoolReplySchema: z.ZodCustom<SchoolReply, SchoolReply>;
//# sourceMappingURL=school-schema.d.ts.map