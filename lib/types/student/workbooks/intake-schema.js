/** Capture identities, source-bound review receipts and recoverable workbook tasks. */
import { z } from 'zod';
import { textbookId as id } from "../textbooks/schema.js";
const hash = z.string().length(64);
export const workbookRole = z.enum(['practice', 'test', 'answer_key', 'cover', 'toc', 'blank', 'foreign', 'spread']);
export const workbookIssue = z.enum(['duplicate', 'number', 'gap', 'order', 'spread', 'quality', 'lesson', 'review', 'handwriting']);
export const workbookRecaptureKind = z.enum(['missing', 'replace']);
export const workbookRecaptureReason = z.enum(['gap', 'number', 'order', 'quality', 'spread', 'review']);
export const organizationSchema = z.object({
    role: workbookRole, section: z.string().trim().min(1).max(80), printedPage: z.string().trim().max(40),
    title: z.string().max(240), lessons: z.array(id).max(20), duplicateOf: id.nullable(),
    answerFor: z.array(z.object({ section: z.string().max(80), from: z.number().int().positive(), to: z.number().int().positive() }).strict()).max(40),
    handwriting: z.enum(['none', 'present', 'unclear']), marks: z.enum(['none', 'present', 'unclear']),
    issues: z.array(workbookIssue).max(12), evidence: z.string().min(1).max(3000),
}).strict();
export const preflightSchema = z.object({
    sha256: hash, width: z.number().int().positive(), height: z.number().int().positive(),
    signature: z.string().length(64), mean: z.number(), deviation: z.number(), edge: z.number(),
    warnings: z.array(z.enum(['resolution', 'exposure', 'blur', 'similar', 'unreadable'])), similarTo: id.nullable(), duplicateOf: id.nullable(),
}).strict();
const receiptSchema = z.object({
    requestId: hash, scores: z.record(z.string(), z.number().min(0).max(1)),
    adjudication: z.array(z.object({ check: z.string(), verdict: z.enum(['accepted', 'needs-correction', 'uncertain']), originalEvidence: z.string(), transcriptionEvidence: z.string(), reason: z.string() }).strict()),
}).strict();
export const intakeSchema = z.object({
    pageId: id, sourceId: id, sha256: hash.nullable(), revision: z.number().int().positive(), pageRevision: z.number().int().positive(),
    indexHash: z.string(), preflight: preflightSchema.nullable(), organization: organizationSchema.nullable(),
    approval: z.enum(['pending', 'jev', 'manual']), organizationReview: receiptSchema.nullable(),
    transcriptionReview: receiptSchema.nullable(), transcriptionHash: z.string(), repairs: z.number().int().min(0).max(2),
    acceptedIssues: z.array(workbookIssue), message: z.string().max(3000),
}).strict();
export const assetSchema = z.object({
    id, workbookId: id, pageId: id, photoId: id, batchId: id, captureSeq: z.number().int().positive(),
    uploadedAt: z.number().nullable(), deviceRequestId: id.nullable(), recaptureId: id.optional(), sha256: hash, role: z.enum(['work', 'key']),
    derivedFrom: id.optional(), crop: z.enum(['left', 'right', 'top', 'bottom']).optional(),
}).strict();
export const workbookRecaptureSchema = z.object({
    id, workbookId: id, pageId: id.nullable(), kind: workbookRecaptureKind, role: z.enum(['work', 'key']),
    section: z.string().trim().min(1).max(80), printedPage: z.string().trim().max(40), number: z.number().int().positive().max(9999),
    reason: workbookRecaptureReason, detail: z.string().trim().min(1).max(1000), createdAt: z.number().int().positive(), resolvedAt: z.number().int().positive().nullable(),
}).strict();
export const workbookJobSchema = z.object({
    id, workbookId: id, owner: z.string(), sessionId: id, kind: z.enum(['organize', 'transcribe']),
    state: z.enum(['queued', 'organizing', 'recognizing', 'reviewing', 'idle', 'paused', 'failed']),
    model: z.object({ provider: z.string().min(1), model: z.string().min(1) }).strict(), indexHash: hash,
    retryUncertain: z.boolean(), createdAt: z.number(), message: z.string().max(3000),
    items: z.array(z.object({ pageId: id, revision: z.number().int().positive(), phase: z.enum(['queued', 'running', 'checking', 'done', 'failed', 'blocked']), message: z.string().max(3000) }).strict()).max(2000),
}).strict();
/** Midterm or final assessment pages may remain unassigned when no lesson match is reliable. */
export function isUnassignedAssessment(organization) {
    return organization.role === 'test' && organization.lessons.length === 0 && /(?:期中|期末|\bmid[ -]?term\b|\bfinal\b|\bassessment\b)/iu.test(organization.title);
}
//# sourceMappingURL=intake-schema.js.map