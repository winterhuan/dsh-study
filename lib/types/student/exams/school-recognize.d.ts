import type { Context } from '@deepseek-ai/cordis';
import type { Agent } from '@deepseek-ai/dsh-agent';
import { type Capture } from '../mistakes/schema.ts';
import { type SchoolQuestion } from './school-schema.ts';
/** Reject partial pages and foreign regions before persisting a draft. */
export declare function parseSchoolPage(pageId: string, value: unknown): SchoolQuestion[];
/** Read one upright photo, including correct and unmarked items. */
export declare function transcribeSchoolPage(ctx: Context, agent: Agent, batch: Capture, pageId: string, bytes: Buffer, signal: AbortSignal): Promise<{
    id: string;
    number: string;
    stem: string;
    answer: string;
    reference: string;
    regions: {
        pageId: string;
        x: number;
        y: number;
        width: number;
        height: number;
    }[];
    judgment: "unknown" | "blank" | "correct" | "wrong" | "partial";
    responseEvidence?: {
        firstResponseStatus: "visible" | "not-recorded" | "unclear";
        firstResponse: string | null;
        correctedResponse: string | null;
        marking?: "none" | "unclear" | "correct" | "wrong" | undefined;
    } | undefined;
    parts?: {
        prompt: string;
        answer: string;
        reference: string;
        judgment: "unknown" | "blank" | "correct" | "wrong" | "partial";
        responseEvidence?: {
            firstResponseStatus: "visible" | "not-recorded" | "unclear";
            firstResponse: string | null;
            correctedResponse: string | null;
            marking?: "none" | "unclear" | "correct" | "wrong" | undefined;
        } | undefined;
    }[] | undefined;
}[]>;
//# sourceMappingURL=school-recognize.d.ts.map