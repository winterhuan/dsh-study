import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
export declare const REVIEW_MODEL = "jev-1.14.0";
export declare const REVIEW_LEDGER_PATH = ".study/textbooks/.review/ledger.json";
/** 0.042 USD per million input tokens = 42 nanodollars per token at 1e9 precision. */
export declare const REVIEW_PRICE_NANO = 42;
export declare const REVIEW_RESERVE_NANO: number;
export declare const REVIEW_RESERVE: number;
export declare function dollarsToNano(dollars: number): number;
export declare const nanoToDollars: (nano: number) => number;
export declare const reviewResponseSchema: z.ZodObject<{
    model: z.ZodLiteral<"jev-1.14.0">;
    usage: z.ZodObject<{
        input_tokens: z.ZodNumber;
    }, z.core.$strip>;
    answers: z.ZodRecord<z.ZodString, z.ZodObject<{
        type: z.ZodLiteral<"noul">;
        noul: z.ZodNumber;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type ReviewResponse = z.infer<typeof reviewResponseSchema>;
export declare const ledgerSchema: z.ZodObject<{
    spent: z.ZodNumber;
    requests: z.ZodRecord<z.ZodString, z.ZodObject<{
        job: z.ZodString;
        state: z.ZodEnum<{
            pending: "pending";
            done: "done";
        }>;
        response: z.ZodOptional<z.ZodObject<{
            model: z.ZodLiteral<"jev-1.14.0">;
            usage: z.ZodObject<{
                input_tokens: z.ZodNumber;
            }, z.core.$strip>;
            answers: z.ZodRecord<z.ZodString, z.ZodObject<{
                type: z.ZodLiteral<"noul">;
                noul: z.ZodNumber;
            }, z.core.$strip>>;
        }, z.core.$strip>>;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type ReviewLedger = z.infer<typeof ledgerSchema>;
/** The cumulative occupancy already contains pending reservations, so writes replace it directly. */
export declare function writeReviewLedger(db: DatabaseSync, raw: unknown): void;
/** Reassemble the legacy single-document projection from the split tables. */
export declare function readReviewLedger(db: DatabaseSync): ReviewLedger | undefined;
/** Migrate the legacy single-row ledger table; cumulative spend is authoritative and not re-added. */
export declare function ensureReviewLedger(db: DatabaseSync, readLegacyFile?: () => unknown): void;
//# sourceMappingURL=review-ledger.d.ts.map