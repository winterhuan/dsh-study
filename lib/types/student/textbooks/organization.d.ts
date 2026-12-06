import { z } from 'zod';
import { type Textbook, type TextbookPage } from './schema.ts';
export declare const organizationPlanSchema: z.ZodObject<{
    pages: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        printedPage: z.ZodString;
        action: z.ZodEnum<{
            uncertain: "uncertain";
            duplicate: "duplicate";
            keep: "keep";
            blank: "blank";
            foreign: "foreign";
        }>;
        replacementId: z.ZodNullable<z.ZodString>;
        reason: z.ZodString;
    }, z.core.$strict>>;
    issues: z.ZodArray<z.ZodString>;
}, z.core.$strict>;
export type OrganizationPlan = z.infer<typeof organizationPlanSchema>;
export interface OrganizationInput {
    book: Textbook;
    pages: TextbookPage[];
}
/** Ignore transcription repairs and review progress while detecting new photos and manual selections. */
export declare function organizationKey({ book, pages }: OrganizationInput): string;
/** Reject missing pages, invalid replacements and automatic removal of a human-selected page. */
export declare function validateOrganization(value: unknown, input: OrganizationInput): OrganizationPlan;
/** Build contiguous reading positions without changing original files or transcriptions. */
export declare function organizedPages(input: OrganizationInput, value: unknown): TextbookPage[];
//# sourceMappingURL=organization.d.ts.map