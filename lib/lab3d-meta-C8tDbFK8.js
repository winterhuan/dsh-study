import { a as canonical, h as lessonSchema, n as OpenmaicError, p as COURSE_REQUIREMENT_LIMIT, u as runImmediateTransaction, y as officialQuestionSchema } from "./connection-C9Ld4pud.js";
import { SessionId } from "@deepseek-ai/dsh-session";
import { z } from "zod";
import sharp from "sharp";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { chmodSync, constants as constants$1, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync } from "node:fs";
import { link, lstat, mkdir, open, readFile, realpath, rename, rm, unlink, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, join, relative, sep } from "node:path";
import { fromMarkdown } from "mdast-util-from-markdown";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { parseBuffer } from "music-metadata";
import { defineTool } from "@deepseek-ai/dsh-tools";
//#region lib/types/student/textbooks/schema.js
/** Validated textbook files and commands shared by the desktop and phone. */
const textbookId = z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/u);
const revision$1 = z.number().int().min(0);
const label = z.string().trim().min(1).max(200);
const modelSchema = z.object({
	provider: label,
	model: label
}).strict();
const assetSchema$1 = z.object({
	path: z.string().max(300),
	left: z.number().int().min(0),
	top: z.number().int().min(0),
	width: z.number().int().positive(),
	height: z.number().int().positive()
}).strict();
const contentSchema = z.object({
	path: z.string().max(300),
	assets: z.array(assetSchema$1).max(40),
	issues: z.array(z.string().max(1e3)).max(100),
	source: z.enum(["agent", "manual"])
}).strict();
const organizationSchema$1 = z.object({
	key: z.string(),
	state: z.enum([
		"running",
		"ready",
		"needs-correction",
		"failed"
	]),
	attempts: z.number().int().nonnegative(),
	sessionId: textbookId,
	message: z.string().max(2e3),
	retryAt: z.number().optional()
}).strict();
const bookSchema = z.object({
	format: z.literal(1),
	id: textbookId,
	title: label,
	subject: z.enum([
		"chinese",
		"math",
		"english",
		"other"
	]),
	expectedPages: z.number().int().min(1).max(2e3).nullable(),
	revision: revision$1,
	enabled: z.boolean().optional(),
	confirmedAt: z.number().optional(),
	organization: organizationSchema$1.optional()
}).strict();
const pageSchema$1 = z.object({
	format: z.literal(1),
	id: textbookId,
	bookId: textbookId,
	position: z.number().int().min(1).max(2e3),
	printedPage: z.string().max(40),
	sha256: z.string().regex(/^[a-f0-9]{64}$/u),
	mediaType: z.enum([
		"image/jpeg",
		"image/png",
		"image/webp"
	]),
	width: z.number().int().positive(),
	height: z.number().int().positive(),
	original: z.string().max(300),
	revision: revision$1,
	status: z.enum([
		"received",
		"queued",
		"parsing",
		"review",
		"confirmed",
		"failed"
	]),
	updatedAt: z.number(),
	excluded: z.boolean().optional(),
	duplicateOf: textbookId.optional(),
	selection: z.object({
		source: z.enum(["automatic", "manual"]),
		reason: z.string().max(1e3),
		replacementId: textbookId.optional()
	}).strict().optional(),
	content: contentSchema.optional(),
	candidate: contentSchema.optional(),
	job: z.object({
		id: textbookId,
		model: modelSchema,
		sessionId: textbookId.optional(),
		startedAt: z.number().optional(),
		attempts: z.number().int().nonnegative().optional(),
		retryAt: z.number().optional(),
		correction: z.object({
			attempt: z.number().int().positive(),
			feedback: z.string().max(12e3)
		}).strict().optional()
	}).strict().optional(),
	error: z.string().max(1e3).optional()
}).strict();
const evidence = z.string().trim().min(12).max(3e3);
const adjudicationSchema = z.object({ checks: z.array(z.object({
	check: z.string().min(1).max(100),
	verdict: z.enum([
		"accepted",
		"needs-correction",
		"uncertain"
	]),
	originalEvidence: evidence,
	transcriptionEvidence: z.string().trim().min(1).max(3e3),
	reason: evidence
}).strict()).min(1).max(1e3) }).strict();
/** Independent findings retain the rejected scores and exact source fingerprints. */
const adjudicationReceiptSchema = z.object({
	id: z.string().regex(/^[a-f0-9]{64}$/u),
	requestId: z.string().regex(/^[a-f0-9]{64}$/u),
	pageId: textbookId,
	photoSha256: z.string().regex(/^[a-f0-9]{64}$/u),
	contentSha256: z.string().regex(/^[a-f0-9]{64}$/u),
	revision: revision$1,
	model: modelSchema,
	sessionId: textbookId,
	at: z.string().datetime(),
	rejectedScores: z.record(z.string(), z.number().min(0).max(1)),
	result: adjudicationSchema
}).strict().superRefine((receipt, ctx) => {
	const keys = receipt.result.checks.map((item) => item.check);
	if (new Set(keys).size !== keys.length || keys.length !== Object.keys(receipt.rejectedScores).length || keys.some((key) => !(key in receipt.rejectedScores))) ctx.addIssue({
		code: "custom",
		message: "Every rejected check requires exactly one independent finding"
	});
});
const processingSchema = z.object({
	format: z.literal(1),
	id: textbookId,
	bookId: textbookId,
	model: modelSchema,
	state: z.enum([
		"queued",
		"reviewing",
		"generating",
		"checking",
		"ready",
		"needs-correction",
		"budget",
		"uncertain",
		"failed",
		"stale"
	]),
	updatedAt: z.number(),
	completedPages: z.number().int().min(0),
	totalPages: z.number().int().min(0),
	sessionId: textbookId.optional(),
	pagePosition: z.number().int().positive().optional(),
	sourceKey: z.string().optional(),
	message: z.string().max(1e3).optional(),
	retryUncertain: z.boolean(),
	automatic: z.boolean().optional(),
	attempts: z.number().int().nonnegative().optional(),
	retryAt: z.number().optional()
}).strict();
const textbookCommand = z.discriminatedUnion("action", [
	z.object({ action: z.literal("list") }).strict(),
	z.object({
		action: z.literal("create"),
		id: textbookId,
		title: label,
		subject: bookSchema.shape.subject,
		expectedPages: bookSchema.shape.expectedPages
	}).strict(),
	z.object({
		action: z.literal("book"),
		bookId: textbookId
	}).strict(),
	z.object({
		action: z.literal("set-enabled"),
		bookId: textbookId,
		revision: revision$1,
		enabled: z.boolean()
	}).strict(),
	z.object({
		action: z.literal("configure"),
		bookId: textbookId,
		revision: revision$1,
		title: label,
		expectedPages: bookSchema.shape.expectedPages,
		subject: bookSchema.shape.subject.optional()
	}).strict(),
	z.object({
		action: z.literal("page"),
		bookId: textbookId,
		pageId: textbookId
	}).strict(),
	z.object({
		action: z.literal("queue"),
		bookId: textbookId,
		pageId: textbookId,
		revision: revision$1,
		requestId: textbookId.optional()
	}).strict(),
	z.object({
		action: z.literal("exclude"),
		bookId: textbookId,
		pageId: textbookId,
		revision: revision$1,
		excluded: z.boolean()
	}).strict(),
	z.object({
		action: z.literal("duplicate"),
		bookId: textbookId,
		pageId: textbookId,
		revision: revision$1,
		duplicateOf: textbookId.nullable()
	}).strict(),
	z.object({
		action: z.literal("process"),
		bookId: textbookId,
		requestId: textbookId,
		retryUncertain: z.boolean().default(false)
	}).strict(),
	z.object({
		action: z.literal("edit"),
		bookId: textbookId,
		pageId: textbookId,
		revision: revision$1,
		markdown: z.string().min(1).max(262144),
		printedPage: z.string().max(40),
		position: z.number().int().min(1).max(2e3),
		confirm: z.boolean(),
		useCandidate: z.boolean()
	}).strict(),
	z.object({
		action: z.literal("complete"),
		bookId: textbookId,
		revision: revision$1
	}).strict()
]);
const uploadSchema = z.object({
	bookId: textbookId,
	pageId: textbookId,
	requestId: textbookId.optional(),
	position: z.coerce.number().int().min(1).max(2e3),
	printedPage: z.string().max(40)
}).strict();
/** Expected failures safe to show without leaking filesystem or provider credentials. */
var TextbookError = class extends Error {
	code;
	constructor(code, message) {
		super(message);
		this.code = code;
	}
};
//#endregion
//#region lib/types/student/knowledge/schema.js
/** Source-bound navigation metadata; it never grants learner mastery. */
const text$4 = z.string().trim().min(1).max(2e3);
const digest$1 = z.string().regex(/^[a-f0-9]{64}$/u);
/** Explicit lesson choice; the Host checks this index revision before admitting teaching. */
const knowledgeLessonSelectionSchema = z.object({
	bookId: textbookId,
	lessonId: textbookId,
	indexSha256: digest$1
}).strict();
/** A directory lookup is pinned to the reviewed revision the learner saw. */
const knowledgeGenerationSchema = knowledgeLessonSelectionSchema.omit({ lessonId: true }).extend({
	target: z.union([z.object({ unit: text$4 }).strict(), z.object({ lessonId: textbookId }).strict()]),
	mode: z.literal("course"),
	requirement: text$4.optional(),
	pageIds: z.array(textbookId).min(1).max(2e3).optional(),
	audioIds: z.array(textbookId).max(3).optional()
}).strict();
const fingerprint = z.object({
	id: textbookId,
	sha256: digest$1,
	contentSha256: digest$1,
	contentPath: z.string().max(300),
	position: z.number().int().positive()
}).strict();
const lesson = z.object({
	id: textbookId,
	unit: text$4,
	title: text$4,
	pageIds: z.array(textbookId).min(1).max(2e3),
	supplemental: z.boolean()
}).strict();
const source = z.object({
	lessonId: textbookId,
	pageId: textbookId
}).strict();
const concept = z.object({
	id: textbookId,
	name: text$4,
	definition: text$4,
	example: text$4,
	foundation: text$4,
	sources: z.array(source).min(1).max(100),
	related: z.array(textbookId).max(100)
}).strict();
const knowledgeIndexSchema = z.object({
	format: z.literal(1),
	bookId: textbookId,
	pages: z.array(fingerprint).min(1).max(2e3),
	lessons: z.array(lesson).min(1).max(1e3),
	concepts: z.array(concept).max(1e3),
	review: z.object({
		model: z.string().regex(/^jev-/u),
		candidateSha256: digest$1,
		at: z.string().datetime(),
		requests: z.array(digest$1).min(1).max(5e3),
		minimumScore: z.number().min(0).max(1),
		threshold: z.number().min(.7).max(1),
		uncontestedMinimumScore: z.number().min(0).max(1).optional(),
		adjudications: z.array(digest$1).min(1).max(5e3).optional()
	}).strict()
}).strict().superRefine((index, ctx) => {
	const fail = (message) => ctx.addIssue({
		code: "custom",
		message
	});
	if (!!index.review.adjudications !== (index.review.uncontestedMinimumScore !== void 0) || (index.review.uncontestedMinimumScore ?? 1) < index.review.minimumScore) fail("Independent review requires evidence and the unchanged original minimum score");
	for (const items of [
		index.pages,
		index.lessons,
		index.concepts
	]) if (new Set(items.map((item) => item.id)).size !== items.length) fail("Duplicate knowledge identity");
	const pages = new Set(index.pages.map((page) => page.id)), assigned = /* @__PURE__ */ new Set();
	if (index.pages.some((page, i) => i > 0 && page.position <= index.pages[i - 1].position)) fail("Source positions must be unique and increasing");
	for (const item of index.lessons) for (const page of item.pageIds) {
		if (!pages.has(page) || assigned.has(page)) fail("Each source page must belong to exactly one lesson");
		assigned.add(page);
	}
	if (assigned.size !== pages.size) fail("The lesson directory must cover every source page");
	if (index.lessons.flatMap((lesson) => lesson.pageIds).some((id, i) => id !== index.pages[i]?.id)) fail("Lessons must retain the source reading order");
	const concepts = new Set(index.concepts.map((item) => item.id));
	for (const item of index.concepts) {
		if (new Set(item.related).size !== item.related.length) fail("Duplicate concept relation");
		for (const id of item.related) if (id === item.id || !concepts.has(id)) fail("Unresolved concept relation");
		for (const ref of item.sources) if (!index.lessons.find((lesson) => lesson.id === ref.lessonId)?.pageIds.includes(ref.pageId)) fail("Concept evidence must belong to its source lesson");
	}
});
//#endregion
//#region lib/types/student/notebook-schema-core.js
/** Browser-safe shared Zod primitives for Vocabulary, Chinese Wordbook, and Math Notebook schemas. */
/** 64-character lowercase SHA-256 hex digest used by textbook-backed notebook sources. */
const notebookDigestSchema = z.string().regex(/^[a-f0-9]{64}$/u);
/** Shared textbook-page source fields common to all subject notebooks. */
const notebookSourceBaseShape = {
	bookId: textbookId,
	pageId: textbookId,
	lessonId: textbookId,
	indexSha256: notebookDigestSchema.optional(),
	contentSha256: notebookDigestSchema
};
/** Shared identity, revision, and timestamp fields common to all subject notebook entries. */
const notebookEntryBaseShape = {
	id: textbookId,
	revision: z.number().int().positive(),
	createdAt: z.number().int().nonnegative(),
	updatedAt: z.number().int().nonnegative()
};
/** Build the standard six-action discriminated command schema shared by all subject notebooks. */
function buildNotebookCommandSchema(spec) {
	const addItem = z.object(spec.addShape).strict();
	return z.discriminatedUnion("action", [
		z.object({
			action: z.literal("extract"),
			bookId: textbookId,
			lessonId: textbookId.optional()
		}).strict(),
		z.object({
			action: z.literal("list"),
			bookId: textbookId.optional(),
			lessonId: textbookId.optional(),
			...spec.listExtra
		}).strict(),
		z.object({
			action: z.literal("add"),
			requestId: textbookId,
			...spec.addShape
		}).strict(),
		z.object({
			action: z.literal("add-batch"),
			requestId: textbookId,
			items: z.array(addItem).min(1).max(50)
		}).strict(),
		z.object({
			action: z.literal("update"),
			requestId: textbookId,
			id: textbookId,
			revision: z.number().int().positive(),
			...spec.updateShape
		}).strict(),
		z.object({
			action: z.literal("remove"),
			requestId: textbookId,
			id: textbookId,
			revision: z.number().int().positive()
		}).strict()
	]);
}
//#endregion
//#region lib/types/student/chinese-wordbook/schema.js
/** Chinese wordbook entries bound to reviewed textbook sources and isolated from English vocabulary. */
/** Five primary-Chinese accumulation categories. */
const chineseWordCategorySchema = z.enum([
	"char-read",
	"char-write",
	"word",
	"polyphone",
	"sentence"
]);
/** Three conversational review modes tailored to Chinese wordbook entries. */
const chineseWordReviewModeSchema = z.enum([
	"recognize",
	"dictate",
	"sentence"
]);
/** A confirmed Chinese textbook page and source sentence where an entry originated. */
const chineseWordSourceSchema = z.object({
	...notebookSourceBaseShape,
	sentence: z.string().trim().max(500).optional()
}).strict();
/** One current Chinese wordbook entry; repeated capture merges sources without duplicating. */
const chineseWordEntrySchema = z.object({
	...notebookEntryBaseShape,
	term: z.string().trim().min(1).max(60),
	normalized: z.string().min(1).max(60),
	category: chineseWordCategorySchema,
	pinyin: z.string().trim().max(200).default(""),
	meaning: z.string().trim().max(1e3).default(""),
	note: z.string().trim().max(1e3).default(""),
	sources: z.array(chineseWordSourceSchema).min(1).max(20)
}).strict();
const optionalFields$2 = {
	pinyin: z.string().trim().max(200).optional(),
	meaning: z.string().trim().max(1e3).optional(),
	note: z.string().trim().max(1e3).optional()
};
/** Validated Chinese wordbook read or idempotent mutation command. */
const chineseWordCommandSchema = buildNotebookCommandSchema({
	addShape: {
		term: z.string().trim().min(1).max(60),
		category: chineseWordCategorySchema,
		...optionalFields$2,
		source: chineseWordSourceSchema
	},
	updateShape: {
		category: chineseWordCategorySchema.optional(),
		...optionalFields$2
	},
	listExtra: { category: chineseWordCategorySchema.optional() }
});
/** Normalize Unicode composition and repeated spaces while preserving Chinese punctuation. */
function normalizeChineseTerm(term) {
	return term.normalize("NFC").replace(/　/gu, " ").trim().replace(/\s+/gu, " ");
}
/** Accept 1–60 non-control characters containing at least one CJK ideograph. */
function validChineseTerm(term) {
	const normalized = normalizeChineseTerm(term);
	if (!normalized || normalized.length > 60 || /[\p{Cc}\p{Cf}]/u.test(normalized)) return false;
	return /[㐀-鿿豈-﫿]/u.test(normalized);
}
//#endregion
//#region lib/types/student/vocabulary/schema.js
/** English vocabulary entries bound to reviewed textbook sources. */
/** A textbook page and the sentence a captured term came from. */
const vocabularySourceSchema = z.object({
	...notebookSourceBaseShape,
	sentence: z.string().trim().max(500).optional()
}).strict();
/** One current term; repeated capture appends a source rather than creating another entry. */
const vocabularyEntrySchema = z.object({
	...notebookEntryBaseShape,
	term: z.string().trim().min(1).max(80),
	normalized: z.string().min(1).max(80),
	reading: z.string().trim().max(120).default(""),
	meaning: z.string().trim().max(1e3).default(""),
	note: z.string().trim().max(1e3).default(""),
	sources: z.array(vocabularySourceSchema).min(1).max(20)
}).strict();
const optionalFields$1 = {
	reading: z.string().trim().max(120).optional(),
	meaning: z.string().trim().max(1e3).optional(),
	note: z.string().trim().max(1e3).optional()
};
/** Validated notebook read or mutation; mutations carry a retry identity. */
const vocabularyCommandSchema = buildNotebookCommandSchema({
	addShape: {
		term: z.string().trim().min(1).max(80),
		...optionalFields$1,
		source: vocabularySourceSchema
	},
	updateShape: optionalFields$1,
	listExtra: {}
});
/** Review mode selected when starting conversational English vocabulary practice. */
const englishWordReviewModeSchema = z.enum([
	"listen-phonics",
	"spell",
	"context"
]);
/** Normalize case, apostrophes, hyphens and repeated spaces for one stable entry. */
function normalizeVocabularyTerm(term) {
	return term.normalize("NFKC").trim().replace(/’/gu, "'").replace(/[‐‑‒–—]/gu, "-").replace(/\s+/gu, " ").toLowerCase();
}
/** Accept one to four plain English words, allowing apostrophes and hyphens. */
function validVocabularyTerm(term) {
	return /^[A-Za-z][A-Za-z'\-]*(?:\s[A-Za-z][A-Za-z'\-]*){0,3}$/u.test(term.trim());
}
//#endregion
//#region lib/types/student/math-notebook/schema.js
/** Math formula and method notebook entries bound to reviewed textbook sources. */
/** Four primary-math notebook entry categories. */
const mathNotebookCategorySchema = z.enum([
	"formula",
	"unit",
	"method",
	"pitfall"
]);
/** Three conversational review modes tailored to math notebook entries. */
const mathNotebookReviewModeSchema = z.enum([
	"recall",
	"flaw",
	"apply"
]);
/** A confirmed math textbook page and optional source excerpt where an entry originated. */
const mathNotebookSourceSchema = z.object({
	...notebookSourceBaseShape,
	excerpt: z.string().trim().max(500).optional()
}).strict();
/** One current math notebook entry; repeated capture merges sources without duplicating. */
const mathNotebookEntrySchema = z.object({
	...notebookEntryBaseShape,
	title: z.string().trim().min(1).max(80),
	normalized: z.string().min(1).max(80),
	category: mathNotebookCategorySchema,
	expression: z.string().trim().max(1e3).default(""),
	example: z.string().trim().max(1e3).default(""),
	note: z.string().trim().max(1e3).default(""),
	sources: z.array(mathNotebookSourceSchema).min(1).max(20)
}).strict();
const optionalFields = {
	expression: z.string().trim().max(1e3).optional(),
	example: z.string().trim().max(1e3).optional(),
	note: z.string().trim().max(1e3).optional()
};
/** Validated math notebook read or idempotent mutation command. */
const mathNotebookCommandSchema = buildNotebookCommandSchema({
	addShape: {
		title: z.string().trim().min(1).max(80),
		category: mathNotebookCategorySchema,
		...optionalFields,
		source: mathNotebookSourceSchema
	},
	updateShape: {
		category: mathNotebookCategorySchema.optional(),
		...optionalFields
	},
	listExtra: { category: mathNotebookCategorySchema.optional() }
});
/** Normalize Unicode composition, case and repeated spaces for deduplication. */
function normalizeMathNotebookTitle(title) {
	return title.normalize("NFKC").trim().replace(/\s+/gu, " ").toLocaleLowerCase();
}
/** Accept 1–80 non-control characters containing at least one letter, digit or CJK ideograph. */
function validMathNotebookTitle(title) {
	const trimmed = title.normalize("NFC").trim();
	if (!trimmed || trimmed.length > 80 || /[\p{Cc}\p{Cf}]/u.test(trimmed)) return false;
	return /[\p{L}\p{N}]/u.test(trimmed);
}
/** Infer a default math notebook category from selected textbook text. */
function inferMathNotebookCategory(text) {
	const clean = text.trim();
	if (/(?:进率|换算|厘米|毫米|分米|千米|平方米|公顷|立方|毫升|千克|吨|小时|分钟|cm|mm|dm|km|kg|ml)\s*[=＝]/iu.test(clean) || /1\s*(?:千米|米|分米|厘米|吨|千克|克|时|分|元|角|平方|立方|升)\s*[=＝]/u.test(clean)) return "unit";
	if (/(?:注意|易错|不要|不能|切忌|容易错|别忘了)/u.test(clean)) return "pitfall";
	if (/[=＝×÷+\-]|\\frac|\$|周长|面积|体积|公式|交换律|结合律|分配律/u.test(clean)) return "formula";
	return "method";
}
//#endregion
//#region lib/types/student/tutoring/schema.js
const priorAttemptSchema = z.object({
	answer: z.string().trim().max(4e3),
	usedHint: z.boolean().optional(),
	note: z.string().trim().max(600).optional()
}).strict();
/** The observed source identity for a request to start conversational tutoring. */
const tutoringSelectionSchema = z.discriminatedUnion("kind", [
	knowledgeLessonSelectionSchema.extend({
		kind: z.literal("passage"),
		practice: z.object({ conceptId: textbookId.optional() }).strict().optional()
	}),
	knowledgeLessonSelectionSchema.extend({
		kind: z.literal("roleplay"),
		mode: z.enum(["script", "blind"]).default("script")
	}),
	knowledgeLessonSelectionSchema.extend({
		kind: z.literal("recitation"),
		resumeContentSha256: z.string().regex(/^[a-f0-9]{64}$/u).optional()
	}),
	knowledgeLessonSelectionSchema.extend({ kind: z.literal("writing") }),
	knowledgeLessonSelectionSchema.extend({ kind: z.literal("math-example") }),
	knowledgeLessonSelectionSchema.extend({ kind: z.literal("math-variant") }),
	knowledgeLessonSelectionSchema.extend({ kind: z.literal("lesson-explainer") }),
	knowledgeLessonSelectionSchema.extend({
		kind: z.literal("audio"),
		audioId: textbookId,
		sha256: z.string().regex(/^[a-f0-9]{64}$/u),
		resumeRevision: z.number().int().nonnegative().optional()
	}),
	z.object({
		kind: z.literal("mistakes"),
		questions: z.array(z.object({
			mistakeId: textbookId,
			revision: z.number().int().positive(),
			priorAttempt: priorAttemptSchema.optional()
		}).strict()).min(1).max(5),
		group: z.object({
			bookId: textbookId,
			lessonId: textbookId,
			conceptId: textbookId.optional()
		}).strict()
	}).strict(),
	z.object({
		kind: z.literal("vocabulary"),
		bookId: textbookId,
		lessonId: textbookId,
		indexSha256: z.string().regex(/^[a-f0-9]{64}$/u),
		entryIds: z.array(textbookId).min(1).max(10),
		mode: englishWordReviewModeSchema.default("listen-phonics")
	}).strict(),
	z.object({
		kind: z.literal("chinese-wordbook"),
		bookId: textbookId,
		lessonId: textbookId,
		indexSha256: z.string().regex(/^[a-f0-9]{64}$/u),
		entryIds: z.array(textbookId).min(1).max(10),
		mode: chineseWordReviewModeSchema.default("recognize")
	}).strict(),
	z.object({
		kind: z.literal("math-notebook"),
		bookId: textbookId,
		lessonId: textbookId,
		indexSha256: z.string().regex(/^[a-f0-9]{64}$/u),
		entryIds: z.array(textbookId).min(1).max(10),
		mode: mathNotebookReviewModeSchema.default("recall")
	}).strict(),
	z.object({
		kind: z.literal("mistake"),
		mistakeId: textbookId,
		revision: z.number().int().positive(),
		priorAttempt: priorAttemptSchema.optional(),
		explainMode: z.enum(["standard", "explainer"]).optional()
	}).strict()
]);
//#endregion
//#region lib/types/student/profile/schema.js
/** Personal observations remain separate from source-backed learning evidence. */
const profileFieldsSchema = z.object({
	name: z.string().trim().max(40),
	grade: z.string().trim().max(40),
	progress: z.string().trim().max(500),
	goal: z.string().trim().max(500)
}).strict();
const personalProfileSchema = z.object({
	revision: z.number().int().nonnegative(),
	fields: profileFieldsSchema,
	notes: z.array(z.object({
		id: z.string(),
		text: z.string(),
		at: z.number()
	})),
	lastCourseId: z.string().nullable(),
	courseProgress: z.record(z.string(), z.enum(["active", "done"])).optional(),
	currentLessons: z.record(z.string(), z.string()).optional(),
	completedLessons: z.record(z.string(), z.number()).optional(),
	courseOpenedAt: z.record(z.string(), z.number()).optional(),
	courseSyncedAt: z.record(z.string(), z.number()).optional()
});
const profileCommandSchema = z.discriminatedUnion("action", [
	z.object({
		action: z.literal("course-progress"),
		revision: z.number().int().nonnegative(),
		id: z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/u),
		state: z.enum([
			"active",
			"done",
			"clear"
		])
	}).strict(),
	z.object({
		action: z.literal("lesson-progress"),
		revision: z.number().int().nonnegative(),
		id: z.string().min(1).max(512),
		subject: z.string().min(1).max(80),
		state: z.enum([
			"active",
			"done",
			"clear"
		])
	}).strict(),
	z.object({
		action: z.literal("save"),
		revision: z.number().int().nonnegative(),
		fields: profileFieldsSchema
	}).strict(),
	z.object({
		action: z.literal("note"),
		id: z.string().regex(/^[a-zA-Z0-9_-]{1,160}$/u),
		text: z.string().trim().min(1).max(1e3)
	}).strict()
]);
const learningOwnerSchema = z.object({
	learnerId: z.string(),
	termId: z.string()
});
const attemptMaterialSchema = z.object({
	owner: learningOwnerSchema,
	title: z.string().max(160).optional(),
	selection: tutoringSelectionSchema
});
const assessmentSchema = z.object({
	attemptId: z.string().min(1).max(160),
	outcome: z.enum([
		"correct",
		"incorrect",
		"unknown"
	]),
	hint: z.enum([
		"independent",
		"assisted",
		"unknown"
	]),
	reason: z.string().trim().min(1).max(2e3),
	conceptId: z.string().min(1).max(160).optional(),
	targetId: z.string().min(1).max(160).optional()
}).strict();
//#endregion
//#region lib/types/student/rewards/schema.js
/** Rewards describe effort; learning judgments remain owned by the profile evidence. */
/** Supported learning reward collection themes. */
const rewardThemeSchema = z.enum([
	"ocean",
	"forest",
	"space"
]);
/** Collection inventory keyed by reward theme. */
const REWARD_THEME_ITEM_IDS = {
	ocean: [
		"shell",
		"otter",
		"turtle",
		"whale"
	],
	forest: [
		"sprout",
		"fox",
		"pond",
		"newSprout"
	],
	space: [
		"planet",
		"rocket",
		"saturn",
		"probe"
	]
};
/** Grid cell and quarter-turn facing for one unlocked collection item. */
const dioramaPlacementSchema = z.object({
	slot: z.number().int().min(0).max(7),
	facing: z.number().int().min(0).max(3).default(0)
}).strict();
/** Backward-compatible preferences, collection placements, and opt-in timestamp. */
const rewardSettingsSchema = z.object({
	revision: z.number().int().nonnegative(),
	theme: rewardThemeSchema.nullable(),
	startedAt: z.number().nullable(),
	agreement: z.object({
		title: z.string(),
		start: z.number().int().nonnegative(),
		fulfilledAt: z.number().nullable()
	}).nullable(),
	diorama: z.partialRecord(rewardThemeSchema, z.record(z.string(), dioramaPlacementSchema)).optional()
});
/** Validated learner commands for themes, claims, agreements, and diorama placement. */
const rewardCommandSchema = z.discriminatedUnion("action", [
	z.object({
		action: z.literal("theme"),
		revision: z.number().int().nonnegative(),
		theme: rewardThemeSchema
	}).strict(),
	z.object({
		action: z.literal("claim"),
		evidenceId: z.string().min(1).max(500)
	}).strict(),
	z.object({
		action: z.literal("agreement"),
		revision: z.number().int().nonnegative(),
		title: z.string().trim().min(1).max(80)
	}).strict(),
	z.object({
		action: z.literal("fulfill"),
		revision: z.number().int().nonnegative()
	}).strict(),
	z.object({
		action: z.literal("diorama"),
		revision: z.number().int().nonnegative(),
		theme: rewardThemeSchema,
		placements: z.record(z.string(), dioramaPlacementSchema)
	}).strict()
]);
//#endregion
//#region lib/types/student/mistakes/schema.js
/** Current paper mistakes and temporary intake data, without revision archives. */
const text$3 = z.string().max(8e3);
const regionSchema = z.object({
	pageId: textbookId,
	x: z.number().min(0).max(1),
	y: z.number().min(0).max(1),
	width: z.number().positive().max(1),
	height: z.number().positive().max(1)
}).strict().refine((r) => r.x + r.width <= 1.001 && r.y + r.height <= 1.001, "Region outside image");
const mistakeLinkSchema = z.object({
	bookId: textbookId,
	pageId: textbookId,
	lessonId: textbookId.optional(),
	conceptId: textbookId.optional(),
	indexSha256: z.string().regex(/^[a-f0-9]{64}$/u).optional(),
	contentSha256: z.string().regex(/^[a-f0-9]{64}$/u),
	label: z.string().max(300)
}).strict();
/** Parent-confirmed English mistake error categories. */
const ENGLISH_ERROR_TAGS = [
	"spelling",
	"grammar",
	"vocabulary",
	"comprehension",
	"listening"
];
/** Parent-confirmed Chinese mistake error categories. */
const CHINESE_ERROR_TAGS = [
	"pinyin",
	"typo",
	"polyphone",
	"word-usage",
	"recitation",
	"sentence",
	"reading"
];
/** Parent-confirmed Math mistake error categories. */
const MATH_ERROR_TAGS = [
	"calculation",
	"concept",
	"reading-condition",
	"modeling",
	"unit-format",
	"geometry-visual",
	"verification"
];
/** Optional parent-confirmed English, Chinese or Math error categories; never inferred as a grade. */
const errorTagSchema = z.enum([
	...ENGLISH_ERROR_TAGS,
	...CHINESE_ERROR_TAGS,
	...MATH_ERROR_TAGS
]);
/** Evidence separating the first visible response from a later correction. */
const responseEvidenceSchema = z.object({
	firstResponseStatus: z.enum([
		"visible",
		"not-recorded",
		"unclear"
	]),
	firstResponse: text$3.nullable(),
	correctedResponse: text$3.nullable(),
	marking: z.enum([
		"none",
		"correct",
		"wrong",
		"unclear"
	]).optional()
}).strict().superRefine((evidence, ctx) => {
	if (evidence.firstResponseStatus === "visible" ? !evidence.firstResponse?.trim() : evidence.firstResponse !== null) ctx.addIssue({
		code: "custom",
		message: "首次作答可见状态必须与保存的首次答案一致"
	});
});
/** Independently reviewed printed blanks and subquestions in reading order. */
const responsePartsSchema = z.array(z.object({
	prompt: text$3,
	answer: text$3,
	reference: text$3,
	judgment: z.enum([
		"unknown",
		"correct",
		"wrong",
		"partial",
		"blank"
	]),
	responseEvidence: responseEvidenceSchema.optional()
}).strict()).min(1).max(40);
const mistakeSchema = z.object({
	id: textbookId,
	batchId: textbookId,
	number: z.string().max(40),
	stem: text$3,
	answer: text$3,
	schoolSource: z.object({
		paperId: textbookId,
		questionId: textbookId,
		pageId: textbookId
	}).strict().optional(),
	workbookSource: z.object({
		workbookId: textbookId,
		pageId: textbookId,
		sourceId: textbookId,
		round: z.number().int().nonnegative(),
		index: z.number().int().nonnegative()
	}).strict().optional(),
	parts: responsePartsSchema.optional(),
	responseEvidence: responseEvidenceSchema.optional(),
	reference: text$3,
	note: text$3,
	judgment: z.enum([
		"unknown",
		"wrong",
		"partial"
	]),
	grading: z.enum([
		"teacher",
		"parent",
		"self"
	]),
	confirmed: z.boolean(),
	errorTags: z.array(errorTagSchema).max(5).default([]),
	regions: z.array(regionSchema).max(20).default([]),
	examSource: z.object({
		paperId: textbookId,
		versionId: textbookId,
		attemptId: textbookId,
		questionId: textbookId,
		photos: z.array(textbookId).max(20).default([])
	}).strict().optional(),
	links: z.array(mistakeLinkSchema).max(20)
}).strict().superRefine((q, ctx) => {
	if ([
		q.examSource,
		q.schoolSource,
		q.workbookSource
	].filter(Boolean).length > 1 || q.schoolSource && (q.schoolSource.paperId !== q.batchId || q.schoolSource.pageId !== q.regions[0]?.pageId)) ctx.addIssue({
		code: "custom",
		message: "请保留原题出处"
	});
	if (q.examSource && q.examSource.attemptId !== q.batchId) ctx.addIssue({
		code: "custom",
		message: "试卷错题必须属于其来源作答"
	});
	if (q.confirmed && (!q.stem.trim() || q.judgment === "unknown")) ctx.addIssue({
		code: "custom",
		message: "请核对题干并确认错题或半对"
	});
	if (!q.regions.length && !q.examSource) ctx.addIssue({
		code: "custom",
		message: "没有照片区域的错题必须引用结构化试卷题目"
	});
});
const sourcePageSchema = z.object({
	id: textbookId,
	sha256: z.string().regex(/^[a-f0-9]{64}$/u),
	mediaType: z.enum([
		"image/jpeg",
		"image/png",
		"image/webp"
	]),
	width: z.number().int().positive(),
	height: z.number().int().positive(),
	state: z.enum([
		"received",
		"running",
		"ready",
		"failed"
	]),
	error: z.string(),
	requestId: z.string(),
	sessionId: textbookId.optional(),
	startedAt: z.number().optional(),
	model: modelSchema.optional()
}).strict();
const captureSchema = z.object({
	id: textbookId,
	title: z.string().min(1).max(200),
	subject: z.enum([
		"math",
		"chinese",
		"english",
		"other"
	]),
	date: z.string().max(40),
	closed: z.boolean(),
	schoolPaper: z.literal(true).optional(),
	pages: z.array(sourcePageSchema).max(40)
}).strict();
const write$2 = {
	operationId: textbookId,
	revision: z.number().int().nonnegative()
};
const mistakeCommandSchema = z.discriminatedUnion("action", [
	z.object({
		action: z.literal("links"),
		after: z.number().int().nonnegative().default(0)
	}).strict(),
	z.object({
		action: z.literal("changes"),
		after: z.number().int().nonnegative()
	}).strict(),
	z.object({
		action: z.literal("create"),
		...write$2,
		id: textbookId,
		title: z.string().trim().min(1).max(200),
		subject: z.enum([
			"math",
			"chinese",
			"english",
			"other"
		]),
		date: z.string().max(40)
	}).strict(),
	z.object({
		action: z.literal("save"),
		...write$2,
		question: mistakeSchema
	}).strict(),
	z.object({
		action: z.literal("delete"),
		...write$2,
		id: textbookId
	}).strict(),
	z.object({
		action: z.literal("finish"),
		...write$2,
		id: textbookId
	}).strict(),
	z.object({
		action: z.literal("clean-empty"),
		...write$2,
		id: textbookId
	}).strict(),
	z.object({
		action: z.literal("recognize"),
		...write$2,
		id: textbookId,
		pageId: textbookId
	}).strict(),
	z.object({
		action: z.literal("recognize-paper"),
		...write$2,
		id: textbookId,
		pageIds: z.array(textbookId).min(1).max(40)
	}).strict()
]);
z.custom((value) => !!value && typeof value === "object" && "rows" in value && "cursor" in value);
/** Reject unknown entity identities with the same transport error contract as textbooks. */
function missing() {
	throw new TextbookError("missing", "资料已移除，请同步后重试");
}
const mistakeLinkKey = (link) => JSON.stringify([
	link.bookId,
	link.pageId,
	link.lessonId ?? null,
	link.conceptId ?? null,
	link.indexSha256 ?? null,
	link.contentSha256,
	link.label
]);
//#endregion
//#region lib/types/student/workbooks/intake-schema.js
/** Capture identities, source-bound review receipts and recoverable workbook tasks. */
const hash$8 = z.string().length(64);
const workbookRole = z.enum([
	"practice",
	"test",
	"answer_key",
	"cover",
	"toc",
	"blank",
	"foreign",
	"spread"
]);
const workbookIssue = z.enum([
	"duplicate",
	"number",
	"gap",
	"order",
	"spread",
	"quality",
	"lesson",
	"review",
	"handwriting"
]);
const workbookRecaptureKind = z.enum(["missing", "replace"]);
const workbookRecaptureReason = z.enum([
	"gap",
	"number",
	"order",
	"quality",
	"spread",
	"review"
]);
const organizationSchema = z.object({
	role: workbookRole,
	section: z.string().trim().min(1).max(80),
	printedPage: z.string().trim().max(40),
	title: z.string().max(240),
	lessons: z.array(textbookId).max(20),
	duplicateOf: textbookId.nullable(),
	answerFor: z.array(z.object({
		section: z.string().max(80),
		from: z.number().int().positive(),
		to: z.number().int().positive()
	}).strict()).max(40),
	handwriting: z.enum([
		"none",
		"present",
		"unclear"
	]),
	marks: z.enum([
		"none",
		"present",
		"unclear"
	]),
	issues: z.array(workbookIssue).max(12),
	evidence: z.string().min(1).max(3e3)
}).strict();
const preflightSchema = z.object({
	sha256: hash$8,
	width: z.number().int().positive(),
	height: z.number().int().positive(),
	signature: z.string().length(64),
	mean: z.number(),
	deviation: z.number(),
	edge: z.number(),
	warnings: z.array(z.enum([
		"resolution",
		"exposure",
		"blur",
		"similar",
		"unreadable"
	])),
	similarTo: textbookId.nullable(),
	duplicateOf: textbookId.nullable()
}).strict();
const receiptSchema$1 = z.object({
	requestId: hash$8,
	scores: z.record(z.string(), z.number().min(0).max(1)),
	adjudication: z.array(z.object({
		check: z.string(),
		verdict: z.enum([
			"accepted",
			"needs-correction",
			"uncertain"
		]),
		originalEvidence: z.string(),
		transcriptionEvidence: z.string(),
		reason: z.string()
	}).strict())
}).strict();
const intakeSchema = z.object({
	pageId: textbookId,
	sourceId: textbookId,
	sha256: hash$8,
	revision: z.number().int().positive(),
	pageRevision: z.number().int().positive(),
	indexHash: z.string(),
	preflight: preflightSchema.nullable(),
	organization: organizationSchema.nullable(),
	approval: z.enum([
		"pending",
		"jev",
		"manual"
	]),
	organizationReview: receiptSchema$1.nullable(),
	transcriptionReview: receiptSchema$1.nullable(),
	transcriptionHash: z.string(),
	repairs: z.number().int().min(0).max(2),
	acceptedIssues: z.array(workbookIssue),
	message: z.string().max(3e3)
}).strict();
const assetSchema = z.object({
	id: textbookId,
	workbookId: textbookId,
	pageId: textbookId,
	photoId: textbookId,
	batchId: textbookId,
	captureSeq: z.number().int().positive(),
	uploadedAt: z.number().nullable(),
	deviceRequestId: textbookId.nullable(),
	recaptureId: textbookId.optional(),
	sha256: hash$8,
	role: z.enum(["work", "key"]),
	derivedFrom: textbookId.optional(),
	crop: z.enum([
		"left",
		"right",
		"top",
		"bottom"
	]).optional()
}).strict();
const workbookRecaptureSchema = z.object({
	id: textbookId,
	workbookId: textbookId,
	pageId: textbookId.nullable(),
	kind: workbookRecaptureKind,
	role: z.enum(["work", "key"]),
	section: z.string().trim().min(1).max(80),
	printedPage: z.string().trim().max(40),
	number: z.number().int().positive().max(9999),
	reason: workbookRecaptureReason,
	detail: z.string().trim().min(1).max(1e3),
	createdAt: z.number().int().positive(),
	resolvedAt: z.number().int().positive().nullable()
}).strict();
const workbookJobSchema = z.object({
	id: textbookId,
	workbookId: textbookId,
	owner: z.string(),
	sessionId: textbookId,
	kind: z.enum(["organize", "transcribe"]),
	state: z.enum([
		"queued",
		"organizing",
		"recognizing",
		"reviewing",
		"idle",
		"paused",
		"failed"
	]),
	model: z.object({
		provider: z.string().min(1),
		model: z.string().min(1)
	}).strict(),
	indexHash: hash$8,
	retryUncertain: z.boolean(),
	createdAt: z.number(),
	message: z.string().max(3e3),
	items: z.array(z.object({
		pageId: textbookId,
		revision: z.number().int().positive(),
		phase: z.enum([
			"queued",
			"running",
			"checking",
			"done",
			"failed",
			"blocked"
		]),
		message: z.string().max(3e3)
	}).strict()).max(2e3)
}).strict();
/** Midterm or final assessment pages may remain unassigned when no lesson match is reliable. */
function isUnassignedAssessment(organization) {
	return organization.role === "test" && organization.lessons.length === 0 && /(?:期中|期末|\bmid[ -]?term\b|\bfinal\b|\bassessment\b)/iu.test(organization.title);
}
//#endregion
//#region lib/types/student/workbooks/schema.js
/** The host stores original photos separately from editable transcription and confirmed work. */
const text$2 = z.string().max(8e3);
const number = z.number().int().min(1).max(9999);
const question = z.object({
	number: z.string().trim().min(1).max(40),
	prompt: text$2,
	reference: text$2,
	response: text$2,
	teacher: z.enum([
		"none",
		"correct",
		"wrong",
		"unclear"
	]),
	responseEvidence: responseEvidenceSchema.optional(),
	status: z.enum([
		"blank",
		"unclear",
		"pending",
		"correct",
		"wrong"
	])
}).strict();
const items = z.array(question).max(100);
const date = z.string().date().or(z.literal(""));
const book = z.object({
	id: textbookId,
	title: z.string().trim().min(1).max(120),
	bookId: textbookId,
	subject: z.enum([
		"math",
		"chinese",
		"english"
	])
}).strict();
const result = z.object({
	index: z.number().int().nonnegative(),
	round: z.number().int().nonnegative(),
	question,
	at: z.number().nullable(),
	sessionId: textbookId,
	links: z.array(mistakeLinkSchema),
	sourceId: textbookId,
	online: z.boolean()
}).strict();
const pageSchema = z.object({
	id: textbookId,
	workbookId: textbookId,
	number,
	revision: z.number().int().positive(),
	photos: z.array(sourcePageSchema).min(1).max(40),
	sourceId: textbookId,
	answerKey: textbookId.optional(),
	lessons: z.array(textbookId).max(20),
	indexHash: z.string(),
	title: z.string().max(240),
	state: z.enum([
		"photo",
		"edit",
		"ready",
		"draft",
		"review",
		"complete"
	]),
	questions: items,
	results: z.array(result),
	round: z.number().int().nonnegative(),
	date,
	submitted: z.number().nullable(),
	archived: z.boolean()
}).strict();
const write$1 = {
	pageId: textbookId,
	revision: z.number().int().positive()
};
const image = z.string().min(1).max(28e6);
const commandSchema$1 = z.discriminatedUnion("action", [
	z.object({ action: z.literal("list") }).strict(),
	z.object({
		action: z.literal("create"),
		bookId: textbookId,
		title: book.shape.title,
		id: textbookId
	}).strict(),
	z.object({
		action: z.literal("upload"),
		workbookId: textbookId,
		number,
		data: image,
		batchId: textbookId.optional(),
		requestId: textbookId.optional(),
		captureSeq: number.optional(),
		recaptureId: textbookId.optional()
	}).strict(),
	z.object({
		action: z.literal("append"),
		...write$1,
		role: z.enum(["work", "key"]),
		data: image,
		batchId: textbookId.optional(),
		requestId: textbookId.optional(),
		captureSeq: number.optional(),
		recaptureId: textbookId.optional()
	}).strict(),
	z.object({
		action: z.literal("image"),
		pageId: textbookId,
		photoId: textbookId
	}).strict(),
	z.object({
		action: z.literal("page"),
		pageId: textbookId
	}).strict(),
	z.object({
		action: z.literal("recognize"),
		...write$1
	}).strict(),
	z.object({
		action: z.literal("save"),
		...write$1,
		lessons: z.array(textbookId).min(1).max(20),
		number,
		indexHash: z.string().length(64),
		questions: items.min(1),
		date,
		title: z.string().max(240),
		confirm: z.boolean()
	}).strict(),
	z.object({
		action: z.literal("answer"),
		...write$1,
		answers: z.array(text$2).max(100),
		submit: z.boolean()
	}).strict(),
	z.object({
		action: z.literal("retake"),
		...write$1
	}).strict(),
	z.object({
		action: z.literal("archive"),
		workbookId: textbookId,
		archived: z.boolean()
	}).strict(),
	z.object({
		action: z.literal("preflight"),
		workbookId: textbookId
	}).strict(),
	z.object({
		action: z.literal("plan"),
		workbookId: textbookId,
		kind: z.enum(["organize", "transcribe"]),
		pageIds: z.array(textbookId).min(1).max(2e3)
	}).strict(),
	z.object({
		action: z.literal("queue"),
		workbookId: textbookId,
		kind: z.enum(["organize", "transcribe"]),
		pageIds: z.array(textbookId).min(1).max(2e3),
		requestId: textbookId,
		indexHash: z.string().length(64),
		retryUncertain: z.boolean()
	}).strict(),
	z.object({
		action: z.literal("pause"),
		workbookId: textbookId,
		jobId: textbookId
	}).strict(),
	z.object({
		action: z.literal("resume"),
		workbookId: textbookId,
		jobId: textbookId,
		retryUncertain: z.boolean()
	}).strict(),
	z.object({
		action: z.literal("intake-save"),
		...write$1,
		intakeRevision: z.number().int().positive(),
		organization: organizationSchema,
		acceptIssues: z.array(z.enum([
			"duplicate",
			"number",
			"gap",
			"order",
			"spread",
			"quality",
			"lesson",
			"review",
			"handwriting"
		])).max(12)
	}).strict(),
	z.object({
		action: z.literal("recapture-create"),
		workbookId: textbookId,
		kind: workbookRecaptureReason,
		pageIds: z.array(textbookId).min(1).max(20),
		detail: z.string().trim().min(1).max(1e3)
	}).strict(),
	z.object({
		action: z.literal("split-spread"),
		...write$1,
		intakeRevision: z.number().int().positive(),
		axis: z.enum(["vertical", "horizontal"])
	}).strict()
]);
const workbookSchema = book.extend({ archived: z.boolean() });
/** Confirmed questions cannot be overwritten by a later continuation. */
function settled(page) {
	return new Set(page.results.filter((item) => item.round === page.round).map((item) => item.index));
}
//#endregion
//#region lib/types/student/textbooks/organization.js
/** Source-bound page selection and ordering; excluded originals remain recoverable. */
const organizationPlanSchema = z.object({
	pages: z.array(z.object({
		id: textbookId,
		printedPage: z.string().max(40),
		action: z.enum([
			"keep",
			"duplicate",
			"blank",
			"foreign",
			"uncertain"
		]),
		replacementId: textbookId.nullable(),
		reason: z.string().trim().min(8).max(1e3)
	}).strict()).min(1).max(2e3),
	issues: z.array(z.string().trim().min(1).max(500)).max(100)
}).strict();
/** Ignore transcription repairs and review progress while detecting new photos and manual selections. */
function organizationKey({ book, pages }) {
	return createHash("sha256").update(JSON.stringify({
		title: book.title,
		subject: book.subject,
		pages: [...pages].sort((a, b) => a.id.localeCompare(b.id)).map((page) => [
			page.id,
			page.sha256,
			page.position,
			page.printedPage,
			!!page.excluded,
			page.duplicateOf,
			page.selection?.source,
			page.content?.source
		])
	})).digest("hex");
}
/** Reject missing pages, invalid replacements and automatic removal of a human-selected page. */
function validateOrganization(value, input) {
	const plan = organizationPlanSchema.parse(value), active = input.pages.filter((page) => !page.excluded);
	const ids = new Set(plan.pages.map((page) => page.id)), source = new Map(active.map((page) => [page.id, page]));
	if (ids.size !== plan.pages.length || ids.size !== active.length || [...ids].some((id) => !source.has(id))) throw new TextbookError("invalid", "整理结果必须包含每张有效照片一次");
	const kept = plan.pages.filter((page) => page.action === "keep" || page.action === "uncertain");
	if (!kept.length) throw new TextbookError("invalid", "没有找到可保留的教材页面，请核对照片");
	let previous = 0;
	for (const item of plan.pages) {
		const page = source.get(item.id);
		if (!kept.includes(item) && (page.status === "confirmed" || page.content?.source === "manual" || page.selection?.source === "manual" || page.duplicateOf)) throw new TextbookError("invalid", "人工确认或保留的页面不能自动排除");
		if (page.duplicateOf && !kept.some((other) => other.id === page.duplicateOf)) throw new TextbookError("invalid", "请保留人工指定重复页对应的原页");
		if (item.action === "duplicate") {
			const replacement = kept.find((other) => other.id === item.replacementId && other.action === "keep");
			if (!replacement || replacement.id === item.id) throw new TextbookError("invalid", "重复照片必须指向本次保留的完整页面");
			if (/^\d+$/u.test(item.printedPage) && /^\d+$/u.test(replacement.printedPage) && Number(item.printedPage) !== Number(replacement.printedPage)) throw new TextbookError("invalid", "不同印刷页码不能当作重复页排除");
		} else if (item.replacementId !== null) throw new TextbookError("invalid", "只有重复照片可以指定替代页");
		if (item.action === "keep" && !page.duplicateOf && /^\d+$/u.test(item.printedPage)) {
			const number = Number(item.printedPage);
			if (number <= previous) throw new TextbookError("invalid", "保留的正文页必须按印刷页码递增排列");
			previous = number;
		}
	}
	return plan;
}
/** Build contiguous reading positions without changing original files or transcriptions. */
function organizedPages(input, value) {
	const plan = validateOrganization(value, input), byId = new Map(input.pages.map((page) => [page.id, page]));
	let position = 0;
	return [...[...plan.pages.filter((page) => ["keep", "uncertain"].includes(page.action)), ...plan.pages.filter((page) => !["keep", "uncertain"].includes(page.action))].map((item) => {
		const page = byId.get(item.id), excluded = !["keep", "uncertain"].includes(item.action);
		return {
			...page,
			position: ++position,
			printedPage: item.printedPage,
			excluded,
			duplicateOf: page.duplicateOf,
			selection: page.selection?.source === "manual" ? page.selection : {
				source: "automatic",
				reason: item.reason,
				...item.replacementId ? { replacementId: item.replacementId } : {}
			}
		};
	}), ...input.pages.filter((page) => page.excluded).map((page) => ({
		...page,
		position: ++position
	}))];
}
//#endregion
//#region lib/types/student/textbooks/store.js
/** Durable Markdown revisions, original photos and compare-and-swap page records. */
const root = ".study/textbooks";
const maxPhotoBytes = 20971520;
const hash$7 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const bookPath = (id) => `${root}/${textbookId.parse(id)}`;
const pagePath = (bookId, pageId) => `${bookPath(bookId)}/pages/${textbookId.parse(pageId)}`;
const replacements = /* @__PURE__ */ new Set();
/** A workspace-bound store. Metadata writes use the existing DSH filesystem CAS. */
var TextbookStore = class {
	workspace;
	files;
	defaultSignal;
	replacing = false;
	constructor(workspace, files, defaultSignal) {
		this.workspace = workspace;
		this.files = files;
		this.defaultSignal = defaultSignal;
	}
	opSignal() {
		return this.defaultSignal ?? new AbortController().signal;
	}
	/** Read contained processing metadata together with its CAS observation. */
	async record(path, parse) {
		if (!/^\.study\/textbooks\/[a-zA-Z0-9_./-]+$/u.test(path) || path.split("/").includes("..")) throw new TextbookError("invalid", "非法课本记录路径");
		const observed = await this.files.stat(path, this.opSignal());
		return {
			observed,
			value: observed ? parse(JSON.parse(Buffer.from(await this.files.read(path, this.opSignal(), 2097152)).toString("utf8"))) : void 0
		};
	}
	/** Publish processing metadata against the exact observed file; stale writers must reread. */
	async saveRecord(path, value, observed) {
		if (!/^\.study\/textbooks\/[a-zA-Z0-9_./-]+$/u.test(path) || path.split("/").includes("..")) throw new TextbookError("invalid", "非法课本记录路径");
		if (!this.files.write) throw new TextbookError("unavailable", "课本工作区不可写");
		const text = JSON.stringify(value, null, path === ".study/textbooks/.review/ledger.json" ? 0 : 2) + "\n";
		if (Buffer.byteLength(text) > 2097152) throw new TextbookError("invalid", "课本记录超过 2 MB");
		await this.files.write(path, text, observed ? {
			kind: "replaceIfVersion",
			version: observed.version
		} : { kind: "createIfAbsent" }, this.opSignal());
	}
	/** Current processing task, including failures retained across restarts. */
	async processing(bookId) {
		return (await this.record(`${bookPath(bookId)}/processing.json`, processingSchema.parse)).value;
	}
	/** A replaced task cannot publish progress or overwrite its successor. */
	async saveProcessing(job) {
		const path = `${bookPath(job.bookId)}/processing.json`;
		const prior = await this.record(path, processingSchema.parse);
		if (prior.value?.id !== job.id) throw new TextbookError("conflict", "课本处理任务已改变");
		await this.saveRecord(path, processingSchema.parse({
			...job,
			updatedAt: Date.now()
		}), prior.observed);
	}
	async load(path, parse) {
		const observed = await this.files.stat(path, this.opSignal());
		if (!observed) return void 0;
		const bytes = await this.files.read(path, this.opSignal(), 2097152);
		return {
			value: parse(JSON.parse(Buffer.from(bytes).toString("utf8"))),
			version: observed.version
		};
	}
	async write(path, value, version) {
		if (!this.files.write) throw new TextbookError("unavailable", "课本工作区不可写。");
		try {
			await this.files.write(path, JSON.stringify(value, null, 2) + "\n", version ? {
				kind: "replaceIfVersion",
				version: version.version
			} : { kind: "createIfAbsent" }, this.opSignal());
		} catch (error) {
			if (error instanceof Error && "code" in error && ["FS_STALE_VERSION", "FS_NOT_OBSERVED"].includes(String(error.code))) throw new TextbookError("conflict", "内容已更新，请刷新后重试。");
			throw error;
		}
	}
	async updateBook(book, expected) {
		const path = `${bookPath(book.id)}/book.json`;
		const observed = await this.files.stat(path, this.opSignal());
		const current = await this.book(book.id);
		if (!observed || current.revision !== expected) throw new TextbookError("conflict", "课本信息已更新，请刷新。");
		await this.write(path, {
			...book,
			revision: expected + 1
		}, observed);
		return this.book(book.id);
	}
	/** Read a book without modifying its metadata. */
	async book(id) {
		const record = await this.load(`${bookPath(id)}/book.json`, bookSchema.parse);
		if (!record || record.value.id !== id) throw new TextbookError("missing", "课本不存在。");
		return record.value;
	}
	/** Validate page-owned material and recover an interrupted Markdown publish when requested. */
	async validatePage(page, path) {
		const owned = `${pagePath(page.bookId, page.id)}/`;
		for (const material of [page.original, ...[page.content, page.candidate].flatMap((content) => content ? [content.path, ...content.assets.map((asset) => asset.path)] : [])]) if (!material.startsWith(owned) || material.split("/").includes("..")) throw new TextbookError("invalid", "页面引用了不属于它的文件。");
		if (!this.replacing && page.content) await this.recover(page.content.path, path);
		return page;
	}
	/** Read a page, verifying its stored ownership matches the requested path. */
	async page(bookId, pageId) {
		const path = `${pagePath(bookId, pageId)}/page.json`;
		const record = await this.load(path, pageSchema$1.parse);
		if (!record || record.value.id !== pageId || record.value.bookId !== bookId) throw new TextbookError("missing", "课本页面不存在。");
		return this.validatePage(record.value, path);
	}
	/** List committed books; temporary/orphaned files are not records. */
	async books() {
		const entries = await this.files.list(root, this.opSignal());
		const books = [];
		for (const entry of entries) if (entry.type === "directory" && textbookId.safeParse(entry.name).success) {
			const record = await this.load(`${bookPath(entry.name)}/book.json`, bookSchema.parse);
			if (record) {
				if (record.value.id !== entry.name) throw new TextbookError("missing", "课本不存在。");
				books.push(record.value);
			}
		}
		return books.sort((a, b) => a.title.localeCompare(b.title));
	}
	/** List committed pages in capture order; unnumbered pages have their own positions. */
	async pages(bookId) {
		await this.book(bookId);
		const entries = await this.files.list(`${bookPath(bookId)}/pages`, this.opSignal());
		return (await Promise.all(entries.filter((entry) => entry.type === "directory" && textbookId.safeParse(entry.name).success).map(async (entry) => {
			const path = `${pagePath(bookId, entry.name)}/page.json`;
			const record = await this.load(path, pageSchema$1.parse);
			if (!record) return void 0;
			if (record.value.id !== entry.name || record.value.bookId !== bookId) throw new TextbookError("missing", "课本页面不存在。");
			return this.validatePage(record.value, path);
		}))).filter((page) => !!page).sort((a, b) => a.position - b.position || a.id.localeCompare(b.id));
	}
	/** Resolve only generated textbook paths; reject symlinks before opening binary files. */
	async binaryPath(path, create) {
		if (!path.startsWith(`${root}/`) || path.split("/").some((part) => !/^[a-zA-Z0-9_.-]+$/u.test(part) || part === ".." || part === ".")) throw new TextbookError("invalid", "非法课本文件路径。");
		const cwd = await realpath(this.workspace);
		const parts = path.split("/");
		let parent = cwd;
		for (const part of parts.slice(0, -1)) {
			parent = join(parent, part);
			if (create) try {
				await mkdir(parent);
			} catch (error) {
				if (!(error instanceof Error && "code" in error && error.code === "EEXIST")) throw error;
			}
			const info = await lstat(parent);
			if (!info.isDirectory() || info.isSymbolicLink()) throw new TextbookError("invalid", "课本目录不能是符号链接。");
		}
		const local = relative(cwd, await realpath(parent));
		if (local === ".." || local.startsWith(`..${sep}`)) throw new TextbookError("invalid", "文件超出学习工作区。");
		return join(parent, parts.at(-1));
	}
	/** Publish immutable bytes before updating the metadata pointer; failed writes leave no accepted page. */
	async put(path, bytes) {
		if (bytes.byteLength > maxPhotoBytes) throw new TextbookError("invalid", "课本文件不能超过 20 MB，请缩小插图区域后重试。");
		const target = await this.binaryPath(path, true);
		const temp = join(dirname(target), `pending-${randomUUID()}`);
		const file = await open(temp, constants$1.O_WRONLY | constants$1.O_CREAT | constants$1.O_EXCL | constants$1.O_NOFOLLOW, 384);
		try {
			await file.writeFile(bytes);
			await file.sync();
		} finally {
			await file.close();
		}
		try {
			try {
				await link(temp, target);
			} catch (error) {
				if (!(error instanceof Error && "code" in error && error.code === "EEXIST")) throw error;
				if (hash$7(await this.bytes(path)) !== hash$7(bytes)) throw new TextbookError("conflict", "文件标识已被不同内容使用。");
			}
		} finally {
			await unlink(temp);
		}
	}
	/** Read a bounded original/asset/revision selected from a validated page record. */
	async bytes(path) {
		const file = await open(await this.binaryPath(path, false), constants$1.O_RDONLY | constants$1.O_NOFOLLOW);
		try {
			const stat = await file.stat();
			if (!stat.isFile() || stat.size > maxPhotoBytes) throw new TextbookError("invalid", "课本文件类型或大小不合法。");
			return await file.readFile();
		} finally {
			await file.close();
		}
	}
	/** Update one record with a caller-observed revision and filesystem version. */
	async savePage(page, expected) {
		const path = `${pagePath(page.bookId, page.id)}/page.json`;
		const observed = await this.files.stat(path, this.opSignal());
		const current = await this.page(page.bookId, page.id);
		if (!observed || current.revision !== expected) throw new TextbookError("conflict", "页面已有新修订，手机上的修改已保留，请核对后再保存。");
		const next = pageSchema$1.parse({
			...page,
			revision: expected + 1,
			updatedAt: Date.now()
		});
		await this.write(path, next, observed);
		return next;
	}
	/** Persist bounded organization retries without changing page data. */
	async saveOrganization(book, organization) {
		return this.updateBook({
			...book,
			organization
		}, book.revision);
	}
	/** Commit the whole selection atomically; concurrent uploads or edits invalidate the plan. */
	async organize(input, value) {
		if (!this.files.writeBatch) throw new TextbookError("unavailable", "自动整理需要支持事务的 Student 记录库");
		const plan = validateOrganization(value, input), current = {
			book: await this.book(input.book.id),
			pages: await this.pages(input.book.id)
		};
		if (current.book.revision !== input.book.revision || organizationKey(current) !== organizationKey(input) || current.pages.some((page) => input.pages.find((old) => old.id === page.id)?.revision !== page.revision)) throw new TextbookError("conflict", "整理期间照片或校对内容已改变，将按新内容重新整理");
		const pages = organizedPages(input, plan), retained = pages.filter((page) => !page.excluded).length;
		const removed = input.pages.filter((page) => !page.excluded).length - retained;
		const issues = [...plan.issues, ...plan.pages.filter((page) => page.action === "uncertain").map((page) => page.reason)];
		const organization = {
			...input.book.organization,
			key: organizationKey({
				book: input.book,
				pages
			}),
			state: issues.length ? "needs-correction" : "ready",
			message: `已整理 ${retained} 页，排除 ${removed} 张；原图可恢复${issues.length ? `。${issues.join("；")}` : ""}`.slice(0, 2e3),
			retryAt: void 0
		};
		const book = bookSchema.parse({
			...input.book,
			confirmedAt: void 0,
			expectedPages: input.book.expectedPages === input.pages.filter((page) => !page.excluded).length ? retained : input.book.expectedPages,
			revision: input.book.revision + 1,
			organization
		});
		const values = [{
			path: `${bookPath(book.id)}/book.json`,
			value: book
		}, ...pages.map((page) => ({
			path: `${pagePath(book.id, page.id)}/page.json`,
			value: pageSchema$1.parse({
				...page,
				revision: page.revision + 1,
				updatedAt: Date.now()
			})
		}))];
		const changes = [];
		for (const item of values) {
			const observed = await this.files.stat(item.path, this.opSignal());
			if (!observed) throw new TextbookError("conflict", "整理期间课本记录已改变");
			if ((item.path.endsWith("/book.json") ? await this.book(book.id) : await this.page(book.id, item.value.id)).revision !== item.value.revision - 1) throw new TextbookError("conflict", "整理期间课本记录已改变");
			changes.push({
				path: item.path,
				body: JSON.stringify(item.value),
				expected: String(observed.version)
			});
		}
		await this.files.writeBatch(changes, this.opSignal());
	}
	/** Receive original bytes idempotently; decoding precedes durable acceptance. */
	async upload(request, bytes, model) {
		if (request.requestId && !model) throw new TextbookError("unavailable", "请先在学习会话中选择支持图片的主模型");
		const book = await this.book(request.bookId);
		if (!bytes.length || bytes.length > maxPhotoBytes) throw new TextbookError("invalid", "照片须为 1 字节至 20 MB。");
		const path = pagePath(request.bookId, request.pageId);
		const existing = await this.load(`${path}/page.json`, pageSchema$1.parse);
		if (existing) {
			if (existing.value.sha256 !== hash$7(bytes)) throw new TextbookError("conflict", "页面 ID 已用于其他照片。");
			if (request.requestId && existing.value.status === "received" && !existing.value.excluded) return (await this.command({
				action: "queue",
				bookId: request.bookId,
				pageId: request.pageId,
				revision: existing.value.revision,
				requestId: request.requestId
			}, model)).page;
			return existing.value;
		}
		const meta = await sharp(bytes, {
			limitInputPixels: 6e7,
			failOn: "error"
		}).metadata();
		if (!meta.width || !meta.height || ![
			"jpeg",
			"png",
			"webp"
		].includes(meta.format ?? "") || (meta.pages ?? 1) !== 1) throw new TextbookError("invalid", "只接受单张 JPEG、PNG 或 WebP 照片。");
		const normalized = await sharp(bytes, { limitInputPixels: 6e7 }).rotate().png().toBuffer({ resolveWithObject: true });
		const original = `${path}/original.${meta.format === "jpeg" ? "jpg" : meta.format}`;
		await this.put(original, bytes);
		const page = {
			format: 1,
			id: request.pageId,
			bookId: request.bookId,
			position: request.position,
			printedPage: request.printedPage,
			sha256: hash$7(bytes),
			original,
			mediaType: `image/${meta.format}`,
			width: normalized.info.width,
			height: normalized.info.height,
			revision: 1,
			status: request.requestId ? "queued" : "received",
			...request.requestId ? { job: {
				id: request.requestId,
				model
			} } : {},
			updatedAt: Date.now()
		};
		if (book.confirmedAt !== void 0) await this.updateBook({
			...book,
			confirmedAt: void 0
		}, book.revision);
		await this.write(`${path}/page.json`, page);
		return this.page(request.bookId, request.pageId);
	}
	/** Save cropped illustrations and a Markdown revision without replacing an existing human edit. */
	async parsed(page, markdown, issues, crops) {
		const current = await this.page(page.bookId, page.id);
		if (current.job?.id !== page.job?.id || current.status !== "parsing" || current.excluded) throw new TextbookError("conflict", "解析任务已被替换。");
		const base = pagePath(page.bookId, page.id);
		const id = randomUUID();
		const normalized = await sharp(await this.bytes(page.original), { limitInputPixels: 6e7 }).rotate().png().toBuffer();
		const assets = [];
		for (const [i, crop] of crops.entries()) {
			if (crop.left + crop.width > page.width || crop.top + crop.height > page.height) throw new TextbookError("invalid", "插图区域超出页面。");
			const path = `${base}/assets/${id}-${i + 1}.png`;
			await this.put(path, await sharp(normalized).extract(crop).png().toBuffer());
			assets.push({
				path,
				...crop
			});
		}
		markdown = markdown.replace(/asset:(\d+)\b/gu, (reference, number) => assets[Number(number) - 1] ? `../assets/${id}-${number}.png` : reference);
		this.validateMarkdown(markdown, assets);
		const correction = !!current.job?.correction && current.content?.source === "agent" && !current.candidate;
		const content = {
			path: correction ? current.content.path : current.content ? `${base}/pending/${id}.md` : `${base}/content/current.md`,
			assets,
			issues,
			source: "agent"
		};
		if (correction) {
			await this.put(`${base}/content/revision-${current.revision}.md`, await this.bytes(current.content.path));
			return (await this.replacePage(current, {
				...current,
				content,
				status: "review",
				error: void 0
			}, markdown)).page;
		}
		if (!current.content) try {
			await unlink(await this.binaryPath(content.path, true));
		} catch (error) {
			if (!(error instanceof Error && "code" in error && error.code === "ENOENT")) throw error;
		}
		await this.put(content.path, Buffer.from(markdown));
		return this.savePage({
			...current,
			status: "review",
			error: void 0,
			...current.content && !correction ? { candidate: content } : { content }
		}, current.revision);
	}
	validateMarkdown(markdown, assets) {
		if (!markdown.trim() || Buffer.byteLength(markdown) > 262144) throw new TextbookError("invalid", "正文不能为空或超过 256 KB。");
		const allowed = new Set(assets.map((asset) => `../assets/${asset.path.split("/").at(-1)}`));
		function validate(node) {
			if (node.type === "html" || node.type === "imageReference" || node.type === "image" && !allowed.has(node.url)) throw new TextbookError("invalid", "请使用本页已保存的配图，正文不接受 HTML 或外部图片。");
			if ((node.type === "link" || node.type === "definition") && !/^https?:\/\//u.test(node.url) && !allowed.has(node.url)) throw new TextbookError("invalid", "链接只能使用 http(s) 地址或本页配图。");
			if ("children" in node) for (const child of node.children) validate(child);
		}
		for (const node of fromMarkdown(markdown).children) validate(node);
	}
	/** Apply a bounded user command; provider failures do not block photo admission. */
	async command(command, model) {
		if (command.action === "list") return { books: await this.books() };
		if (command.action === "create") {
			const path = `${bookPath(command.id)}/book.json`;
			const existing = await this.load(path, bookSchema.parse);
			if (existing) {
				if (existing.value.title !== command.title || existing.value.subject !== command.subject || existing.value.expectedPages !== command.expectedPages) throw new TextbookError("conflict", "课本 ID 已存在。");
				return { book: existing.value };
			}
			const book = {
				format: 1,
				id: command.id,
				title: command.title,
				subject: command.subject,
				expectedPages: command.expectedPages,
				revision: 1
			};
			await this.write(path, book);
			return { book };
		}
		const book = await this.book(command.bookId);
		if (command.action === "book") {
			const processing = await this.processing(book.id);
			return {
				book,
				pages: await this.pages(book.id),
				...processing ? { processing } : {}
			};
		}
		if (command.action === "set-enabled") return { book: await this.updateBook({
			...book,
			enabled: command.enabled
		}, command.revision) };
		if (command.action === "process") {
			const path = `${bookPath(book.id)}/processing.json`;
			const prior = await this.record(path, processingSchema.parse);
			if (prior.value?.id === command.requestId) return {
				book,
				processing: prior.value
			};
			if (book.organization && ["failed", "needs-correction"].includes(book.organization.state)) await this.updateBook({
				...book,
				organization: void 0
			}, book.revision);
			const processing = {
				format: 1,
				id: command.requestId,
				bookId: book.id,
				model,
				state: "queued",
				updatedAt: Date.now(),
				completedPages: 0,
				totalPages: 0,
				retryUncertain: command.retryUncertain
			};
			await this.saveRecord(path, processing, prior.observed);
			return {
				book,
				processing
			};
		}
		if (command.action === "configure") return { book: await this.updateBook({
			...book,
			title: command.title,
			subject: command.subject ?? book.subject,
			expectedPages: command.expectedPages,
			confirmedAt: command.expectedPages === book.expectedPages ? book.confirmedAt : void 0
		}, command.revision) };
		if (command.action === "complete") {
			const pages = (await this.pages(book.id)).filter((page) => !page.excluded);
			const originals = pages.filter((page) => !page.duplicateOf);
			const duplicatesValid = new Set(originals.map((page) => page.sha256)).size === originals.length && pages.every((page) => !page.duplicateOf || originals.some((original) => original.id === page.duplicateOf && original.sha256 === page.sha256));
			if (!book.expectedPages || pages.length !== book.expectedPages || pages.some((page, index) => page.position !== index + 1 || page.status !== "confirmed" || page.candidate) || !duplicatesValid) throw new TextbookError("invalid", "请先确认总页数、补齐缺页、处理重复照片并逐页校对。");
			return { book: await this.updateBook({
				...book,
				confirmedAt: Date.now()
			}, command.revision) };
		}
		const page = await this.page(book.id, command.pageId);
		if (command.action === "page") return {
			page,
			...page.content ? { markdown: (await this.bytes(page.content.path)).toString("utf8") } : {},
			...page.candidate ? { candidateMarkdown: (await this.bytes(page.candidate.path)).toString("utf8") } : {}
		};
		if (command.action === "queue" && command.requestId && page.job?.id === command.requestId) return { page };
		if (command.revision !== page.revision) throw new TextbookError("conflict", "页面已更新，请先同步并核对修订。");
		if (book.confirmedAt !== void 0) await this.updateBook({
			...book,
			confirmedAt: void 0
		}, book.revision);
		if (command.action === "exclude") return { page: await this.savePage({
			...page,
			excluded: command.excluded,
			selection: {
				source: "manual",
				reason: command.excluded ? "手动排除" : "手动保留"
			},
			status: page.status === "parsing" || page.status === "queued" ? "received" : page.status
		}, page.revision) };
		if (command.action === "duplicate") {
			if (command.duplicateOf) {
				const original = await this.page(book.id, command.duplicateOf);
				if (original.id === page.id || original.excluded || original.duplicateOf || original.sha256 !== page.sha256) throw new TextbookError("invalid", "请选择同一本书中未排除的相同原图页面");
			}
			return { page: await this.savePage({
				...page,
				duplicateOf: command.duplicateOf ?? void 0,
				selection: {
					source: "manual",
					reason: "手动指定页面重复关系"
				}
			}, page.revision) };
		}
		if (command.action === "queue") {
			if (page.excluded) throw new TextbookError("invalid", "请先恢复此页面，再重新解析。");
			if (page.status === "queued" || page.status === "parsing") return { page };
			return { page: await this.savePage({
				...page,
				status: "queued",
				job: {
					id: command.requestId ?? randomUUID(),
					model
				},
				error: void 0
			}, page.revision) };
		}
		const previous = command.useCandidate ? page.candidate : page.content;
		if (!previous || !page.content) throw new TextbookError("invalid", "页面尚无可校对的解析结果。");
		this.validateMarkdown(command.markdown, previous.assets);
		const content = {
			...previous,
			path: page.content.path,
			source: "manual",
			issues: command.confirm ? [] : previous.issues
		};
		const next = {
			...page,
			content,
			candidate: void 0,
			position: command.position,
			printedPage: command.printedPage,
			status: command.confirm ? "confirmed" : "review",
			error: void 0
		};
		return this.replacePage(page, next, command.markdown);
	}
	async replacePage(page, next, markdown) {
		const content = next.content;
		const target = await this.binaryPath(content.path, true), journal = `${target}.recovery.json`, previousPath = `${target}.previous`, pendingPath = `${target}.pending`;
		if (replacements.has(target)) throw new TextbookError("conflict", "页面正在保存，请稍后重试。");
		replacements.add(target);
		this.replacing = true;
		try {
			await this.put(`${content.path}.previous`, await this.bytes(content.path));
			const file = await open(pendingPath, constants$1.O_WRONLY | constants$1.O_CREAT | constants$1.O_EXCL | constants$1.O_NOFOLLOW, 384);
			try {
				await file.writeFile(markdown);
				await file.sync();
			} finally {
				await file.close();
			}
			const receipt = await open(journal, "wx", 384);
			try {
				await receipt.writeFile(JSON.stringify({
					revision: page.revision + 1,
					sha256: hash$7(markdown),
					previousSha256: hash$7(await this.bytes(content.path)),
					content,
					status: next.status,
					position: next.position,
					printedPage: next.printedPage
				}));
				await receipt.sync();
			} finally {
				await receipt.close();
			}
			await rename(pendingPath, target);
			await this.syncDirectory(dirname(target));
			return {
				page: await this.savePage(next, page.revision),
				markdown
			};
		} finally {
			this.replacing = false;
			replacements.delete(target);
			await this.page(page.bookId, page.id).catch(() => void 0);
			for (const path of [previousPath, pendingPath]) await unlink(path).catch(() => void 0);
		}
	}
	async syncDirectory(path) {
		if (process.platform === "win32") return;
		const directory = await open(path, constants$1.O_RDONLY);
		try {
			await directory.sync();
		} finally {
			await directory.close();
		}
	}
	async recover(relativePath, recordPath) {
		let target;
		try {
			target = await this.binaryPath(relativePath, false);
		} catch (error) {
			if (error instanceof Error && "code" in error && error.code === "ENOENT") return;
			throw error;
		}
		if (replacements.has(target)) throw new TextbookError("conflict", "页面正在保存，请稍后重试。");
		const journal = `${target}.recovery.json`;
		try {
			await lstat(journal);
		} catch (error) {
			if (error instanceof Error && "code" in error && error.code === "ENOENT") return;
			throw error;
		}
		let bytes;
		try {
			bytes = (await this.bytes(`${relativePath}.recovery.json`)).toString("utf8");
		} catch (error) {
			if (error instanceof Error && "code" in error && error.code === "ENOENT") return;
			throw error;
		}
		const receipt = z.object({
			revision: z.number(),
			sha256: z.string(),
			previousSha256: z.string().optional(),
			content: pageSchema$1.shape.content.unwrap(),
			status: z.string(),
			position: z.number(),
			printedPage: z.string()
		}).parse(JSON.parse(bytes));
		const record = await this.load(recordPath, pageSchema$1.parse);
		if (!(record && record.value.revision >= receipt.revision && JSON.stringify(record.value.content) === JSON.stringify(receipt.content) && hash$7(await this.bytes(relativePath)) === receipt.sha256)) {
			if (record && record.value.revision >= receipt.revision) throw new TextbookError("conflict", "正文恢复与已保存记录不一致，请保留恢复文件并核对。");
			try {
				await this.bytes(`${relativePath}.previous`);
				await rename(`${target}.previous`, target);
			} catch (error) {
				if (!(error instanceof Error && "code" in error && error.code === "ENOENT") || !receipt.previousSha256 || hash$7(await this.bytes(relativePath)) !== receipt.previousSha256) throw error;
			}
		} else await unlink(`${target}.previous`).catch((error) => {
			if (error.code !== "ENOENT") throw error;
		});
		await this.syncDirectory(dirname(target));
		await unlink(journal);
		await this.syncDirectory(dirname(target));
	}
};
//#endregion
//#region lib/types/student/rewards/derive.js
function material(row) {
	const selection = row.selection;
	if (!selection && row.courseMaterial) return JSON.stringify([
		"unit",
		row.courseMaterial.bookId,
		row.courseMaterial.unit
	]);
	if (!selection) return row.courseId ? JSON.stringify(["course", row.courseId]) : null;
	switch (selection.kind) {
		case "roleplay":
		case "recitation":
		case "writing":
		case "math-example":
		case "math-variant":
		case "lesson-explainer":
		case "passage": return JSON.stringify([
			"lesson",
			selection.bookId,
			selection.lessonId
		]);
		case "audio": return JSON.stringify([
			"audio",
			selection.bookId,
			selection.lessonId,
			selection.audioId
		]);
		case "mistake": return JSON.stringify(["mistake", selection.mistakeId]);
		case "vocabulary": return JSON.stringify([
			"vocabulary",
			selection.bookId,
			selection.lessonId,
			[...selection.entryIds].sort()
		]);
		case "chinese-wordbook": return JSON.stringify([
			"chinese-wordbook",
			selection.bookId,
			selection.lessonId,
			[...selection.entryIds].sort()
		]);
		case "math-notebook": return JSON.stringify([
			"math-notebook",
			selection.bookId,
			selection.lessonId,
			[...selection.entryIds].sort()
		]);
		case "mistakes": return JSON.stringify(["mistakes", selection.questions.map((item) => item.mistakeId).sort()]);
	}
}
/** No source, question, answer or known timestamp means no reward identity. */
function rewardQuestion(row) {
	const source = material(row), question = row.question.normalize("NFKC").replace(/\s+/gu, " ").trim();
	return source && question && (row.answer.trim() || row.recording) && row.at !== null ? JSON.stringify([source, question]) : null;
}
/** A memory requires explicit concept identity, unchanged material and a distinct earlier independent answer. */
function rewardKind(row, evidence) {
	if (row.outcome !== "correct") return "try";
	const at = row.at;
	if (row.hint === "independent" && at !== null && row.conceptId && row.selection && "indexSha256" in row.selection) {
		const revision = row.selection.indexSha256;
		if (evidence.some((prior) => prior.conceptId === row.conceptId && prior.selection && "indexSha256" in prior.selection && prior.selection.indexSha256 === revision && material(prior) === material(row) && rewardQuestion(prior) !== null && rewardQuestion(prior) !== rewardQuestion(row) && prior.outcome === "correct" && prior.hint === "independent" && prior.at !== null && at - prior.at >= 864e5)) return "remember";
	}
	return row.hint === "unknown" ? "try" : "progress";
}
//#endregion
//#region lib/types/student/rewards/store.js
const receiptSchema = z.object({
	evidenceId: z.string(),
	sessionId: z.string(),
	kind: z.enum([
		"try",
		"progress",
		"remember"
	]),
	at: z.number(),
	step: z.number().int().positive()
});
/** SQLite-backed reward preferences, evidence receipts, and diorama placements. */
var LearningRewardStore = class {
	db;
	constructor(db) {
		this.db = db;
		db.exec("CREATE TABLE IF NOT EXISTS learning_rewards (owner TEXT PRIMARY KEY, body TEXT NOT NULL) STRICT; CREATE TABLE IF NOT EXISTS learning_reward_receipts (owner TEXT NOT NULL, question TEXT NOT NULL, evidence_id TEXT NOT NULL, session_id TEXT NOT NULL, body TEXT NOT NULL, PRIMARY KEY(owner,question), UNIQUE(owner,evidence_id)) STRICT");
	}
	settings(owner) {
		const row = this.db.prepare("SELECT body FROM learning_rewards WHERE owner=?").get(owner);
		return row ? rewardSettingsSchema.parse(JSON.parse(String(row.body))) : {
			revision: 0,
			theme: null,
			startedAt: null,
			agreement: null
		};
	}
	ledger(owner) {
		return this.db.prepare("SELECT question,body FROM learning_reward_receipts WHERE owner=? ORDER BY rowid").all(owner).map((row) => {
			const saved = receiptSchema.parse(JSON.parse(String(row.body)));
			return {
				question: String(row.question),
				receipt: {
					...saved,
					sessionId: SessionId(saved.sessionId)
				}
			};
		});
	}
	hash(row) {
		const key = rewardQuestion(row);
		return key ? createHash("sha256").update(key).digest("hex") : null;
	}
	eligible(settings, row, now) {
		return settings.startedAt !== null && row.at !== null && row.at > settings.startedAt && row.at <= now && !!row.feedback.trim() && this.hash(row) !== null;
	}
	view(owner, evidence, allows, now, offset = 0) {
		const settings = this.settings(owner), ledger = this.ledger(owner), claimed = new Set(ledger.map((row) => row.question));
		const receipts = ledger.map((row) => row.receipt).filter((row) => allows(row.sessionId));
		const pending = evidence.filter((row) => {
			const key = this.hash(row);
			if (!allows(row.sessionId) || !key || claimed.has(key) || !this.eligible(settings, row, now)) return false;
			claimed.add(key);
			return true;
		});
		const evidenceById = new Map(evidence.map((item) => [item.id, item]));
		return {
			settings,
			count: receipts.length,
			receipts: receipts.map((row, index) => ({
				...row,
				step: index + 1,
				question: evidenceById.get(row.evidenceId)?.question.slice(0, 160) ?? null
			})).reverse().slice(offset, offset + 20),
			total: receipts.length,
			offset,
			pending: pending.slice(0, 10),
			pendingTotal: pending.length,
			agreementProgress: settings.agreement ? Math.min(5, receipts.filter((row) => row.step > settings.agreement.start).length) : 0
		};
	}
	/** Re-read settings and deduplication keys under one write lock; failure leaves both tables unchanged. */
	command(owner, command, evidence, allows, now) {
		command = rewardCommandSchema.parse(command);
		return runImmediateTransaction(this.db, () => {
			const settings = this.settings(owner), ledger = this.ledger(owner);
			let receipt = null, added = false;
			if (command.action === "claim") {
				const prior = ledger.find((row) => row.receipt.evidenceId === command.evidenceId);
				if (prior && allows(prior.receipt.sessionId)) receipt = prior.receipt;
				else {
					const row = evidence.find((item) => item.id === command.evidenceId && allows(item.sessionId));
					if (!row || !this.eligible(settings, row, now)) throw new Error("这次作答暂不能记录成长，请先完成新题并查看反馈");
					const question = this.hash(row), duplicate = ledger.find((item) => item.question === question);
					if (duplicate) {
						if (!allows(duplicate.receipt.sessionId)) throw new Error("这道题已经记录过成长印记");
						receipt = duplicate.receipt;
					} else {
						receipt = {
							evidenceId: row.id,
							sessionId: row.sessionId,
							kind: rewardKind(row, evidence),
							at: now,
							step: ledger.length + 1
						};
						this.db.prepare("INSERT INTO learning_reward_receipts VALUES(?,?,?,?,?)").run(owner, question, row.id, row.sessionId, JSON.stringify(receipt));
						added = true;
					}
				}
			} else {
				if (command.revision !== settings.revision) throw new Error("成长探险册已更新，请刷新后核对再保存");
				if (command.action === "diorama") {
					if (!settings.theme || settings.theme !== command.theme) throw new Error("只能摆放当前已选主题的收藏品");
					const ids = REWARD_THEME_ITEM_IDS[command.theme], unlocked = Math.min(ids.length, Math.floor(ledger.length / 5) + 1), slots = /* @__PURE__ */ new Set();
					for (const [itemId, placement] of Object.entries(command.placements)) {
						const itemIndex = ids.indexOf(itemId);
						if (itemIndex < 0) throw new Error("收藏品不属于当前主题");
						if (itemIndex >= unlocked) throw new Error("这件收藏品还未解锁");
						if (slots.has(placement.slot)) throw new Error("同一个生态箱槽位不能摆放两件收藏品");
						slots.add(placement.slot);
					}
					settings.diorama = {
						...settings.diorama,
						[command.theme]: command.placements
					};
				} else if (command.action === "theme") {
					settings.theme = command.theme;
					settings.startedAt ??= now;
				} else {
					if (!settings.theme) throw new Error("请先选择探险主题");
					if (command.action === "agreement") settings.agreement = {
						title: command.title,
						start: ledger.length,
						fulfilledAt: null
					};
					else {
						if (!settings.agreement || ledger.filter((row) => row.receipt.step > settings.agreement.start && allows(row.receipt.sessionId)).length < 5) throw new Error("约定还在积累中，完成五个新目标后再一起安排");
						settings.agreement.fulfilledAt ??= now;
					}
				}
				settings.revision++;
				this.db.prepare("INSERT INTO learning_rewards VALUES(?,?) ON CONFLICT(owner) DO UPDATE SET body=excluded.body").run(owner, JSON.stringify(settings));
			}
			if (receipt) receipt = {
				...receipt,
				step: this.ledger(owner).filter((row) => row.receipt.step <= receipt.step && allows(row.receipt.sessionId)).length
			};
			return {
				receipt,
				added
			};
		});
	}
};
//#endregion
//#region lib/types/student/profile/store.js
var LearningProfileStore = class {
	db;
	constructor(db) {
		this.db = db;
		db.exec("CREATE TABLE IF NOT EXISTS learning_profiles (owner TEXT PRIMARY KEY, revision INTEGER NOT NULL, body TEXT NOT NULL) STRICT; CREATE TABLE IF NOT EXISTS learning_assessments (owner TEXT NOT NULL, session_id TEXT NOT NULL, attempt_id TEXT NOT NULL, body TEXT NOT NULL, PRIMARY KEY(owner,session_id,attempt_id)) STRICT");
	}
	read(owner) {
		const row = this.db.prepare("SELECT revision,body FROM learning_profiles WHERE owner=?").get(owner);
		if (!row) return {
			revision: 0,
			fields: {
				name: "",
				grade: "",
				progress: "",
				goal: ""
			},
			notes: [],
			lastCourseId: null
		};
		const profile = personalProfileSchema.parse({
			...JSON.parse(String(row.body)),
			revision: row.revision
		});
		const opened = Object.keys(profile.courseOpenedAt ?? {});
		if (profile.lastCourseId) opened.push(profile.lastCourseId);
		for (const id of opened) (profile.courseProgress ??= {})[id] ??= "active";
		return profile;
	}
	write(owner, value, edit = true) {
		const saved = {
			...value,
			revision: edit ? value.revision + 1 : value.revision
		};
		if (!this.db.prepare("INSERT INTO learning_profiles(owner,revision,body) VALUES(?,?,?) ON CONFLICT(owner) DO UPDATE SET revision=excluded.revision,body=excluded.body WHERE learning_profiles.revision=?").run(owner, saved.revision, JSON.stringify(saved), value.revision).changes) throw new Error("学习档案已更新，请刷新后核对草稿再保存");
		return saved;
	}
	command(owner, command) {
		const current = this.read(owner);
		if (command.action !== "note" && command.revision !== current.revision) throw new Error("学习档案已更新，请刷新后核对草稿再保存");
		if (command.action === "course-progress") {
			const courseProgress = { ...current.courseProgress };
			if (command.state === "clear") delete courseProgress[command.id];
			else courseProgress[command.id] = command.state;
			return this.write(owner, {
				...current,
				courseProgress
			});
		}
		if (command.action === "lesson-progress") {
			const currentLessons = { ...current.currentLessons }, completedLessons = { ...current.completedLessons };
			if (command.state === "active") currentLessons[command.subject] = command.id;
			else if (currentLessons[command.subject] === command.id) delete currentLessons[command.subject];
			if (command.state === "done") completedLessons[command.id] = Date.now();
			else delete completedLessons[command.id];
			return this.write(owner, {
				...current,
				currentLessons,
				completedLessons
			});
		}
		if (command.action === "save") return this.write(owner, {
			...current,
			fields: command.fields
		});
		const prior = current.notes.find((note) => note.id === command.id);
		if (prior) {
			if (prior.text !== command.text) throw new Error("观察记录的请求身份已用于其他内容");
			return current;
		}
		if (current.notes.length >= 500) throw new Error("观察记录已达到 500 条，请将新的补充写入近期学习目标");
		return this.write(owner, {
			...current,
			notes: [...current.notes, {
				id: command.id,
				text: command.text,
				at: Date.now()
			}]
		});
	}
	touchCourse(owner, key, id, extra) {
		const current = this.read(owner);
		const map = Object.fromEntries(Object.entries({
			...current[key] ?? {},
			[id]: Date.now()
		}).sort((a, b) => b[1] - a[1]).slice(0, 50));
		if (key === "courseOpenedAt") (current.courseProgress ??= {})[id] ??= "active";
		this.write(owner, {
			...current,
			...extra,
			[key]: map
		}, false);
	}
	opened(owner, id) {
		this.touchCourse(owner, "courseOpenedAt", id, { lastCourseId: id });
	}
	synced(owner, id) {
		this.touchCourse(owner, "courseSyncedAt", id);
	}
	assess(owner, sessionId, assessment) {
		const prior = this.assessment(owner, sessionId, assessment.attemptId);
		if (prior) {
			if (JSON.stringify(prior) !== JSON.stringify(assessment)) throw new Error("This attempt already has an assessment; retain the original and evaluate a new attempt.");
			return;
		}
		this.db.prepare("INSERT INTO learning_assessments VALUES(?,?,?,?)").run(owner, sessionId, assessment.attemptId, JSON.stringify(assessment));
	}
	assessment(owner, sessionId, attemptId) {
		const row = this.db.prepare("SELECT body FROM learning_assessments WHERE owner=? AND session_id=? AND attempt_id=?").get(owner, sessionId, attemptId);
		return row ? assessmentSchema.parse(JSON.parse(String(row.body))) : void 0;
	}
	assessmentsForSession(owner, sessionId) {
		const map = /* @__PURE__ */ new Map();
		for (const row of this.db.prepare("SELECT attempt_id,body FROM learning_assessments WHERE owner=? AND session_id=?").all(owner, sessionId)) map.set(String(row.attempt_id), assessmentSchema.parse(JSON.parse(String(row.body))));
		return map;
	}
};
//#endregion
//#region lib/types/student/records/textbooks.js
const json$3 = JSON.stringify;
const hash$6 = (value) => createHash("sha256").update(value).digest("hex");
const object = (value) => z.record(z.string(), z.json()).parse(JSON.parse(String(value ?? "{}")));
const splitMaterialPath = (path) => {
	const parts = path.split("/");
	if (isAbsolute(path) || parts.some((part) => !part || part === ".." || part === ".") || path.includes("\\")) throw new Error("Invalid material path.");
	return parts;
};
const assertContainedFile = (root, realTarget, stat) => {
	const local = relative(root, realTarget);
	if (local.startsWith("..") || isAbsolute(local)) throw new Error("Material is outside the workspace.");
	if (!stat.isFile() || stat.size > 20971520) throw new Error("Invalid or oversized material file.");
};
/** Read a registered file without following symlinks outside the owning workspace. */
function materialBytes(workspace, path) {
	const parts = splitMaterialPath(path), root = realpathSync(workspace);
	let target = root;
	for (const part of parts) {
		target = join(target, part);
		if (lstatSync(target).isSymbolicLink()) throw new Error("Material paths cannot contain symbolic links.");
	}
	assertContainedFile(root, realpathSync(target), lstatSync(target));
	return readFileSync(target);
}
/** Asynchronously read a registered file without blocking the event loop or following symlinks.
* @param workspace - Owning workspace directory.
* @param path - Workspace-relative material file path.
* @returns Contained file bytes up to 20 MB.
*/
async function materialBytesAsync(workspace, path) {
	const parts = splitMaterialPath(path), root = await realpath(workspace);
	let target = root;
	for (const part of parts) {
		target = join(target, part);
		if ((await lstat(target)).isSymbolicLink()) throw new Error("Material paths cannot contain symbolic links.");
	}
	assertContainedFile(root, await realpath(target), await lstat(target));
	return readFile(target);
}
/** Project existing textbook transport shapes from their entity tables. */
var TextbookRecords = class {
	db;
	workspace;
	artifacts = /* @__PURE__ */ new Map();
	/** Discard decoded artifacts after the owning database connection observes a change. */
	clearReadCache() {
		this.artifacts.clear();
	}
	constructor(db, workspace) {
		this.db = db;
		this.workspace = workspace;
		db.exec("CREATE TABLE IF NOT EXISTS textbook_review_ledger (singleton INTEGER PRIMARY KEY CHECK(singleton = 1), body TEXT NOT NULL CHECK(json_valid(body))) STRICT");
	}
	read(path) {
		if (path === ".study/textbooks/.review/ledger.json") {
			const row = this.db.prepare("SELECT body FROM textbook_review_ledger WHERE singleton=1").get();
			if (row) return JSON.parse(String(row.body));
			try {
				return JSON.parse(materialBytes(this.workspace, path).toString("utf8"));
			} catch {
				return;
			}
		}
		const artifact = /^\.study\/textbooks\/([^/]+)\/(?:processing|reviews)\/.+\.json$/u.exec(path);
		if (artifact) {
			const bookId = artifact[1];
			let entries = this.artifacts.get(bookId);
			if (!entries) {
				entries = /* @__PURE__ */ new Map();
				for (const row of this.db.prepare("SELECT artifacts_json FROM textbook_jobs WHERE book_id=? AND artifacts_json<>'{}' ORDER BY created_at DESC").all(bookId)) for (const [key, value] of Object.entries(JSON.parse(String(row.artifacts_json)))) if (!entries.has(key)) entries.set(key, value);
				this.artifacts.set(bookId, entries);
			}
			return entries.get(path);
		}
		const match = /^\.study\/textbooks\/([^/]+)\/(book|knowledge|processing)\.json$/u.exec(path);
		if (match) {
			const book = this.db.prepare("SELECT * FROM books WHERE book_id=?").get(match[1]);
			if (!book) return void 0;
			if (match[2] === "book") return bookSchema.parse({
				...object(book.metadata_json),
				format: 1,
				id: book.book_id,
				title: book.title,
				subject: book.subject,
				expectedPages: book.expected_pages,
				revision: book.row_revision
			});
			if (match[2] === "knowledge") return book.index_json ? knowledgeIndexSchema.parse(JSON.parse(String(book.index_json))) : void 0;
			const job = this.db.prepare("SELECT checkpoint_json FROM textbook_jobs WHERE book_id=? AND kind='index' ORDER BY created_at DESC, rowid DESC LIMIT 1").get(match[1]);
			return job ? processingSchema.parse(JSON.parse(String(job.checkpoint_json))) : void 0;
		}
		const page = /^\.study\/textbooks\/([^/]+)\/pages\/([^/]+)\/page\.json$/u.exec(path);
		if (!page) return void 0;
		const row = this.db.prepare("SELECT * FROM pages WHERE book_id=? AND page_id=?").get(page[1], page[2]);
		if (!row) return void 0;
		const original = this.db.prepare("SELECT * FROM files WHERE file_id=?").get(row.original_file_id);
		return pageSchema$1.parse({
			...object(row.metadata_json),
			format: 1,
			id: row.page_id,
			bookId: row.book_id,
			position: row.position,
			printedPage: row.printed_page,
			original: original.relative_path,
			sha256: original.sha256,
			mediaType: original.media_type,
			revision: row.row_revision,
			excluded: !!row.excluded,
			...row.duplicate_of ? { duplicateOf: row.duplicate_of } : {}
		});
	}
	register(path, mediaType) {
		const bytes = materialBytes(this.workspace, path), digest = hash$6(bytes), id = hash$6(path);
		const prior = this.db.prepare("SELECT * FROM files WHERE file_id=?").get(id);
		if (!prior) this.db.prepare("INSERT INTO files VALUES(?,?,?,?,?,?)").run(id, path, digest, bytes.length, mediaType, Date.now());
		else if (prior.sha256 !== digest || prior.byte_length !== bytes.length) this.db.prepare("UPDATE files SET sha256=?,byte_length=? WHERE file_id=?").run(digest, bytes.length, id);
		return id;
	}
	write(path, raw) {
		if (path === ".study/textbooks/.review/ledger.json") {
			this.db.prepare("INSERT INTO textbook_review_ledger(singleton,body) VALUES(1,?) ON CONFLICT(singleton) DO UPDATE SET body=excluded.body").run(json$3(raw));
			return;
		}
		const artifact = /^\.study\/textbooks\/([a-zA-Z0-9_-]+)\/(processing\/([a-zA-Z0-9_-]+)|reviews)\/[a-zA-Z0-9_.-]+\.json$/u.exec(path);
		if (artifact) {
			const job = artifact[3] ? `${artifact[1]}:${artifact[3]}` : this.db.prepare("SELECT job_id FROM textbook_jobs WHERE book_id=? AND kind='index' ORDER BY created_at DESC,rowid DESC LIMIT 1").get(artifact[1])?.job_id;
			if (!job || !this.db.prepare("UPDATE textbook_jobs SET artifacts_json=json_set(artifacts_json,?,json(?)) WHERE job_id=? AND book_id=?").run(`$."${path}"`, json$3(raw), job, artifact[1]).changes) throw new Error("Unknown textbook processing task.");
			return;
		}
		if (path.endsWith("/book.json")) {
			const book = bookSchema.parse(raw);
			if (path !== `.study/textbooks/${book.id}/book.json`) throw new Error("Textbook path and identity differ.");
			const { id, title, subject, expectedPages, revision, format: _format, ...metadata } = book;
			this.db.prepare("INSERT INTO books(book_id,title,subject,expected_pages,row_revision,created_at,metadata_json) VALUES(?,?,?,?,?,?,?) ON CONFLICT(book_id) DO UPDATE SET title=excluded.title,subject=excluded.subject,expected_pages=excluded.expected_pages,row_revision=excluded.row_revision,metadata_json=excluded.metadata_json").run(id, title, subject, expectedPages, revision, Date.now(), json$3(metadata));
			return;
		}
		if (path.endsWith("/page.json")) {
			const page = pageSchema$1.parse(raw);
			const directory = `.study/textbooks/${page.bookId}/pages/${page.id}/`;
			if (path !== `${directory}page.json`) throw new Error("Page path and identity differ.");
			if ([page.original, ...[page.content, page.candidate].flatMap((content) => content ? [content.path, ...content.assets.map((asset) => asset.path)] : [])].some((path) => !path.startsWith(directory) || !/^[a-zA-Z0-9_./-]+$/u.test(path) || path.split("/").some((part) => !part || part === "." || part === ".."))) throw new Error("Page material must belong to its page.");
			const original = this.register(page.original, page.mediaType);
			if (this.db.prepare("SELECT sha256 FROM files WHERE file_id=?").get(original)?.sha256 !== page.sha256) throw new Error("Original photo hash differs.");
			const current = page.content ? this.register(page.content.path, "text/markdown") : null;
			const confirmed = page.status === "confirmed" ? page.updatedAt : null;
			const { id, bookId, position, printedPage, original: _original, sha256: _sha, mediaType: _media, revision, excluded, duplicateOf, format: _format, ...metadata } = page;
			this.db.prepare("INSERT INTO pages(page_id,book_id,position,printed_page,original_file_id,excluded,duplicate_of,markdown_file_id,confirmed_at,row_revision,created_at,metadata_json) VALUES(?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(page_id) DO UPDATE SET position=excluded.position,printed_page=excluded.printed_page,excluded=excluded.excluded,duplicate_of=excluded.duplicate_of,markdown_file_id=excluded.markdown_file_id,confirmed_at=excluded.confirmed_at,row_revision=excluded.row_revision,metadata_json=excluded.metadata_json").run(id, bookId, position, printedPage, original, excluded ? 1 : 0, duplicateOf ?? null, current, confirmed, revision, page.updatedAt, json$3(metadata));
			this.db.prepare("DELETE FROM page_assets WHERE page_id=?").run(id);
			for (const [index, asset] of (page.content?.assets ?? []).entries()) this.db.prepare("INSERT INTO page_assets VALUES(?,?,?,?)").run(id, index + 1, this.register(asset.path, "image/png"), json$3(asset));
			if (page.job) {
				const state = page.excluded || page.status === "received" ? "cancelled" : page.status === "queued" ? "queued" : page.status === "parsing" ? "running" : page.status === "failed" ? "failed" : "succeeded";
				this.db.prepare("INSERT INTO textbook_jobs(job_id,book_id,page_id,kind,request_key,input_hash,base_revision,model_json,state,created_at,updated_at) VALUES(?,?,?,'parse',?,?,?,?,?,?,?) ON CONFLICT(job_id) DO UPDATE SET model_json=excluded.model_json,state=excluded.state,updated_at=excluded.updated_at").run(`${bookId}:${page.job.id}`, bookId, id, page.job.id, page.sha256, revision, json$3(page.job.model), state, page.updatedAt, page.updatedAt);
			}
			return;
		}
		if (path.endsWith("/processing.json")) {
			const job = processingSchema.parse(raw), book = this.db.prepare("SELECT row_revision FROM books WHERE book_id=?").get(job.bookId);
			if (!book || path !== `.study/textbooks/${job.bookId}/processing.json`) throw new Error("Unknown processing book.");
			const state = job.state === "queued" ? "queued" : [
				"reviewing",
				"generating",
				"checking"
			].includes(job.state) ? "running" : job.state === "ready" ? "succeeded" : job.state === "uncertain" ? "uncertain" : "failed";
			this.db.prepare("UPDATE textbook_jobs SET state='failed' WHERE book_id=? AND kind='index' AND job_id<>? AND state IN ('queued','running')").run(job.bookId, `${job.bookId}:${job.id}`);
			this.db.prepare("INSERT INTO textbook_jobs(job_id,book_id,kind,request_key,input_hash,base_revision,model_json,state,checkpoint_json,created_at,updated_at) VALUES(?,?,'index',?,?,?,?,?,?,?,?) ON CONFLICT(job_id) DO UPDATE SET model_json=excluded.model_json,state=excluded.state,checkpoint_json=excluded.checkpoint_json,updated_at=excluded.updated_at").run(`${job.bookId}:${job.id}`, job.bookId, job.id, hash$6(job.sourceKey ?? job.id), book.row_revision, json$3(job.model), state, json$3(job), job.updatedAt, job.updatedAt);
			return;
		}
		const index = knowledgeIndexSchema.parse(raw);
		if (path !== `.study/textbooks/${index.bookId}/knowledge.json`) throw new Error("Unknown directory book.");
		for (const page of index.pages) if (this.db.prepare("SELECT files.sha256 FROM pages JOIN files ON files.file_id=pages.markdown_file_id WHERE book_id=? AND page_id=? AND excluded=0").get(index.bookId, page.id)?.sha256 !== page.contentSha256 || hash$6(materialBytes(this.workspace, page.contentPath)) !== page.contentSha256) throw new Error("Directory requires current confirmed Markdown.");
		this.db.prepare("DELETE FROM chapter_pages WHERE book_id=?").run(index.bookId);
		this.db.prepare("UPDATE chapters SET retired_at=? WHERE book_id=?").run(Date.now(), index.bookId);
		for (const [position, chapter] of index.lessons.entries()) {
			const id = `${index.bookId}:${chapter.id}`;
			this.db.prepare("INSERT INTO chapters VALUES(?,?,?,?,?,?,NULL) ON CONFLICT(chapter_id) DO UPDATE SET title=excluded.title,unit_title=excluded.unit_title,position=excluded.position,supplemental=excluded.supplemental,retired_at=NULL").run(id, index.bookId, chapter.title, chapter.unit, position + 1, chapter.supplemental ? 1 : 0);
			for (const [pagePosition, page] of chapter.pageIds.entries()) this.db.prepare("INSERT INTO chapter_pages VALUES(?,?,?,?)").run(index.bookId, id, page, pagePosition + 1);
		}
		this.db.prepare("UPDATE books SET directory_revision=directory_revision+1,directory_hash=?,index_json=? WHERE book_id=?").run(index.review.candidateSha256, json$3(index), index.bookId);
	}
};
//#endregion
//#region lib/types/student/records/documents.js
/** Project textbook metadata records. */
var StudentDocuments = class {
	db;
	textbooks;
	constructor(db, workspace) {
		this.db = db;
		this.textbooks = new TextbookRecords(db, workspace);
	}
	read(path) {
		if (path.startsWith(".study/textbooks/")) return this.textbooks.read(path);
	}
	write(path, raw) {
		if (path.startsWith(".study/textbooks/")) return this.textbooks.write(path, raw);
		throw new Error("This path is not a Student textbook record.");
	}
};
//#endregion
//#region lib/types/student/mistakes/store.js
const hash$5 = (bytes) => createHash("sha256").update(bytes).digest("hex");
/** Source paths depend only on host-generated IDs, never filenames or labels. */
const workbookPhotoPath = (id) => ".study/workbook-sources/" + textbookId.parse(id) + "/original";
/** Used only by the owning StudentRecordStore connection. */
var MistakeStore = class {
	db;
	workspace;
	previews = /* @__PURE__ */ new Map();
	constructor(db, workspace) {
		this.db = db;
		this.workspace = workspace;
		db.exec("CREATE TABLE IF NOT EXISTS mistake_link_revisions (key TEXT PRIMARY KEY, current_revision INTEGER NOT NULL, prior_json TEXT NOT NULL) STRICT");
		db.exec("CREATE TABLE IF NOT EXISTS mistake_current (key TEXT PRIMARY KEY, revision INTEGER NOT NULL, operation_id TEXT NOT NULL, operation_hash TEXT NOT NULL, body TEXT) STRICT; CREATE INDEX IF NOT EXISTS idx_mistake_current_revision ON mistake_current(revision); CREATE TABLE IF NOT EXISTS mistake_clock (id INTEGER PRIMARY KEY CHECK(id=1), value INTEGER NOT NULL) STRICT; INSERT OR IGNORE INTO mistake_clock VALUES(1,0)");
	}
	decode(row) {
		return {
			key: String(row.key),
			revision: Number(row.revision),
			operationId: String(row.operation_id),
			value: row.body === null ? null : String(row.key).startsWith("batch/") ? captureSchema.parse(JSON.parse(String(row.body))) : mistakeSchema.parse(JSON.parse(String(row.body)))
		};
	}
	row(key) {
		const row = this.db.prepare("SELECT * FROM mistake_current WHERE key=?").get(key);
		return row ? this.decode(row) : void 0;
	}
	batch(id) {
		const row = this.row("batch/" + textbookId.parse(id));
		if (!row?.value) missing();
		return captureSchema.parse(row.value);
	}
	questions(batchId) {
		const rows = this.db.prepare("SELECT * FROM mistake_current WHERE key LIKE 'question/%' AND body IS NOT NULL").all();
		const out = [];
		for (const row of rows) {
			const value = this.decode(row).value;
			if (value && "stem" in value && (!batchId || value.batchId === batchId)) out.push(value);
		}
		return out;
	}
	/** Read current questions and revisions together for profile counts and practice eligibility. */
	questionsWithRevision() {
		const history = new Map(this.db.prepare("SELECT * FROM mistake_link_revisions").all().map((row) => [row.key, row]));
		return this.db.prepare("SELECT * FROM mistake_current WHERE key LIKE 'question/%' AND body IS NOT NULL").all().map((row) => this.decode(row)).flatMap((decoded) => {
			const prior = history.get(decoded.key);
			return decoded.value && "stem" in decoded.value ? [{
				question: decoded.value,
				revision: decoded.revision,
				...prior?.current_revision === decoded.revision ? { equivalentRevisions: JSON.parse(String(prior.prior_json)) } : {}
			}] : [];
		});
	}
	trackLinks(key, old, revision, value) {
		if (!key.startsWith("question/") || !old?.body) return;
		const prior = this.db.prepare("SELECT * FROM mistake_link_revisions WHERE key=?").get(key);
		this.db.prepare("DELETE FROM mistake_link_revisions WHERE key=?").run(key);
		if (!value || !("stem" in value) || !value.confirmed) return;
		const before = mistakeSchema.parse(JSON.parse(String(old.body)));
		if (!isDeepStrictEqual({
			...before,
			links: []
		}, {
			...value,
			links: []
		})) return;
		const revisions = prior && prior.current_revision === old.revision ? JSON.parse(String(prior.prior_json)) : [];
		this.db.prepare("INSERT INTO mistake_link_revisions VALUES(?,?,?)").run(key, revision, JSON.stringify([...revisions, Number(old.revision)]));
	}
	/** Only model submissions hash the question itself; human saves hash their complete command. */
	recognitionCandidates(batchId) {
		return this.questions(batchId).map((question) => {
			const row = this.db.prepare("SELECT * FROM mistake_current WHERE key=?").get("question/" + question.id);
			if (question.confirmed || row.operation_hash !== hash$5(JSON.stringify(question))) throw new TextbookError("conflict", "已有人工核对内容，请继续核对或手动补题；重新识别需新建录入");
			return {
				key: String(row.key),
				revision: Number(row.revision)
			};
		});
	}
	batches() {
		const rows = this.db.prepare("SELECT * FROM mistake_current WHERE key LIKE 'batch/%' AND body IS NOT NULL").all();
		const out = [];
		for (const row of rows) {
			const value = this.decode(row).value;
			if (value && "pages" in value) out.push(value);
		}
		return out;
	}
	changes(after) {
		const all = this.db.prepare("SELECT * FROM mistake_current WHERE revision>? ORDER BY revision LIMIT 201").all(after), rows = all.slice(0, 200).map((row) => this.decode(row));
		return {
			rows,
			cursor: rows.at(-1)?.revision ?? after,
			more: all.length > 200
		};
	}
	/** One transaction covers the latest content and the retry receipt, never old content. */
	write(key, revision, operationId, input, change) {
		this.db.exec("BEGIN IMMEDIATE");
		try {
			const old = this.db.prepare("SELECT * FROM mistake_current WHERE key=?").get(key), fingerprint = hash$5(JSON.stringify(input));
			if (old?.operation_id === operationId) {
				if (old.operation_hash !== fingerprint) throw new TextbookError("conflict", "相同请求不能修改内容");
				this.db.exec("COMMIT");
				return this.decode(old);
			}
			if ((Number(old?.revision) || 0) !== revision || old?.body === null) throw new TextbookError("conflict", "资料已有更新，请同步后核对再保存");
			const value = change();
			this.db.exec("UPDATE mistake_clock SET value=value+1 WHERE id=1");
			const next = Number(this.db.prepare("SELECT value FROM mistake_clock WHERE id=1").get().value);
			this.trackLinks(key, old, next, value);
			this.db.prepare("INSERT INTO mistake_current VALUES(?,?,?,?,?) ON CONFLICT(key) DO UPDATE SET revision=excluded.revision,operation_id=excluded.operation_id,operation_hash=excluded.operation_hash,body=excluded.body").run(key, next, operationId, fingerprint, value === null ? null : JSON.stringify(value));
			this.db.exec("COMMIT");
			return this.row(key);
		} catch (error) {
			this.db.exec("ROLLBACK");
			throw error;
		}
	}
	/** Write a source-owned mistake projection inside the caller's existing SQLite transaction. */
	writeSourceInTransaction(key, operationId, input, value) {
		const fingerprint = hash$5(JSON.stringify(input));
		const old = this.db.prepare("SELECT * FROM mistake_current WHERE key=?").get(key);
		if (old?.operation_id === operationId) {
			if (old.operation_hash !== fingerprint) throw new TextbookError("conflict", "相同来源请求不能更改内容");
			return this.decode(old);
		}
		this.db.exec("UPDATE mistake_clock SET value=value+1 WHERE id=1");
		const revision = Number(this.db.prepare("SELECT value FROM mistake_clock WHERE id=1").get().value);
		this.trackLinks(key, old, revision, value);
		this.db.prepare("INSERT INTO mistake_current VALUES(?,?,?,?,?) ON CONFLICT(key) DO UPDATE SET revision=excluded.revision,operation_id=excluded.operation_id,operation_hash=excluded.operation_hash,body=excluded.body").run(key, revision, operationId, fingerprint, value === null ? null : JSON.stringify(value));
		return this.row(key);
	}
	/** Close a reviewed intake or remove an empty one, checking current content in the write transaction.
	* @param command - Revision-checked close or empty cleanup request.
	* @returns The resulting current row, including the deletion marker for empty intakes.
	*/
	endIntake(command) {
		const result = this.write("batch/" + command.id, command.revision, command.operationId, command, () => {
			const batch = this.batch(command.id), questions = this.questions(batch.id);
			if (batch.schoolPaper) throw new TextbookError("conflict", "学校试卷请在原卷核对");
			if (command.action === "clean-empty") {
				if (batch.pages.length || questions.length) throw new TextbookError("conflict", "录入已有照片或题目，请刷新后继续核对");
				return null;
			}
			if (batch.pages.some((page) => page.state === "running") || questions.some((q) => !q.confirmed)) throw new TextbookError("conflict", "请先完成识别并核对本次录入的全部候选");
			return {
				...batch,
				closed: true
			};
		});
		if (command.action === "finish") this.cleanup(command.id);
		return this.row(result.key);
	}
	path(batchId, pageId) {
		return `.study/mistake-sources/${textbookId.parse(batchId)}/pages/${textbookId.parse(pageId)}/original`;
	}
	image(batchId, pageId) {
		const page = this.batch(batchId).pages.find((p) => p.id === pageId);
		if (!page) missing();
		const bytes = materialBytes(this.workspace, this.path(batchId, pageId));
		if (hash$5(bytes) !== page.sha256) throw new TextbookError("conflict", "来源照片已改变，请重新录入");
		return {
			bytes,
			mediaType: page.mediaType
		};
	}
	/** Asynchronously read an intake original photo without blocking the event loop. */
	async imageAsync(batchId, pageId) {
		const page = this.batch(batchId).pages.find((p) => p.id === pageId);
		if (!page) missing();
		const bytes = await materialBytesAsync(this.workspace, this.path(batchId, pageId));
		if (hash$5(bytes) !== page.sha256) throw new TextbookError("conflict", "来源照片已改变，请重新录入");
		return {
			bytes,
			mediaType: page.mediaType
		};
	}
	/** Share bounded, orientation-correct previews without persisting another source image.
	* @param batchId - Owning intake identity.
	* @param pageId - Retained source identity.
	* @param sha256 - Source digest observed by the reader.
	* @returns A WebP preview; missing or changed originals reject even on cache hits.
	*/
	async preview(batchId, pageId, sha256) {
		const page = this.batch(batchId).pages.find((p) => p.id === pageId);
		if (!page) missing();
		if (page.sha256 !== sha256) throw new TextbookError("conflict", "来源照片已更新，请刷新后重试");
		const key = `${batchId}/${pageId}/${sha256}`;
		const cached = this.previews.get(key);
		const filePath = join(this.workspace, this.path(batchId, pageId));
		const info = await lstat(filePath, { bigint: true }).catch(() => void 0);
		if (cached && info && info.isFile() && !info.isSymbolicLink() && info.size === cached.size && info.mtimeNs === cached.mtimeNs && info.ctimeNs === cached.ctimeNs && info.ino === cached.ino) {
			this.previews.delete(key);
			this.previews.set(key, cached);
			return cached.promise;
		}
		const { bytes } = await this.imageAsync(batchId, pageId);
		const latestInfo = await lstat(filePath, { bigint: true });
		const promise = sharp(bytes, { limitInputPixels: 6e7 }).rotate().resize({
			width: 720,
			height: 960,
			fit: "inside",
			withoutEnlargement: true
		}).webp({ quality: 65 }).toBuffer().then((buffer) => {
			if (buffer.length > 524288) throw new TextbookError("invalid", "预览图片过大，请打开原题查看");
			return buffer;
		}).catch((error) => {
			this.previews.delete(key);
			throw error;
		});
		this.previews.set(key, {
			promise,
			size: latestInfo.size,
			mtimeNs: latestInfo.mtimeNs,
			ctimeNs: latestInfo.ctimeNs,
			ino: latestInfo.ino
		});
		while (this.previews.size > 96) this.previews.delete(this.previews.keys().next().value);
		return promise;
	}
	/** Replace untouched recognition candidates and mark every page ready in the same transaction. */
	completeRecognition(batchId, requestId, candidates, previous) {
		this.db.exec("BEGIN IMMEDIATE");
		try {
			const batch = this.batch(batchId), current = this.questions(batchId);
			if (batch.closed || batch.pages.some((page) => page.requestId !== requestId || page.state !== "running")) throw new TextbookError("conflict", "试卷已变化，请刷新后重试");
			if (current.length !== previous.length || current.some((q) => q.confirmed || !previous.some((row) => row.key === "question/" + q.id && row.revision === this.row(row.key)?.revision))) throw new TextbookError("conflict", "题目已被编辑，已保留核对内容；请刷新后手动补题");
			for (const row of previous) this.replace(row.key, null);
			for (const q of candidates) {
				this.db.exec("UPDATE mistake_clock SET value=value+1 WHERE id=1");
				const revision = Number(this.db.prepare("SELECT value FROM mistake_clock WHERE id=1").get().value);
				this.db.prepare("INSERT INTO mistake_current VALUES(?,?,?,?,?)").run("question/" + q.id, revision, requestId, hash$5(JSON.stringify(q)), JSON.stringify(q));
			}
			this.replace("batch/" + batchId, {
				...batch,
				pages: batch.pages.map((page) => ({
					...page,
					state: "ready",
					error: ""
				}))
			});
			this.db.exec("COMMIT");
		} catch (error) {
			this.db.exec("ROLLBACK");
			throw error;
		}
	}
	assertUploadAllowed(batch, pageId, fingerprint) {
		const prior = batch.pages.find((p) => p.id === pageId);
		if (prior) {
			if (prior.sha256 !== fingerprint) throw new TextbookError("conflict", "这张照片已存在，请使用新的照片编号");
			return "duplicate";
		}
		if (batch.pages.some((page) => page.state === "running")) throw new TextbookError("conflict", "整份试卷正在识别，请完成后再补拍并重新识别");
		if (batch.closed || batch.pages.length >= 40) throw new TextbookError("invalid", "录入已完成或超过 40 张照片，请新建录入");
		return "ok";
	}
	/** Photo bytes are durable before their metadata becomes visible; repeated uploads reuse their page. */
	async upload(batchId, pageId, bytes) {
		const fingerprint = hash$5(bytes);
		if (this.assertUploadAllowed(this.batch(batchId), pageId, fingerprint) === "duplicate") return this.row("batch/" + batchId);
		const page = await this.storePhoto(this.path(batchId, pageId), pageId, bytes);
		const currentRow = this.row("batch/" + batchId);
		if (!currentRow?.value) missing();
		if (this.assertUploadAllowed(captureSchema.parse(currentRow.value), pageId, fingerprint) === "duplicate") return currentRow;
		return this.write("batch/" + batchId, currentRow.revision, "upload-" + pageId, {
			pageId,
			fingerprint
		}, () => {
			const latest = this.batch(batchId);
			if (this.assertUploadAllowed(latest, pageId, fingerprint) === "duplicate") return latest;
			return {
				...latest,
				pages: [...latest.pages, page]
			};
		});
	}
	/** Retain an independent source for a workbook or a linked mistake before publishing metadata. */
	async retainPhoto(pageId, bytes, mistakeBatch) {
		const path = mistakeBatch ? this.path(mistakeBatch, pageId) : workbookPhotoPath(pageId);
		return this.storePhoto(path, pageId, bytes);
	}
	async storePhoto(path, pageId, bytes) {
		const fingerprint = hash$5(bytes);
		if (!bytes.length || bytes.length > 20971520) throw new TextbookError("invalid", "请选择 20 MB 以内的照片");
		const image = sharp(bytes, { limitInputPixels: 6e7 }), metadata = await image.metadata();
		if (![
			"jpeg",
			"png",
			"webp"
		].includes(metadata.format ?? "")) throw new TextbookError("invalid", "请选择 JPEG、PNG 或 WebP 照片");
		await image.clone().resize({
			width: 1,
			height: 1
		}).toBuffer();
		const parts = path.split("/");
		let directory = this.workspace;
		for (const part of parts.slice(0, -1)) {
			directory = join(directory, part);
			if ((await lstat(directory).catch(() => void 0))?.isSymbolicLink()) throw new TextbookError("invalid", "资料目录不能是符号链接");
			await mkdir(directory, { recursive: true });
		}
		const target = join(this.workspace, path), temp = target + ".upload";
		for (const p of [target, temp]) if ((await lstat(p).catch(() => void 0))?.isSymbolicLink()) throw new TextbookError("invalid", "资料文件不能是符号链接");
		await writeFile(temp, bytes, {
			mode: 384,
			flush: true
		});
		await rename(temp, target);
		const rotated = [
			5,
			6,
			7,
			8
		].includes(metadata.orientation ?? 1);
		return {
			id: pageId,
			sha256: fingerprint,
			mediaType: metadata.format === "jpeg" ? "image/jpeg" : metadata.format === "png" ? "image/png" : "image/webp",
			width: rotated ? metadata.height : metadata.width,
			height: rotated ? metadata.width : metadata.height,
			state: "received",
			error: "",
			requestId: ""
		};
	}
	/** Prune metadata first; an interrupted file removal is retried on the next read. */
	cleanup(batchId, preloadedQuestions) {
		const row = this.row("batch/" + textbookId.parse(batchId));
		if (!row) return;
		const batch = row.value ? captureSchema.parse(row.value) : null;
		if (batch && (!batch.closed || batch.schoolPaper)) return;
		let currentBatch = batch;
		if (batch) {
			const initialQuestions = preloadedQuestions ?? this.questions(batchId);
			const hasDraft = initialQuestions.some((q) => !q.confirmed);
			const confirmedQuestions = hasDraft ? initialQuestions.filter((q) => q.confirmed) : initialQuestions;
			const hasStructuredSource = confirmedQuestions.some((q) => q.examSource?.attemptId === batchId);
			const usedPages = new Set(confirmedQuestions.flatMap((q) => q.regions.map((r) => r.pageId)));
			const nextPages = batch.pages.filter((page) => usedPages.has(page.id)).map((page) => ({
				...page,
				state: "ready",
				error: "",
				requestId: ""
			}));
			const batchNeedsUpdate = JSON.stringify(nextPages) !== JSON.stringify(batch.pages) || !nextPages.length && !hasStructuredSource;
			if (hasDraft || batchNeedsUpdate) {
				this.db.exec("BEGIN IMMEDIATE");
				try {
					const fresh = this.row(row.key);
					const latestBatch = fresh?.value ? captureSchema.parse(fresh.value) : null;
					if (latestBatch?.closed) {
						const latestQuestions = this.questions(batchId);
						for (const q of latestQuestions.filter((q) => !q.confirmed)) this.replace("question/" + q.id, null);
						const retained = latestQuestions.filter((q) => q.confirmed);
						const hasStructured = retained.some((q) => q.examSource?.attemptId === batchId);
						const used = new Set(retained.flatMap((q) => q.regions.map((r) => r.pageId)));
						const pages = latestBatch.pages.filter((page) => used.has(page.id)).map((page) => ({
							...page,
							state: "ready",
							error: "",
							requestId: ""
						}));
						if (JSON.stringify(pages) !== JSON.stringify(latestBatch.pages) || !pages.length && !hasStructured) {
							currentBatch = pages.length || hasStructured ? {
								...latestBatch,
								pages
							} : null;
							this.replace(row.key, currentBatch);
						} else currentBatch = latestBatch;
					} else currentBatch = latestBatch;
					this.db.exec("COMMIT");
				} catch (error) {
					this.db.exec("ROLLBACK");
					throw error;
				}
			}
		}
		const used = new Set(currentBatch ? currentBatch.pages.map((page) => page.id) : []);
		for (const key of this.previews.keys()) if (key.startsWith(batchId + "/") && !used.has(key.split("/")[1])) this.previews.delete(key);
		const parts = [
			".study",
			"mistake-sources",
			batchId,
			"pages"
		];
		let root = this.workspace;
		for (const part of parts) {
			root = join(root, part);
			const info = lstatSync(root, { throwIfNoEntry: false });
			if (!info) return;
			if (!info.isDirectory() || info.isSymbolicLink()) throw new TextbookError("invalid", "资料目录不能是符号链接");
		}
		for (const item of readdirSync(root, { withFileTypes: true })) if (!used.has(item.name) && textbookId.safeParse(item.name).success) rmSync(join(root, item.name), {
			recursive: true,
			force: true
		});
	}
	/** Internal cleanup advances the cursor while preserving the client's last retry receipt. */
	replace(key, value) {
		this.db.exec("UPDATE mistake_clock SET value=value+1 WHERE id=1");
		this.db.prepare("UPDATE mistake_current SET revision=(SELECT value FROM mistake_clock WHERE id=1),body=? WHERE key=?").run(value ? JSON.stringify(value) : null, key);
	}
	recover() {
		const byBatch = /* @__PURE__ */ new Map();
		for (const q of this.questions()) {
			const list = byBatch.get(q.batchId);
			if (list) list.push(q);
			else byBatch.set(q.batchId, [q]);
		}
		for (const row of this.db.prepare("SELECT key FROM mistake_current WHERE key LIKE 'batch/%'").all()) {
			const batchId = String(row.key).slice(6);
			this.cleanup(batchId, byBatch.get(batchId) ?? []);
		}
	}
};
//#endregion
//#region lib/types/student/knowledge/links.js
/** Build page, lesson and concept choices without re-reading source files.
* @param books - Catalog with current content digests; unpublished indices supply page choices only.
* @returns Association choices in textbook and source-page order.
*/
function knowledgeLinks(books) {
	const result = [];
	for (const book of books) for (const page of book.pages) {
		if (page.status !== "confirmed" || !page.hasContent || !page.contentSha256) continue;
		const base = {
			bookId: book.book.id,
			pageId: page.id,
			contentSha256: page.contentSha256
		};
		const label = `${book.book.title} · ${page.printedPage || page.position}`;
		result.push({
			...base,
			label
		});
		if (book.indexState !== "current" || !book.index) continue;
		const index = book.index, lesson = index.lessons.find((item) => item.pageIds.includes(page.id));
		if (!lesson) continue;
		const entry = {
			...base,
			indexSha256: index.review.candidateSha256,
			lessonId: lesson.id
		};
		result.push({
			...entry,
			label: `${label} · ${lesson.title}`.slice(0, 300)
		});
		for (const concept of index.concepts.filter((item) => item.sources.some((source) => source.pageId === page.id && source.lessonId === lesson.id))) result.push({
			...entry,
			conceptId: concept.id,
			label: `${label} · ${lesson.title} · ${concept.name}`.slice(0, 300)
		});
	}
	return result;
}
//#endregion
//#region lib/types/student/knowledge/concepts.js
const mathNames = /* @__PURE__ */ new Map([
	["交换乘数的位置，积不变", "乘法交换律"],
	["交换乘数位置，积不变", "乘法交换律"],
	["交换乘数的位置", "乘法交换律"],
	["调换乘数位置，积不变", "乘法交换律"],
	["求两个数量相差多少", "求两个数量的差"],
	["求两数相差多少", "求两个数量的差"],
	["用线段图表示数量比较", "用线段图表示数量比较关系"],
	["相同加数的连加与乘法", "相同加数连加与乘法"],
	["分类的标准", "分类标准"],
	["已知较大数和相差数求较小数", "求比一个数少几的数"],
	["已知较小数和相差数求较大数", "求比一个数多几的数"],
	["用乘法求相同数量的总数", "用乘法求总数"],
	["用乘法求相同各组的总数", "用乘法求总数"]
]);
const sharedMathSkills = /* @__PURE__ */ new Set([
	...mathNames.values(),
	"用减法求剩余",
	"退位减法",
	"两位数减两位数的退位减法",
	"两位数加两位数的进位加法",
	"加减混合运算的竖式计算",
	"相同加数连加",
	"乘法的意义",
	"乘法算式的读法",
	"一个数与0相乘",
	"几个3相减",
	"分类标准与分类结果",
	"逐层分类",
	"幻方",
	...Array.from({ length: 9 }, (_, i) => `${i + 1}的乘法口诀`)
]);
function conceptName(subject, name) {
	const text = name.normalize("NFC").trim().replace(/\s+/gu, " ");
	return subject === "math" ? mathNames.get(text) ?? text : text;
}
function conceptGroup(subject, item) {
	const name = conceptName(subject, item.name);
	return JSON.stringify(subject === "math" && sharedMathSkills.has(name) ? [name] : [
		name,
		item.definition,
		[...new Set(item.sources.map((s) => s.lessonId))].sort()
	]);
}
/** Merge proven aliases across lessons and identical definitions within a lesson.
* Keep every source and redirect all edges before independent review. */
function consolidateConcepts(subject, input, digest, separate = /* @__PURE__ */ new Set()) {
	const groups = /* @__PURE__ */ new Map();
	for (const item of input) {
		const key = separate.has(item.id) ? JSON.stringify([
			"separate",
			item.name,
			item.definition,
			item.sources.map((s) => s.pageId).sort(),
			item.id
		]) : conceptGroup(subject, item);
		const group = groups.get(key) ?? [];
		group.push(item);
		groups.set(key, group);
	}
	const redirects = /* @__PURE__ */ new Map(), result = [];
	for (const [key, group] of groups) {
		const first = group[0], sources = [...new Map(group.flatMap((c) => c.sources).map((s) => [s.pageId, s])).values()];
		if (sources.length > 100) throw new Error("Too many sources for one knowledge concept");
		const id = "skill-" + digest(key).slice(0, 32);
		for (const item of group) redirects.set(item.id, id);
		result.push({
			...first,
			id,
			name: separate.has(first.id) ? first.name : conceptName(subject, first.name),
			sources,
			related: group.flatMap((c) => c.related)
		});
	}
	for (const item of result) item.related = [...new Set(item.related.map((id) => redirects.get(id)).filter((id) => id !== item.id))];
	return result;
}
//#endregion
//#region lib/types/student/knowledge/migration.js
/** Build one translation table per publication. Never match by an ordinal ID alone. */
function catalogLinkMigration(book, previous, next, printed) {
	const choices = knowledgeLinks([{
		book,
		index: next,
		indexState: "current",
		pages: next.pages.map((p) => ({
			id: p.id,
			position: p.position,
			printedPage: printed.get(p.id) ?? "",
			contentSha256: p.contentSha256,
			revision: 1,
			status: "confirmed",
			hasContent: true
		}))
	}]);
	const names = new Map(next.concepts.map((c) => [c.id, conceptName(book.subject, c.name)]));
	return (link) => {
		if (link.bookId !== book.id || link.indexSha256 !== previous.review.candidateSha256 || !link.lessonId) return link;
		const old = previous.pages.find((p) => p.id === link.pageId), page = next.pages.find((p) => p.id === link.pageId);
		if (!old || !page || old.sha256 !== page.sha256 || old.contentSha256 !== link.contentSha256 || page.contentSha256 !== link.contentSha256) return link;
		if (!previous.lessons.some((l) => l.id === link.lessonId && l.pageIds.includes(link.pageId))) return link;
		const matches = choices.filter((c) => c.pageId === link.pageId && c.lessonId);
		if (!link.conceptId) return matches.find((c) => !c.conceptId) ?? link;
		const prior = previous.concepts.find((c) => c.id === link.conceptId && c.sources.some((s) => s.lessonId === link.lessonId && s.pageId === link.pageId));
		if (!prior) return link;
		const targets = matches.filter((c) => c.conceptId && names.get(c.conceptId) === conceptName(book.subject, prior.name));
		if (targets.length > 1) {
			const exact = targets.filter((c) => next.concepts.some((n) => n.id === c.conceptId && n.name === prior.name && n.definition === prior.definition));
			if (exact.length === 1) return exact[0];
		}
		return targets.length === 1 ? targets[0] : link;
	};
}
//#endregion
//#region lib/types/student/knowledge/audio-schema.js
/** Demonstration recordings belong to textbook lessons, independently of learner evidence. */
/** Maximum original size supported by the workspace material reader. */
const MAX_AUDIO_BYTES = 20971520;
/** Validated immutable recording metadata; text is supplied by the person importing it. */
const lessonAudioSchema = z.object({
	id: textbookId,
	bookId: textbookId,
	lessonId: textbookId,
	pageIds: z.array(textbookId).min(1),
	title: z.string().trim().min(1).max(160),
	description: z.string().trim().max(4e3),
	filename: z.string().min(1).max(200),
	path: z.string().min(1).max(400),
	sha256: z.string().regex(/^[a-f0-9]{64}$/u),
	mediaType: z.enum([
		"audio/mp4",
		"audio/mpeg",
		"audio/wav"
	]),
	byteLength: z.number().int().positive().max(MAX_AUDIO_BYTES),
	duration: z.number().positive().max(7200),
	createdAt: z.number().int().nonnegative()
}).strict();
/** Browser upload binds the original to the exact lesson the user selected. */
const audioUploadSchema = z.object({
	bookId: textbookId,
	lessonId: textbookId,
	indexSha256: z.string().regex(/^[a-f0-9]{64}$/u),
	title: z.string().trim().min(1).max(160),
	description: z.string().trim().max(4e3),
	filename: z.string().min(1).max(200).regex(/^[^/\\\0\r\n]+$/u),
	data: z.string().min(1).max(Math.ceil(MAX_AUDIO_BYTES / 3) * 4).regex(/^[A-Za-z0-9+/]*={0,2}$/u)
}).strict();
/** Require the original lesson's pages before using a recording after reindexing. */
function audioBelongsToLesson(audio, lesson) {
	return audio.lessonId === lesson.id && audio.pageIds.length === lesson.pageIds.length && audio.pageIds.every((id, index) => id === lesson.pageIds[index]);
}
//#endregion
//#region lib/types/student/knowledge/transcript.js
const word = z.object({
	start: z.number().nonnegative(),
	end: z.number().positive(),
	text: z.string().trim().min(1).max(80)
}).strict();
const segment = z.object({
	id: textbookId,
	start: z.number().nonnegative(),
	end: z.number().positive(),
	text: z.string().trim().min(1).max(2e3),
	note: z.string().max(600).optional(),
	words: z.array(word).max(200).optional()
}).strict();
const digest = z.string().regex(/^[a-f0-9]{64}$/u);
/** Stored sentence timing stays bound to the exact demonstration recording. */
const transcriptSchema = z.object({
	audioId: textbookId,
	sha256: digest,
	revision: z.number().int().positive(),
	duration: z.number().positive(),
	state: z.enum([
		"draft",
		"reviewed",
		"stale"
	]),
	segments: z.array(segment).min(1).max(500),
	reviewedAt: z.number().nullable()
}).strict().superRefine((value, ctx) => {
	if (new Set(value.segments.map((item) => item.id)).size !== value.segments.length || value.segments.some((item, index) => item.start >= item.end || item.end > value.duration || index > 0 && item.start < value.segments[index - 1].end)) ctx.addIssue({
		code: "custom",
		message: "请按播放顺序填写互不重叠的片段，时间须在音频长度内"
	});
	if (value.segments.some((item) => item.words?.some((entry, index) => entry.start >= entry.end || entry.start < item.start || entry.end > item.end || index > 0 && entry.start < item.words[index - 1].end))) ctx.addIssue({
		code: "custom",
		message: "词级时间须在句内递增且不重叠"
	});
});
const binding = {
	bookId: textbookId,
	audioId: textbookId,
	sha256: digest
};
const write = {
	...binding,
	revision: z.number().int().nonnegative(),
	requestId: textbookId
};
/** Reviewed transcripts can be used for listening and supplied as tutoring context. */
const transcriptCommandSchema = z.discriminatedUnion("action", [
	z.object({
		...binding,
		action: z.literal("read")
	}).strict(),
	z.object({
		...write,
		action: z.literal("generate")
	}).strict(),
	z.object({
		...write,
		action: z.literal("save"),
		segments: z.array(segment).min(1).max(500)
	}).strict(),
	z.object({
		...write,
		action: z.literal("review"),
		revision: z.number().int().positive()
	}).strict()
]);
//#endregion
//#region lib/types/student/knowledge/audio-store.js
const hash$4 = (value) => createHash("sha256").update(value).digest("hex");
/** One connection owns associations; source files remain available to admitted courses after removal. */
var LessonAudioStore = class {
	db;
	workspace;
	constructor(db, workspace) {
		this.db = db;
		this.workspace = workspace;
		db.exec("CREATE TABLE IF NOT EXISTS textbook_audio (id TEXT PRIMARY KEY, book_id TEXT NOT NULL REFERENCES books(book_id), body TEXT NOT NULL CHECK(json_valid(body))) STRICT; CREATE INDEX IF NOT EXISTS textbook_audio_book ON textbook_audio(book_id);");
		db.exec(`CREATE TABLE IF NOT EXISTS learning_transcripts (audio TEXT NOT NULL, revision INTEGER NOT NULL, body TEXT NOT NULL, PRIMARY KEY(audio,revision)) STRICT;
      CREATE TABLE IF NOT EXISTS learning_receipts (id TEXT PRIMARY KEY, hash TEXT NOT NULL, result TEXT NOT NULL) STRICT;`);
	}
	/** List metadata without reading or transferring recordings. */
	list(bookId) {
		return this.db.prepare("SELECT body FROM textbook_audio WHERE book_id=? ORDER BY rowid").all(textbookId.parse(bookId)).map((row) => lessonAudioSchema.parse(JSON.parse(String(row.body))));
	}
	/** Import a decodable audio container; repeated originals in the same lesson reuse their identity. */
	async upload(input, lesson, signal) {
		const bytes = Buffer.from(input.data, "base64");
		if (!bytes.length || bytes.length > 20971520 || bytes.toString("base64") !== input.data) throw new TextbookError("invalid", "音频文件无效或超过 20 MB");
		const extension = input.filename.split(".").at(-1)?.toLowerCase();
		const mediaType = extension === "m4a" ? "audio/mp4" : extension === "mp3" ? "audio/mpeg" : extension === "wav" ? "audio/wav" : void 0;
		if (!mediaType) throw new TextbookError("invalid", "请选择 M4A、MP3 或 WAV 音频");
		const metadata = await parseBuffer(bytes, {
			mimeType: mediaType,
			size: bytes.length
		}, {
			duration: true,
			skipCovers: true
		}).catch(() => {
			throw new TextbookError("invalid", "无法读取音频，请检查文件是否完整");
		});
		const duration = metadata.format.duration;
		signal.throwIfAborted();
		const container = metadata.format.container ?? "";
		if (!duration || !Number.isFinite(duration) || duration > 7200 || metadata.format.hasVideo || !metadata.format.numberOfChannels || !(extension === "m4a" ? /M4A|isom|mp4/iu.test(container) : extension === "wav" ? /WAVE/iu.test(container) : /MPEG/iu.test(container))) throw new TextbookError("invalid", "请选择完整且不超过两小时的音频文件");
		const digest = hash$4(bytes), id = hash$4(JSON.stringify([
			input.bookId,
			lesson.id,
			lesson.pageIds,
			digest
		]));
		const prior = this.list(input.bookId).find((item) => item.id === id);
		if (prior) {
			this.bytes(prior);
			return prior;
		}
		if (this.list(input.bookId).length >= 100) throw new TextbookError("invalid", "每本课本最多保存 100 份示范音频");
		const path = `.study/textbooks/${textbookId.parse(input.bookId)}/audio/${digest}.${extension}`;
		let directory = this.workspace;
		for (const segment of path.split("/").slice(0, -1)) {
			directory = join(directory, segment);
			try {
				await mkdir(directory);
			} catch (error) {
				if (!(error instanceof Error && "code" in error && error.code === "EEXIST")) throw error;
			}
			const stat = await lstat(directory);
			if (!stat.isDirectory() || stat.isSymbolicLink()) throw new TextbookError("invalid", "音频目录必须位于当前学习工作区");
		}
		const temporary = join(directory, randomUUID() + ".tmp");
		await writeFile(temporary, bytes, {
			flag: "wx",
			mode: 384
		});
		try {
			try {
				await link(temporary, join(this.workspace, path));
			} catch (error) {
				if (!(error instanceof Error && "code" in error && error.code === "EEXIST")) throw error;
			}
		} finally {
			await unlink(temporary).catch(() => void 0);
		}
		const recording = lessonAudioSchema.parse({
			id,
			bookId: input.bookId,
			lessonId: lesson.id,
			pageIds: lesson.pageIds,
			title: input.title,
			description: input.description,
			filename: input.filename,
			path,
			sha256: digest,
			mediaType,
			byteLength: bytes.length,
			duration,
			createdAt: Date.now()
		});
		await this.bytesAsync(recording);
		this.db.prepare("INSERT OR IGNORE INTO textbook_audio VALUES(?,?,?)").run(id, input.bookId, JSON.stringify(recording));
		return this.list(input.bookId).find((item) => item.id === id);
	}
	/** Remove a library association; courses retain their original source reference. */
	remove(bookId, id) {
		this.db.prepare("DELETE FROM textbook_audio WHERE book_id=? AND id=?").run(textbookId.parse(bookId), textbookId.parse(id));
	}
	assertAudioPath(recording) {
		if (!recording.path.startsWith(`.study/textbooks/${textbookId.parse(recording.bookId)}/audio/${recording.sha256}.`)) throw new TextbookError("invalid", "音频来源与课本不一致");
	}
	verifyAudioBytes(recording, bytes) {
		if (bytes.length !== recording.byteLength || hash$4(bytes) !== recording.sha256) throw new TextbookError("conflict", "音频原文件已改变，请重新导入");
		return bytes;
	}
	/** Read the exact retained original and reject file replacement or path escape. */
	bytes(recording) {
		this.assertAudioPath(recording);
		return this.verifyAudioBytes(recording, materialBytes(this.workspace, recording.path));
	}
	/** Asynchronously read the exact retained original without blocking the event loop. */
	async bytesAsync(recording) {
		this.assertAudioPath(recording);
		return this.verifyAudioBytes(recording, await materialBytesAsync(this.workspace, recording.path));
	}
	/** Read the latest transcript for this recording, marking a replaced source stale. */
	transcript(audioId, sha256) {
		const row = this.db.prepare("SELECT body FROM learning_transcripts WHERE audio=? ORDER BY revision DESC LIMIT 1").get(audioId);
		if (!row) return;
		const value = transcriptSchema.parse(JSON.parse(String(row.body)));
		return value.sha256 === sha256 ? value : {
			...value,
			state: "stale"
		};
	}
	/** Summarize transcript readiness for catalog rendering without transferring transcript text. */
	transcriptSummary(audioId, sha256) {
		const value = this.transcript(audioId, sha256);
		return value ? {
			state: value.state,
			revision: value.revision,
			segments: value.segments.length
		} : {
			state: "none",
			revision: 0,
			segments: 0
		};
	}
	/** Return a completed request before spending another model call. */
	transcriptReceipt(command) {
		const row = this.db.prepare("SELECT hash, result FROM learning_receipts WHERE id=?").get(hash$4(canonical([
			"transcript",
			command.audioId,
			command.requestId
		])));
		if (!row) return;
		if (row.hash !== hash$4(canonical(command))) throw new Error("同一次操作的内容已改变，请重新打开后重试");
		return transcriptSchema.parse(JSON.parse(String(row.result)));
	}
	/** Write a new transcript revision and its retry receipt together. */
	saveTranscript(command, duration, generated) {
		const id = hash$4(canonical([
			"transcript",
			command.audioId,
			command.requestId
		]));
		const digest = hash$4(canonical(command));
		return runImmediateTransaction(this.db, () => {
			const prior = this.db.prepare("SELECT hash, result FROM learning_receipts WHERE id=?").get(id);
			if (prior && prior.hash !== digest) throw new Error("同一次操作的内容已改变，请刷新后重试");
			const value = prior ? transcriptSchema.parse(JSON.parse(String(prior.result))) : this.writeTranscript(command, duration, generated);
			if (!prior) this.db.prepare("INSERT INTO learning_receipts VALUES(?,?,?)").run(id, digest, JSON.stringify(value));
			return value;
		});
	}
	writeTranscript(command, duration, generated) {
		const current = this.transcript(command.audioId, command.sha256);
		if ((current?.revision ?? 0) !== command.revision) throw new Error("转写已更新，请重新打开后核对");
		if (command.action === "review" && current?.state !== "draft") throw new Error("请先保存转写草稿，再对照音频核对");
		const transcript = transcriptSchema.parse({
			audioId: command.audioId,
			sha256: command.sha256,
			duration,
			revision: command.revision + 1,
			state: command.action === "review" ? "reviewed" : "draft",
			segments: command.action === "generate" ? generated : command.action === "save" ? command.segments : current.segments,
			reviewedAt: command.action === "review" ? Date.now() : null
		});
		this.db.prepare("INSERT INTO learning_transcripts VALUES(?,?,?)").run(transcript.audioId, transcript.revision, JSON.stringify(transcript));
		return transcript;
	}
};
//#endregion
//#region lib/types/student/exams/school-schema.js
/** Unscored school papers preserve separate page transcriptions and parent decisions. */
const text$1 = z.string().max(8e3);
/** One question on an already completed paper. */
const schoolQuestionSchema = z.object({
	id: textbookId,
	number: z.string().max(40),
	stem: text$1,
	answer: text$1,
	reference: text$1,
	responseEvidence: responseEvidenceSchema.optional(),
	parts: responsePartsSchema.optional(),
	regions: z.array(regionSchema).min(1).max(20),
	judgment: z.enum([
		"unknown",
		"wrong",
		"partial",
		"correct",
		"blank"
	])
}).strict();
const page = {
	id: textbookId,
	pageId: textbookId
};
const revision = z.number().int().nonnegative();
const pageIds = z.array(textbookId).min(1).max(40).refine((ids) => new Set(ids).size === ids.length);
/** Reserve the full page order before accepting the first upload. */
const schoolCommandSchema = z.discriminatedUnion("action", [
	z.object({ action: z.literal("list") }).strict(),
	z.object({
		action: z.literal("create"),
		id: textbookId,
		title: captureSchema.shape.title,
		subject: captureSchema.shape.subject,
		date: captureSchema.shape.date,
		pageIds
	}).strict(),
	z.object({
		action: z.literal("adopt"),
		id: textbookId,
		revision,
		pageIds
	}).strict(),
	z.object({
		action: z.literal("upload"),
		...page,
		data: z.string().min(1).max(28e6)
	}).strict(),
	z.object({
		action: z.literal("page"),
		...page
	}).strict(),
	z.object({
		action: z.literal("image"),
		...page
	}).strict(),
	z.object({
		action: z.literal("transcribe"),
		...page,
		revision
	}).strict(),
	z.object({
		action: z.literal("review"),
		...page,
		revision,
		operationId: textbookId,
		questions: z.array(schoolQuestionSchema).max(150)
	}).strict()
]);
z.custom((value) => !!value && typeof value === "object");
//#endregion
//#region lib/types/student/exams/school-store.js
/** School papers own all uploaded pages, including those with no mistakes. */
const hash$3 = (input) => createHash("sha256").update(JSON.stringify(input)).digest("hex");
const stale$1 = () => /* @__PURE__ */ new Error("试卷已变化，请刷新后核对");
const notebookFields = z.object(mistakeSchema.shape).pick({
	reference: true,
	note: true,
	errorTags: true,
	links: true
});
/** The latest revision is current. Older transcriptions and regrades remain available for audit. */
var SchoolPaperStore = class {
	db;
	photos;
	constructor(db, photos) {
		this.db = db;
		this.photos = photos;
		db.exec("CREATE TABLE IF NOT EXISTS school_papers (id TEXT PRIMARY KEY, owner TEXT NOT NULL, manifest TEXT NOT NULL, receipt TEXT NOT NULL) STRICT; CREATE TABLE IF NOT EXISTS school_reviews (paper TEXT NOT NULL REFERENCES school_papers(id), page TEXT NOT NULL, revision INTEGER NOT NULL, operation TEXT NOT NULL, reviewed INTEGER NOT NULL, at INTEGER NOT NULL, reviewer TEXT NOT NULL, body TEXT NOT NULL, PRIMARY KEY(paper,page,revision), UNIQUE(paper,page,operation)) STRICT; CREATE TABLE IF NOT EXISTS school_mistake_metadata (paper TEXT NOT NULL REFERENCES school_papers(id), question TEXT NOT NULL, body TEXT NOT NULL, PRIMARY KEY(paper,question)) STRICT");
	}
	list(owner) {
		return this.db.prepare("SELECT id FROM school_papers WHERE owner=? ORDER BY rowid DESC").all(owner).map((row) => this.paper(owner, String(row.id)));
	}
	paper(owner, id) {
		const row = this.db.prepare("SELECT manifest FROM school_papers WHERE id=? AND owner=?").get(id, owner);
		if (!row) throw new Error("找不到这份学校试卷");
		const pageIds = JSON.parse(String(row.manifest));
		const batch = this.photos.batch(id);
		const reviewed = [], pending = [];
		for (const entry of this.db.prepare("SELECT page, reviewed, body, MAX(revision) FROM school_reviews WHERE paper=? GROUP BY page").all(id)) (entry.reviewed && schoolQuestionSchema.array().parse(JSON.parse(String(entry.body))).every((q) => q.judgment !== "unknown") ? reviewed : pending).push(String(entry.page));
		return {
			batch,
			pageIds,
			reviewed,
			pending
		};
	}
	create(owner, command) {
		return runImmediateTransaction(this.db, () => {
			const { id, pageIds } = command;
			const old = this.db.prepare("SELECT receipt FROM school_papers WHERE id=?").get(id);
			if (old) {
				if (old.receipt !== hash$3(command)) throw stale$1();
				return this.paper(owner, id);
			}
			const key = "batch/" + id, row = this.photos.row(key);
			let batch;
			if (command.action === "adopt") {
				batch = this.photos.batch(id);
				if (row?.revision !== command.revision || batch.closed || batch.pages.some((p) => p.state === "running") || this.photos.questions(id).length || JSON.stringify(batch.pages.map((p) => p.id)) !== JSON.stringify(pageIds)) throw stale$1();
			} else {
				if (row) throw stale$1();
				batch = {
					id,
					title: command.title,
					date: command.date,
					subject: command.subject,
					pages: [],
					closed: false
				};
			}
			const source = captureSchema.parse({
				...batch,
				schoolPaper: true,
				closed: true
			});
			this.photos.writeSourceInTransaction(key, "school-" + id, command, source);
			this.db.prepare("INSERT INTO school_papers VALUES(?,?,?,?)").run(id, owner, JSON.stringify(pageIds), hash$3(command));
			return this.paper(owner, id);
		});
	}
	async upload(owner, id, pageId, bytes) {
		const paper = this.paper(owner, id);
		if (!paper.pageIds.includes(pageId)) throw stale$1();
		const existing = paper.batch.pages.find((page) => page.id === pageId);
		const digest = createHash("sha256").update(bytes).digest("hex");
		if (existing) {
			if (existing.sha256 !== digest) throw stale$1();
			return paper;
		}
		if (paper.batch.pages.some((page) => page.sha256 === digest)) throw new Error("这张照片已经上传，请核对页序");
		const photo = await this.photos.retainPhoto(pageId, bytes, id);
		return runImmediateTransaction(this.db, () => {
			const { batch, pageIds } = this.paper(owner, id);
			if (batch.pages.some((page) => page.id === pageId || page.sha256 === digest)) throw stale$1();
			batch.pages.push(photo);
			batch.pages.sort((a, b) => pageIds.indexOf(a.id) - pageIds.indexOf(b.id));
			this.photos.writeSourceInTransaction("batch/" + id, "page-" + pageId, photo, batch);
			return this.paper(owner, id);
		});
	}
	page(owner, id, pageId) {
		const { batch } = this.paper(owner, id);
		if (!batch.pages.some((page) => page.id === pageId)) throw stale$1();
		const rows = this.db.prepare("SELECT * FROM school_reviews WHERE paper=? AND page=? ORDER BY revision DESC").all(id, pageId);
		const latest = rows[0];
		const read = (body) => schoolQuestionSchema.array().parse(JSON.parse(String(body)));
		return {
			pageId,
			revision: Number(latest?.revision ?? 0),
			reviewed: !!latest?.reviewed,
			questions: latest ? read(latest.body) : [],
			history: rows.slice(1, 21).map((row) => ({
				at: Number(row.at),
				judgments: read(row.body).map((q) => q.judgment)
			}))
		};
	}
	save(owner, reviewer, command, reviewed = true, maxReplyBytes = Number.POSITIVE_INFINITY) {
		return runImmediateTransaction(this.db, () => {
			const { id, pageId, revision, operationId, questions } = command;
			const current = this.page(owner, id, pageId);
			const prior = this.db.prepare("SELECT revision,body,reviewed FROM school_reviews WHERE paper=? AND page=? AND operation=?").get(id, pageId, operationId);
			if (prior) {
				if (prior.body !== JSON.stringify(questions) || prior.revision !== revision + 1 || !!prior.reviewed !== reviewed) throw stale$1();
				return current;
			}
			if (current.revision !== revision || !reviewed && current.reviewed) throw stale$1();
			const { batch } = this.paper(owner, id);
			if (reviewed && !questions.length) throw new Error("请添加本页题目并逐题标记，空白题也需要保留记录");
			if (new Set(questions.map((q) => q.id)).size !== questions.length || questions.some((q) => !q.stem.trim() || q.regions[0]?.pageId !== pageId || q.regions.some((r) => !batch.pages.some((p) => p.id === r.pageId)))) throw new Error("请核对题干、题目编号及原图区域");
			if (reviewed && current.questions.some((q) => !questions.some((next) => next.id === q.id))) throw new Error("请保留本页识别出的每道题");
			if (reviewed && questions.some((q) => q.judgment === "unknown")) throw new Error("请逐题完成本页判定");
			this.db.prepare("INSERT INTO school_reviews VALUES(?,?,?,?,?,?,?,?)").run(id, pageId, revision + 1, operationId, Number(reviewed), Date.now(), reviewer, JSON.stringify(questions));
			if (reviewed) {
				const references = new Map(current.questions.map((q) => [q.id, q.reference]));
				for (const question of questions) this.publish(id, pageId, question, operationId, references.get(question.id));
			}
			const result = this.page(owner, id, pageId), reply = {
				page: result,
				paper: this.paper(owner, id)
			};
			if (Buffer.byteLength(JSON.stringify(reply)) > maxReplyBytes) throw new Error("本页核对结果超过传输限制，请缩短题干、作答或参考答案后重试");
			return result;
		});
	}
	publish(paperId, pageId, question, operation, priorReference) {
		const { id: questionId, judgment, ...fields } = question;
		const id = hash$3([
			"school",
			paperId,
			pageId,
			questionId
		]).slice(0, 40), key = "question/" + id;
		const previous = this.photos.row(key)?.value;
		if (previous && (!("stem" in previous) || previous.schoolSource?.paperId !== paperId)) throw stale$1();
		const stored = previous ? void 0 : this.db.prepare("SELECT body FROM school_mistake_metadata WHERE paper=? AND question=?").get(paperId, id);
		const preserved = previous ?? (stored ? notebookFields.parse(JSON.parse(String(stored.body))) : void 0);
		const reference = preserved && question.reference === priorReference ? preserved.reference : question.reference;
		if (judgment !== "wrong" && judgment !== "partial") {
			if (preserved) this.db.prepare("INSERT INTO school_mistake_metadata VALUES(?,?,?) ON CONFLICT(paper,question) DO UPDATE SET body=excluded.body").run(paperId, id, JSON.stringify({
				...notebookFields.parse(preserved),
				reference
			}));
			if (previous) this.photos.writeSourceInTransaction(key, operation, question, null);
			return;
		}
		const value = mistakeSchema.parse({
			...fields,
			reference,
			id,
			batchId: paperId,
			schoolSource: {
				paperId,
				questionId,
				pageId
			},
			judgment,
			confirmed: true,
			grading: "parent",
			links: preserved?.links ?? [],
			note: preserved?.note ?? "",
			errorTags: preserved?.errorTags ?? []
		});
		if (JSON.stringify(previous) !== JSON.stringify(value)) this.photos.writeSourceInTransaction(key, operation, question, value);
	}
};
//#endregion
//#region lib/types/student/exams/math-diagram.js
/** Deterministic JSON-to-SVG schema for primary math figures (clocks, number lines, grids, shapes, bar models, charts). */
/** Analog clock face showing exact hour and minute hands. */
const clockDiagramSchema = z.object({
	kind: z.literal("clock"),
	hour: z.number().int().min(1).max(12),
	minute: z.number().int().min(0).max(59),
	showNumbers: z.boolean().default(true),
	caption: z.string().trim().max(200).optional()
}).strict();
/** Number line with ticks, highlighted points and optional jump arcs. */
const numberLineDiagramSchema = z.object({
	kind: z.literal("number-line"),
	min: z.number().finite(),
	max: z.number().finite(),
	step: z.number().positive(),
	marks: z.array(z.number().finite()).max(16).default([]),
	hops: z.array(z.object({
		from: z.number().finite(),
		to: z.number().finite(),
		label: z.string().trim().max(40).optional()
	}).strict()).max(10).default([]),
	caption: z.string().trim().max(200).optional()
}).strict().refine((d) => d.max > d.min && (d.max - d.min) / d.step <= 40, "数轴范围与刻度步长需合理（最多 40 格）");
/** Unit-square grid figure for perimeter and area counting. */
const gridShapeDiagramSchema = z.object({
	kind: z.literal("grid-shape"),
	rows: z.number().int().min(1).max(12),
	cols: z.number().int().min(1).max(12),
	cells: z.array(z.tuple([z.number().int().min(0).max(11), z.number().int().min(0).max(11)])).min(1).max(144),
	unitLabel: z.string().trim().max(40).default("1 厘米"),
	caption: z.string().trim().max(200).optional()
}).strict().refine((d) => d.cells.every(([r, c]) => r < d.rows && c < d.cols), "填充格坐标不能超出网格尺寸");
/** Standard plane geometry figure with exact side and height labels. */
const labeledShapeDiagramSchema = z.object({
	kind: z.literal("labeled-shape"),
	shape: z.enum([
		"rect",
		"square",
		"triangle",
		"trapezoid",
		"parallelogram"
	]),
	labels: z.object({
		top: z.string().trim().max(40).optional(),
		right: z.string().trim().max(40).optional(),
		bottom: z.string().trim().max(40).optional(),
		left: z.string().trim().max(40).optional(),
		height: z.string().trim().max(40).optional()
	}).strict(),
	caption: z.string().trim().max(200).optional()
}).strict();
/** Proportional bar model (tape diagram) for word problems (sum, difference, multiple, part-whole). */
const barModelDiagramSchema = z.object({
	kind: z.literal("bar-model"),
	rows: z.array(z.object({
		label: z.string().trim().min(1).max(40),
		segments: z.array(z.object({
			value: z.number().positive().max(1e4).default(1),
			text: z.string().trim().max(40).default(""),
			unknown: z.boolean().default(false)
		}).strict()).min(1).max(8)
	}).strict()).min(1).max(5),
	totalLabel: z.string().trim().max(40).optional(),
	caption: z.string().trim().max(200).optional()
}).strict();
/** Simple primary-school bar chart for reading and comparing data. */
const barChartDiagramSchema = z.object({
	kind: z.literal("bar-chart"),
	title: z.string().trim().max(80).optional(),
	yLabel: z.string().trim().max(40).optional(),
	items: z.array(z.object({
		label: z.string().trim().min(1).max(24),
		value: z.number().min(0).max(1e4)
	}).strict()).min(2).max(8),
	caption: z.string().trim().max(200).optional()
}).strict();
/** Union of all six deterministic primary-math vector diagram specs. */
const mathDiagramSchema = z.discriminatedUnion("kind", [
	clockDiagramSchema,
	numberLineDiagramSchema,
	gridShapeDiagramSchema,
	labeledShapeDiagramSchema,
	barModelDiagramSchema,
	barChartDiagramSchema
]);
//#endregion
//#region lib/types/student/exams/schema.js
/** Study-owned paper versions and attempts; official OpenMAIC results stay separate. */
const id = z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/u);
const hash$2 = z.string().regex(/^[a-f0-9]{64}$/u);
const text = z.string().trim().min(1).max(4e3);
const hasDuplicates = (items) => new Set(items).size !== items.length;
const conceptSchema = z.object({
	bookId: textbookId,
	indexSha256: hash$2,
	lessonId: textbookId,
	conceptId: textbookId,
	conceptTitle: text,
	pageId: textbookId.optional(),
	contentSha256: hash$2.optional()
}).strict();
/** Normalization rules schema for objective exam and practice answers. */
const answerRulesSchema = z.object({
	caseSensitive: z.boolean().default(false),
	ignoreSpaces: z.boolean().default(true),
	ignorePunctuation: z.boolean().default(false),
	ignoreHyphen: z.boolean().default(false),
	contractionInsensitive: z.boolean().default(false),
	normalizeMathOperators: z.boolean().optional(),
	normalizeTrailingZeros: z.boolean().optional(),
	normalizeRemainder: z.boolean().optional(),
	equivalentFractionDecimal: z.boolean().optional(),
	normalizeUnitAlias: z.boolean().optional()
}).strict();
/** Baseline answer-matching rules with all optional normalizations disabled. */
const DEFAULT_ANSWER_RULES = {
	caseSensitive: false,
	ignoreSpaces: true,
	ignorePunctuation: false,
	ignoreHyphen: false,
	contractionInsensitive: false,
	normalizeMathOperators: false,
	normalizeTrailingZeros: false,
	normalizeRemainder: false,
	equivalentFractionDecimal: false,
	normalizeUnitAlias: false
};
/** Build a complete `AnswerRules` object from `DEFAULT_ANSWER_RULES` plus explicit overrides. */
function makeAnswerRules(overrides) {
	return {
		...DEFAULT_ANSWER_RULES,
		...overrides
	};
}
/** Subject-tuned `AnswerRules` presets shared by exams, dictation sheets, cadence papers, and practice. */
const SUBJECT_ANSWER_RULES = {
	chinese: makeAnswerRules({ ignorePunctuation: true }),
	english: makeAnswerRules({
		ignorePunctuation: true,
		ignoreHyphen: true,
		contractionInsensitive: true
	}),
	math: makeAnswerRules({
		normalizeMathOperators: true,
		normalizeTrailingZeros: true,
		normalizeRemainder: true
	})
};
/** Deterministically infer an exam question kind from subject, prompt text, and reference answer. */
function inferExamQuestionKind(subject, prompt, reference = "") {
	if (subject === "math") {
		if (/竖式|脱式/u.test(prompt)) return "written-calculation";
		return prompt.length >= 28 || /问[:：]|一共|还剩|原来|多少[个盆米元只本页]/u.test(prompt) ? "word-problem" : "calculation";
	}
	if (subject === "chinese") {
		if (/看拼音|拼一拼|听写/u.test(prompt)) return "dictation";
		if (/默写|背诵/u.test(prompt)) return "recitation";
		return /_{2,}|（\s*）|\(\s*\)/u.test(prompt) ? "fill" : "short-answer";
	}
	if (/_{2,}|\(\s*\)|（\s*）/u.test(prompt)) return "fill";
	return reference.split(/\s+/u).filter(Boolean).length >= 5 || /仿写|改写|回答|write|answer/iu.test(prompt) ? "short-answer" : "fill";
}
/** Optional recording or TTS audio prompt attached to an exam question. */
const examAudioPromptSchema = z.object({
	kind: z.enum(["recording", "tts"]),
	audioId: textbookId.optional(),
	sha256: hash$2.optional(),
	startSeconds: z.number().nonnegative().optional(),
	endSeconds: z.number().nonnegative().optional(),
	text: z.string().trim().min(1).max(1200).optional(),
	showText: z.boolean().default(false)
}).strict().superRefine((audio, ctx) => {
	if (audio.kind === "recording" && (!audio.audioId || !audio.sha256)) ctx.addIssue({
		code: "custom",
		message: "课本录音须绑定音频 ID 和摘要"
	});
	if (audio.kind === "tts" && !audio.text) ctx.addIssue({
		code: "custom",
		message: "朗读文本不能为空"
	});
	if (audio.startSeconds !== void 0 && audio.endSeconds !== void 0 && audio.endSeconds <= audio.startSeconds) ctx.addIssue({
		code: "custom",
		message: "听力片段结束时间必须大于开始时间"
	});
});
/** Textbook audio recording segment bound to an exam listening question. */
const examQuestionAudioSchema = z.object({
	bookId: textbookId,
	audioId: textbookId,
	sha256: hash$2,
	title: z.string().trim().min(1).max(200),
	segmentStart: z.number().nonnegative().optional(),
	segmentEnd: z.number().positive().optional()
}).strict().superRefine((audio, ctx) => {
	if (audio.segmentEnd !== void 0 && audio.segmentStart !== void 0 && audio.segmentEnd <= audio.segmentStart) ctx.addIssue({
		code: "custom",
		message: "听力片段结束时间必须大于开始时间"
	});
});
/** Supported question kinds, including math-specific and Chinese dictation/recitation/short-answer layouts. */
const examQuestionKindSchema = z.enum([
	"single-choice",
	"true-false",
	"fill",
	"calculation",
	"mental-math",
	"written-calculation",
	"word-problem",
	"dictation",
	"recitation",
	"short-answer"
]);
/** Shared reading passage bound to one or more sub-questions in a paper version. */
const examPassageSchema = z.object({
	id,
	title: z.string().trim().min(1).max(200),
	content: z.string().trim().min(1).max(8e3),
	sourceLessonId: textbookId.optional()
}).strict();
/** Printable Chinese grid or recitation-line answer style sealed with the paper version. */
const chineseSheetStyleSchema = z.enum([
	"tianzi",
	"pinyin-tianzi",
	"recitation-lines"
]);
/** Optional Chinese dictation/recitation print and wordbook linkage metadata. */
const chineseSheetMetaSchema = z.object({
	style: chineseSheetStyleSchema,
	pinyin: z.string().trim().max(200).optional(),
	cue: z.string().trim().max(500).optional(),
	gridCount: z.number().int().min(1).max(24).optional(),
	wordbookEntryId: textbookId.optional()
}).strict();
/** Printable English four-line handwriting or lined answer style sealed with the paper version. */
const englishSheetStyleSchema = z.enum(["four-line", "lined"]);
/** Mode of a deterministic English dictation or spelling sheet question. */
const englishDictationModeSchema = z.enum([
	"listen-spell",
	"meaning-spell",
	"context-cloze"
]);
/** Optional English dictation/spelling print and vocabulary linkage metadata. */
const englishSheetMetaSchema = z.object({
	style: englishSheetStyleSchema,
	mode: englishDictationModeSchema,
	cue: z.string().trim().max(500).optional(),
	lineCount: z.number().int().min(1).max(6).optional(),
	wordbookEntryId: textbookId.optional()
}).strict();
/** One compact sub-item inside a mental-math question group. */
const mentalMathSubItemSchema = z.object({
	id,
	prompt: z.string().trim().min(1).max(200),
	acceptedAnswers: z.array(z.string().trim().min(1).max(200)).min(1).max(10)
}).strict();
/** One structured partial-credit rubric checkpoint for word problems. */
const rubricStepSchema = z.object({
	label: z.string().trim().min(1).max(120),
	points: z.number().positive().max(1e3)
}).strict();
/** Reference to a verified cropped illustration from an enabled textbook page. */
const examTextbookAssetSchema = z.object({
	bookId: textbookId,
	pageId: textbookId,
	assetPath: z.string().trim().min(1).max(200),
	caption: z.string().trim().max(200).optional()
}).strict();
/** Practice mode a workbook question was classified into when bridged into an exam paper. */
const examWorkbookModeSchema = z.enum([
	"written",
	"oral",
	"visual"
]);
/** Optional workbook page source reference attached to an exam question bridged from a workbook page. */
const examWorkbookRefSchema = z.object({
	workbookId: textbookId,
	pageId: textbookId,
	photoId: textbookId,
	pageNumber: z.number().int().min(1).max(9999),
	printedPage: z.string().trim().max(40).optional(),
	mode: examWorkbookModeSchema
}).strict();
/** Validated exam question schema with cross-field invariants. */
const examQuestionSchema = z.object({
	id,
	kind: examQuestionKindSchema,
	prompt: text,
	options: z.array(text).max(12).default([]),
	maxPoints: z.number().positive().max(1e3),
	acceptedAnswers: z.array(text).min(1).max(20),
	hint: z.string().trim().max(2e3).default(""),
	normalizeSpaces: z.boolean().default(true),
	caseSensitive: z.boolean().default(false),
	answerRules: answerRulesSchema.optional(),
	audio: examQuestionAudioSchema.optional(),
	audioPrompt: examAudioPromptSchema.optional(),
	chineseSheet: chineseSheetMetaSchema.optional(),
	englishSheet: englishSheetMetaSchema.optional(),
	passageId: id.optional(),
	mistakeRef: z.object({
		mistakeId: textbookId,
		revision: z.number().int().positive(),
		mode: z.enum(["redo", "variant"])
	}).strict().optional(),
	mathDiagram: mathDiagramSchema.optional(),
	textbookAsset: examTextbookAssetSchema.optional(),
	workbookRef: examWorkbookRefSchema.optional(),
	subItems: z.array(mentalMathSubItemSchema).min(1).max(30).optional(),
	rubricSteps: z.array(rubricStepSchema).min(1).max(8).optional(),
	rubric: text,
	concepts: z.array(conceptSchema).max(1).default([])
}).strict().superRefine((q, ctx) => {
	if (q.kind === "single-choice" && q.options.length < 2) ctx.addIssue({
		code: "custom",
		message: "单选题至少需要两个选项"
	});
	if (q.kind !== "single-choice" && q.options.length) ctx.addIssue({
		code: "custom",
		message: "只有单选题可以包含选项"
	});
	if (q.kind === "single-choice" && q.acceptedAnswers.some((answer) => !q.options.includes(answer))) ctx.addIssue({
		code: "custom",
		message: "单选题标准答案必须来自选项"
	});
	if (q.subItems && q.kind !== "mental-math" && q.kind !== "fill") ctx.addIssue({
		code: "custom",
		message: "只有口算题组或多空填空题可以包含分项答案"
	});
	if (q.chineseSheet && q.kind !== "dictation" && q.kind !== "recitation") ctx.addIssue({
		code: "custom",
		message: "只有语文听写或默写题可以配置田字格样式"
	});
	if (q.englishSheet && q.kind !== "dictation" && q.kind !== "recitation") ctx.addIssue({
		code: "custom",
		message: "只有英语听写或默写题可以配置英语格样式"
	});
	if (q.rubricSteps && Math.abs(q.rubricSteps.reduce((acc, s) => acc + s.points, 0) - q.maxPoints) > .01) ctx.addIssue({
		code: "custom",
		message: "分项评分要点分值之和须等于本题分值"
	});
	if (hasDuplicates(q.concepts.map((item) => JSON.stringify(item)))) ctx.addIssue({
		code: "custom",
		message: "同一道题不能重复关联知识点"
	});
});
/** Quiz or exam feedback, timing, and hint rules schema. */
const examRulesSchema = z.object({
	kind: z.enum(["quiz", "exam"]),
	feedback: z.enum(["per-question", "after-submit"]),
	timeLimitMinutes: z.number().int().min(0).max(600).nullable(),
	hintsAllowed: z.boolean()
}).strict().superRefine((rules, ctx) => {
	if (rules.kind === "exam" && (rules.hintsAllowed || rules.feedback !== "after-submit")) ctx.addIssue({
		code: "custom",
		message: "考试交卷前不能提供提示或逐题反馈"
	});
});
/** Delivery mode for an exam attempt (`online` or printable `paper`). */
const attemptModeSchema = z.enum(["online", "paper"]);
/** Explicit inclusive-start, exclusive-end question index slice carried on one printed A4 page. */
const examPageRangeSchema = z.object({
	start: z.number().int().nonnegative(),
	end: z.number().int().positive()
}).strict().refine((range) => range.end > range.start, "每页至少包含一道题目");
/** Complete paper version schema validated before saving or sealing. */
const examVersionSchema = z.object({
	paperId: id,
	title: z.string().trim().min(1).max(200),
	subject: z.enum([
		"chinese",
		"math",
		"english",
		"other"
	]),
	bookId: textbookId,
	firstMode: attemptModeSchema.default("online"),
	scopeTitle: text,
	rules: examRulesSchema,
	passages: z.array(examPassageSchema).max(20).optional(),
	questions: z.array(examQuestionSchema).min(1).max(100),
	pageRanges: z.array(examPageRangeSchema).min(1).max(100).optional(),
	totalPoints: z.number().positive().max(1e4)
}).strict().superRefine((v, ctx) => {
	if (hasDuplicates(v.questions.map((q) => q.id))) ctx.addIssue({
		code: "custom",
		message: "题目 ID 不能重复"
	});
	if (v.passages) {
		if (hasDuplicates(v.passages.map((p) => p.id))) ctx.addIssue({
			code: "custom",
			message: "阅读短文 ID 不能重复"
		});
		const passageIds = new Set(v.passages.map((p) => p.id));
		if (v.questions.some((q) => q.passageId && !passageIds.has(q.passageId))) ctx.addIssue({
			code: "custom",
			message: "题目引用的阅读短文不存在"
		});
	} else if (v.questions.some((q) => q.passageId)) ctx.addIssue({
		code: "custom",
		message: "题目引用的阅读短文不存在"
	});
	if (v.questions.some((q) => q.audio && q.audio.bookId !== v.bookId)) ctx.addIssue({
		code: "custom",
		message: "听力音频必须来自所选教材"
	});
	if (Math.abs(v.questions.reduce((sum, q) => sum + q.maxPoints, 0) - v.totalPoints) > .001) ctx.addIssue({
		code: "custom",
		message: "总分必须等于逐题分值之和"
	});
	if (v.questions.some((q) => q.concepts.some((c) => c.bookId !== v.bookId))) ctx.addIssue({
		code: "custom",
		message: "题目知识点必须来自所选教材"
	});
	if (v.pageRanges) {
		let cursor = 0;
		for (const range of v.pageRanges) {
			if (range.start !== cursor || range.end > v.questions.length) {
				cursor = -1;
				break;
			}
			cursor = range.end;
		}
		if (cursor !== v.questions.length) ctx.addIssue({
			code: "custom",
			message: "分页题号范围必须连续覆盖全部题目"
		});
	}
});
/** Online answer submission schema for one question. */
const answerInputSchema = z.object({
	questionId: id,
	response: z.string().max(8e3),
	hintCount: z.number().int().min(0).default(0),
	updatedAt: z.number().int().nonnegative()
}).strict();
/** Review status enum for one exam answer. */
const answerStatusSchema = z.enum([
	"correct",
	"incorrect",
	"partial",
	"blank",
	"unreadable",
	"pending"
]);
/** Reviewed answer entry schema with score and reason. */
const reviewedAnswerSchema = z.object({
	questionId: id,
	response: z.string().max(8e3),
	responseEvidence: responseEvidenceSchema.optional(),
	status: answerStatusSchema,
	score: z.number().min(0).max(1e3).nullable(),
	reason: z.string().trim().max(2e3)
}).strict();
/** Retained source photo metadata schema for one page of a paper attempt. */
const examPhotoSchema = z.object({
	id,
	attemptId: id,
	pageNumber: z.number().int().positive().max(100),
	sha256: hash$2,
	mediaType: z.enum([
		"image/jpeg",
		"image/png",
		"image/webp"
	]),
	state: z.enum([
		"received",
		"selected",
		"rejected"
	]),
	createdAt: z.number().int().nonnegative()
}).strict();
/** Discriminated command schema accepted by `ExamStore.command`. */
const examCommandSchema = z.discriminatedUnion("action", [
	z.object({ action: z.literal("list") }).strict(),
	z.object({
		action: z.literal("get-version"),
		versionId: id
	}).strict(),
	z.object({
		action: z.literal("get-attempt"),
		attemptId: id
	}).strict(),
	z.object({
		action: z.literal("save-draft"),
		requestId: id,
		version: examVersionSchema,
		versionId: id.optional(),
		revision: z.number().int().nonnegative().optional()
	}).strict().refine((c) => c.versionId === void 0 === (c.revision === void 0), "Draft revision identity must be complete"),
	z.object({
		action: z.literal("seal"),
		requestId: id,
		paperId: id,
		versionId: id,
		revision: z.number().int().nonnegative()
	}).strict(),
	z.object({
		action: z.literal("new-version"),
		requestId: id,
		paperId: id,
		versionId: id
	}).strict(),
	z.object({
		action: z.literal("start"),
		requestId: id,
		paperId: id,
		versionId: id,
		mode: attemptModeSchema
	}).strict(),
	z.object({
		action: z.literal("answer"),
		requestId: id,
		attemptId: id,
		answer: answerInputSchema
	}).strict(),
	z.object({
		action: z.literal("hint"),
		requestId: id,
		attemptId: id,
		questionId: id
	}).strict(),
	z.object({
		action: z.literal("submit"),
		requestId: id,
		attemptId: id
	}).strict(),
	z.object({
		action: z.literal("review"),
		requestId: id,
		attemptId: id,
		revision: z.number().int().positive(),
		actualDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/u).refine((value) => !Number.isNaN(Date.parse(value + "T00:00:00Z"))).nullable().optional(),
		durationMinutes: z.number().int().min(0).max(600).nullable().optional(),
		answers: z.array(reviewedAnswerSchema).min(1).max(100)
	}).strict(),
	z.object({
		action: z.literal("confirm"),
		requestId: id,
		attemptId: id,
		revision: z.number().int().positive()
	}).strict(),
	z.object({
		action: z.literal("correct"),
		requestId: id,
		attemptId: id,
		question: reviewedAnswerSchema,
		revision: z.number().int().positive()
	}).strict(),
	z.object({
		action: z.literal("recognize"),
		requestId: id,
		attemptId: id
	}).strict(),
	z.object({
		action: z.literal("select-photo"),
		requestId: id,
		attemptId: id,
		pageNumber: z.number().int().positive().max(100),
		photoId: id,
		revision: z.number().int().positive()
	}).strict()
]);
/** Model-backed exam generation request schema. */
const examGenerationSchema = z.object({
	requestId: id,
	paperId: id,
	title: text,
	subject: z.enum([
		"chinese",
		"math",
		"english",
		"other"
	]),
	bookId: textbookId,
	firstMode: attemptModeSchema,
	scopeTitle: text,
	indexSha256: hash$2,
	lessonIds: z.array(textbookId).min(1).max(20),
	conceptIds: z.array(textbookId).min(1).max(100),
	rules: examRulesSchema,
	questionKinds: z.array(examQuestionKindSchema).min(1).max(7),
	questionCount: z.number().int().min(1).max(50),
	totalPoints: z.number().positive().max(1e4)
}).strict().superRefine((input, ctx) => {
	if (hasDuplicates(input.lessonIds) || hasDuplicates(input.conceptIds) || hasDuplicates(input.questionKinds)) ctx.addIssue({
		code: "custom",
		message: "试卷范围和题型不能重复"
	});
});
/** Deterministic request to build a Chinese dictation or recitation paper draft without model calls. */
const chineseDictationPaperRequestSchema = z.object({
	requestId: id,
	paperId: id,
	title: z.string().trim().min(1).max(200),
	bookId: textbookId,
	lessonId: textbookId,
	indexSha256: hash$2,
	source: z.enum([
		"wordbook",
		"lesson",
		"mistakes"
	]),
	style: chineseSheetStyleSchema,
	firstMode: attemptModeSchema.default("paper"),
	includeAudioPrompt: z.boolean().default(true),
	maskMode: z.enum(["clue", "blind"]).default("clue"),
	entryIds: z.array(textbookId).min(1).max(24).optional(),
	segmentIndexes: z.array(z.number().int().nonnegative().max(59)).min(1).max(12).optional(),
	mistakeIds: z.array(textbookId).min(1).max(24).optional(),
	pointsPerQuestion: z.number().positive().max(100).default(10)
}).strict().superRefine((v, ctx) => {
	if (v.source === "wordbook" && !v.entryIds?.length) ctx.addIssue({
		code: "custom",
		message: "请至少选择 1 条语文字词"
	});
	if (v.source === "lesson" && !v.segmentIndexes?.length) ctx.addIssue({
		code: "custom",
		message: "请至少选择 1 句课文或诗句"
	});
	if (v.source === "mistakes" && !v.mistakeIds?.length) ctx.addIssue({
		code: "custom",
		message: "请至少选择 1 道已确认的语文错题"
	});
	if (v.entryIds && hasDuplicates(v.entryIds)) ctx.addIssue({
		code: "custom",
		message: "所选语文字词不能重复"
	});
	if (v.segmentIndexes && hasDuplicates(v.segmentIndexes)) ctx.addIssue({
		code: "custom",
		message: "所选句子不能重复"
	});
	if (v.mistakeIds && hasDuplicates(v.mistakeIds)) ctx.addIssue({
		code: "custom",
		message: "所选错题不能重复"
	});
});
/** Deterministic request to build an English dictation or spelling paper draft without model calls. */
const englishDictationPaperRequestSchema = z.object({
	requestId: id,
	paperId: id,
	title: z.string().trim().min(1).max(200),
	bookId: textbookId,
	lessonId: textbookId,
	indexSha256: hash$2,
	source: z.enum(["wordbook", "mistakes"]),
	mode: englishDictationModeSchema.default("listen-spell"),
	style: englishSheetStyleSchema.default("four-line"),
	firstMode: attemptModeSchema.default("paper"),
	includeAudioPrompt: z.boolean().default(true),
	includeMeaningPrompt: z.boolean().default(true),
	entryIds: z.array(textbookId).min(1).max(24).optional(),
	mistakeIds: z.array(textbookId).min(1).max(24).optional(),
	pointsPerQuestion: z.number().positive().max(100).default(10)
}).strict().superRefine((v, ctx) => {
	if (v.source === "wordbook" && !v.entryIds?.length) ctx.addIssue({
		code: "custom",
		message: "请至少选择 1 个英语生词"
	});
	if (v.source === "mistakes" && !v.mistakeIds?.length) ctx.addIssue({
		code: "custom",
		message: "请至少选择 1 道已确认的英语错题"
	});
	if (v.entryIds && hasDuplicates(v.entryIds)) ctx.addIssue({
		code: "custom",
		message: "所选英语生词不能重复"
	});
	if (v.mistakeIds && hasDuplicates(v.mistakeIds)) ctx.addIssue({
		code: "custom",
		message: "所选错题不能重复"
	});
});
/** Request to create a math mistake redo (zero-LLM) or variant consolidation paper draft. */
const mistakeExamRequestSchema = z.object({
	requestId: id,
	paperId: id,
	title: z.string().trim().min(1).max(200),
	mode: z.enum(["redo", "variant"]),
	firstMode: attemptModeSchema.default("paper"),
	rules: examRulesSchema,
	mistakeIds: z.array(textbookId).min(1).max(20),
	pointsPerQuestion: z.number().positive().max(100).default(10)
}).strict().refine((input) => !hasDuplicates(input.mistakeIds), "所选错题不能重复");
/** Deterministic request to bridge workbook practice pages into the structured Exams paper engine. */
const workbookPaperRequestSchema = z.object({
	requestId: id,
	paperId: id,
	bookId: textbookId,
	workbookId: textbookId,
	lessonId: textbookId.optional(),
	pageIds: z.array(textbookId).min(1).max(20),
	firstMode: attemptModeSchema.default("online"),
	startNow: z.boolean().default(true),
	onlyUnfinished: z.boolean().default(true),
	title: z.string().trim().max(160).optional()
}).strict().refine((input) => !hasDuplicates(input.pageIds), "所选练习页不能重复");
/** Resolve explicit or default question index ranges per printed A4 page. */
function examPageRanges(version) {
	if (version.pageRanges?.length) return version.pageRanges;
	const ranges = [];
	const capacity = (kind) => kind === "mental-math" ? 18 : kind === "dictation" ? 6 : kind === "recitation" ? 4 : 3;
	const groupOf = (q) => q.kind === "mental-math" ? "mental" : q.kind === "dictation" ? "dictation" : q.kind === "recitation" ? "recitation" : "standard";
	for (let index = 0; index < version.questions.length;) {
		const first = version.questions[index];
		if (first.kind === "mental-math" && first.subItems?.length) {
			ranges.push({
				start: index,
				end: ++index
			});
			continue;
		}
		const perPage = capacity(first.kind), firstGroup = groupOf(first);
		let end = index + 1;
		while (end < version.questions.length && end - index < perPage) {
			const next = version.questions[end];
			if (groupOf(next) !== firstGroup || next.kind === "mental-math" && !!next.subItems?.length) break;
			end += 1;
		}
		ranges.push({
			start: index,
			end
		});
		index = end;
	}
	return ranges.length ? ranges : [{
		start: 0,
		end: version.questions.length
	}];
}
/** Return the 1-based printed page number carrying the given 0-based question index. */
function examQuestionPage(version, questionIndex) {
	const found = examPageRanges(version).findIndex((range) => questionIndex >= range.start && questionIndex < range.end);
	return found >= 0 ? found + 1 : Math.floor(questionIndex / 3) + 1;
}
z.custom((value) => {
	return !!value && typeof value === "object" && !Array.isArray(value) && [
		"papers",
		"version",
		"id",
		"hintCount"
	].some((key) => key in value);
});
//#endregion
//#region lib/types/student/exams/scoring.js
/** Fixed-version answer matching shared by online submissions and transcribed paper answers. */
const UNIT_ALIASES = [
	[/平方千米/gu, "km2"],
	[/平方米/gu, "m2"],
	[/平方分米/gu, "dm2"],
	[/平方厘米/gu, "cm2"],
	[/平方毫米/gu, "mm2"],
	[/立方米/gu, "m3"],
	[/立方分米/gu, "dm3"],
	[/立方厘米/gu, "cm3"],
	[/千米|公里/gu, "km"],
	[/分米/gu, "dm"],
	[/厘米/gu, "cm"],
	[/毫米/gu, "mm"],
	[/米/gu, "m"],
	[/千克|公斤/gu, "kg"],
	[/毫克/gu, "mg"],
	[/克/gu, "g"],
	[/吨/gu, "t"],
	[/毫升/gu, "ml"],
	[/升/gu, "l"],
	[/小时/gu, "h"],
	[/分钟/gu, "min"],
	[/秒钟/gu, "s"]
];
/** Compute positive greatest common divisor for two bigints (returning `1n` when both are zero). */
function bigintGcd(a, b) {
	let x = a < 0n ? -a : a;
	let y = b < 0n ? -b : b;
	while (y !== 0n) {
		const t = x % y;
		x = y;
		y = t;
	}
	return x || 1n;
}
/** Parse a plain integer, decimal or simple fraction (`a/b`) into a canonical reduced rational string `p/q`. */
function parseSimpleRational(text) {
	const clean = text.trim();
	const frac = clean.match(/^([+-]?\d+)\s*\/\s*([+-]?\d+)$/u);
	if (frac) {
		let num = BigInt(frac[1]), den = BigInt(frac[2]);
		if (den === 0n) return void 0;
		if (den < 0n) {
			num = -num;
			den = -den;
		}
		const d = bigintGcd(num, den);
		return `${num / d}/${den / d}`;
	}
	const dec = clean.match(/^([+-]?)(\d+)(?:\.(\d+))?$/u);
	if (!dec) return void 0;
	const sign = dec[1] === "-" ? -1n : 1n;
	const part = dec[3] ?? "";
	const den = 10n ** BigInt(part.length), num = sign * BigInt(dec[2] + part), d = bigintGcd(num, den);
	return `${num / d}/${den / d}`;
}
const stripTrailingZeros = (text) => text.replace(/(\d+\.\d*?[1-9])0+(?!\d)/gu, "$1").replace(/(\d+)\.0+(?!\d)/gu, "$1");
function resolvedRules(question) {
	return makeAnswerRules({
		caseSensitive: question.answerRules?.caseSensitive ?? question.caseSensitive,
		ignoreSpaces: question.answerRules?.ignoreSpaces ?? question.normalizeSpaces,
		...question.answerRules ?? {}
	});
}
const UNAMBIGUOUS_ENGLISH_CONTRACTIONS = [
	[/\bi['’]m\b/gu, "i am"],
	[/\b(you|we|they)['’]re\b/gu, "$1 are"],
	[/\b(is|are|was|were|do|does|did|have|has|had|would|could|should)n['’]t\b/gu, "$1 not"],
	[/\b(?:can['’]t|can\s+not)\b/gu, "cannot"],
	[/\bwon['’]t\b/gu, "will not"],
	[/\blet['’]s\b/gu, "let us"],
	[/\b(that|what|where|who|there)['’]s\b/gu, "$1 is"],
	[/\b(i|you|we|they)['’]ve\b/gu, "$1 have"],
	[/\b(i|you|he|she|it|we|they)['’]ll\b/gu, "$1 will"]
];
function expandUnambiguousContractions(text) {
	let out = text;
	for (const [pattern, replacement] of UNAMBIGUOUS_ENGLISH_CONTRACTIONS) out = out.replace(pattern, replacement);
	return out;
}
/** Normalize one candidate or learner answer string strictly according to the sealed question rules. */
function normalizedAnswer(question, value) {
	const rules = resolvedRules(question);
	let text = value.normalize("NFKC").trim();
	if (rules.normalizeMathOperators) text = text.replace(/\s*\[(?:退位点|进位):[^\]]+\]\s*$/u, "").replace(/[×·✕✖＊*]/gu, "*").replace(/[÷∕／/]/gu, "/").replace(/[∶：]/gu, ":").replace(/[＝=]/gu, "=").replace(/[－−–—]/gu, "-").replace(/[＋]/gu, "+").replace(/[＜]/gu, "<").replace(/[＞]/gu, ">");
	if (rules.normalizeRemainder) text = text.replace(/^\s*([+-]?\d+)\s*(?:……|\.{3,}|…+|余|余数|r)\s*(\d+)\s*$/iu, "$1...$2");
	if (rules.normalizeUnitAlias) for (const [pattern, replacement] of UNIT_ALIASES) text = text.replace(pattern, replacement);
	if (!rules.caseSensitive) text = text.toLowerCase();
	if (rules.contractionInsensitive) text = expandUnambiguousContractions(text).replace(/['’]/gu, "");
	if (rules.ignoreHyphen) text = text.replace(/[-‐‑‒–—]/gu, " ");
	if (rules.ignorePunctuation) text = text.replace(/[.,;:!?"“”‘’()[\]{}，。！？；：、（）《》【】「」『』……—·]/gu, " ");
	text = rules.ignoreSpaces ? text.replace(/\s+/gu, "") : text.replace(/\s+/gu, " ").trim();
	if (rules.normalizeTrailingZeros) text = stripTrailingZeros(text);
	if (rules.equivalentFractionDecimal) {
		const rational = parseSimpleRational(text);
		if (rational) return `Q:${rational}`;
	}
	return text;
}
/** Only the sealed rules determine a suggestion; final results require parent confirmation. */
function scoreExamAnswer(question, response) {
	if (!response.trim()) return {
		questionId: question.id,
		response,
		status: "blank",
		score: 0,
		reason: "已确认未作答"
	};
	if (question.kind === "short-answer") return {
		questionId: question.id,
		response,
		status: "pending",
		score: null,
		reason: "简答／仿写题需由家长对照参考答案与采分要点核验打分"
	};
	if ((question.kind === "mental-math" || question.kind === "fill") && question.subItems?.length) {
		const parts = response.split(/\r?\n|[,，;；、]+/u).map((item) => item.trim()).filter(Boolean);
		let matched = 0;
		for (let index = 0; index < question.subItems.length; index += 1) {
			const sub = question.subItems[index];
			const learner = parts[index] ?? "";
			if (learner && sub.acceptedAnswers.some((expected) => normalizedAnswer(question, expected) === normalizedAnswer(question, learner))) matched += 1;
		}
		const total = question.subItems.length;
		if (matched === total) return {
			questionId: question.id,
			response,
			status: "correct",
			score: question.maxPoints,
			reason: `全部 ${total} 个分项均匹配固定版本答案`
		};
		if (matched > 0) {
			const partialScore = Math.round(question.maxPoints * matched / total * 100) / 100;
			return {
				questionId: question.id,
				response,
				status: "partial",
				score: partialScore,
				reason: `匹配 ${matched} / ${total} 个分项，请核对`
			};
		}
		return {
			questionId: question.id,
			response,
			status: "incorrect",
			score: 0,
			reason: `匹配 0 / ${total} 个分项，请核对`
		};
	}
	const matches = question.acceptedAnswers.some((value) => normalizedAnswer(question, value) === normalizedAnswer(question, response));
	return {
		questionId: question.id,
		response,
		status: matches ? "correct" : "incorrect",
		score: matches ? question.maxPoints : 0,
		reason: matches ? "符合固定版本的可接受答案" : "未匹配固定版本的可接受答案，请核对"
	};
}
//#endregion
//#region lib/types/student/exams/store.js
function requireSheetReferences(version) {
	for (const question of version.questions) {
		if (!question.chineseSheet && !question.englishSheet) continue;
		const reference = question.concepts[0];
		if (!reference?.pageId || !reference.contentSha256) throw new ExamError("invalid", "请先为听写题关联来源课页");
	}
}
/** Structured domain error raised by ExamStore for invalid, missing, conflicting, or unavailable operations. */
var ExamError = class extends Error {
	code;
	constructor(code, message) {
		super(message);
		this.code = code;
	}
};
const hash$1 = (value) => createHash("sha256").update(value).digest("hex");
const json$2 = JSON.stringify;
const parseFailedMeta = (raw) => {
	try {
		return JSON.parse(String(raw));
	} catch {
		return {};
	}
};
const unresolved = (answer) => answer.status === "unreadable" || answer.status === "pending";
/** Durable SQLite store for Study exam versions, attempts, photos, reviews, hints, and mistake links. */
var ExamStore = class {
	db;
	workspace;
	mistakes;
	constructor(db, workspace, mistakes = new MistakeStore(db, workspace)) {
		this.db = db;
		this.workspace = workspace;
		this.mistakes = mistakes;
		db.exec([
			"CREATE TABLE IF NOT EXISTS exam_papers (paper_id TEXT PRIMARY KEY, owner TEXT NOT NULL, title TEXT NOT NULL, subject TEXT NOT NULL, book_id TEXT NOT NULL, latest_version_id TEXT, row_revision INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL) STRICT;",
			"CREATE INDEX IF NOT EXISTS exam_papers_owner_updated ON exam_papers(owner, updated_at DESC);",
			"CREATE TABLE IF NOT EXISTS exam_versions (version_id TEXT PRIMARY KEY, paper_id TEXT NOT NULL REFERENCES exam_papers, version_number INTEGER NOT NULL, status TEXT NOT NULL CHECK(status IN ('draft','sealed')), body TEXT NOT NULL CHECK(json_valid(body)), body_hash TEXT NOT NULL, row_revision INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL, sealed_at INTEGER, UNIQUE(paper_id,version_number)) STRICT;",
			"CREATE TABLE IF NOT EXISTS exam_attempts (attempt_id TEXT PRIMARY KEY, attempt_code TEXT NOT NULL UNIQUE, request_id TEXT NOT NULL UNIQUE, owner TEXT NOT NULL, learner_id TEXT NOT NULL, term_id TEXT NOT NULL, source_session_id TEXT NOT NULL, paper_id TEXT NOT NULL REFERENCES exam_papers, version_id TEXT NOT NULL REFERENCES exam_versions, mode TEXT NOT NULL CHECK(mode IN ('online','paper')), state TEXT NOT NULL CHECK(state IN ('in-progress','awaiting-pages','submitted','review','confirmed')), started_at INTEGER NOT NULL, submitted_at INTEGER, actual_date TEXT, duration_minutes INTEGER, answers_json TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(answers_json)), review_json TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(review_json)), result_json TEXT CHECK(result_json IS NULL OR json_valid(result_json)), row_revision INTEGER NOT NULL DEFAULT 1, confirm_request_id TEXT, confirm_hash TEXT) STRICT;",
			"CREATE INDEX IF NOT EXISTS exam_attempts_paper ON exam_attempts(paper_id,started_at DESC);",
			"CREATE INDEX IF NOT EXISTS exam_attempts_owner_started ON exam_attempts(owner,started_at DESC);",
			"CREATE INDEX IF NOT EXISTS exam_attempts_owner_state_started ON exam_attempts(owner,state,started_at DESC);",
			"CREATE INDEX IF NOT EXISTS exam_attempts_version ON exam_attempts(version_id);",
			"CREATE TABLE IF NOT EXISTS exam_transcriptions (request_id TEXT PRIMARY KEY, attempt_id TEXT NOT NULL REFERENCES exam_attempts, photos_json TEXT NOT NULL CHECK(json_valid(photos_json)), answers_json TEXT NOT NULL CHECK(json_valid(answers_json)), state TEXT NOT NULL CHECK(state IN ('running','complete','unknown','superseded')), created_at INTEGER NOT NULL) STRICT;",
			"CREATE INDEX IF NOT EXISTS exam_transcriptions_attempt_state ON exam_transcriptions(attempt_id,state);",
			"CREATE TABLE IF NOT EXISTS exam_generations (request_id TEXT PRIMARY KEY, input_hash TEXT NOT NULL, state TEXT NOT NULL CHECK(state IN ('running','complete')), result_json TEXT NOT NULL CHECK(json_valid(result_json)), created_at INTEGER NOT NULL) STRICT;",
			"CREATE TABLE IF NOT EXISTS exam_photos (photo_id TEXT PRIMARY KEY, attempt_id TEXT NOT NULL REFERENCES exam_attempts, page_number INTEGER NOT NULL, sha256 TEXT NOT NULL, media_type TEXT NOT NULL, relative_path TEXT NOT NULL UNIQUE, selected INTEGER NOT NULL DEFAULT 0 CHECK(selected IN (0,1)), created_at INTEGER NOT NULL, UNIQUE(attempt_id,page_number,photo_id)) STRICT;",
			"CREATE INDEX IF NOT EXISTS exam_photos_page ON exam_photos(attempt_id,page_number,created_at);",
			"CREATE TABLE IF NOT EXISTS exam_corrections (correction_id TEXT PRIMARY KEY, request_id TEXT NOT NULL UNIQUE, attempt_id TEXT NOT NULL REFERENCES exam_attempts, question_id TEXT NOT NULL, previous_json TEXT NOT NULL CHECK(json_valid(previous_json)), current_json TEXT NOT NULL CHECK(json_valid(current_json)), reviewer_session_id TEXT NOT NULL, created_at INTEGER NOT NULL) STRICT;",
			"CREATE TABLE IF NOT EXISTS exam_hints (request_id TEXT PRIMARY KEY, attempt_id TEXT NOT NULL REFERENCES exam_attempts, question_id TEXT NOT NULL, created_at INTEGER NOT NULL) STRICT;",
			"CREATE INDEX IF NOT EXISTS exam_hints_attempt_question ON exam_hints(attempt_id,question_id);",
			"CREATE TABLE IF NOT EXISTS exam_operations (request_id TEXT PRIMARY KEY, input_hash TEXT NOT NULL, result_json TEXT NOT NULL CHECK(json_valid(result_json)), created_at INTEGER NOT NULL) STRICT;"
		].join(""));
		this.migrateSchemas();
		this.recoverPhotoWrites();
	}
	transaction(fn) {
		return runImmediateTransaction(this.db, fn);
	}
	run(owner, requestId, input, fn) {
		const digest = hash$1(json$2({
			owner,
			input
		}));
		return this.transaction(() => {
			const old = this.db.prepare("SELECT input_hash,result_json FROM exam_operations WHERE request_id=?").get(requestId);
			if (old) {
				if (old.input_hash !== digest) throw new ExamError("conflict", "同一请求编号不能用于不同内容");
				const saved = JSON.parse(String(old.result_json));
				if (saved && typeof saved === "object" && "id" in saved && typeof saved.id === "string") return this.getAttempt(saved.id);
				return saved;
			}
			const result = fn();
			this.db.prepare("INSERT INTO exam_operations VALUES(?,?,?,?)").run(requestId, digest, json$2(result), Date.now());
			return result;
		});
	}
	version(id, cache) {
		const cached = cache?.get(id);
		if (cached) return cached;
		const row = this.db.prepare("SELECT exam_versions.*,exam_papers.owner FROM exam_versions JOIN exam_papers USING(paper_id) WHERE version_id=?").get(id);
		if (!row) throw new ExamError("missing", "试卷版本不存在");
		const parsed = {
			...row,
			body: examVersionSchema.parse(JSON.parse(String(row.body)))
		};
		cache?.set(id, parsed);
		return parsed;
	}
	attemptRow(id, owner) {
		const row = this.db.prepare("SELECT * FROM exam_attempts WHERE attempt_id=?").get(id);
		if (!row || owner !== void 0 && row.owner !== owner) throw new ExamError("missing", "本次作答不存在");
		return row;
	}
	questionHintCount(attemptId, questionId) {
		return Number(this.db.prepare("SELECT COUNT(*) AS n FROM exam_hints WHERE attempt_id=? AND question_id=?").get(attemptId, questionId).n);
	}
	nextVersionNumber(paperId) {
		return Number(this.db.prepare("SELECT COALESCE(MAX(version_number),0)+1 AS n FROM exam_versions WHERE paper_id=?").get(paperId).n);
	}
	toAttempt(row, versionCache) {
		const attemptId = String(row.attempt_id), version = this.version(String(row.version_id), versionCache);
		const result = row.result_json ? JSON.parse(String(row.result_json)) : void 0;
		const hintCounts = /* @__PURE__ */ new Map();
		for (const hintRow of this.db.prepare("SELECT question_id,COUNT(*) AS n FROM exam_hints WHERE attempt_id=? GROUP BY question_id").all(attemptId)) hintCounts.set(String(hintRow.question_id), Number(hintRow.n));
		const parsedAnswers = JSON.parse(String(row.answers_json));
		return {
			id: attemptId,
			paperId: String(row.paper_id),
			versionId: String(row.version_id),
			code: String(row.attempt_code),
			expectedPageCount: this.pageCount(version.body),
			versionNumber: Number(version.version_number),
			title: version.body.title,
			subject: version.body.subject,
			scopeTitle: version.body.scopeTitle,
			mode: row.mode,
			state: row.state,
			startedAt: Number(row.started_at),
			...row.submitted_at == null ? {} : { submittedAt: Number(row.submitted_at) },
			...row.actual_date == null ? {} : { actualDate: String(row.actual_date) },
			...row.duration_minutes == null ? {} : { durationMinutes: Number(row.duration_minutes) },
			hintedQuestionIds: [...hintCounts.keys()],
			answers: parsedAnswers.map((answer) => ({
				...answer,
				hintCount: hintCounts.get(answer.questionId) ?? 0
			})),
			...row.mode === "online" && row.state === "in-progress" && version.body.rules.feedback === "per-question" ? { feedback: parsedAnswers.map((answer) => scoreExamAnswer(version.body.questions.find((q) => q.id === answer.questionId), answer.response)) } : {},
			review: JSON.parse(String(row.review_json)),
			photos: this.photos(attemptId),
			...result ? { result } : {},
			rowRevision: Number(row.row_revision)
		};
	}
	list(owner) {
		const versionCache = /* @__PURE__ */ new Map();
		return {
			papers: this.db.prepare("SELECT * FROM exam_papers WHERE owner=? ORDER BY updated_at DESC").all(owner).map((row) => {
				const v = row.latest_version_id ? this.version(String(row.latest_version_id), versionCache) : void 0;
				const last = this.db.prepare("SELECT attempt_id,state FROM exam_attempts WHERE paper_id=? ORDER BY started_at DESC LIMIT 1").get(String(row.paper_id));
				return {
					id: String(row.paper_id),
					title: String(row.title),
					subject: row.subject,
					bookId: String(row.book_id),
					versionId: String(row.latest_version_id ?? ""),
					versionNumber: Number(v?.version_number ?? 0),
					sealed: v?.status === "sealed",
					state: last ? String(last.state) : v?.status === "draft" ? "draft" : "confirmed",
					questionCount: v?.body.questions.length ?? 0,
					totalPoints: v?.body.totalPoints ?? 0,
					...last ? { latestAttemptId: String(last.attempt_id) } : {},
					createdAt: Number(row.created_at)
				};
			}),
			attempts: this.db.prepare("SELECT * FROM exam_attempts WHERE owner=? ORDER BY started_at DESC LIMIT 100").all(owner).map((row) => this.toAttempt(row, versionCache))
		};
	}
	/** List unconfirmed exam attempts with their owning session IDs for authorized home and parent summaries. */
	pendingSummaries(owner) {
		return this.db.prepare(`SELECT a.attempt_id,a.attempt_code,a.mode,a.state,a.source_session_id,a.started_at,
      json_extract(v.body,'$.title') AS title, json_extract(v.body,'$.subject') AS subject
      FROM exam_attempts a JOIN exam_versions v ON v.version_id=a.version_id
      WHERE a.owner=? AND a.state <> 'confirmed' ORDER BY a.started_at DESC,a.attempt_id`).all(owner).map((row) => ({
			attemptId: String(row.attempt_id),
			code: String(row.attempt_code),
			title: String(row.title),
			subject: String(row.subject),
			mode: row.mode,
			state: row.state,
			sourceSessionId: String(row.source_session_id),
			startedAt: Number(row.started_at)
		}));
	}
	getAttempt(id, owner) {
		return this.toAttempt(this.attemptRow(id, owner));
	}
	getAttemptForPhone(locator, owner) {
		const row = this.db.prepare("SELECT * FROM exam_attempts WHERE attempt_id=? OR attempt_code=?").get(locator, locator.toUpperCase());
		if (!row || row.owner !== owner) throw new ExamError("missing", "本次作答不存在");
		const attempt = this.toAttempt(row);
		if (attempt.mode !== "paper") throw new ExamError("invalid", "只能交回纸面作答");
		return {
			attemptId: attempt.id,
			code: attempt.code,
			title: attempt.title,
			paperId: attempt.paperId,
			versionId: attempt.versionId,
			versionNumber: attempt.versionNumber,
			state: attempt.state,
			expectedPageCount: attempt.expectedPageCount,
			pages: attempt.photos
		};
	}
	getVersion(id, owner) {
		const row = this.version(id);
		if (owner !== void 0 && row.owner !== owner) throw new ExamError("missing", "试卷版本不存在");
		return {
			paperId: String(row.paper_id),
			version: row.body,
			versionId: id,
			versionNumber: Number(row.version_number),
			sealed: row.status === "sealed",
			revision: Number(row.row_revision)
		};
	}
	confirmed(owner) {
		const versionCache = /* @__PURE__ */ new Map();
		return this.db.prepare("SELECT * FROM exam_attempts WHERE owner=? AND state='confirmed' ORDER BY started_at DESC").all(owner).map((row) => ({
			attempt: this.toAttempt(row, versionCache),
			sourceSessionId: String(row.source_session_id),
			version: this.version(String(row.version_id), versionCache).body
		}));
	}
	command(owner, learnerId, termId, sourceSessionId, reviewer, input) {
		const c = examCommandSchema.parse(input);
		switch (c.action) {
			case "list": return this.list(owner);
			case "get-attempt": return this.getAttempt(c.attemptId, owner);
			case "get-version": return this.getVersion(c.versionId, owner);
			case "save-draft": return this.saveDraft(owner, c.requestId, c.version, c.versionId, c.revision);
			case "seal": return this.seal(owner, c.requestId, c.paperId, c.versionId, c.revision);
			case "new-version": return this.newVersion(owner, c.requestId, c.paperId, c.versionId);
			case "start": return this.start(owner, learnerId, termId, sourceSessionId, c.requestId, c.paperId, c.versionId, c.mode);
			case "answer": return this.answer(owner, c.requestId, c.attemptId, c.answer);
			case "hint": return this.hint(owner, c.requestId, c.attemptId, c.questionId);
			case "submit": return this.submit(owner, c.requestId, c.attemptId);
			case "review": return this.review(owner, c.requestId, c.attemptId, c.revision, c.actualDate, c.durationMinutes, c.answers);
			case "confirm": return this.confirm(owner, c.requestId, c.attemptId, c.revision, reviewer);
			case "correct": return this.correct(owner, c.requestId, c.attemptId, c.question, c.revision, reviewer);
			case "recognize": return this.prepareReview(owner, c.requestId, c.attemptId);
			case "select-photo": return this.selectPhoto(owner, c.requestId, c.attemptId, c.pageNumber, c.photoId, c.revision);
		}
	}
	saveDraft(owner, requestId, input, versionId, revision) {
		const version = examVersionSchema.parse(input);
		requireSheetReferences(version);
		return this.run(owner, requestId, {
			action: "save-draft",
			version,
			versionId,
			revision
		}, () => {
			const current = this.db.prepare("SELECT exam_versions.*,exam_papers.owner FROM exam_versions JOIN exam_papers USING(paper_id) WHERE paper_id=? AND status='draft' ORDER BY version_number DESC LIMIT 1").get(version.paperId);
			if (versionId !== void 0) {
				if (!current || current.version_id !== versionId || Number(current.row_revision) !== revision || current.owner !== owner) throw new ExamError("conflict", "试卷草稿已变化，请刷新后核对");
			} else if (current) throw new ExamError("conflict", "已有试卷草稿，请先载入后编辑");
			return this.persistDraft(owner, version);
		});
	}
	persistDraft(owner, version) {
		const body = json$2(version), now = Date.now();
		const paper = this.db.prepare("SELECT * FROM exam_papers WHERE paper_id=?").get(version.paperId);
		if (!paper) this.db.prepare("INSERT INTO exam_papers(paper_id,owner,title,subject,book_id,created_at,updated_at) VALUES(?,?,?,?,?,?,?)").run(version.paperId, owner, version.title, version.subject, version.bookId, now, now);
		else {
			if (paper.owner !== owner) throw new ExamError("missing", "试卷不存在");
			if (paper.latest_version_id && this.version(String(paper.latest_version_id)).status === "sealed") throw new ExamError("conflict", "已固定版本不能修改，请另存新版本");
		}
		const draft = this.db.prepare("SELECT * FROM exam_versions WHERE paper_id=? AND status='draft' ORDER BY version_number DESC LIMIT 1").get(version.paperId);
		if (draft && this.db.prepare("SELECT 1 FROM exam_attempts WHERE version_id=?").get(String(draft.version_id))) throw new ExamError("conflict", "已有作答引用此版本，不能覆盖");
		const versionId = draft ? String(draft.version_id) : randomUUID();
		const number = draft ? Number(draft.version_number) : this.nextVersionNumber(version.paperId);
		this.db.prepare("INSERT INTO exam_versions(version_id,paper_id,version_number,status,body,body_hash,row_revision,created_at) VALUES(?,?,?,'draft',?,?,1,?) ON CONFLICT(version_id) DO UPDATE SET body=excluded.body,body_hash=excluded.body_hash,row_revision=exam_versions.row_revision+1 WHERE exam_versions.status='draft'").run(versionId, version.paperId, number, body, hash$1(body), now);
		this.db.prepare("UPDATE exam_papers SET title=?,subject=?,book_id=?,latest_version_id=?,row_revision=row_revision+1,updated_at=? WHERE paper_id=?").run(version.title, version.subject, version.bookId, versionId, now, version.paperId);
		const saved = this.db.prepare("SELECT row_revision FROM exam_versions WHERE version_id=?").get(versionId);
		return {
			paperId: version.paperId,
			versionId,
			versionNumber: number,
			sealed: false,
			version,
			revision: Number(saved.row_revision)
		};
	}
	/** Return the set of question IDs for which the learner requested at least one hint in this attempt. */
	hintedQuestionIds(attemptId) {
		return new Set(this.db.prepare("SELECT DISTINCT question_id FROM exam_hints WHERE attempt_id=?").all(attemptId).map((row) => String(row.question_id)));
	}
	beginGeneration(requestId, inputHash) {
		const saved = this.db.prepare("SELECT input_hash,state,result_json FROM exam_generations WHERE request_id=?").get(requestId);
		if (!saved) return void 0;
		if (saved.input_hash !== inputHash) throw new ExamError("conflict", "同一生成编号不能用于不同试卷要求");
		if (saved.state !== "complete") throw new ExamError("conflict", parseFailedMeta(saved.result_json).failed ? "上次出题请求已失败且结果未知。请刷新试卷列表，确认没有草稿后发起新的出题请求。" : "上次出题请求的结果未知。请刷新试卷列表，确认没有草稿后再明确重试。");
		return JSON.parse(String(saved.result_json));
	}
	reserveGeneration(requestId, inputHash) {
		return this.transaction(() => {
			const prior = this.beginGeneration(requestId, inputHash);
			if (prior) return prior;
			this.db.prepare("INSERT INTO exam_generations(request_id,input_hash,state,result_json,created_at) VALUES(?,?,'running','{}',?)").run(requestId, inputHash, Date.now());
		});
	}
	commitGeneratedDraft(owner, requestId, inputHash, input) {
		return this.transaction(() => {
			const reservation = this.db.prepare("SELECT state,input_hash,result_json FROM exam_generations WHERE request_id=?").get(requestId);
			if (!reservation || reservation.input_hash !== inputHash) throw new ExamError("conflict", "出题请求没有有效预留");
			if (reservation.state === "complete") return JSON.parse(String(reservation.result_json));
			if (reservation.state !== "running" || parseFailedMeta(reservation.result_json).failed) throw new ExamError("conflict", "出题请求已失效，请发起新的出题请求");
			const result = this.persistDraft(owner, examVersionSchema.parse(input));
			this.db.prepare("UPDATE exam_generations SET state='complete',result_json=?,created_at=? WHERE request_id=? AND state='running'").run(json$2(result), Date.now(), requestId);
			return result;
		});
	}
	/** Mark a failed or canceled generation reservation so callers can distinguish aborted work from live runs. */
	failGeneration(requestId) {
		const now = Date.now();
		this.db.prepare("UPDATE exam_generations SET result_json=?,created_at=? WHERE request_id=? AND state='running'").run(json$2({
			failed: true,
			at: now
		}), now, requestId);
	}
	beginTranscription(owner, requestId, attemptId, revision, allowRetry = false) {
		return this.transaction(() => {
			const row = this.attemptRow(attemptId, owner), version = this.version(String(row.version_id)).body;
			const photos = this.toAttempt(row).photos.filter((photo) => photo.state === "selected"), photosJson = json$2(photos);
			this.assertPages(version, photos);
			const prior = this.db.prepare("SELECT attempt_id,photos_json,answers_json,state FROM exam_transcriptions WHERE request_id=?").get(requestId);
			if (prior) {
				if (prior.attempt_id !== attemptId || hash$1(String(prior.photos_json)) !== hash$1(photosJson)) throw new ExamError("conflict", "相同转写编号不能用于不同照片");
				if (prior.state === "complete" && JSON.parse(String(prior.answers_json)).length) return {
					cached: this.getAttempt(attemptId, owner),
					version,
					photos
				};
				throw new ExamError("conflict", "上次答案转写的结果未知。请对照原图手动核验，或明确发起新的转写。");
			}
			if (this.db.prepare("SELECT 1 FROM exam_transcriptions WHERE attempt_id=? AND photos_json=? AND state='complete' LIMIT 1").get(attemptId, photosJson)) return {
				cached: this.getAttempt(attemptId, owner),
				version,
				photos
			};
			if (this.db.prepare("SELECT request_id FROM exam_transcriptions WHERE attempt_id=? AND photos_json=? AND state='running' LIMIT 1").get(attemptId, photosJson)) throw new ExamError("conflict", "相同照片已有正在进行的转写请求，请等待结果或对照原图手动核验。");
			const unknown = this.db.prepare("SELECT request_id FROM exam_transcriptions WHERE attempt_id=? AND photos_json=? AND state='unknown'").all(attemptId, photosJson);
			if (unknown.length && !allowRetry) throw new ExamError("conflict", "上次答案转写的结果未知。刷新确认没有已保存结果后，使用“重新发起”明确重试。");
			if (unknown.length) this.db.prepare("UPDATE exam_transcriptions SET state='superseded',created_at=? WHERE attempt_id=? AND photos_json=? AND state='unknown'").run(Date.now(), attemptId, photosJson);
			if (Number(row.row_revision) !== revision || !["awaiting-pages", "review"].includes(String(row.state))) throw new ExamError("conflict", "照片或核验内容已变化，请刷新后核对");
			this.db.prepare("INSERT INTO exam_transcriptions(request_id,attempt_id,photos_json,answers_json,state,created_at) VALUES(?,?,?,'[]','running',?)").run(requestId, attemptId, photosJson, Date.now());
			return {
				version,
				photos
			};
		});
	}
	/** Keep a failed model result reserved until the parent explicitly starts a new request. */
	failTranscription(requestId, attemptId) {
		this.db.prepare("UPDATE exam_transcriptions SET state='unknown',created_at=? WHERE request_id=? AND attempt_id=? AND state='running'").run(Date.now(), requestId, attemptId);
	}
	seal(owner, requestId, paperId, versionId, revision) {
		return this.run(owner, requestId, {
			action: "seal",
			paperId,
			versionId,
			revision
		}, () => {
			const row = this.version(versionId);
			if (row.owner !== owner || row.paper_id !== paperId || row.status !== "draft" || Number(row.row_revision) !== revision) throw new ExamError("conflict", "试卷版本已变化，请刷新后核对");
			requireSheetReferences(row.body);
			const now = Date.now();
			this.db.prepare("UPDATE exam_versions SET status='sealed',sealed_at=?,row_revision=row_revision+1 WHERE version_id=? AND row_revision=? AND status='draft'").run(now, versionId, revision);
			this.db.prepare("UPDATE exam_papers SET updated_at=?,row_revision=row_revision+1 WHERE paper_id=?").run(now, paperId);
			return {
				paperId,
				versionId,
				versionNumber: Number(row.version_number),
				sealed: true,
				version: row.body,
				revision: revision + 1
			};
		});
	}
	newVersion(owner, requestId, paperId, versionId) {
		return this.run(owner, requestId, {
			action: "new-version",
			paperId,
			versionId
		}, () => {
			const source = this.version(versionId);
			if (source.owner !== owner || source.paper_id !== paperId || source.status !== "sealed") throw new ExamError("conflict", "只能从已固定版本创建新版本");
			if (this.db.prepare("SELECT 1 FROM exam_versions WHERE paper_id=? AND status='draft'").get(paperId)) throw new ExamError("conflict", "已有试卷草稿，请先完成或继续编辑");
			const version = source.body, nextId = randomUUID(), number = this.nextVersionNumber(paperId), now = Date.now(), body = json$2(version);
			this.db.prepare("INSERT INTO exam_versions(version_id,paper_id,version_number,status,body,body_hash,row_revision,created_at) VALUES(?,?,?,'draft',?,?,1,?)").run(nextId, paperId, number, body, hash$1(body), now);
			this.db.prepare("UPDATE exam_papers SET latest_version_id=?,updated_at=?,row_revision=row_revision+1 WHERE paper_id=?").run(nextId, now, paperId);
			return {
				paperId,
				versionId: nextId,
				versionNumber: number,
				sealed: false,
				version,
				revision: 1
			};
		});
	}
	start(owner, learnerId, termId, sourceSessionId, requestId, paperId, versionId, mode) {
		return this.run(owner, requestId, {
			action: "start",
			paperId,
			versionId,
			mode
		}, () => {
			const paper = this.db.prepare("SELECT owner FROM exam_papers WHERE paper_id=?").get(paperId), version = this.version(versionId);
			if (!paper || paper.owner !== owner || String(version.paper_id) !== paperId || version.status !== "sealed") throw new ExamError("conflict", "请先确认这份试卷版本");
			const attemptId = randomUUID();
			this.db.prepare("INSERT INTO exam_attempts(attempt_id,attempt_code,request_id,owner,learner_id,term_id,source_session_id,paper_id,version_id,mode,state,started_at) VALUES(?,?,?,?,?,?,?,?,?,?,'in-progress',?)").run(attemptId, this.attemptCode(), requestId, owner, learnerId, termId, sourceSessionId, paperId, versionId, mode, Date.now());
			return this.getAttempt(attemptId);
		});
	}
	answer(owner, requestId, attemptId, input) {
		return this.run(owner, requestId, {
			action: "answer",
			attemptId,
			answer: input
		}, () => {
			const row = this.attemptRow(attemptId, owner), version = this.version(String(row.version_id)).body;
			if (row.mode !== "online" || row.state !== "in-progress") throw new ExamError("conflict", "本次作答已提交或不是线上作答");
			if (version.rules.timeLimitMinutes && Date.now() > Number(row.started_at) + version.rules.timeLimitMinutes * 6e4) throw new ExamError("conflict", "作答时间已结束，请交卷");
			if (!version.questions.some((q) => q.id === input.questionId)) throw new ExamError("missing", "题目不属于本次试卷");
			const answers = JSON.parse(String(row.answers_json));
			const next = {
				...input,
				hintCount: this.questionHintCount(attemptId, input.questionId),
				updatedAt: Date.now()
			};
			const index = answers.findIndex((item) => item.questionId === input.questionId);
			if (index >= 0) answers[index] = next;
			else answers.push(next);
			this.db.prepare("UPDATE exam_attempts SET answers_json=?,row_revision=row_revision+1 WHERE attempt_id=?").run(json$2(answers), attemptId);
			return this.getAttempt(attemptId);
		});
	}
	hint(owner, requestId, attemptId, questionId) {
		return this.run(owner, requestId, {
			action: "hint",
			attemptId,
			questionId
		}, () => {
			const row = this.attemptRow(attemptId, owner), version = this.version(String(row.version_id)).body;
			const question = version.questions.find((q) => q.id === questionId);
			if (!question || row.mode !== "online" || row.state !== "in-progress" || !version.rules.hintsAllowed) throw new ExamError("invalid", "当前作答不能使用提示");
			if (!this.hintedQuestionIds(attemptId).has(questionId)) {
				this.db.prepare("INSERT INTO exam_hints VALUES(?,?,?,?)").run(requestId, attemptId, questionId, Date.now());
				this.db.prepare("UPDATE exam_attempts SET row_revision=row_revision+1 WHERE attempt_id=?").run(attemptId);
			}
			return {
				attemptId,
				questionId,
				hintCount: this.questionHintCount(attemptId, questionId),
				hint: question.hint
			};
		});
	}
	submit(owner, requestId, attemptId) {
		return this.run(owner, requestId, {
			action: "submit",
			attemptId
		}, () => {
			const row = this.attemptRow(attemptId, owner);
			if (row.mode !== "online" || row.state !== "in-progress") throw new ExamError("conflict", "本次作答已提交");
			const version = this.version(String(row.version_id)).body;
			this.db.prepare("UPDATE exam_attempts SET state='submitted',submitted_at=?,row_revision=row_revision+1 WHERE attempt_id=?").run(Date.now(), attemptId);
			const answers = new Map(JSON.parse(String(row.answers_json)).map((item) => [item.questionId, item]));
			const review = version.questions.map((question) => scoreExamAnswer(question, answers.get(question.id)?.response ?? ""));
			this.db.prepare("UPDATE exam_attempts SET state='review',review_json=?,row_revision=row_revision+1 WHERE attempt_id=?").run(json$2(review), attemptId);
			return this.getAttempt(attemptId);
		});
	}
	prepareReview(owner, requestId, attemptId) {
		return this.run(owner, requestId, {
			action: "recognize",
			attemptId
		}, () => {
			const row = this.attemptRow(attemptId, owner), version = this.version(String(row.version_id)).body;
			if (row.mode !== "paper" || row.state !== "awaiting-pages") throw new ExamError("conflict", "纸面作答页面尚未收齐");
			this.assertPages(version, this.photos(attemptId), "试卷有缺页，请补拍后再识别");
			const review = version.questions.map((q) => ({
				questionId: q.id,
				response: "",
				status: "pending",
				score: null,
				reason: "等待对照原图核验"
			}));
			this.db.prepare("UPDATE exam_attempts SET state='review',submitted_at=?,review_json=?,row_revision=row_revision+1 WHERE attempt_id=?").run(Date.now(), json$2(review), attemptId);
			return this.getAttempt(attemptId);
		});
	}
	/** Commit one transcription only while the selected photos and answer revision still match. */
	saveTranscription(owner, requestId, attemptId, revision, answers) {
		return this.transaction(() => {
			const row = this.attemptRow(attemptId, owner);
			if (row.mode !== "paper" || !["awaiting-pages", "review"].includes(String(row.state)) || Number(row.row_revision) !== revision) throw new ExamError("conflict", "照片或核验内容已变化，请刷新后核对");
			const version = this.version(String(row.version_id)).body, photos = this.photos(attemptId).filter((p) => p.state === "selected");
			this.assertPages(version, photos);
			this.assertReview(version, answers, false);
			const current = this.db.prepare("SELECT photos_json,answers_json,state FROM exam_transcriptions WHERE request_id=?").get(requestId);
			if (!current || hash$1(String(current.photos_json)) !== hash$1(json$2(photos))) throw new ExamError("conflict", "转写照片已变化，请刷新后核验");
			if (current.state === "complete" && String(current.answers_json) !== "[]") return this.getAttempt(attemptId, owner);
			if (current.state !== "running") throw new ExamError("conflict", "这次转写请求已结束，请发起新的明确请求");
			const now = Date.now();
			this.db.prepare("UPDATE exam_transcriptions SET answers_json=?,state='complete',created_at=? WHERE request_id=? AND state='running'").run(json$2(answers), now, requestId);
			this.db.prepare("UPDATE exam_attempts SET state='review',submitted_at=COALESCE(submitted_at,?),review_json=?,row_revision=row_revision+1 WHERE attempt_id=?").run(now, json$2(answers), attemptId);
			return this.getAttempt(attemptId);
		});
	}
	/** Selected page coverage is required for both manual review and model transcription. */
	assertPages(version, photos, message = "试卷有缺页，请补拍后再核验") {
		const present = new Set(photos.filter((photo) => photo.state === "selected").map((photo) => photo.pageNumber));
		if (Array.from({ length: this.pageCount(version) }, (_, index) => index + 1).some((page) => !present.has(page))) throw new ExamError("conflict", message);
	}
	review(owner, requestId, attemptId, revision, actualDate, duration, input) {
		return this.run(owner, requestId, {
			action: "review",
			attemptId,
			revision,
			actualDate,
			duration,
			answers: input
		}, () => {
			const row = this.attemptRow(attemptId, owner), version = this.version(String(row.version_id)).body;
			if (row.state !== "review" || Number(row.row_revision) !== revision) throw new ExamError("conflict", "作答已变化，请刷新后核验");
			this.assertReview(version, input, false);
			this.db.prepare("UPDATE exam_attempts SET review_json=?,actual_date=?,duration_minutes=?,row_revision=row_revision+1 WHERE attempt_id=?").run(json$2(input), actualDate ?? null, duration ?? null, attemptId);
			return this.getAttempt(attemptId);
		});
	}
	confirm(owner, requestId, attemptId, revision, reviewer) {
		const digest = hash$1(json$2({
			owner,
			action: "confirm",
			attemptId,
			revision
		}));
		return this.transaction(() => {
			const row = this.attemptRow(attemptId, owner);
			if (row.confirm_request_id === requestId) {
				if (row.confirm_hash !== digest) throw new ExamError("conflict", "相同确认编号不能用于不同内容");
				return this.getAttempt(attemptId);
			}
			if (this.db.prepare("SELECT input_hash FROM exam_operations WHERE request_id=?").get(requestId)) throw new ExamError("conflict", "同一请求编号不能用于不同内容");
			if (row.state !== "review" || Number(row.row_revision) !== revision) throw new ExamError("conflict", "作答已变化，请刷新后核验");
			const version = this.version(String(row.version_id)).body, review = JSON.parse(String(row.review_json));
			this.assertReview(version, review);
			if (row.mode === "paper") {
				const photos = this.photos(attemptId);
				this.assertPages(version, photos);
				for (const photo of photos.filter((item) => item.state === "selected")) this.photo(attemptId, photo.id);
			}
			const now = Date.now(), score = review.reduce((sum, item) => sum + (item.score ?? 0), 0);
			this.db.prepare("UPDATE exam_attempts SET state='confirmed',result_json=?,confirm_request_id=?,confirm_hash=?,row_revision=row_revision+1 WHERE attempt_id=?").run(json$2({
				score,
				totalPoints: version.totalPoints,
				confirmedAt: now,
				reviewerSessionId: reviewer
			}), requestId, digest, attemptId);
			this.writeMistakeAssociations(attemptId, version, review, now);
			const confirmed = this.getAttempt(attemptId);
			this.db.prepare("INSERT INTO exam_operations VALUES(?,?,?,?)").run(requestId, digest, json$2(confirmed), now);
			return confirmed;
		});
	}
	correct(owner, requestId, attemptId, input, revision, reviewer) {
		return this.run(owner, requestId, {
			action: "correct",
			attemptId,
			question: input,
			revision
		}, () => {
			const row = this.attemptRow(attemptId, owner);
			if (row.state !== "confirmed" || Number(row.row_revision) !== revision) throw new ExamError("conflict", "作答已变化，请刷新后更正");
			const version = this.version(String(row.version_id)).body, q = version.questions.find((item) => item.id === input.questionId);
			if (!q || input.score === null || input.score > q.maxPoints || unresolved(input)) throw new ExamError("invalid", "更正结果不完整或分数超出本题分值");
			const answers = JSON.parse(String(row.review_json)), index = answers.findIndex((item) => item.questionId === input.questionId);
			if (index < 0) throw new ExamError("missing", "题目结果不存在");
			const previous = answers[index], now = Date.now();
			answers[index] = input;
			this.assertReview(version, answers);
			const score = answers.reduce((sum, item) => sum + (item.score ?? 0), 0);
			this.db.prepare("INSERT INTO exam_corrections VALUES(?,?,?,?,?,?,?,?)").run(randomUUID(), requestId, attemptId, input.questionId, json$2(previous), json$2(input), reviewer, now);
			this.db.prepare("UPDATE exam_attempts SET review_json=?,result_json=?,row_revision=row_revision+1 WHERE attempt_id=?").run(json$2(answers), json$2({
				score,
				totalPoints: version.totalPoints,
				confirmedAt: now,
				reviewerSessionId: reviewer
			}), attemptId);
			this.writeMistakeAssociations(attemptId, version, answers, now, input.questionId);
			return this.getAttempt(attemptId);
		});
	}
	async uploadPhoto(attemptId, pageNumber, photoId, bytes) {
		textbookId.parse(attemptId);
		textbookId.parse(photoId);
		if (!Number.isInteger(pageNumber)) throw new ExamError("invalid", "请提供有效页码");
		if (!bytes.length || bytes.length > 20971520) throw new ExamError("invalid", "请选择 20 MB 以内的照片");
		const attempt = this.attemptRow(attemptId), version = this.version(String(attempt.version_id)).body;
		if (pageNumber < 1 || pageNumber > this.pageCount(version)) throw new ExamError("invalid", "页码不属于本次试卷");
		const digest = hash$1(bytes), old = this.db.prepare("SELECT * FROM exam_photos WHERE photo_id=?").get(photoId);
		if (old) {
			if (old.attempt_id !== attemptId || old.sha256 !== digest || Number(old.page_number) !== pageNumber) throw new ExamError("conflict", "相同照片编号不能用于其他内容");
			this.photo(attemptId, photoId);
			return this.photos(attemptId);
		}
		if (attempt.mode !== "paper" || ![
			"in-progress",
			"awaiting-pages",
			"review"
		].includes(String(attempt.state))) throw new ExamError("conflict", "本次作答不能接收照片");
		const info = await sharp(bytes, { limitInputPixels: 6e7 }).metadata();
		if (![
			"jpeg",
			"png",
			"webp"
		].includes(info.format ?? "") || !info.width || !info.height) throw new ExamError("invalid", "请选择有效的 JPEG、PNG 或 WebP 照片");
		await sharp(bytes, { limitInputPixels: 6e7 }).resize({
			width: 1,
			height: 1
		}).toBuffer();
		const target = join(this.workspace, ".study", "exam-sources", attemptId, "pages", photoId);
		const dirs = [
			join(this.workspace, ".study"),
			join(this.workspace, ".study", "exam-sources"),
			join(this.workspace, ".study", "exam-sources", attemptId),
			join(this.workspace, ".study", "exam-sources", attemptId, "pages")
		];
		for (const dir of dirs) {
			if ((await lstat(dir).catch(() => void 0))?.isSymbolicLink()) throw new ExamError("invalid", "试卷照片目录不能是符号链接");
			await mkdir(dir, {
				recursive: true,
				mode: 448
			});
		}
		for (const path of [target, target + ".upload"]) if ((await lstat(path).catch(() => void 0))?.isSymbolicLink()) throw new ExamError("invalid", "试卷照片不能是符号链接");
		await writeFile(target + ".upload", bytes, {
			mode: 384,
			flush: true
		});
		await rename(target + ".upload", target);
		try {
			return this.transaction(() => {
				const current = this.attemptRow(attemptId);
				if (![
					"in-progress",
					"awaiting-pages",
					"review"
				].includes(String(current.state))) throw new ExamError("conflict", "本次作答已开始核验，请刷新后核对");
				const selected = !this.db.prepare("SELECT 1 FROM exam_photos WHERE attempt_id=? AND page_number=? AND selected=1").get(attemptId, pageNumber);
				this.db.prepare("INSERT INTO exam_photos(photo_id,attempt_id,page_number,sha256,media_type,relative_path,selected,created_at) VALUES(?,?,?,?,?,?,?,?)").run(photoId, attemptId, pageNumber, digest, "image/" + info.format, ".study/exam-sources/" + attemptId + "/pages/" + photoId, Number(selected), Date.now());
				this.db.prepare("UPDATE exam_attempts SET state=CASE WHEN state='in-progress' THEN 'awaiting-pages' ELSE state END,row_revision=row_revision+1 WHERE attempt_id=?").run(attemptId);
				return this.photos(attemptId);
			});
		} catch (error) {
			await rm(target, { force: true }).catch(() => void 0);
			throw error;
		}
	}
	selectPhoto(owner, requestId, attemptId, page, photoId, revision) {
		return this.run(owner, requestId, {
			action: "select-photo",
			attemptId,
			page,
			photoId,
			revision
		}, () => {
			const row = this.attemptRow(attemptId, owner);
			if (Number(row.row_revision) !== revision || ![
				"awaiting-pages",
				"in-progress",
				"review"
			].includes(String(row.state))) throw new ExamError("conflict", "作答页面已变化，请刷新");
			if (!this.db.prepare("SELECT 1 FROM exam_photos WHERE attempt_id=? AND page_number=? AND photo_id=?").get(attemptId, page, photoId)) throw new ExamError("missing", "照片候选不存在");
			if (row.state === "review") {
				const version = this.version(String(row.version_id)).body, range = examPageRanges(version)[page - 1];
				const affected = new Set((range ? version.questions.slice(range.start, range.end) : []).map((q) => q.id));
				const review = JSON.parse(String(row.review_json)).map((a) => affected.has(a.questionId) ? {
					...a,
					status: "pending",
					score: null,
					reason: "照片已更换，请重新核验"
				} : a);
				this.db.prepare("UPDATE exam_attempts SET review_json=? WHERE attempt_id=?").run(json$2(review), attemptId);
			}
			this.db.prepare("UPDATE exam_photos SET selected=0 WHERE attempt_id=? AND page_number=?").run(attemptId, page);
			this.db.prepare("UPDATE exam_photos SET selected=1 WHERE photo_id=?").run(photoId);
			this.db.prepare("UPDATE exam_attempts SET row_revision=row_revision+1 WHERE attempt_id=?").run(attemptId);
			return this.getAttempt(attemptId);
		});
	}
	photoLookup(attemptId, photoId) {
		const row = this.db.prepare("SELECT relative_path,sha256,media_type FROM exam_photos WHERE attempt_id=? AND photo_id=?").get(attemptId, photoId);
		if (!row) throw new ExamError("missing", "试卷照片不存在");
		const file = join(this.workspace, String(row.relative_path)), study = join(this.workspace, ".study"), root = join(study, "exam-sources");
		return {
			row,
			file,
			paths: [
				study,
				root,
				join(root, attemptId),
				join(root, attemptId, "pages"),
				file
			]
		};
	}
	verifyPhotoMeta(info) {
		if (!info?.isFile()) throw new ExamError("missing", "试卷照片不存在");
		if (info.size > 20971520) throw new ExamError("invalid", "试卷照片超过 20 MB 上限");
	}
	finalizePhoto(row, realRoot, realFile, bytes) {
		if (realFile !== realRoot && !realFile.startsWith(realRoot + sep)) throw new ExamError("invalid", "试卷照片超出工作区范围");
		if (hash$1(bytes) !== row.sha256) throw new ExamError("conflict", "试卷照片已改变，请重新同步");
		return {
			bytes,
			sha256: String(row.sha256),
			mediaType: String(row.media_type)
		};
	}
	photo(attemptId, photoId) {
		const { row, file, paths } = this.photoLookup(attemptId, photoId);
		for (const path of paths) if (lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink()) throw new ExamError("invalid", "试卷照片目录不能是符号链接");
		this.verifyPhotoMeta(lstatSync(file, { throwIfNoEntry: false }));
		const realFile = realpathSync(file);
		return this.finalizePhoto(row, realpathSync(this.workspace), realFile, readFileSync(realFile));
	}
	/** Asynchronously read a retained exam photo without blocking the event loop. */
	async photoAsync(attemptId, photoId) {
		const { row, file, paths } = this.photoLookup(attemptId, photoId);
		for (const path of paths) if ((await lstat(path).catch(() => void 0))?.isSymbolicLink()) throw new ExamError("invalid", "试卷照片目录不能是符号链接");
		this.verifyPhotoMeta(await lstat(file).catch(() => void 0));
		const realFile = await realpath(file);
		return this.finalizePhoto(row, await realpath(this.workspace), realFile, await readFile(realFile));
	}
	/** Validate a structured mistake source against the confirmed attempt's current paper record. */
	validateMistakeSource(owner, source) {
		const attempt = this.getAttempt(source.attemptId, owner);
		if (attempt.state !== "confirmed" || attempt.paperId !== source.paperId || attempt.versionId !== source.versionId) throw new ExamError("invalid", "错题来源必须属于已确认的试卷作答");
		const version = this.version(attempt.versionId).body, index = version.questions.findIndex((q) => q.id === source.questionId);
		const answer = attempt.review.find((row) => row.questionId === source.questionId);
		if (index < 0 || !answer || ![
			"incorrect",
			"partial",
			"blank"
		].includes(answer.status)) throw new ExamError("invalid", "这道题没有已确认的错题结果");
		const expectedPhotos = attempt.mode === "paper" ? attempt.photos.filter((p) => p.state === "selected" && p.pageNumber === examQuestionPage(version, index)).map((p) => p.id) : [];
		if (json$2(source.photos) !== json$2(expectedPhotos)) throw new ExamError("invalid", "错题来源照片与已确认试卷不匹配");
		return {
			attempt,
			question: version.questions[index],
			answer,
			number: String(index + 1)
		};
	}
	photos(attemptId) {
		return this.db.prepare("SELECT * FROM exam_photos WHERE attempt_id=? ORDER BY page_number,created_at,photo_id").all(attemptId).map((row) => examPhotoSchema.parse({
			id: row.photo_id,
			attemptId: row.attempt_id,
			pageNumber: row.page_number,
			sha256: row.sha256,
			mediaType: row.media_type,
			state: row.selected ? "selected" : "received",
			createdAt: row.created_at
		}));
	}
	pageCount(version) {
		return Math.max(1, examPageRanges(version).length);
	}
	assertReview(version, answers, complete = true) {
		if (answers.length !== version.questions.length || new Set(answers.map((item) => item.questionId)).size !== answers.length) throw new ExamError("invalid", "核验必须包含每一道题");
		for (const item of answers) {
			const question = version.questions.find((value) => value.id === item.questionId);
			if (!question) throw new ExamError("invalid", "题目不属于本次试卷");
			if (!complete && unresolved(item) && item.score === null) continue;
			if (unresolved(item) || item.score === null || item.score > question.maxPoints) throw new ExamError("invalid", "仍有题目未判定或分数超出范围");
			if (item.status === "correct" && item.score !== question.maxPoints) throw new ExamError("invalid", "答对题的得分必须等于本题满分");
			if (item.status === "correct" && !item.response.trim()) throw new ExamError("invalid", "答对题必须保留核验后的答案");
			if (item.status === "incorrect" && item.score !== 0) throw new ExamError("invalid", "答错题的得分必须为 0");
			if (item.status === "incorrect" && !item.response.trim()) throw new ExamError("invalid", "空白答题区必须标记为未作答");
			if (item.status === "blank" && (item.score !== 0 || item.response.trim())) throw new ExamError("invalid", "未作答必须确认答案为空并记 0 分");
			if (item.status === "partial" && !(item.score > 0 && item.score < question.maxPoints)) throw new ExamError("invalid", "部分正确的得分必须介于 0 和满分之间");
		}
	}
	writeMistakeAssociations(attemptId, version, answers, at, onlyQuestionId) {
		const attempt = this.attemptRow(attemptId);
		const selectedPhotos = String(attempt.mode) === "paper" ? this.photos(attemptId).filter((p) => p.state === "selected") : [];
		const batch = captureSchema.parse({
			id: attemptId,
			title: version.title,
			subject: version.subject,
			date: String(attempt.actual_date ?? ""),
			closed: true,
			pages: []
		});
		const batchKey = "batch/" + attemptId;
		const batchRow = this.mistakes.row(batchKey);
		if (!batchRow?.value) this.mistakes.writeSourceInTransaction(batchKey, `exam-${attemptId}-${(batchRow?.revision ?? 0) + 1}`, batch, batch);
		const active = /* @__PURE__ */ new Set();
		for (const answer of answers.filter((item) => [
			"incorrect",
			"partial",
			"blank"
		].includes(item.status))) {
			const question = version.questions.find((item) => item.id === answer.questionId), qIndex = version.questions.indexOf(question);
			const mistakeId = hash$1(attemptId + "/" + question.id).slice(0, 40), key = "question/" + mistakeId;
			active.add(mistakeId);
			if (onlyQuestionId && question.id !== onlyQuestionId) continue;
			const existing = this.mistakes.row(key)?.value;
			if (existing && !("stem" in existing)) throw new ExamError("invalid", "错题来源不匹配");
			const defaultLinks = question.concepts.flatMap((c) => c.pageId && c.contentSha256 ? [{
				bookId: c.bookId,
				pageId: c.pageId,
				lessonId: c.lessonId,
				conceptId: c.conceptId,
				indexSha256: c.indexSha256,
				contentSha256: c.contentSha256,
				label: c.conceptTitle
			}] : []);
			const mergedLinks = existing?.links.length ? [...existing.links, ...defaultLinks.filter((l) => !existing.links.some((old) => old.bookId === l.bookId && old.pageId === l.pageId && old.lessonId === l.lessonId && old.conceptId === l.conceptId))].slice(0, 20) : defaultLinks;
			const defaultChineseTags = version.subject === "chinese" ? question.kind === "dictation" ? ["typo"] : question.kind === "recitation" ? ["recitation"] : [] : [];
			const mistake = mistakeSchema.parse({
				id: mistakeId,
				batchId: attemptId,
				number: String(qIndex + 1),
				stem: question.prompt,
				answer: answer.response,
				...answer.responseEvidence ? { responseEvidence: answer.responseEvidence } : {},
				reference: question.acceptedAnswers.join(" / "),
				note: (answer.status === "blank" ? "确认未作答 · " : "") + answer.reason,
				...existing?.errorTags?.length ? { errorTags: existing.errorTags } : defaultChineseTags.length ? { errorTags: defaultChineseTags } : {},
				judgment: answer.status === "partial" ? "partial" : "wrong",
				grading: "parent",
				confirmed: true,
				regions: existing?.regions ?? [],
				examSource: {
					paperId: version.paperId,
					versionId: String(attempt.version_id),
					attemptId,
					questionId: question.id,
					photos: selectedPhotos.filter((p) => p.pageNumber === examQuestionPage(version, qIndex)).map((p) => p.id)
				},
				links: mergedLinks
			});
			this.mistakes.writeSourceInTransaction(key, "exam-result-" + attemptId + "-" + hash$1(json$2(mistake)).slice(0, 16), mistake, mistake);
		}
		for (const value of this.mistakes.questions(attemptId)) {
			if (value.examSource?.attemptId !== attemptId || active.has(value.id)) continue;
			if (onlyQuestionId && value.examSource.questionId !== onlyQuestionId) continue;
			const removal = {
				deleted: value.id,
				at
			};
			this.mistakes.writeSourceInTransaction("question/" + value.id, "exam-result-" + attemptId + "-" + hash$1(json$2(removal)).slice(0, 16), removal, null);
		}
	}
	ensureColumn(table, column, definition) {
		if (!this.db.prepare(`PRAGMA table_info(${table})`).all().some((item) => item.name === column)) this.db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
	}
	migrateSchemas() {
		this.ensureColumn("exam_attempts", "attempt_code", "TEXT");
		this.db.exec("CREATE UNIQUE INDEX IF NOT EXISTS exam_attempt_code ON exam_attempts(attempt_code)");
		for (const row of this.db.prepare("SELECT attempt_id FROM exam_attempts WHERE attempt_code IS NULL").all()) this.db.prepare("UPDATE exam_attempts SET attempt_code=? WHERE attempt_id=?").run(this.attemptCode(), row.attempt_id);
		this.ensureColumn("exam_generations", "state", "TEXT NOT NULL DEFAULT 'complete'");
		this.ensureColumn("exam_transcriptions", "photos_json", "TEXT NOT NULL DEFAULT '[]'");
		this.ensureColumn("exam_transcriptions", "answers_json", "TEXT NOT NULL DEFAULT '[]'");
		this.ensureColumn("exam_transcriptions", "state", "TEXT NOT NULL DEFAULT 'unknown' CHECK(state IN ('running','complete','unknown','superseded'))");
		this.db.exec("UPDATE exam_transcriptions SET state=CASE WHEN answers_json<>'[]' THEN 'complete' ELSE 'unknown' END WHERE state='unknown'; UPDATE exam_transcriptions SET state='unknown' WHERE state='running'");
	}
	attemptCode() {
		const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
		let code = "";
		do
			code = Array.from(randomBytes(8), (byte) => alphabet[byte % 32]).join("");
		while (this.db.prepare("SELECT 1 FROM exam_attempts WHERE attempt_code=?").get(code));
		return code;
	}
	recoverPhotoWrites() {
		const keep = new Set(this.db.prepare("SELECT relative_path FROM exam_photos").all().map((row) => String(row.relative_path)));
		if (lstatSync(join(this.workspace, ".study"), { throwIfNoEntry: false })?.isSymbolicLink()) throw new Error("Study exam photo directory must not be a symbolic link.");
		const root = join(this.workspace, ".study", "exam-sources"), rootInfo = lstatSync(root, { throwIfNoEntry: false });
		if (!rootInfo?.isDirectory() || rootInfo.isSymbolicLink()) return;
		for (const attempt of readdirSync(root, { withFileTypes: true })) if (attempt.isDirectory() && !attempt.isSymbolicLink()) {
			const pages = join(root, attempt.name, "pages"), info = lstatSync(pages, { throwIfNoEntry: false });
			if (!info?.isDirectory() || info.isSymbolicLink()) continue;
			for (const page of readdirSync(pages, { withFileTypes: true })) {
				if (!page.isFile() || page.isSymbolicLink()) continue;
				const relativePath = ".study/exam-sources/" + attempt.name + "/pages/" + page.name;
				if (page.name.endsWith(".upload") || !keep.has(relativePath)) rmSync(join(pages, page.name), { force: true });
			}
		}
	}
};
//#endregion
//#region lib/types/student/workbooks/intake-store.js
/** Intake metadata uses page-local revisions and the existing workspace transaction queue. */
var WorkbookIntakeStore = class {
	db;
	migrated = /* @__PURE__ */ new Set();
	constructor(db) {
		this.db = db;
		db.exec(`CREATE TABLE IF NOT EXISTS workbook_assets(id TEXT PRIMARY KEY,workbook TEXT NOT NULL REFERENCES workbooks(id),request TEXT,body TEXT NOT NULL CHECK(json_valid(body)),UNIQUE(workbook,request)) STRICT;
      CREATE INDEX IF NOT EXISTS workbook_assets_workbook ON workbook_assets(workbook);
      CREATE TABLE IF NOT EXISTS workbook_intake(page TEXT PRIMARY KEY REFERENCES workbook_pages(id),rev INTEGER NOT NULL,body TEXT NOT NULL CHECK(json_valid(body))) STRICT;
      CREATE TABLE IF NOT EXISTS workbook_jobs(id TEXT PRIMARY KEY,workbook TEXT NOT NULL REFERENCES workbooks(id),owner TEXT NOT NULL,body TEXT NOT NULL CHECK(json_valid(body))) STRICT;
      CREATE INDEX IF NOT EXISTS workbook_jobs_owner ON workbook_jobs(owner);
      CREATE TABLE IF NOT EXISTS workbook_recaptures(id TEXT PRIMARY KEY,workbook TEXT NOT NULL REFERENCES workbooks(id),owner TEXT NOT NULL,body TEXT NOT NULL CHECK(json_valid(body))) STRICT;
      CREATE INDEX IF NOT EXISTS workbook_recaptures_owner_workbook ON workbook_recaptures(owner, workbook);
      CREATE TABLE IF NOT EXISTS workbook_splits(source_page TEXT PRIMARY KEY REFERENCES workbook_pages(id),source_revision INTEGER NOT NULL,left_page TEXT NOT NULL REFERENCES workbook_pages(id),right_page TEXT NOT NULL REFERENCES workbook_pages(id),axis TEXT NOT NULL CHECK(axis IN ('horizontal','vertical'))) STRICT;`);
	}
	authorize(owner, workbookId) {
		if (!this.db.prepare("SELECT id FROM workbooks WHERE id=? AND owner=?").get(workbookId, owner)) throw new Error("找不到这本练习册");
	}
	/** Resolve a workbook only through its learner-and-term owner. */
	workbook(owner, workbookId) {
		const row = this.db.prepare("SELECT body FROM workbooks WHERE id=? AND owner=?").get(workbookId, owner);
		if (!row) throw new Error("找不到这本练习册");
		return JSON.parse(String(row.body));
	}
	/** Backfill stable capture identities without inventing legacy timestamps or altering page bodies. */
	migrate(owner, workbookId, preloadedPages) {
		this.authorize(owner, workbookId);
		const pages = preloadedPages ?? this.db.prepare("SELECT body FROM workbook_pages WHERE workbook=? ORDER BY rowid").all(workbookId).map((row) => pageSchema.parse(JSON.parse(String(row.body))));
		const cacheKey = `${owner}\0${workbookId}`;
		if (this.migrated.has(cacheKey)) return pages;
		const existingAssets = new Set(this.db.prepare("SELECT id FROM workbook_assets WHERE workbook=?").all(workbookId).map((row) => String(row.id)));
		const existingIntakes = new Set(this.db.prepare("SELECT i.page FROM workbook_intake i JOIN workbook_pages p ON p.id=i.page WHERE p.workbook=?").all(workbookId).map((row) => String(row.page)));
		const missingAssets = [], missingIntakes = [];
		pages.forEach((page, i) => {
			for (const photo of page.photos) if (!existingAssets.has(photo.id)) missingAssets.push({
				id: photo.id,
				workbookId,
				pageId: page.id,
				photoId: photo.id,
				batchId: "legacy-" + workbookId,
				captureSeq: i + 1,
				uploadedAt: null,
				deviceRequestId: null,
				sha256: photo.sha256,
				role: photo.id === page.answerKey ? "key" : "work"
			});
			if (!existingIntakes.has(page.id)) missingIntakes.push(page);
		});
		if (missingAssets.length || missingIntakes.length) runImmediateTransaction(this.db, () => {
			const insertAsset = this.db.prepare("INSERT OR IGNORE INTO workbook_assets VALUES(?,?,?,?)");
			for (const asset of missingAssets) insertAsset.run(asset.id, workbookId, null, JSON.stringify(asset));
			for (const page of missingIntakes) if (!this.raw(page.id)) this.put(page, this.fresh(page), 0);
		});
		this.migrated.add(cacheKey);
		return pages;
	}
	/** One request identity cannot be reused for a different upload. */
	requested(owner, workbookId, request) {
		this.authorize(owner, workbookId);
		const row = this.db.prepare("SELECT body FROM workbook_assets WHERE workbook=? AND request=?").get(workbookId, request);
		return row ? assetSchema.parse(JSON.parse(String(row.body))) : void 0;
	}
	/** Open phone-facing requests are durable until a matching upload is accepted. */
	recaptures(owner, workbookId) {
		if (workbookId) this.authorize(owner, workbookId);
		return (workbookId ? this.db.prepare("SELECT body FROM workbook_recaptures WHERE owner=? AND workbook=? ORDER BY rowid").all(owner, workbookId) : this.db.prepare("SELECT body FROM workbook_recaptures WHERE owner=? ORDER BY rowid").all(owner)).map((row) => workbookRecaptureSchema.parse(JSON.parse(String(row.body)))).filter((value) => value.resolvedAt === null);
	}
	recapture(owner, workbookId, id) {
		const value = this.recaptures(owner, workbookId).find((item) => item.id === id);
		if (!value) throw new Error("找不到补拍任务");
		return value;
	}
	/** Resolve a task only after the exact workbook upload has been retained. */
	resolveRecapture(owner, workbookId, id) {
		this.authorize(owner, workbookId);
		const row = this.db.prepare("SELECT body FROM workbook_recaptures WHERE id=? AND owner=? AND workbook=?").get(id, owner, workbookId);
		if (!row) throw new Error("找不到补拍任务");
		const task = workbookRecaptureSchema.parse(JSON.parse(String(row.body)));
		if (task.resolvedAt === null) this.db.prepare("UPDATE workbook_recaptures SET body=? WHERE id=?").run(JSON.stringify({
			...task,
			resolvedAt: Date.now()
		}), id);
	}
	split(sourcePage) {
		const row = this.db.prepare("SELECT source_revision,left_page,right_page,axis FROM workbook_splits WHERE source_page=?").get(sourcePage);
		return row ? {
			sourceRevision: Number(row.source_revision),
			leftPage: String(row.left_page),
			rightPage: String(row.right_page),
			axis: String(row.axis)
		} : void 0;
	}
	saveSplit(sourcePage, sourceRevision, leftPage, rightPage, axis) {
		this.db.prepare("INSERT INTO workbook_splits VALUES(?,?,?,?,?)").run(sourcePage, sourceRevision, leftPage, rightPage, axis);
	}
	/** Derived crops keep the original upload asset addressable and identify their source. */
	captureDerived(owner, page, sourcePage, crop) {
		this.authorize(owner, page.workbookId);
		const photo = page.photos.find((item) => item.id === page.sourceId);
		const asset = {
			id: photo.id,
			workbookId: page.workbookId,
			pageId: page.id,
			photoId: photo.id,
			batchId: `split-${sourcePage}`,
			captureSeq: crop === "left" || crop === "top" ? 1 : 2,
			uploadedAt: Date.now(),
			deviceRequestId: null,
			sha256: photo.sha256,
			role: "work",
			derivedFrom: sourcePage,
			crop
		};
		this.db.prepare("INSERT OR IGNORE INTO workbook_assets VALUES(?,?,?,?)").run(asset.id, page.workbookId, null, JSON.stringify(asset));
		this.put(page, this.fresh(page), 0);
	}
	/** Create one task per missing printed page, or one replacement task per referenced page. */
	createRecaptures(owner, workbookId, reason, pageIds, detail, pages) {
		this.authorize(owner, workbookId);
		const selected = pages.filter((page) => page.workbookId === workbookId && pageIds.includes(page.id));
		if (selected.length !== pageIds.length) throw new Error("补拍任务包含不属于当前练习册的页面");
		const open = this.recaptures(owner, workbookId), created = [];
		const matchOpen = (kind, role, key) => open.find((v) => v.kind === kind && v.role === role && (kind === "missing" ? v.section === key.section && v.printedPage === key.printedPage : v.pageId === key.pageId));
		const addTask = (task) => {
			this.db.prepare("INSERT INTO workbook_recaptures VALUES(?,?,?,?)").run(task.id, workbookId, owner, JSON.stringify(task));
			open.push(task);
			created.push(task);
		};
		if (reason === "gap") {
			const range = detail.match(/(?:^|:)\s*(\d+)(?:\s*-\s*(\d+))?/u);
			if (!range) throw new Error("缺页任务缺少可识别的页码范围");
			const from = Number(range[1]), to = Number(range[2] ?? range[1]);
			if (to < from || to - from > 100) throw new Error("缺页范围过大，请分段发起补拍");
			const section = detail.split(":", 1)[0]?.trim() || selected[0] && this.get(selected[0]).organization?.section || "main";
			let slot = Math.max(Number(this.db.prepare("SELECT COALESCE(MAX(num),0) AS n FROM workbook_pages WHERE workbook=?").get(workbookId)?.n ?? 0), ...open.map((task) => task.number));
			for (let printed = from; printed <= to; printed++) {
				const prior = matchOpen("missing", "work", {
					section,
					printedPage: String(printed)
				});
				if (prior) created.push(prior);
				else addTask(workbookRecaptureSchema.parse({
					id: randomUUID(),
					workbookId,
					pageId: null,
					kind: "missing",
					role: "work",
					section,
					printedPage: String(printed),
					number: ++slot,
					reason,
					detail,
					createdAt: Date.now(),
					resolvedAt: null
				}));
			}
		} else for (const page of selected) {
			const org = this.get(page).organization, role = org?.role === "answer_key" ? "key" : "work";
			const prior = matchOpen("replace", role, { pageId: page.id });
			if (prior) created.push(prior);
			else addTask(workbookRecaptureSchema.parse({
				id: randomUUID(),
				workbookId,
				pageId: page.id,
				kind: "replace",
				role,
				section: org?.section || "main",
				printedPage: org?.printedPage || String(page.number),
				number: page.number,
				reason,
				detail,
				createdAt: Date.now(),
				resolvedAt: null
			}));
		}
		return created;
	}
	/** Register an original only after its bytes have been durably retained. */
	capture(owner, page, input, photoId = page.sourceId) {
		this.authorize(owner, page.workbookId);
		const photo = page.photos.find((item) => item.id === photoId);
		const asset = assetSchema.parse({
			id: input.requestId ?? photoId,
			workbookId: page.workbookId,
			pageId: page.id,
			photoId,
			batchId: input.batchId ?? "upload-" + page.workbookId,
			captureSeq: input.captureSeq ?? page.number,
			uploadedAt: Date.now(),
			deviceRequestId: input.requestId ?? null,
			recaptureId: input.recaptureId,
			sha256: photo.sha256,
			role: photoId === page.answerKey ? "key" : "work"
		});
		this.db.prepare("INSERT OR IGNORE INTO workbook_assets VALUES(?,?,?,?)").run(asset.id, page.workbookId, input.requestId ?? null, JSON.stringify(asset));
		if (!this.raw(page.id)) this.put(page, this.fresh(page), 0);
	}
	/** Order pages by capture sequence within a batch and upload time across batches. */
	captureOrder(page) {
		const row = this.db.prepare(`SELECT rowid,body FROM workbook_assets
      WHERE workbook=? AND json_extract(body,'$.pageId')=? AND json_extract(body,'$.photoId')=?
      ORDER BY rowid DESC LIMIT 1`).get(page.workbookId, page.id, page.sourceId);
		if (!row) return {
			batchId: "",
			captureSeq: page.number,
			uploadedAt: null,
			ordinal: 0
		};
		const asset = assetSchema.parse(JSON.parse(String(row.body)));
		return {
			batchId: asset.batchId,
			captureSeq: asset.captureSeq,
			uploadedAt: asset.uploadedAt,
			ordinal: Number(row.rowid)
		};
	}
	raw(pageId) {
		const row = this.db.prepare("SELECT body FROM workbook_intake WHERE page=?").get(pageId);
		return row ? intakeSchema.parse(JSON.parse(String(row.body))) : void 0;
	}
	fresh(page) {
		return {
			pageId: page.id,
			sourceId: page.sourceId,
			sha256: page.photos.find((photo) => photo.id === page.sourceId).sha256,
			revision: 1,
			pageRevision: page.revision,
			indexHash: "",
			preflight: null,
			organization: null,
			approval: "pending",
			organizationReview: null,
			transcriptionReview: null,
			transcriptionHash: "",
			repairs: 0,
			acceptedIssues: [],
			message: ""
		};
	}
	currentRecord(page, prior) {
		if (!prior) return this.fresh(page);
		const source = page.photos.find((photo) => photo.id === page.sourceId);
		return prior.sourceId !== page.sourceId || source && prior.sha256 !== source.sha256 ? {
			...this.fresh(page),
			revision: prior.revision
		} : prior;
	}
	/** A changed source invalidates all automatic approvals without removing its old assets. */
	get(page) {
		return this.currentRecord(page, this.raw(page.id));
	}
	/** Caller holds StudentRecords.run; unrelated pages do not participate in this CAS. */
	put(page, value, revision) {
		const next = intakeSchema.parse({
			...value,
			pageRevision: page.revision,
			revision: revision + 1
		});
		if (!revision) this.db.prepare("INSERT INTO workbook_intake VALUES(?,?,?)").run(page.id, 1, JSON.stringify(next));
		else if (!this.db.prepare("UPDATE workbook_intake SET rev=?,body=? WHERE page=? AND rev=?").run(next.revision, JSON.stringify(next), page.id, revision).changes) throw new Error("整理记录已变化，请刷新后重试");
		return next;
	}
	/** List only tasks scoped to this learner and term. */
	jobs(owner) {
		return this.db.prepare("SELECT body FROM workbook_jobs WHERE owner=? ORDER BY rowid DESC").all(owner).map((row) => workbookJobSchema.parse(JSON.parse(String(row.body))));
	}
	/** Persist scheduling intent before starting any paid work. */
	saveJob(job) {
		this.authorize(job.owner, job.workbookId);
		const value = workbookJobSchema.parse(job);
		const prior = this.db.prepare("SELECT owner,workbook FROM workbook_jobs WHERE id=?").get(job.id);
		if (prior && (prior.owner !== job.owner || prior.workbook !== job.workbookId)) throw new Error("处理任务编号已被使用");
		this.db.prepare("INSERT INTO workbook_jobs VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET body=excluded.body").run(job.id, job.workbookId, job.owner, JSON.stringify(value));
		return value;
	}
	/** Bulk-load current intake projections for a list of pages without N+1 queries. */
	getAll(pages) {
		const out = /* @__PURE__ */ new Map();
		if (!pages.length) return out;
		const rawByPage = /* @__PURE__ */ new Map();
		const stmt = this.db.prepare("SELECT i.page, i.body FROM workbook_intake i JOIN workbook_pages p ON p.id=i.page WHERE p.workbook=?");
		for (const workbookId of new Set(pages.map((page) => page.workbookId))) for (const row of stmt.all(workbookId)) rawByPage.set(String(row.page), intakeSchema.parse(JSON.parse(String(row.body))));
		for (const page of pages) out.set(page.id, this.currentRecord(page, rawByPage.get(page.id)));
		return out;
	}
	/** Build issues across all capture batches, keeping numbering resets separate. */
	problems(pages, indexHash, preloadedIntakes) {
		const problems = [], numbers = /* @__PURE__ */ new Map();
		const add = (kind, pageIds, detail) => problems.push({
			kind,
			pageIds,
			detail
		});
		if (!pages.length) return problems;
		const intakes = preloadedIntakes ?? this.getAll(pages);
		const orderByKey = /* @__PURE__ */ new Map();
		const assetStmt = this.db.prepare("SELECT rowid, body FROM workbook_assets WHERE workbook=? ORDER BY rowid ASC");
		for (const workbookId of new Set(pages.map((page) => page.workbookId))) for (const row of assetStmt.all(workbookId)) {
			const asset = assetSchema.parse(JSON.parse(String(row.body)));
			orderByKey.set(`${asset.pageId}\0${asset.photoId}`, {
				batchId: asset.batchId,
				captureSeq: asset.captureSeq,
				uploadedAt: asset.uploadedAt,
				ordinal: Number(row.rowid)
			});
		}
		const orderOf = (page) => orderByKey.get(`${page.id}\0${page.sourceId}`) ?? {
			batchId: "",
			captureSeq: page.number,
			uploadedAt: null,
			ordinal: 0
		};
		const ordered = [...pages].sort((left, right) => {
			const a = orderOf(left), b = orderOf(right);
			if (a.batchId && a.batchId === b.batchId) return a.captureSeq - b.captureSeq || a.ordinal - b.ordinal;
			return (a.uploadedAt ?? 0) - (b.uploadedAt ?? 0) || a.ordinal - b.ordinal;
		});
		for (const page of ordered) {
			const record = intakes.get(page.id) ?? this.get(page), org = record.organization;
			if (!org) {
				if (record.preflight?.warnings.length) add("quality", [page.id], record.preflight.warnings.join(", "));
				if (record.preflight?.duplicateOf && !record.acceptedIssues.includes("duplicate")) add("duplicate", [page.id, record.preflight.duplicateOf], "完全重复照片需确认其规范原图");
				continue;
			}
			const organizationIssues = isUnassignedAssessment(org) ? org.issues.filter((kind) => kind !== "lesson") : org.issues;
			for (const kind of /* @__PURE__ */ new Set([...organizationIssues, ...record.preflight?.warnings.length ? ["quality"] : []])) if (!record.acceptedIssues.includes(kind)) add(kind, [page.id], org.evidence);
			const duplicateOf = record.preflight?.duplicateOf ?? org.duplicateOf;
			if (duplicateOf && !record.acceptedIssues.includes("duplicate")) add("duplicate", [page.id, duplicateOf], org.evidence || "完全重复照片需确认其规范原图");
			if (org.role === "spread" && !record.acceptedIssues.includes("spread")) add("spread", [page.id], org.evidence);
			if (["practice", "test"].includes(org.role)) {
				if ((!org.lessons.length && !isUnassignedAssessment(org) || record.indexHash !== indexHash) && !record.acceptedIssues.includes("lesson")) add("lesson", [page.id], org.evidence);
				if (!org.printedPage && !record.acceptedIssues.includes("number")) add("number", [page.id], org.evidence);
				if (/^\d+$/u.test(org.printedPage)) {
					const key = `${org.role}:${org.section}`, list = numbers.get(key) ?? [];
					list.push({
						page,
						n: Number(org.printedPage)
					});
					numbers.set(key, list);
				}
			}
			if (record.message || record.approval === "pending") add("review", [page.id], record.message || org.evidence);
			if (page.state === "edit" && page.questions.some((q) => q.response.trim() || q.teacher !== "none" || q.status !== "blank")) add("handwriting", [page.id], "");
		}
		for (const list of numbers.values()) {
			const sorted = [...list].sort((a, b) => a.n - b.n);
			for (let i = 1; i < sorted.length; i++) {
				const a = sorted[i - 1], b = sorted[i], record = intakes.get(b.page.id) ?? this.get(b.page);
				if (b.n === a.n && !record.acceptedIssues.includes("number")) add("number", [a.page.id, b.page.id], `${record.organization?.section ?? "unknown"}: ${b.n}`);
				if (b.n > a.n + 1 && !record.acceptedIssues.includes("gap")) add("gap", [a.page.id, b.page.id], `${record.organization?.section ?? "unknown"}: ${a.n + 1}-${b.n - 1}`);
			}
			for (let i = 1; i < list.length; i++) {
				const record = intakes.get(list[i].page.id) ?? this.get(list[i].page);
				if (list[i].n < list[i - 1].n && !record.acceptedIssues.includes("order")) add("order", [list[i - 1].page.id, list[i].page.id], record.organization?.section ?? "unknown");
			}
		}
		return problems;
	}
};
//#endregion
//#region lib/types/student/workbooks/preflight.js
/** Zero-model pixel measurements and exact hashes never discard a source photograph. */
/** Measure upright grayscale previews; perceptual similarity is only an adjacent-photo warning. */
async function workbookPreflight(store, page, previous, canonical) {
	const { bytes } = await store.image(page, page.sourceId);
	const photo = page.photos.find((p) => p.id === page.sourceId);
	const data = await sharp(bytes).rotate().flatten({ background: "#fff" }).resize(32, 32, { fit: "fill" }).greyscale().raw().toBuffer();
	const mean = data.reduce((a, b) => a + b, 0) / data.length;
	const deviation = Math.sqrt(data.reduce((a, b) => a + (b - mean) ** 2, 0) / data.length);
	let edge = 0, bits = "";
	for (let y = 0; y < 32; y++) for (let x = 0; x < 31; x++) edge += Math.abs(data[y * 32 + x] - data[y * 32 + x + 1]);
	edge /= 992;
	for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) bits += data[y * 64 + x * 2] > mean ? "1" : "0";
	const signature = bits.match(/.{4}/gu).map((part) => parseInt(part, 2).toString(16)).join("");
	const warnings = [];
	if (Math.min(photo.width, photo.height) < 600) warnings.push("resolution");
	if (mean < 12 || mean > 249 && deviation < 4) warnings.push("exposure");
	if (deviation > 4 && edge < .6) warnings.push("blur");
	const similar = previous.slice(-3).find((item) => {
		let distance = 0;
		for (let i = 0; i < signature.length; i++) distance += (parseInt(signature[i], 16) ^ parseInt(item.result.signature[i], 16)).toString(2).replaceAll("0", "").length;
		return distance <= 2 && Math.abs(item.result.mean - mean) < 2 && Math.abs(item.result.deviation - deviation) < 2;
	});
	const duplicateOf = canonical.get(photo.sha256) ?? null;
	if (!duplicateOf) canonical.set(photo.sha256, page.id);
	if (similar && !duplicateOf) warnings.push("similar");
	return {
		sha256: photo.sha256,
		width: photo.width,
		height: photo.height,
		signature,
		mean,
		deviation,
		edge,
		warnings,
		similarTo: similar?.page.id ?? null,
		duplicateOf
	};
}
//#endregion
//#region lib/types/student/workbooks/store.js
/** Workbook writes use the same SQLite connection and mistake clock as the knowledge library. */
const hash = (v) => createHash("sha256").update(v).digest("hex");
const stale = () => /* @__PURE__ */ new Error("练习页已更新，请刷新后重试");
const changed = () => /* @__PURE__ */ new Error("教材目录已变化，请重新核对课本关联");
const intakeSummary = (pageId, record) => ({
	pageId,
	revision: record.revision,
	pageRevision: record.pageRevision,
	indexHash: record.indexHash,
	preflight: record.preflight,
	organization: record.organization,
	approval: record.approval,
	transcriptionHash: record.transcriptionHash,
	transcriptionReviewed: !!record.transcriptionReview,
	repairs: record.repairs,
	acceptedIssues: record.acceptedIssues,
	message: record.message
});
function pageLinks(book, page) {
	if (!book.index || page.indexHash !== book.index.review.candidateSha256 || !page.lessons.length || new Set(page.lessons).size !== page.lessons.length) throw changed();
	return page.lessons.map((id) => {
		const lesson = book.index.lessons.find((l) => !l.supplemental && l.id === id);
		const p = lesson && book.pages.find((v) => lesson.pageIds.includes(v.id) && v.hasContent && v.status === "confirmed");
		if (!p?.contentSha256 || !lesson) throw changed();
		return {
			bookId: book.book.id,
			pageId: p.id,
			lessonId: id,
			label: `${book.book.title} · ${p.printedPage || p.position} · ${lesson.title}`.slice(0, 300),
			contentSha256: p.contentSha256,
			indexSha256: page.indexHash
		};
	});
}
function summary(p) {
	const { id, workbookId, number, title, revision, state, lessons, indexHash } = p;
	return {
		id,
		workbookId,
		number,
		title,
		revision,
		state,
		lessons,
		indexHash,
		total: p.questions.length,
		done: settled(p).size,
		wrong: p.results.filter((r) => r.round === p.round && r.question.status === "wrong").length,
		marked: p.questions.some((q) => q.teacher !== "none"),
		written: p.questions.filter((q) => q.response.trim()).length
	};
}
/** One store per workspace. Owner keys include both learner and term. */
var WorkbookStore = class {
	db;
	mistakes;
	intake;
	constructor(db, mistakes) {
		this.db = db;
		this.mistakes = mistakes;
		db.exec(`CREATE TABLE IF NOT EXISTS workbooks(id TEXT PRIMARY KEY,owner TEXT NOT NULL,body TEXT NOT NULL CHECK(json_valid(body))) STRICT;
      CREATE INDEX IF NOT EXISTS workbooks_owner ON workbooks(owner);
      CREATE TABLE IF NOT EXISTS workbook_pages(id TEXT PRIMARY KEY,workbook TEXT NOT NULL REFERENCES workbooks(id),num INTEGER NOT NULL,rev INTEGER NOT NULL,body TEXT NOT NULL CHECK(json_valid(body)),UNIQUE(workbook,num)) STRICT;`);
		this.intake = new WorkbookIntakeStore(db);
	}
	book(owner, id) {
		const row = this.db.prepare("SELECT body FROM workbooks WHERE id=? AND owner=?").get(id, owner);
		if (!row) throw new Error("找不到这本练习册");
		return workbookSchema.parse(JSON.parse(String(row.body)));
	}
	pages(owner) {
		return this.db.prepare("SELECT p.body FROM workbook_pages p JOIN workbooks w ON p.workbook=w.id WHERE w.owner=? ORDER BY p.num").all(owner).map((row) => pageSchema.parse(JSON.parse(String(row.body))));
	}
	/** Read-only snapshot of owned workbooks and pages for review planning and paper generation. */
	snapshot(owner) {
		return {
			books: this.db.prepare("SELECT body FROM workbooks WHERE owner=? ORDER BY rowid").all(owner).map((r) => workbookSchema.parse(JSON.parse(String(r.body)))),
			pages: this.pages(owner)
		};
	}
	/** Resolve a page only through its owning collection. */
	page(owner, id) {
		const row = this.db.prepare("SELECT p.body FROM workbook_pages p JOIN workbooks w ON p.workbook=w.id WHERE w.owner=? AND p.id=?").get(owner, id);
		if (!row) throw new Error("找不到这张练习页");
		return pageSchema.parse(JSON.parse(String(row.body)));
	}
	/** Verify retained originals before display, recognition or mistake publication. */
	async image(page, id) {
		const photo = page.photos.find((p) => p.id === id);
		if (!photo) throw new Error("这张照片不属于当前练习页");
		const bytes = await materialBytesAsync(this.mistakes.workspace, workbookPhotoPath(id));
		if (hash(bytes) !== photo.sha256) throw new Error("练习册照片已变化，请重新拍摄");
		return {
			bytes,
			mediaType: photo.mediaType
		};
	}
	/** Only human-confirmed responses contribute evidence. Unknown dates remain unknown. */
	evidence(owner) {
		return this.pages(owner).flatMap((p) => p.results.map((r) => {
			const ref = r.links[0];
			return {
				id: "workbook/" + p.id + "/" + r.round + "/" + r.index,
				sessionId: SessionId(r.sessionId),
				at: r.at,
				source: "workbook",
				title: ref.label,
				question: r.question.prompt,
				answer: r.question.response,
				feedback: r.question.reference,
				hint: "unknown",
				assessed: true,
				outcome: r.question.status === "correct" ? "correct" : "incorrect",
				recording: false,
				selection: {
					kind: "passage",
					bookId: ref.bookId,
					lessonId: ref.lessonId,
					indexSha256: ref.indexSha256
				}
			};
		}));
	}
	save(page, revision) {
		const next = pageSchema.parse({
			...page,
			revision: revision + 1
		});
		const row = this.db.prepare("SELECT id FROM workbook_pages WHERE workbook=? AND num=?").get(next.workbookId, next.number);
		if (row && row.id !== next.id) throw new Error("页码已存在，请在原页补拍或更换页码");
		if (!revision) this.db.prepare("INSERT INTO workbook_pages VALUES(?,?,?,?,?)").run(next.id, next.workbookId, next.number, 1, JSON.stringify(next));
		else if (!this.db.prepare("UPDATE workbook_pages SET num=?,rev=?,body=? WHERE id=? AND rev=?").run(next.number, next.revision, JSON.stringify(next), next.id, revision).changes) throw stale();
		return { page: next };
	}
	editablePage(owner, id, revision) {
		const page = this.page(owner, id);
		if (page.revision !== revision || this.book(owner, page.workbookId).archived) throw stale();
		return page;
	}
	/** Recheck one unreviewed transcription without replacing its source-bound image. */
	repair(owner, id, revision, patch) {
		const page = this.editablePage(owner, id, revision);
		if (page.state !== "edit" || page.results.length) throw stale();
		if (page.questions.length && (page.questions.length !== patch.questions.length || page.questions.some((q, i) => q.number !== patch.questions[i].number))) throw new Error("自动修正不能改变题目数量或顺序");
		return this.save({
			...page,
			...patch,
			questions: patch.questions.map((question, i) => {
				const prior = page.questions[i];
				return prior ? {
					...prior,
					prompt: question.prompt,
					reference: question.reference
				} : question;
			}),
			state: "edit"
		}, revision).page;
	}
	/** Late model output must still name the exact unedited source revision. */
	candidate(owner, id, revision, patch) {
		const page = this.editablePage(owner, id, revision);
		if (page.state !== "photo") throw stale();
		const done = settled(page);
		if (page.questions.length) {
			if (page.questions.length !== patch.questions.length || page.questions.some((q, i) => q.number !== patch.questions[i].number)) throw new Error("题号与原页不符，请核对照片或手动录入");
			patch.questions = page.questions.map((q, i) => done.has(i) ? q : {
				...patch.questions[i],
				prompt: q.prompt,
				reference: q.reference || patch.questions[i].reference
			});
			patch.lessons = page.lessons;
			patch.indexHash = page.indexHash;
			patch.title = page.title;
		}
		return this.save({
			...page,
			...patch,
			state: "edit"
		}, revision);
	}
	/** Organization changes navigation only; existing questions and attempts remain untouched. */
	organize(owner, id, revision, lessons, indexHash, title) {
		const page = this.editablePage(owner, id, revision);
		if (page.state !== "photo" || page.questions.length || page.results.length) return page;
		return this.save({
			...page,
			lessons,
			indexHash,
			title
		}, revision).page;
	}
	/** Only reviewed, untouched, entirely blank drafts may be released automatically. */
	release(owner, id, revision, book) {
		const page = this.editablePage(owner, id, revision), record = this.intake.get(page);
		if (page.state !== "edit" || !page.questions.length || page.results.length || record.approval === "pending" || !record.transcriptionReview || record.transcriptionHash !== hash(JSON.stringify(page.questions)) || record.pageRevision !== page.revision || page.questions.some((q) => q.response.trim() || q.teacher !== "none" || q.status !== "blank")) throw stale();
		pageLinks(book, page);
		return this.save({
			...page,
			state: "ready"
		}, revision).page;
	}
	/** Serialize through StudentRecords.run. Recognition runs outside the workspace queue. */
	async command(owner, session, input, books) {
		const c = commandSchema$1.parse(input);
		if (c.action === "list") {
			const { books: collections, pages } = this.snapshot(owner);
			const pagesByWorkbook = /* @__PURE__ */ new Map();
			for (const page of pages) {
				const list = pagesByWorkbook.get(page.workbookId);
				if (list) list.push(page);
				else pagesByWorkbook.set(page.workbookId, [page]);
			}
			for (const workbook of collections) this.intake.migrate(owner, workbook.id, pagesByWorkbook.get(workbook.id) ?? []);
			const intakes = this.intake.getAll(pages);
			const indexHashByBookId = new Map(books.map((item) => [item.book.id, item.index?.review.candidateSha256 ?? ""]));
			return {
				books: collections,
				pages: pages.map(summary),
				intake: pages.map((page) => intakeSummary(page.id, intakes.get(page.id) ?? this.intake.get(page))),
				jobs: this.intake.jobs(owner),
				recaptures: this.intake.recaptures(owner),
				problems: Object.fromEntries(collections.map((workbook) => [workbook.id, this.intake.problems(pagesByWorkbook.get(workbook.id) ?? [], indexHashByBookId.get(workbook.bookId) ?? "", intakes)]))
			};
		}
		const current = (id) => {
			const b = books.find((item) => item.book.id === id && item.book.enabled !== false && item.indexState === "current" && item.index);
			if (!b) throw changed();
			return b;
		};
		if (c.action === "create") {
			const value = workbookSchema.parse({
				id: c.id,
				bookId: c.bookId,
				title: c.title,
				subject: current(c.bookId).book.subject,
				archived: false
			});
			this.db.prepare("INSERT OR IGNORE INTO workbooks VALUES(?,?,?)").run(c.id, owner, JSON.stringify(value));
			if (JSON.stringify(this.book(owner, c.id)) !== JSON.stringify(value)) throw stale();
			return {};
		}
		const p = "pageId" in c ? this.page(owner, c.pageId) : void 0;
		const w = this.book(owner, "workbookId" in c ? c.workbookId : p.workbookId);
		if (c.action === "archive") {
			this.db.prepare("UPDATE workbooks SET body=? WHERE id=? AND owner=?").run(JSON.stringify({
				...w,
				archived: c.archived
			}), w.id, owner);
			return {};
		}
		if (c.action === "recapture-create") return { recaptures: this.intake.createRecaptures(owner, w.id, c.kind, c.pageIds, c.detail, this.pages(owner).filter((page) => page.workbookId === w.id)) };
		if (c.action === "split-spread") {
			const page = p, record = this.intake.get(page), organization = record.organization;
			if (page.revision !== c.revision || record.revision !== c.intakeRevision || record.pageRevision !== page.revision || page.state !== "photo" || page.questions.length || page.results.length || record.approval !== "manual" || organization?.role !== "spread" || !record.acceptedIssues.includes("spread")) throw stale();
			const prior = this.intake.split(page.id);
			if (prior) {
				if (prior.sourceRevision !== page.revision || prior.axis !== c.axis) throw new Error("本页已拆分，请刷新后查看派生页面");
				return { splitPages: [this.page(owner, prior.leftPage), this.page(owner, prior.rightPage)].map(summary) };
			}
			const original = (await this.image(page, page.sourceId)).bytes;
			const { data: upright, info } = await sharp(original).rotate().toBuffer({ resolveWithObject: true });
			const vertical = c.axis === "vertical";
			const extent = vertical ? info.width : info.height;
			const half = Math.floor(extent / 2);
			if (half < 200 || (vertical ? info.height : info.width) < 200) throw new Error("照片尺寸不足，无法拆分成两张清晰页面");
			const max = Number(this.db.prepare("SELECT COALESCE(MAX(num),0) AS n FROM workbook_pages WHERE workbook=?").get(page.workbookId)?.n ?? 0);
			if (max > 9997) throw new Error("练习册页数已达上限，无法创建两张派生页");
			const crops = vertical ? [{
				side: "left",
				left: 0,
				top: 0,
				width: half,
				height: info.height
			}, {
				side: "right",
				left: half,
				top: 0,
				width: info.width - half,
				height: info.height
			}] : [{
				side: "top",
				left: 0,
				top: 0,
				width: info.width,
				height: half
			}, {
				side: "bottom",
				left: 0,
				top: half,
				width: info.width,
				height: info.height - half
			}];
			const children = await Promise.all(crops.map(async (crop, index) => {
				const bytes = await sharp(upright).extract({
					left: crop.left,
					top: crop.top,
					width: crop.width,
					height: crop.height
				}).jpeg({ quality: 92 }).toBuffer();
				const photo = await this.mistakes.retainPhoto(randomUUID(), bytes);
				return pageSchema.parse({
					id: randomUUID(),
					workbookId: page.workbookId,
					number: max + index + 1,
					revision: 1,
					photos: [photo],
					sourceId: photo.id,
					lessons: [],
					indexHash: "",
					title: `${organization.title || `第 ${page.number} 页`} · ${crop.side === "left" || crop.side === "top" ? "1" : "2"}`,
					state: "photo",
					questions: [],
					results: [],
					round: 0,
					date: "",
					submitted: null,
					archived: false
				});
			}));
			runImmediateTransaction(this.db, () => {
				for (let index = 0; index < children.length; index++) {
					const child = this.save(children[index], 0).page;
					this.intake.captureDerived(owner, child, page.id, crops[index].side);
				}
				this.intake.saveSplit(page.id, page.revision, children[0].id, children[1].id, c.axis);
			});
			return { splitPages: children.map(summary) };
		}
		if (c.action === "preflight") {
			const pages = this.intake.migrate(owner, w.id), canonical = /* @__PURE__ */ new Map(), prior = [];
			const complete = (result) => !!result && !result.warnings.includes("unreadable");
			for (const page of pages) {
				const record = this.intake.get(page);
				if (record.preflight) {
					if (record.preflight.duplicateOf) canonical.set(record.sha256, record.preflight.duplicateOf);
					else if (!canonical.has(record.sha256)) canonical.set(record.sha256, page.id);
					if (complete(record.preflight)) prior.push({
						page,
						result: record.preflight
					});
				}
			}
			for (const page of pages) {
				const record = this.intake.get(page);
				if (complete(record.preflight)) continue;
				try {
					const result = await workbookPreflight(this, page, prior, canonical);
					this.intake.put(page, {
						...record,
						preflight: result,
						message: record.message.startsWith("本地预检无法读取") ? "" : record.message
					}, record.revision);
					prior.push({
						page,
						result
					});
				} catch (error) {
					const photo = page.photos.find((item) => item.id === page.sourceId);
					const duplicateOf = canonical.get(photo.sha256) ?? null;
					if (!duplicateOf) canonical.set(photo.sha256, page.id);
					const result = {
						sha256: photo.sha256,
						width: photo.width,
						height: photo.height,
						signature: "0".repeat(64),
						mean: 0,
						deviation: 0,
						edge: 0,
						warnings: ["unreadable"],
						similarTo: null,
						duplicateOf
					};
					this.intake.put(page, {
						...record,
						preflight: result,
						message: `本地预检无法读取原图：${error instanceof Error ? error.message.slice(0, 500) : "请重新拍摄"}`
					}, record.revision);
				}
			}
			return { intake: pages.map((page) => intakeSummary(page.id, this.intake.get(page))) };
		}
		if (c.action === "intake-save") {
			const page = this.page(owner, c.pageId), record = this.intake.get(page);
			if (page.revision !== c.revision || record.revision !== c.intakeRevision || !record.preflight || page.state !== "photo" || page.questions.length || page.results.length) throw stale();
			const acceptedIssues = [...new Set(c.acceptIssues)];
			if ([.../* @__PURE__ */ new Set([
				...c.organization.issues,
				...record.preflight.warnings.length ? ["quality"] : [],
				...record.preflight.duplicateOf ? ["duplicate"] : []
			])].some((issue) => !acceptedIssues.includes(issue))) throw new Error("请先明确处理每个整理异常");
			if (record.preflight.duplicateOf && c.organization.duplicateOf !== record.preflight.duplicateOf) throw new Error("完全重复照片必须保留为重复候选，不能直接作为独立练习页");
			const book = books.find((item) => item.book.id === w.bookId);
			if (!book?.index || book.indexState !== "current" || !book.index.lessons.length) throw changed();
			if (c.organization.lessons.some((id) => !book.index.lessons.some((lesson) => lesson.id === id && !lesson.supplemental))) throw new Error("课文关联已变化");
			const revised = ["practice", "test"].includes(c.organization.role) && c.organization.lessons.length && !c.organization.duplicateOf && c.organization.printedPage ? this.organize(owner, page.id, page.revision, c.organization.lessons, book.index.review.candidateSha256, c.organization.title || `第 ${page.number} 页`) : page;
			const updated = this.intake.put(revised, {
				...record,
				organization: c.organization,
				indexHash: book.index.review.candidateSha256,
				approval: "manual",
				organizationReview: null,
				acceptedIssues,
				message: ""
			}, record.revision);
			return { intake: [intakeSummary(page.id, updated)] };
		}
		if (c.action === "image") {
			const img = await this.image(p, c.photoId);
			return { image: {
				data: img.bytes.toString("base64"),
				mediaType: img.mediaType
			} };
		}
		if (c.action === "page") return { page: p };
		const book = current(w.bookId);
		if (w.archived || book.book.subject !== w.subject) throw changed();
		const retryUpload = (requestId, data, recaptureId) => {
			const prior = requestId ? this.intake.requested(owner, w.id, requestId) : void 0;
			if (!prior) return void 0;
			if (prior.sha256 !== hash(Buffer.from(data, "base64")) || prior.recaptureId !== recaptureId) throw stale();
			if (recaptureId) this.intake.resolveRecapture(owner, w.id, recaptureId);
			return { page: this.page(owner, prior.pageId) };
		};
		if (c.action === "upload") {
			const retried = retryUpload(c.requestId, c.data, c.recaptureId);
			if (retried) return retried;
			const recapture = c.recaptureId ? this.intake.recapture(owner, w.id, c.recaptureId) : void 0;
			if (recapture && (recapture.kind !== "missing" || recapture.number !== c.number)) throw new Error("补拍任务与上传页码不匹配");
			const existing = this.db.prepare("SELECT id FROM workbook_pages WHERE workbook=? AND num=?").get(w.id, c.number);
			const bytes = Buffer.from(c.data, "base64");
			if (existing) {
				const prior = this.page(owner, String(existing.id));
				if (prior.photos[0]?.sha256 === hash(bytes)) return { page: prior };
				throw new Error("页码已存在，请在原页补拍或更换页码");
			}
			const photo = await this.mistakes.retainPhoto(randomUUID(), bytes);
			const reply = this.save({
				id: randomUUID(),
				workbookId: w.id,
				number: c.number,
				revision: 1,
				photos: [photo],
				sourceId: photo.id,
				lessons: [],
				indexHash: "",
				title: "",
				state: "photo",
				questions: [],
				results: [],
				round: 0,
				date: "",
				submitted: null,
				archived: false
			}, 0);
			this.intake.capture(owner, reply.page, c);
			if (recapture) this.intake.resolveRecapture(owner, w.id, recapture.id);
			return reply;
		}
		if (c.action === "append" && p) {
			const retried = retryUpload(c.requestId, c.data, c.recaptureId);
			if (retried) return retried;
		}
		if (!p || !("revision" in c) || c.revision !== p.revision) throw stale();
		const done = settled(p);
		if (c.action === "append") {
			const recapture = c.recaptureId ? this.intake.recapture(owner, w.id, c.recaptureId) : void 0;
			if (recapture && (recapture.kind !== "replace" || recapture.pageId !== p.id || recapture.role !== c.role)) throw new Error("补拍任务与目标页不匹配");
			if (recapture && (p.state !== "photo" || p.questions.length || p.results.length)) throw new Error("已有识别或作答的页面不能通过补拍任务替换原照");
			if (p.state === "draft" || p.state === "review" || p.state === "complete" || p.photos.length >= 40) throw new Error("请先处理当前作答或检查照片数量");
			const bytes = Buffer.from(c.data, "base64");
			const photo = p.photos.find((v) => v.sha256 === hash(bytes)) ?? await this.mistakes.retainPhoto(randomUUID(), bytes);
			if (!p.photos.includes(photo)) p.photos.push(photo);
			if (c.role === "key") p.answerKey = photo.id;
			else {
				p.sourceId = photo.id;
				p.date = "";
			}
			p.state = "photo";
		} else if (c.action === "answer") {
			pageLinks(book, p);
			if (!["draft", "ready"].includes(p.state) || c.answers.length !== p.questions.length) throw stale();
			p.questions.forEach((q, i) => {
				if (done.has(i)) return;
				delete q.responseEvidence;
				q.teacher = "none";
				q.response = c.answers[i];
				q.status = q.response.trim() ? "pending" : "blank";
			});
			if (c.submit && !p.questions.some((q, i) => !done.has(i) && q.response.trim())) throw new Error("请先填写答案");
			p.state = c.submit ? "review" : "draft";
			p.submitted = c.submit ? Date.now() : null;
		} else if (c.action === "retake") {
			pageLinks(book, p);
			if (p.state !== "complete") throw stale();
			p.round++;
			p.questions = p.questions.map(({ responseEvidence: _evidence, ...q }) => ({
				...q,
				response: "",
				teacher: "none",
				status: "blank"
			}));
			p.state = "ready";
			p.date = "";
			p.submitted = null;
		} else if (c.action === "save") {
			if (p.state === "draft") throw stale();
			if (new Set(c.questions.map((q) => q.number)).size !== c.questions.length) throw new Error("请为每道题填写不同的题号");
			if (p.results.length || p.state === "review") {
				if (c.questions.length !== p.questions.length || c.questions.some((q, i) => q.number !== p.questions[i].number || q.prompt !== p.questions[i].prompt || done.has(i) && JSON.stringify(q) !== JSON.stringify(p.questions[i]))) throw stale();
			}
			for (const q of c.questions) if (q.responseEvidence) q.responseEvidence.marking = q.teacher;
			Object.assign(p, {
				lessons: c.lessons,
				indexHash: c.indexHash,
				number: c.number,
				questions: c.questions,
				title: c.title,
				date: c.date
			});
			const links = pageLinks(book, p);
			if (!c.confirm) {
				if (p.state !== "review") p.state = "edit";
			} else {
				if (c.questions.some((q) => !q.prompt.trim() || q.status === "unclear" || q.status === "pending" || q.status === "blank" !== !q.response.trim())) throw new Error("请核对题干、作答和判定，空白题保留为未做");
				const fresh = c.questions.flatMap((question, index) => done.has(index) || question.status === "blank" ? [] : [{
					index,
					question,
					sessionId: session,
					links,
					sourceId: p.sourceId,
					round: p.round,
					online: p.submitted !== null,
					at: p.submitted ?? (c.date ? Date.parse(c.date + "T12:00:00") : null)
				}]);
				p.results.push(...fresh);
				p.state = settled(p).size === p.questions.length ? "complete" : "ready";
				p.submitted = null;
				const wrong = fresh.filter((v) => v.question.status === "wrong");
				if (wrong.length) return this.publish(w, p, wrong);
			}
		} else throw stale();
		const reply = this.save(p, c.revision);
		if (c.action === "append") this.intake.capture(owner, reply.page, c, c.role === "key" ? reply.page.answerKey : reply.page.sourceId);
		if (c.action === "append" && c.recaptureId) this.intake.resolveRecapture(owner, w.id, c.recaptureId);
		return reply;
	}
	async publish(w, p, wrong) {
		const id = randomUUID(), photoId = randomUUID();
		const photo = await this.mistakes.retainPhoto(photoId, (await this.image(p, p.sourceId)).bytes, id);
		const batch = captureSchema.parse({
			id,
			title: w.title + " · 第 " + p.number + " 页",
			subject: w.subject,
			date: wrong[0].online ? "" : p.date,
			closed: true,
			pages: [{
				...photo,
				state: "ready"
			}]
		});
		return runImmediateTransaction(this.db, () => {
			const saved = this.save(p, p.revision);
			this.mistakes.writeSourceInTransaction("batch/" + id, "workbook-" + id, batch, batch);
			for (const row of wrong) {
				const q = row.question;
				const m = mistakeSchema.parse({
					id: hash(JSON.stringify([
						"workbook",
						w.id,
						p.id,
						row.round,
						row.index
					])).slice(0, 40),
					batchId: id,
					workbookSource: {
						workbookId: w.id,
						pageId: p.id,
						sourceId: row.sourceId,
						round: row.round,
						index: row.index
					},
					number: q.number,
					stem: q.prompt,
					answer: q.response,
					...q.responseEvidence ? { responseEvidence: q.responseEvidence } : {},
					reference: q.reference,
					note: batch.title,
					judgment: "wrong",
					grading: q.teacher === "wrong" ? "teacher" : "parent",
					confirmed: true,
					regions: [{
						pageId: photo.id,
						x: 0,
						y: 0,
						width: 1,
						height: 1
					}],
					links: row.links
				});
				this.mistakes.writeSourceInTransaction("question/" + m.id, "workbook-" + id, m, m);
			}
			return saved;
		});
	}
};
//#endregion
//#region lib/types/student/notebook-core.js
/** Shared Host SQLite store primitives for Vocabulary, Chinese Wordbook, and Math Notebook. */
const sha256$1 = (value) => createHash("sha256").update(value).digest("hex");
const json$1 = JSON.stringify;
const MAX_ENTRIES = 2e3;
const sameSource = (a, b) => a.bookId === b.bookId && a.pageId === b.pageId && a.lessonId === b.lessonId && a.contentSha256 === b.contentSha256 && (a.indexSha256 ?? "") === (b.indexSha256 ?? "") && (a.sentence ?? "") === (b.sentence ?? "") && (a.excerpt ?? "") === (b.excerpt ?? "");
/** Shared SQLite transaction, receipt idempotency, lookup, command dispatch, and CAS helpers for subject notebook stores. */
var BaseNotebookStore = class {
	db;
	cfg;
	constructor(db, cfg) {
		this.db = db;
		this.cfg = cfg;
		const categoryCol = cfg.hasCategory ? "category TEXT NOT NULL, " : "";
		const uniqueKey = cfg.hasCategory ? "UNIQUE(owner, category, normalized)" : "UNIQUE(owner, normalized)";
		db.exec(`CREATE TABLE IF NOT EXISTS ${cfg.entriesTable} (owner TEXT NOT NULL, id TEXT NOT NULL, revision INTEGER NOT NULL CHECK(revision > 0), ${categoryCol}normalized TEXT NOT NULL, body TEXT NOT NULL CHECK(json_valid(body)), updated_at INTEGER NOT NULL, PRIMARY KEY(owner, id), ${uniqueKey}) STRICT;CREATE INDEX IF NOT EXISTS ${cfg.entriesTable}_owner_updated ON ${cfg.entriesTable}(owner, updated_at DESC);CREATE TABLE IF NOT EXISTS ${cfg.receiptsTable} (owner TEXT NOT NULL, request_id TEXT NOT NULL, hash TEXT NOT NULL, result TEXT NOT NULL CHECK(json_valid(result)), PRIMARY KEY(owner, request_id)) STRICT`);
	}
	decode(row) {
		return this.cfg.parseEntry(JSON.parse(String(row.body)));
	}
	/** List current entries, optionally limited to one textbook, lesson, or category. */
	list(owner, bookId, lessonId, category) {
		return this.db.prepare(`SELECT * FROM ${this.cfg.entriesTable} WHERE owner=? ORDER BY updated_at DESC, rowid DESC`).all(owner).map((row) => this.decode(row)).filter((entry) => (!category || entry.category === category) && (!bookId || entry.sources.some((s) => s.bookId === bookId)) && (!lessonId || entry.sources.some((s) => s.lessonId === lessonId)));
	}
	/** Count total saved entries for one learner owner. */
	count(owner) {
		return Number(this.db.prepare(`SELECT COUNT(*) AS n FROM ${this.cfg.entriesTable} WHERE owner=?`).get(owner)?.n ?? 0);
	}
	/** Read exact entries in request order; missing or foreign entries are omitted. */
	byIds(owner, ids) {
		const unique = [...new Set(ids)];
		if (!unique.length) return [];
		const rows = new Map(this.db.prepare(`SELECT * FROM ${this.cfg.entriesTable} WHERE owner=? AND id IN (${unique.map(() => "?").join(",")})`).all(owner, ...unique).map((row) => {
			const entry = this.decode(row);
			return [entry.id, entry];
		}));
		return ids.flatMap((id) => rows.get(id) ?? []);
	}
	/** Apply a validated notebook command atomically with an owner-scoped retry receipt. */
	command(owner, input, now) {
		const request = this.cfg.parseCommand(input);
		if (request.action === "list") return { entries: this.list(owner, request.bookId, request.lessonId, request.category) };
		if (request.action === "extract") throw new TextbookError("invalid", this.cfg.messages.extractHint);
		return runImmediateTransaction(this.db, () => {
			const digest = sha256$1(json$1(request));
			const prior = this.db.prepare(`SELECT hash,result FROM ${this.cfg.receiptsTable} WHERE owner=? AND request_id=?`).get(owner, request.requestId);
			if (prior) {
				if (prior.hash !== digest) throw new TextbookError("conflict", this.cfg.messages.receiptConflict);
				return JSON.parse(String(prior.result));
			}
			let result;
			if (request.action === "add-batch") {
				const before = this.count(owner);
				const ids = request.items.map((item) => this.addItem(owner, item, now).entry.id);
				result = {
					entries: this.byIds(owner, [...new Set(ids)]),
					addedCount: this.count(owner) - before
				};
			} else if (request.action === "add") result = this.addItem(owner, request, now);
			else if (request.action === "update") result = this.updateItem(owner, request, now);
			else {
				const entry = this.loadForCas(owner, request.id, request.revision);
				this.db.prepare(`DELETE FROM ${this.cfg.entriesTable} WHERE owner=? AND id=?`).run(owner, entry.id);
				result = { removed: entry.id };
			}
			this.db.prepare(`INSERT INTO ${this.cfg.receiptsTable} VALUES(?,?,?,?)`).run(owner, request.requestId, digest, json$1(result));
			return result;
		});
	}
	addItem(owner, item, now) {
		const rawKey = String(item[this.cfg.keyField] ?? "").trim();
		if (!this.cfg.validKey(rawKey)) throw new TextbookError("invalid", this.cfg.messages.invalidKey);
		const normalized = this.cfg.normalizeKey(rawKey);
		const row = this.cfg.hasCategory ? this.db.prepare(`SELECT * FROM ${this.cfg.entriesTable} WHERE owner=? AND category=? AND normalized=?`).get(owner, item.category, normalized) : this.db.prepare(`SELECT * FROM ${this.cfg.entriesTable} WHERE owner=? AND normalized=?`).get(owner, normalized);
		if (row) {
			const entry = this.decode(row);
			const sources = this.mergeSource(entry.sources, item.source);
			const record = {
				...Object.fromEntries(Object.entries(entry)),
				sources
			};
			let changed = sources !== entry.sources;
			for (const field of this.cfg.editableFields) if (typeof item[field] === "string" && item[field] && !record[field]) {
				record[field] = item[field];
				changed = true;
			}
			if (changed) {
				record.revision = entry.revision + 1;
				record.updatedAt = now;
			}
			const next = this.cfg.parseEntry(record);
			if (next.revision !== entry.revision) this.saveEntry(owner, next);
			return { entry: next };
		}
		if (this.count(owner) >= MAX_ENTRIES) throw new TextbookError("invalid", this.cfg.messages.maxEntries);
		const draft = {
			id: sha256$1(json$1(this.cfg.hasCategory ? [
				owner,
				item.category,
				normalized
			] : [owner, normalized])).slice(0, 40),
			revision: 1,
			[this.cfg.keyField]: rawKey,
			normalized,
			...this.cfg.hasCategory ? { category: item.category } : {},
			sources: [item.source],
			createdAt: now,
			updatedAt: now
		};
		for (const field of this.cfg.editableFields) draft[field] = typeof item[field] === "string" ? item[field] : "";
		const created = this.cfg.parseEntry(draft);
		if (this.cfg.hasCategory) this.db.prepare(`INSERT INTO ${this.cfg.entriesTable}(owner,id,revision,category,normalized,body,updated_at) VALUES(?,?,?,?,?,?,?)`).run(owner, created.id, created.revision, created.category, created.normalized, json$1(created), created.updatedAt);
		else this.db.prepare(`INSERT INTO ${this.cfg.entriesTable}(owner,id,revision,normalized,body,updated_at) VALUES(?,?,?,?,?,?)`).run(owner, created.id, created.revision, created.normalized, json$1(created), created.updatedAt);
		return { entry: created };
	}
	updateItem(owner, request, now) {
		const entry = this.loadForCas(owner, request.id, request.revision);
		const record = {
			...Object.fromEntries(Object.entries(entry)),
			revision: entry.revision + 1,
			updatedAt: now
		};
		if (this.cfg.hasCategory) {
			const nextCategory = request.category ?? entry.category;
			if (nextCategory !== entry.category && this.db.prepare(`SELECT id FROM ${this.cfg.entriesTable} WHERE owner=? AND category=? AND normalized=? AND id<>?`).get(owner, nextCategory, entry.normalized, entry.id)) throw new TextbookError("conflict", this.cfg.messages.categoryCollision ?? this.cfg.messages.revisionConflict);
			record.category = nextCategory;
		}
		for (const field of this.cfg.editableFields) if (request[field] !== void 0) record[field] = request[field];
		const next = this.cfg.parseEntry(record);
		this.saveEntry(owner, next);
		return { entry: next };
	}
	mergeSource(sources, incoming) {
		if (sources.some((item) => sameSource(item, incoming))) return sources;
		if (sources.length >= 20) {
			if (this.cfg.maxSourcesMessage) throw new TextbookError("invalid", this.cfg.maxSourcesMessage);
			return [...sources, incoming].slice(-20);
		}
		return [...sources, incoming];
	}
	loadForCas(owner, id, revision) {
		const row = this.db.prepare(`SELECT * FROM ${this.cfg.entriesTable} WHERE owner=? AND id=?`).get(owner, id);
		if (!row) throw new TextbookError("missing", this.cfg.messages.missing);
		const entry = this.decode(row);
		if (entry.revision !== revision) throw new TextbookError("conflict", this.cfg.messages.revisionConflict);
		return entry;
	}
	saveEntry(owner, entry) {
		if (this.cfg.hasCategory) this.db.prepare(`UPDATE ${this.cfg.entriesTable} SET revision=?,category=?,body=?,updated_at=? WHERE owner=? AND id=?`).run(entry.revision, entry.category, json$1(entry), entry.updatedAt, owner, entry.id);
		else this.db.prepare(`UPDATE ${this.cfg.entriesTable} SET revision=?,body=?,updated_at=? WHERE owner=? AND id=?`).run(entry.revision, json$1(entry), entry.updatedAt, owner, entry.id);
	}
};
//#endregion
//#region lib/types/student/vocabulary/store.js
/** One current value per normalized term; mutations are idempotent by request identity. */
var VocabularyStore = class extends BaseNotebookStore {
	constructor(db) {
		super(db, {
			entriesTable: "vocabulary_entries",
			receiptsTable: "vocabulary_receipts",
			hasCategory: false,
			keyField: "term",
			editableFields: [
				"reading",
				"meaning",
				"note"
			],
			parseEntry: (raw) => vocabularyEntrySchema.parse(raw),
			parseCommand: (raw) => vocabularyCommandSchema.parse(raw),
			validKey: validVocabularyTerm,
			normalizeKey: normalizeVocabularyTerm,
			maxSourcesMessage: "一个生词最多保留 20 个来源",
			messages: {
				extractHint: "请从教材读取候选词",
				invalidKey: "生词只能包含一到四个英文单词",
				receiptConflict: "同一请求编号不能用于不同的生词操作",
				maxEntries: "生词本最多保存 2000 个词条",
				missing: "生词已移除，请刷新后重试",
				revisionConflict: "生词已更新，请刷新后核对"
			}
		});
	}
};
//#endregion
//#region lib/types/student/chinese-wordbook/store.js
/** One current entry per `(owner, category, normalized)`; mutations are idempotent by request identity. */
var ChineseWordbookStore = class extends BaseNotebookStore {
	constructor(db) {
		super(db, {
			entriesTable: "chinese_wordbook_entries",
			receiptsTable: "chinese_wordbook_receipts",
			hasCategory: true,
			keyField: "term",
			editableFields: [
				"pinyin",
				"meaning",
				"note"
			],
			parseEntry: (raw) => chineseWordEntrySchema.parse(raw),
			parseCommand: (raw) => chineseWordCommandSchema.parse(raw),
			validKey: validChineseTerm,
			normalizeKey: normalizeChineseTerm,
			maxSourcesMessage: "一个字词最多保留 20 个来源",
			messages: {
				extractHint: "请从语文教材读取候选字词",
				invalidKey: "语文字词须为 1–60 个包含汉字的有效内容",
				receiptConflict: "同一请求编号不能用于不同的语文字词操作",
				maxEntries: "语文字词本最多保存 2000 个词条",
				missing: "字词已移除，请刷新后重试",
				revisionConflict: "字词已更新，请刷新后核对",
				categoryCollision: "该分类下已有相同词条"
			}
		});
	}
};
//#endregion
//#region lib/types/student/math-notebook/store.js
/** One current math notebook entry per `(owner, category, normalized)`; mutations are idempotent by request identity. */
var MathNotebookStore = class extends BaseNotebookStore {
	constructor(db) {
		super(db, {
			entriesTable: "math_notebook_entries",
			receiptsTable: "math_notebook_receipts",
			hasCategory: true,
			keyField: "title",
			editableFields: [
				"expression",
				"example",
				"note"
			],
			parseEntry: (raw) => mathNotebookEntrySchema.parse(raw),
			parseCommand: (raw) => mathNotebookCommandSchema.parse(raw),
			validKey: validMathNotebookTitle,
			normalizeKey: normalizeMathNotebookTitle,
			messages: {
				extractHint: "请从数学教材读取候选公式与方法",
				invalidKey: "数学条目标题须为 1–80 个有效字符",
				receiptConflict: "同一请求编号不能用于不同的数学方法本操作",
				maxEntries: "数学公式与方法本最多保存 2000 个条目",
				missing: "条目已移除，请刷新后重试",
				revisionConflict: "条目已更新，请刷新后核对",
				categoryCollision: "该分类下已有相同条目"
			}
		});
	}
};
//#endregion
//#region lib/types/student/exams/column-calc.js
/** Deterministic parser and step-level diagnostic helper for primary column arithmetic. */
const PLACE_NAMES = [
	"万",
	"千",
	"百",
	"十",
	"个"
];
/** Extract a positive integer column arithmetic problem (`+`, `-`, `×`) from a question prompt when unambiguous. */
function parseColumnArithmetic(prompt) {
	const match = prompt.replace(/\\times/gu, "×").replace(/[$]/gu, "").replace(/[＋]/gu, "+").replace(/[－−–—]/gu, "-").replace(/[＊*·]/gu, "×").trim().match(/(\d{2,4})\s*([+\-×])\s*(\d{1,4})/u);
	if (!match) return void 0;
	const a = Number(match[1]), b = Number(match[3]);
	const op = match[2];
	if (!Number.isInteger(a) || !Number.isInteger(b)) return void 0;
	if (op === "-" && a < b) return void 0;
	if (op === "×" && b > 9) return void 0;
	const expected = op === "+" ? a + b : op === "-" ? a - b : a * b;
	if (expected > 99999) return void 0;
	const width = Math.max(String(a).length, String(b).length, String(expected).length);
	if (width > 5) return void 0;
	const places = PLACE_NAMES.slice(PLACE_NAMES.length - width);
	const aDigits = String(a).padStart(width, "0").split("").map(Number);
	const bDigits = String(b).padStart(width, "0").split("").map(Number);
	const expectedDigits = String(expected).padStart(width, " ").split("").map((ch) => ch.trim());
	const expectedMarks = Array.from({ length: width }, () => false);
	if (op === "+") {
		let carry = 0;
		for (let i = width - 1; i >= 0; i -= 1) {
			carry = aDigits[i] + bDigits[i] + carry >= 10 ? 1 : 0;
			if (carry && i > 0) expectedMarks[i - 1] = true;
		}
	} else if (op === "-") {
		let borrow = 0;
		for (let i = width - 1; i >= 0; i -= 1) if (aDigits[i] - borrow - bDigits[i] < 0) {
			borrow = 1;
			if (i > 0) expectedMarks[i - 1] = true;
		} else borrow = 0;
	} else {
		let carry = 0;
		for (let i = width - 1; i >= 0; i -= 1) {
			const prod = aDigits[i] * b + carry;
			carry = Math.floor(prod / 10);
			if (carry > 0 && i > 0) expectedMarks[i - 1] = true;
		}
	}
	return {
		operator: op,
		a,
		b,
		expected,
		places,
		expectedMarks,
		expectedDigits
	};
}
//#endregion
//#region lib/types/student/exams/math-check.js
/** Deterministic pure-arithmetic evaluator for flagging suspicious math exam drafts before sealing. */
function makeRational(num, den) {
	if (den === 0n) return void 0;
	if (den < 0n) {
		num = -num;
		den = -den;
	}
	const d = bigintGcd(num, den);
	return {
		num: num / d,
		den: den / d
	};
}
function formatRational(value) {
	if (value.den === 1n) return value.num.toString();
	let d = value.den;
	let twos = 0, fives = 0;
	while (d % 2n === 0n) {
		d /= 2n;
		twos += 1;
	}
	while (d % 5n === 0n) {
		d /= 5n;
		fives += 1;
	}
	if (d === 1n) {
		const scale = Math.max(twos, fives);
		const mult = 2n ** BigInt(scale - twos) * 5n ** BigInt(scale - fives);
		const scaled = value.num * mult;
		const neg = scaled < 0n ? "-" : "";
		const digits = (scaled < 0n ? -scaled : scaled).toString().padStart(scale + 1, "0");
		const intPart = digits.slice(0, digits.length - scale);
		const fracPart = digits.slice(digits.length - scale).replace(/0+$/u, "");
		return fracPart ? `${neg}${intPart}.${fracPart}` : `${neg}${intPart}`;
	}
	return `${value.num}/${value.den}`;
}
/** Safely evaluate a pure arithmetic expression (`+ - * / ()` with integers or decimals) using exact rationals. */
function evaluatePureArithmetic(raw) {
	const cleaned = raw.replace(/\\times/gu, "*").replace(/\\div/gu, "/").replace(/\\frac\s*\{([^{}]+)\}\s*\{([^{}]+)\}/gu, "(($1)/($2))").replace(/[×·✕✖＊]/gu, "*").replace(/[÷∕／]/gu, "/").replace(/[－−–—]/gu, "-").replace(/[＋]/gu, "+").replace(/[（]/gu, "(").replace(/[）]/gu, ")").replace(/[$]/gu, "").replace(/\s+/gu, "");
	if (!cleaned || !/^[0-9.+\-*/()]+$/u.test(cleaned) || !/[+\-*/]/u.test(cleaned)) return void 0;
	let pos = 0;
	function parseExpr() {
		let left = parseTerm();
		if (!left) return void 0;
		while (pos < cleaned.length && (cleaned[pos] === "+" || cleaned[pos] === "-")) {
			const op = cleaned[pos++];
			const right = parseTerm();
			if (!right) return void 0;
			left = makeRational(op === "+" ? left.num * right.den + right.num * left.den : left.num * right.den - right.num * left.den, left.den * right.den);
			if (!left) return void 0;
		}
		return left;
	}
	function parseTerm() {
		let left = parseFactor();
		if (!left) return void 0;
		while (pos < cleaned.length && (cleaned[pos] === "*" || cleaned[pos] === "/")) {
			const op = cleaned[pos++];
			const right = parseFactor();
			if (!right) return void 0;
			left = op === "*" ? makeRational(left.num * right.num, left.den * right.den) : makeRational(left.num * right.den, left.den * right.num);
			if (!left) return void 0;
		}
		return left;
	}
	function parseFactor() {
		if (cleaned[pos] === "+") {
			pos += 1;
			return parseFactor();
		}
		if (cleaned[pos] === "-") {
			pos += 1;
			const inner = parseFactor();
			return inner ? makeRational(-inner.num, inner.den) : void 0;
		}
		if (cleaned[pos] === "(") {
			pos += 1;
			const inner = parseExpr();
			if (!inner || cleaned[pos] !== ")") return void 0;
			pos += 1;
			return inner;
		}
		const match = cleaned.slice(pos).match(/^(\d+)(?:\.(\d+))?/u);
		if (!match) return void 0;
		pos += match[0].length;
		const frac = match[2] ?? "";
		return makeRational(BigInt(match[1] + frac), 10n ** BigInt(frac.length));
	}
	const result = parseExpr();
	if (!result || pos !== cleaned.length) return void 0;
	return formatRational(result);
}
makeAnswerRules({
	normalizeMathOperators: true,
	normalizeTrailingZeros: true,
	equivalentFractionDecimal: true
});
//#endregion
//#region lib/types/student/vocabulary/phonics.js
const patterns = [
	...[
		"igh",
		"ee",
		"ea",
		"oo",
		"ai",
		"ay",
		"oa",
		"ow",
		"ou",
		"oi",
		"oy",
		"ie",
		"ue",
		"ui",
		"au",
		"aw"
	].map((text) => ({
		text,
		kind: "vowel-team"
	})),
	...[
		"tch",
		"dge",
		"sh",
		"ch",
		"th",
		"wh",
		"ph",
		"ck",
		"ng",
		"qu",
		"kn",
		"wr"
	].map((text) => ({
		text,
		kind: "digraph"
	})),
	...[
		"ar",
		"er",
		"ir",
		"or",
		"ur"
	].map((text) => ({
		text,
		kind: "r-controlled"
	}))
];
const NON_MAGIC_E = /* @__PURE__ */ new Set([
	"come",
	"some",
	"done",
	"gone",
	"none",
	"have",
	"love",
	"live",
	"give",
	"move",
	"prove",
	"above",
	"glove",
	"shove",
	"were"
]);
function hasEnglishPhonics(input) {
	return /[A-Za-z]/u.test(input);
}
function splitEnglishPhonics(input) {
	const chunks = [];
	for (const part of input.match(/[A-Za-z]+|[^A-Za-z]+/gu) ?? []) {
		if (!hasEnglishPhonics(part)) {
			chunks.push({
				text: part,
				kind: "other"
			});
			continue;
		}
		const lower = part.toLowerCase();
		const magic = part.length >= 4 && !NON_MAGIC_E.has(lower) && /[aeiou][bcdfghjklmnpqrstvwxyz]e$/u.test(lower) ? part.length - 3 : -1;
		for (let at = 0; at < part.length;) {
			if (magic >= 0 && (at === magic || at === part.length - 1)) {
				chunks.push({
					text: part[at++],
					kind: "magic-e"
				});
				continue;
			}
			const match = patterns.find((pattern) => lower.startsWith(pattern.text, at) && (magic < 0 || at + pattern.text.length <= magic));
			if (match) {
				chunks.push({
					text: part.slice(at, at + match.text.length),
					kind: match.kind
				});
				at += match.text.length;
			} else {
				chunks.push({
					text: part[at],
					kind: /[aeiou]/u.test(lower[at]) ? "vowel" : "consonant"
				});
				at++;
			}
		}
	}
	return chunks;
}
/** Highlight bounded ASCII words or 1–4 word English phrases; unsupported input is omitted from chips. */
function isPhonicsPhrase(term) {
	const clean = term.trim();
	return clean.length >= 1 && clean.length <= 40 && /^[A-Za-z]+(?:[\s'-][A-Za-z]+){0,3}$/u.test(clean);
}
/** Extract deterministic phonics family keys (e.g. `magic-e:a_e`, `vowel-team:ee`, `digraph:sh`) for same-lesson grouping. */
function phonicsFamilyKeys(term) {
	if (!isPhonicsPhrase(term)) return [];
	const keys = /* @__PURE__ */ new Set();
	for (const word of term.trim().split(/[\s'-]+/u)) {
		const lower = word.toLowerCase();
		if (lower.length >= 4 && !NON_MAGIC_E.has(lower) && /[aeiou][bcdfghjklmnpqrstvwxyz]e$/u.test(lower)) keys.add(`${lower[lower.length - 3]}_e`);
		for (const chunk of splitEnglishPhonics(word)) if (chunk.kind === "vowel-team" || chunk.kind === "digraph" || chunk.kind === "r-controlled") keys.add(chunk.text.toLowerCase());
	}
	return [...keys];
}
//#endregion
//#region lib/types/student/practice/evaluate.js
/** Deterministic evaluation and progressive local hints shared by Host verification and the zero-wait PracticeRunner. */
const PRACTICE_RULES = {
	"english-spell": makeAnswerRules({
		ignorePunctuation: true,
		contractionInsensitive: true
	}),
	"chinese-dictate": SUBJECT_ANSWER_RULES.chinese,
	"math-expr": makeAnswerRules({
		...SUBJECT_ANSWER_RULES.math,
		equivalentFractionDecimal: true,
		normalizeUnitAlias: true
	})
};
const rulesFor = (kind, override) => ({
	...kind === "english-spell" || kind === "chinese-dictate" || kind === "math-expr" ? PRACTICE_RULES[kind] : SUBJECT_ANSWER_RULES.chinese,
	...override
});
const ruleTarget = (rules) => ({
	caseSensitive: rules.caseSensitive,
	normalizeSpaces: rules.ignoreSpaces,
	answerRules: rules
});
const MATH_UNIT_ATOM = "(?:km2|m2|dm2|cm2|mm2|m3|dm3|cm3|km|dm|cm|mm|m|kg|mg|g|t|ml|l|min|h|s|[\\p{Script=Han}]{1,8})";
const MATH_NUMBER = "[+-]?\\d+(?:\\.\\d+)?(?:/[+-]?\\d+)?";
const MATH_PLAIN_NUMBER = new RegExp(`^${MATH_NUMBER}$`, "u");
const MATH_QUANTITY = new RegExp(`^(${MATH_NUMBER})\\s*(?:\\(\\s*(${MATH_UNIT_ATOM}(?:/${MATH_UNIT_ATOM})?)\\s*\\)|(${MATH_UNIT_ATOM}(?:/${MATH_UNIT_ATOM})?))?\\s*。?$`, "u");
function canonicalMathNumber(raw, rules) {
	const normalized = normalizedAnswer(ruleTarget(rules), raw);
	if (!normalized) return void 0;
	if (rules.equivalentFractionDecimal) return normalized.startsWith("Q:") ? normalized : void 0;
	return MATH_PLAIN_NUMBER.test(normalized) && !/\/[+-]?0+$/u.test(normalized) ? normalized : void 0;
}
function parseQuantity(raw, rules) {
	const match = raw.match(MATH_QUANTITY);
	if (!match) return void 0;
	const value = canonicalMathNumber(match[1], rules);
	if (!value) return void 0;
	const unit = match[2] ?? match[3];
	return unit ? {
		value,
		unit
	} : { value };
}
function parseMathAnswer(normalized, rules) {
	if (!normalized) return void 0;
	if (normalized.startsWith("Q:")) return { value: normalized };
	if (normalized.includes("=")) {
		const parts = normalized.split("=").map((part) => part.trim());
		if (parts.length < 2 || parts.some((part) => !part)) return void 0;
		const rhs = parseQuantity(parts.at(-1), rules);
		if (!rhs) return void 0;
		for (let i = 0; i < parts.length - 1; i += 1) {
			const side = parts[i];
			const evaluated = evaluatePureArithmetic(side) ?? (MATH_PLAIN_NUMBER.test(side) ? side : void 0);
			if (!evaluated || canonicalMathNumber(evaluated, rules) !== rhs.value) return void 0;
		}
		return rhs;
	}
	const computed = evaluatePureArithmetic(normalized);
	if (computed) {
		const value = canonicalMathNumber(computed, rules);
		return value ? { value } : void 0;
	}
	return parseQuantity(normalized, rules);
}
/** Normalize one answer string using the shared exam scoring rules. */
function normalizePracticeAnswer(kind, value, override) {
	const rules = rulesFor(kind, override);
	const normalized = normalizedAnswer(ruleTarget(rules), value);
	if (kind === "math-expr") {
		const parsed = parseMathAnswer(normalized, rules);
		if (parsed) return parsed.unit ? `${parsed.value}|${parsed.unit}` : parsed.value;
	}
	return normalized;
}
/** Deterministically check an objective learner answer; audio-only or self-check items stay honest. */
function evaluatePracticeAnswer(input) {
	const trimmed = input.answer.trim();
	if (!trimmed && input.recording) return {
		outcome: "unknown",
		feedback: "已记录本次跟读录音；语音不自动判分，请回放自查或请老师听读指导。"
	};
	if (!trimmed) return {
		outcome: "unknown",
		feedback: "尚未填写作答内容。"
	};
	const accepted = (input.acceptedAnswers ?? []).map((item) => item.trim()).filter(Boolean);
	if (input.checkKind === "self-check" || !accepted.length) {
		const outcome = input.selfOutcome ?? "unknown";
		return {
			outcome,
			feedback: outcome === "correct" ? "已记录自查通过。" : outcome === "incorrect" ? "已记录待巩固，可点「请老师讲这题」继续补讲。" : "已记录真实作答，等待核对或老师点评。"
		};
	}
	const actual = normalizePracticeAnswer(input.checkKind, trimmed, input.answerRules);
	let matched = accepted.some((candidate) => normalizePracticeAnswer(input.checkKind, candidate, input.answerRules) === actual);
	if (!matched && input.checkKind === "math-expr") {
		const rules = rulesFor("math-expr", input.answerRules);
		const actualParsed = parseMathAnswer(normalizedAnswer(ruleTarget(rules), trimmed), rules);
		if (actualParsed?.unit) {
			const candidateParsed = accepted.map((c) => parseMathAnswer(normalizedAnswer(ruleTarget(rules), c), rules)).filter((x) => x !== void 0);
			const expectedUnits = new Set(candidateParsed.map((x) => x.unit).filter((u) => Boolean(u)));
			if (expectedUnits.size === 0 || expectedUnits.has(actualParsed.unit)) matched = candidateParsed.some((c) => !c.unit && c.value === actualParsed.value);
		}
	}
	if (matched) return {
		outcome: "correct",
		feedback: "答对了！"
	};
	if (input.checkKind === "english-spell") return {
		outcome: "incorrect",
		feedback: englishSpellDiffHint(trimmed, accepted[0])
	};
	if (input.checkKind === "chinese-dictate") return {
		outcome: "incorrect",
		feedback: "字形或个别汉字有出入，先看看提示再试一次，或点击「请老师讲这题」。"
	};
	if (input.checkKind === "math-expr") return {
		outcome: "incorrect",
		feedback: "结果还不一致，检查一下运算顺序、进退位或单位，再试一次。"
	};
	return {
		outcome: "incorrect",
		feedback: "答案还不一致，可以看看最小提示再试一次。"
	};
}
function englishSpellDiffHint(attempt, target) {
	const a = attempt.trim().toLowerCase(), b = target.trim().toLowerCase();
	if (a.length !== b.length) return `拼写字母数不太一样（目标共 ${b.length} 个字符），再读一遍发音试试。`;
	let diffs = 0;
	for (let i = 0; i < b.length; i += 1) if (a[i] !== b[i]) diffs += 1;
	return diffs === 1 ? "很接近了！只有 1 个字母不太一样，再核对一遍拼写。" : `有 ${diffs} 处字母不太一样，可以先听读音或查看拼读提示。`;
}
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
/** Build progressive non-spoiler local hints for an English vocabulary term. */
function buildEnglishWordHints(term, sentence) {
	const clean = term.trim(), phonics = phonicsFamilyKeys(clean), hints = [];
	if (phonics.length) hints.push(`自然拼读线索：注意字母组合 ${phonics.join(" / ")}`);
	if (clean.length >= 2) {
		const masked = clean.split(/\s+/u).map((part) => part.length <= 2 ? part[0] + "_" : part[0] + "_".repeat(Math.max(1, part.length - 2)) + part.at(-1)).join(" ");
		hints.push(`首尾字母与长度提示：${masked}（共 ${clean.length} 个字符）`);
	}
	if (sentence?.trim()) {
		const cloze = sentence.replace(new RegExp(escapeRegex(clean), "giu"), "______");
		if (cloze !== sentence) hints.push(`课本原句语境：${cloze}`);
	}
	return {
		hints: hints.slice(0, 3),
		phonics
	};
}
/** Build progressive non-spoiler local hints for a Chinese wordbook entry. */
function buildChineseWordHints(term, pinyin, meaning, sentence) {
	const clean = term.trim(), hints = [pinyin?.trim() ? `核对拼音线索：${pinyin.trim()}（共 ${clean.length} 字）` : `字数提示：共 ${clean.length} 个字`];
	if (meaning?.trim()) hints.push(`词义线索：${meaning.trim()}`);
	if (sentence?.trim()) {
		const cloze = sentence.replace(new RegExp(escapeRegex(clean), "gu"), "（　）".repeat(Math.min(4, Math.max(1, clean.length))));
		if (cloze !== sentence) hints.push(`课本原句：${cloze}`);
	}
	return hints.slice(0, 3);
}
/** Build progressive local hints for a math notebook entry or objective mistake. */
function buildMathHints(stem, opts) {
	const hints = [], col = parseColumnArithmetic(stem);
	if (col) hints.push(col.operator === "-" && col.a % 10 > 0 && col.b % 10 > col.a % 10 ? `先看个位不够减：把 ${col.a} 拆成 ${col.a - col.a % 10} 和 ${col.a % 10}，想一想向十位借 1 后个位是多少？` : col.operator === "×" ? "先对齐数位，从低位乘起，注意每次进位。" : "先对齐个位和十位，从个位算起，检查有没有进位或退位。");
	if (opts?.excerpt?.trim()) hints.push(`课本提示：${opts.excerpt.trim().slice(0, 120)}`);
	if (opts?.note?.trim()) hints.push(`易错提醒：${opts.note.trim().slice(0, 120)}`);
	if (!hints.length && opts?.expression?.trim()) {
		const firstPart = opts.expression.split(/[=＝:：]/u)[0]?.trim();
		if (firstPart && firstPart !== opts.expression.trim()) hints.push(`先回想等式左边「${firstPart}」对应的关系或进率。`);
	}
	return hints.slice(0, 3);
}
/** Decide whether a mistake's reference answer can be objectively checked locally. */
function classifyMistakeCheck(reference, subject) {
	const clean = reference.trim();
	if (!clean || clean.length > 80 || /\n/u.test(clean)) return {
		checkKind: "self-check",
		acceptedAnswers: []
	};
	if (subject === "math") {
		if (/^[+-]?\d+(?:\.\d+)?(?:\s*\/\s*\d+)?(?:\s*(?:cm2|m2|dm2|km2|mm2|cm3|m3|dm3|cm|dm|mm|km|m|kg|mg|g|t|ml|l|h|min|s|元|角|分|个|本|只|人|辆|棵|米|厘米|分米|毫米|千米|公里|千克|克|吨|升|毫升|小时|分钟|秒|平方厘米|平方分米|平方米|平方千米))?$/iu.test(clean) || evaluatePureArithmetic(clean)) return {
			checkKind: "math-expr",
			acceptedAnswers: [clean]
		};
		if (/^[A-Da-d]$|^(?:对|错|√|×|true|false)$/iu.test(clean)) return {
			checkKind: "exact",
			acceptedAnswers: [clean]
		};
	} else if (subject === "english" && /^[A-Za-z][A-Za-z0-9\s'’.,?!-]{0,60}$/u.test(clean) && clean.split(/\s+/u).length <= 6) return {
		checkKind: "english-spell",
		acceptedAnswers: [clean]
	};
	else if (subject === "chinese" && /^[\p{Script=Han}A-Za-z0-9，。？！、；：""''（）\s]{1,24}$/u.test(clean) && !/[；。].+[；。]/u.test(clean)) return {
		checkKind: "chinese-dictate",
		acceptedAnswers: [clean]
	};
	return {
		checkKind: "self-check",
		acceptedAnswers: []
	};
}
//#endregion
//#region lib/types/student/practice/schema.js
/** Schemas for zero-wait local deterministic practice, direct evidence recording, and background variant prefetching. */
/** Normalized evaluation mode for a prepared local practice item. */
const practiceCheckKindSchema = z.enum([
	"english-spell",
	"chinese-dictate",
	"math-expr",
	"exact",
	"self-check",
	"lab3d"
]);
/** One prefetched transfer variant generated in the background while the learner redoes the original mistake. */
const prefetchedVariantSchema = z.object({
	id: z.string().min(1).max(160),
	sourceMistakeId: z.string().min(1).max(160),
	sourceRevision: z.number().int().positive(),
	prompt: z.string().trim().min(1).max(2e3),
	checkKind: practiceCheckKindSchema,
	acceptedAnswers: z.array(z.string().trim().min(1).max(400)).max(12).optional(),
	answerRules: answerRulesSchema.optional(),
	displayAnswer: z.string().trim().max(1e3).optional(),
	hints: z.array(z.string().trim().min(1).max(400)).max(3),
	explanation: z.string().trim().max(1200).optional(),
	mathDiagram: mathDiagramSchema.optional(),
	options: z.array(z.string().trim().min(1).max(400)).max(6).optional()
}).strict();
/** Source identity that the Host resolves before recording learner evidence. */
const practiceRecordSourceSchema = z.discriminatedUnion("kind", [
	z.object({
		kind: z.literal("prepared-item"),
		selection: tutoringSelectionSchema,
		itemId: z.string().min(1).max(160)
	}).strict(),
	z.object({
		kind: z.literal("variant"),
		selection: tutoringSelectionSchema,
		mistakeId: z.string().min(1).max(160),
		revision: z.number().int().positive(),
		variantId: z.string().min(1).max(160)
	}).strict(),
	z.object({
		kind: z.literal("reading"),
		selection: tutoringSelectionSchema,
		segmentId: z.string().min(1).max(160),
		contentSha256: z.string().regex(/^[a-f0-9]{64}$/u).optional(),
		transcriptRevision: z.number().int().nonnegative().optional()
	}).strict(),
	z.object({
		kind: z.literal("pack"),
		callId: z.string().min(1).max(200),
		itemId: z.string().min(1).max(80)
	}).strict(),
	z.object({
		kind: z.literal("lab3d"),
		callId: z.string().min(1).max(200)
	}).strict()
]);
/** Learner-controlled data accepted by the `student.practice` record RPC. */
const practiceRecordInputSchema = z.object({
	requestId: z.string().regex(/^[a-zA-Z0-9_-]{1,160}$/u),
	source: practiceRecordSourceSchema,
	answer: z.string().trim().max(8e3),
	recording: z.boolean().default(false),
	usedHint: z.boolean().default(false),
	selfOutcome: z.enum([
		"correct",
		"incorrect",
		"unknown"
	]).optional()
}).strict().refine((value) => value.answer.length > 0 || value.recording, "请填写答案或录制跟读后再提交");
/** Host-resolved record data; question and evaluation rules must come from current source material. */
const verifiedPracticeRecordInputSchema = z.object({
	requestId: z.string().regex(/^[a-zA-Z0-9_-]{1,160}$/u),
	source: practiceRecordSourceSchema,
	selection: tutoringSelectionSchema,
	title: z.string().trim().min(1).max(160),
	question: z.string().trim().min(1).max(2e3),
	answer: z.string().trim().max(8e3),
	recording: z.boolean(),
	usedHint: z.boolean(),
	targetId: z.string().min(1).max(160).optional(),
	conceptId: z.string().min(1).max(160).optional(),
	checkKind: practiceCheckKindSchema,
	acceptedAnswers: z.array(z.string().trim().min(1).max(8e3)).max(12).optional(),
	answerRules: answerRulesSchema.optional(),
	selfOutcome: z.enum([
		"correct",
		"incorrect",
		"unknown"
	]).optional(),
	feedback: z.string().trim().max(2e3).optional(),
	resolvedEvaluation: z.object({
		outcome: z.enum(["correct", "incorrect"]),
		feedback: z.string().trim().min(1).max(2e3),
		summaryAnswer: z.string().trim().min(1).max(8e3)
	}).strict().optional()
}).strict().refine((value) => value.answer.length > 0 || value.recording, "请填写答案或录制跟读后再提交");
/** Persisted row stored in `practice_attempts`. */
const persistedPracticeAttemptSchema = z.object({
	id: z.string().min(1).max(160),
	requestHash: z.string().regex(/^[a-f0-9]{64}$/u).optional(),
	sessionId: z.string().min(1).max(160),
	at: z.number().int().nonnegative(),
	title: z.string().min(1).max(160),
	question: z.string().min(1).max(2e3),
	answer: z.string().max(8e3),
	recording: z.boolean(),
	outcome: z.enum([
		"correct",
		"incorrect",
		"unknown"
	]),
	hint: z.enum([
		"independent",
		"assisted",
		"unknown"
	]),
	feedback: z.string().max(2e3),
	targetId: z.string().min(1).max(160).optional(),
	conceptId: z.string().min(1).max(160).optional(),
	selection: tutoringSelectionSchema
}).strict();
/** Validated RPC commands accepted by `student.practice`. */
const practiceCommandSchema = z.discriminatedUnion("action", [
	z.object({
		action: z.literal("prepare"),
		selection: tutoringSelectionSchema
	}).strict(),
	z.object({
		action: z.literal("record"),
		input: practiceRecordInputSchema
	}).strict(),
	z.object({
		action: z.literal("prefetch-variant"),
		mistakeId: textbookId,
		revision: z.number().int().positive()
	}).strict(),
	z.object({
		action: z.literal("check-reading"),
		selection: tutoringSelectionSchema,
		segmentId: z.string().min(1).max(160),
		contentSha256: z.string().regex(/^[a-f0-9]{64}$/u).optional(),
		transcriptRevision: z.number().int().nonnegative().optional(),
		recording: z.object({
			mediaType: z.enum([
				"audio/webm",
				"audio/ogg",
				"audio/mp4",
				"audio/wav",
				"audio/mpeg"
			]),
			data: z.string().min(4).max(8388608).regex(/^[A-Za-z0-9+/]+={0,2}$/u)
		}).strict()
	}).strict()
]);
//#endregion
//#region lib/types/student/practice/store.js
/** Manages `practice_attempts` rows scoped by learner/term owner. */
var PracticeStore = class {
	db;
	constructor(db) {
		this.db = db;
		db.exec("CREATE TABLE IF NOT EXISTS practice_attempts (id TEXT PRIMARY KEY, owner TEXT NOT NULL, session_id TEXT NOT NULL, at INTEGER NOT NULL, body TEXT NOT NULL) STRICT; CREATE INDEX IF NOT EXISTS practice_attempts_owner_at ON practice_attempts(owner, at DESC)");
	}
	/** Record one actual learner practice submission idempotently after deterministic verification.
	* @param owner - Serialized `{ learnerId, termId }` owner key.
	* @param sessionId - Authorized main learning session ID.
	* @param raw - Source-resolved input produced by the Host.
	* @param now - Current epoch milliseconds.
	* @returns Persisted attempt row and whether it matched an existing idempotent request.
	*/
	record(owner, sessionId, raw, now = Date.now()) {
		const input = verifiedPracticeRecordInputSchema.parse(raw);
		const requestHash = this.requestHash(input);
		const evaluated = input.resolvedEvaluation ?? evaluatePracticeAnswer({
			answer: input.answer,
			recording: input.recording,
			checkKind: input.checkKind,
			...input.acceptedAnswers ? { acceptedAnswers: input.acceptedAnswers } : {},
			...input.answerRules ? { answerRules: input.answerRules } : {},
			...input.selfOutcome ? { selfOutcome: input.selfOutcome } : {}
		});
		const outcome = input.recording && !input.answer.trim() ? "unknown" : evaluated.outcome;
		const hint = outcome === "unknown" ? "unknown" : input.usedHint ? "assisted" : "independent";
		const attempt = persistedPracticeAttemptSchema.parse({
			id: input.requestId,
			requestHash,
			sessionId,
			at: now,
			title: input.title,
			question: input.question,
			answer: input.resolvedEvaluation ? `${input.resolvedEvaluation.summaryAnswer}；原提交：${input.answer}` : input.answer,
			recording: input.recording,
			outcome,
			hint,
			feedback: (input.feedback?.trim() || evaluated.feedback).slice(0, 2e3),
			...input.targetId ? { targetId: input.targetId } : {},
			...input.conceptId ? { conceptId: input.conceptId } : {},
			selection: input.selection
		});
		const existingRow = this.db.prepare("SELECT owner, body FROM practice_attempts WHERE id=?").get(input.requestId);
		if (existingRow) {
			if (String(existingRow.owner) !== owner) throw new Error("练习记录的身份已用于其他学习档案");
			const prior = persistedPracticeAttemptSchema.parse(JSON.parse(String(existingRow.body)));
			if (!(prior.sessionId === attempt.sessionId && prior.title === attempt.title && prior.question === attempt.question && prior.answer === attempt.answer && prior.recording === attempt.recording && prior.outcome === attempt.outcome && prior.hint === attempt.hint && prior.feedback === attempt.feedback && prior.targetId === attempt.targetId && prior.conceptId === attempt.conceptId && (prior.requestHash === void 0 || prior.requestHash === attempt.requestHash) && JSON.stringify(prior.selection) === JSON.stringify(attempt.selection))) throw new Error("该作答请求身份已用于不同的练习内容");
			return {
				attempt: prior,
				duplicated: true
			};
		}
		this.db.prepare("INSERT INTO practice_attempts(id, owner, session_id, at, body) VALUES(?,?,?,?,?)").run(attempt.id, owner, attempt.sessionId, attempt.at, JSON.stringify(attempt));
		return {
			attempt,
			duplicated: false
		};
	}
	/** Return an exact retry before its source is re-read, which may have expired or changed. */
	retry(owner, sessionId, raw) {
		const input = practiceRecordInputSchema.parse(raw);
		const row = this.db.prepare("SELECT owner, body FROM practice_attempts WHERE id=?").get(input.requestId);
		if (!row) return void 0;
		if (String(row.owner) !== owner) throw new Error("练习记录的身份已用于其他学习档案");
		const prior = persistedPracticeAttemptSchema.parse(JSON.parse(String(row.body)));
		if (prior.requestHash === void 0) return void 0;
		if (prior.sessionId !== sessionId || prior.requestHash !== this.requestHash(input)) throw new Error("该作答请求身份已用于不同的练习内容");
		return {
			attempt: prior,
			duplicated: true
		};
	}
	requestHash(input) {
		return createHash("sha256").update(JSON.stringify({
			source: input.source,
			answer: input.answer,
			recording: input.recording,
			usedHint: input.usedHint,
			...input.selfOutcome ? { selfOutcome: input.selfOutcome } : {}
		})).digest("hex");
	}
	/** List all persisted attempts for one owner, newest first. */
	list(owner, limit = 2e3) {
		return this.db.prepare("SELECT body FROM practice_attempts WHERE owner=? ORDER BY at DESC, id ASC LIMIT ?").all(owner, limit).map((row) => persistedPracticeAttemptSchema.parse(JSON.parse(String(row.body))));
	}
	/** Project persisted local practice attempts into unified LearningEvidence rows. */
	evidence(owner) {
		return this.list(owner).map((item) => ({
			id: "practice/" + item.id,
			at: item.at,
			sessionId: SessionId(item.sessionId),
			title: item.title,
			question: item.question,
			answer: item.answer,
			feedback: item.feedback,
			recording: item.recording,
			source: "practice",
			outcome: item.outcome,
			hint: item.hint,
			assessed: true,
			...item.targetId ? { targetId: item.targetId } : {},
			...item.conceptId ? { conceptId: item.conceptId } : {},
			selection: item.selection
		}));
	}
	/** Project recent local practice sessions for cross-session workbench continuity. */
	recentActivities(owner) {
		return this.list(owner, 40).map((item) => ({
			id: "practice/" + item.id,
			sessionId: SessionId(item.sessionId),
			at: item.at,
			title: item.title,
			hasAttempt: true,
			assessed: true,
			selection: item.selection
		}));
	}
};
//#endregion
//#region lib/types/student/cadence/schema.js
/** Daily, weekly and monthly spaced-review cadence models with discipline-specific tracking (Math depth, English daily streak, Chinese reading volume). */
const idStr$1 = z.string().regex(/^[a-zA-Z0-9_:-]{1,120}$/u);
const dateStr$1 = z.string().date();
const windowKeyStr = z.string().regex(/^(?:\d{4}-\d{2}-\d{2}|\d{4}-W\d{2}|\d{4}-\d{2})$/u);
/** Review cycle tier: same-evening daily, weekend weekly, or month-end monthly. */
const cadencePeriodSchema = z.enum([
	"daily",
	"weekly",
	"monthly"
]);
z.enum([
	"new",
	"daily",
	"weekly",
	"monthly"
]);
z.enum([
	"uncorrected",
	"redone",
	"mastered",
	"rechecked"
]);
/** Category of a logged Chinese reading item. */
const readingCategorySchema = z.enum([
	"workbook",
	"book",
	"story",
	"poem",
	"science"
]);
/** Persisted per-window review check-in state and generated review paper references. */
const cadenceCheckInSchema = z.object({
	period: cadencePeriodSchema,
	windowKey: windowKeyStr,
	completedLessonKeys: z.array(z.string().max(320)).max(200),
	completedMistakeIds: z.array(z.string().max(160)).max(200),
	examVersionIds: z.array(z.string().max(160)).max(50),
	updatedAt: z.number().int().positive()
}).strict();
/** One persisted Chinese reading accumulation entry (from workbook passages, pasted passages, or extracurricular books). */
const readingEntrySchema = z.object({
	id: idStr$1,
	date: dateStr$1,
	title: z.string().trim().min(1).max(200),
	category: readingCategorySchema,
	chars: z.number().int().min(0).max(5e5),
	pages: z.number().int().min(0).max(5e3),
	sourceKey: z.string().max(240).optional(),
	content: z.string().max(8e3).optional(),
	note: z.string().trim().max(500).default(""),
	at: z.number().int().positive()
}).strict();
/** One persisted daily English touch record (e.g. casual listening/playlist check-in). */
const englishTouchSchema = z.object({
	date: dateStr$1,
	kind: z.enum([
		"listening",
		"reading",
		"vocab"
	]),
	note: z.string().trim().max(200).default(""),
	at: z.number().int().positive()
}).strict();
/** Validated mutations for cadence review completion, English daily continuity, and Chinese reading accumulation. */
const cadenceCommandSchema = z.discriminatedUnion("action", [
	z.object({
		action: z.literal("complete-item"),
		period: cadencePeriodSchema,
		windowKey: windowKeyStr,
		itemKind: z.enum(["lesson", "mistake"]),
		itemKey: z.string().trim().min(1).max(320),
		done: z.boolean()
	}).strict(),
	z.object({
		action: z.literal("english-touch"),
		date: dateStr$1,
		kind: z.enum([
			"listening",
			"reading",
			"vocab"
		]).default("listening"),
		note: z.string().trim().max(200).optional()
	}).strict(),
	z.object({
		action: z.literal("log-reading"),
		date: dateStr$1,
		title: z.string().trim().min(1).max(200),
		category: readingCategorySchema,
		chars: z.number().int().min(0).max(5e5).optional(),
		pages: z.number().int().min(0).max(5e3).optional(),
		sourceKey: z.string().trim().min(1).max(240).optional(),
		content: z.string().trim().max(8e3).optional(),
		note: z.string().trim().max(500).optional()
	}).strict(),
	z.object({
		action: z.literal("remove-reading"),
		id: idStr$1
	}).strict()
]);
/** Request to deterministically build a zero-LLM review paper for one period and subject. */
const cadencePaperRequestSchema = z.object({
	period: cadencePeriodSchema,
	windowKey: windowKeyStr,
	subject: z.enum([
		"math",
		"chinese",
		"english"
	]),
	requestId: z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/u),
	paperId: z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/u),
	title: z.string().trim().min(1).max(160).optional(),
	firstMode: z.enum(["online", "paper"]).default("online"),
	maxQuestions: z.number().int().min(1).max(20).default(15)
}).strict();
//#endregion
//#region lib/types/student/cadence/store.js
/** Owner-scoped storage for cadence check-ins, English daily touches, and Chinese reading accumulation. */
var CadenceStore = class {
	db;
	constructor(db) {
		this.db = db;
		db.exec(`CREATE TABLE IF NOT EXISTS study_cadence_checkins (
      owner TEXT NOT NULL,
      window_key TEXT NOT NULL,
      body TEXT NOT NULL CHECK(json_valid(body)),
      PRIMARY KEY(owner, window_key)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS study_english_touches (
      owner TEXT NOT NULL,
      touch_date TEXT NOT NULL,
      body TEXT NOT NULL CHECK(json_valid(body)),
      PRIMARY KEY(owner, touch_date)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS study_reading_entries (
      id TEXT PRIMARY KEY,
      owner TEXT NOT NULL,
      read_date TEXT NOT NULL,
      source_key TEXT,
      body TEXT NOT NULL CHECK(json_valid(body))
    ) STRICT;
    CREATE INDEX IF NOT EXISTS study_reading_entries_owner_date ON study_reading_entries(owner, read_date DESC);`);
	}
	/** Read one period check-in record, returning an empty baseline when none exists yet. */
	readCheckIn(owner, period, windowKey, now = Date.now()) {
		const row = this.db.prepare("SELECT body FROM study_cadence_checkins WHERE owner=? AND window_key=?").get(owner, `${period}:${windowKey}`);
		if (row) return cadenceCheckInSchema.parse(JSON.parse(String(row.body)));
		return {
			period,
			windowKey,
			completedLessonKeys: [],
			completedMistakeIds: [],
			examVersionIds: [],
			updatedAt: now
		};
	}
	writeCheckIn(owner, record) {
		const parsed = cadenceCheckInSchema.parse(record);
		this.db.prepare(`INSERT INTO study_cadence_checkins(owner, window_key, body) VALUES(?,?,?)
      ON CONFLICT(owner, window_key) DO UPDATE SET body=excluded.body`).run(owner, `${parsed.period}:${parsed.windowKey}`, JSON.stringify(parsed));
		return parsed;
	}
	/** Toggle manual completion of one lesson or mistake item inside a specific review window. */
	setItemDone(owner, period, windowKey, itemKind, itemKey, done, now = Date.now()) {
		const current = this.readCheckIn(owner, period, windowKey, now);
		const field = itemKind === "lesson" ? "completedLessonKeys" : "completedMistakeIds";
		const list = current[field];
		const next = done ? [.../* @__PURE__ */ new Set([...list, itemKey])].slice(0, 200) : list.filter((value) => value !== itemKey);
		return this.writeCheckIn(owner, {
			...current,
			[field]: next,
			updatedAt: now
		});
	}
	/** Record a generated review exam version against a cadence window. */
	recordExamVersion(owner, period, windowKey, versionId, now = Date.now()) {
		const current = this.readCheckIn(owner, period, windowKey, now);
		const examVersionIds = [.../* @__PURE__ */ new Set([versionId, ...current.examVersionIds])].slice(0, 50);
		return this.writeCheckIn(owner, {
			...current,
			examVersionIds,
			updatedAt: now
		});
	}
	/** List daily English continuity touch records for one owner. */
	listEnglishTouches(owner) {
		return this.db.prepare("SELECT body FROM study_english_touches WHERE owner=? ORDER BY touch_date DESC").all(owner).map((row) => englishTouchSchema.parse(JSON.parse(String(row.body))));
	}
	/** Idempotently record a daily English continuity touch (e.g., casual listening or 5-minute review). */
	recordEnglishTouch(owner, input) {
		const entry = englishTouchSchema.parse({
			date: input.date,
			kind: input.kind,
			note: input.note ?? "",
			at: input.at ?? Date.now()
		});
		this.db.prepare(`INSERT INTO study_english_touches(owner, touch_date, body) VALUES(?,?,?)
      ON CONFLICT(owner, touch_date) DO UPDATE SET body=excluded.body`).run(owner, entry.date, JSON.stringify(entry));
		return entry;
	}
	/** List Chinese reading accumulation entries for one owner, newest first. */
	listReadings(owner) {
		return this.db.prepare("SELECT body FROM study_reading_entries WHERE owner=? ORDER BY read_date DESC, rowid DESC").all(owner).map((row) => readingEntrySchema.parse(JSON.parse(String(row.body))));
	}
	/** Add one Chinese reading accumulation entry; deduplicates by sourceKey when marking a built-in passage read. */
	logReading(owner, input) {
		const now = input.at ?? Date.now();
		if (input.sourceKey) {
			const existing = this.db.prepare("SELECT id, body FROM study_reading_entries WHERE owner=? AND source_key=?").get(owner, input.sourceKey);
			if (existing) {
				const prior = readingEntrySchema.parse(JSON.parse(String(existing.body)));
				const updated = readingEntrySchema.parse({
					...prior,
					date: input.date,
					title: input.title,
					chars: input.chars || prior.chars,
					pages: input.pages || prior.pages,
					note: input.note || prior.note,
					at: now
				});
				this.db.prepare("UPDATE study_reading_entries SET read_date=?, body=? WHERE id=? AND owner=?").run(updated.date, JSON.stringify(updated), prior.id, owner);
				return updated;
			}
		}
		const entry = readingEntrySchema.parse({
			...input,
			id: `read_${randomUUID().replace(/-/gu, "").slice(0, 16)}`,
			note: input.note ?? "",
			at: now
		});
		this.db.prepare("INSERT INTO study_reading_entries(id, owner, read_date, source_key, body) VALUES(?,?,?,?,?)").run(entry.id, owner, entry.date, entry.sourceKey ?? null, JSON.stringify(entry));
		return entry;
	}
	/** Delete one Chinese reading entry owned by this learner/term. */
	removeReading(owner, id) {
		return this.db.prepare("DELETE FROM study_reading_entries WHERE id=? AND owner=?").run(id, owner).changes > 0;
	}
};
//#endregion
//#region lib/types/student/reading/schema.js
/** Extracurricular reading shelf (paper books), private imported passage library, and 5-genre balance schemas. */
const idStr = z.string().regex(/^[a-zA-Z0-9_:-]{1,120}$/u);
const dateStr = z.string().date();
/** Five balanced primary Chinese reading genres to prevent single-genre reading bias. */
const readingGenreSchema = z.enum([
	"story",
	"science",
	"fable",
	"poem",
	"info"
]);
/** Ordered list of all five reading genres. */
const READING_GENRES = [
	"story",
	"science",
	"fable",
	"poem",
	"info"
];
/** One whole physical/paper book tracked on the learner's reading shelf. */
const shelfBookSchema = z.object({
	id: idStr,
	title: z.string().trim().min(1).max(200),
	author: z.string().trim().max(120).default(""),
	genre: readingGenreSchema,
	totalPages: z.number().int().min(1).max(5e3),
	currentPage: z.number().int().min(0).max(5e3),
	charsPerPage: z.number().int().min(50).max(2e3).default(220),
	status: z.enum(["reading", "finished"]),
	catalogId: z.string().max(120).optional(),
	note: z.string().trim().max(500).default(""),
	startedAt: z.number().int().positive(),
	finishedAt: z.number().int().positive().nullable(),
	updatedAt: z.number().int().positive()
}).strict();
/** One private reading passage imported from Markdown/TXT or pasted by a parent. */
const readingPassageSchema = z.object({
	id: idStr,
	title: z.string().trim().min(1).max(200),
	author: z.string().trim().max(120).default(""),
	genre: readingGenreSchema,
	sourceLabel: z.string().trim().max(200).default(""),
	content: z.string().trim().min(1).max(2e4),
	chars: z.number().int().min(1).max(2e5),
	readCount: z.number().int().min(0).max(1e4),
	lastReadAt: z.number().int().positive().nullable(),
	createdAt: z.number().int().positive(),
	updatedAt: z.number().int().positive()
}).strict();
/** One raw uploaded text/Markdown file payload for batch passage import. */
const importedFileSchema = z.object({
	filename: z.string().trim().min(1).max(240),
	content: z.string().min(1).max(2e5)
}).strict();
/** Authorized mutations and reads for the extracurricular reading shelf and private passage library. */
const readingCommandSchema = z.discriminatedUnion("action", [
	z.object({ action: z.literal("list") }).strict(),
	z.object({
		action: z.literal("add-book"),
		title: z.string().trim().min(1).max(200),
		author: z.string().trim().max(120).optional(),
		genre: readingGenreSchema,
		totalPages: z.number().int().min(1).max(5e3),
		currentPage: z.number().int().min(0).max(5e3).optional(),
		catalogId: z.string().trim().min(1).max(120).optional(),
		note: z.string().trim().max(500).optional()
	}).strict(),
	z.object({
		action: z.literal("update-book-progress"),
		id: idStr,
		currentPage: z.number().int().min(0).max(5e3),
		date: dateStr,
		note: z.string().trim().max(500).optional()
	}).strict(),
	z.object({
		action: z.literal("remove-book"),
		id: idStr
	}).strict(),
	z.object({
		action: z.literal("import-passages"),
		genre: readingGenreSchema,
		files: z.array(importedFileSchema).min(1).max(30)
	}).strict(),
	z.object({
		action: z.literal("mark-passage-read"),
		id: idStr,
		date: dateStr
	}).strict(),
	z.object({
		action: z.literal("remove-passage"),
		id: idStr
	}).strict(),
	z.object({
		action: z.literal("capture-word"),
		term: z.string().trim().min(1).max(60),
		category: z.enum([
			"char-read",
			"char-write",
			"word",
			"polyphone",
			"sentence"
		]),
		passageTitle: z.string().trim().max(200).optional()
	}).strict()
]);
//#endregion
//#region lib/types/student/reading/store.js
/** Owner-scoped storage for physical reading shelf books and private electronic reading passages. */
var ReadingStore = class {
	db;
	constructor(db) {
		this.db = db;
		db.exec(`CREATE TABLE IF NOT EXISTS study_reading_books (id TEXT PRIMARY KEY, owner TEXT NOT NULL, body TEXT NOT NULL CHECK(json_valid(body))) STRICT;
    CREATE INDEX IF NOT EXISTS study_reading_books_owner ON study_reading_books(owner);
    CREATE TABLE IF NOT EXISTS study_reading_passages (id TEXT PRIMARY KEY, owner TEXT NOT NULL, body TEXT NOT NULL CHECK(json_valid(body))) STRICT;
    CREATE INDEX IF NOT EXISTS study_reading_passages_owner ON study_reading_passages(owner);`);
	}
	listOwned(table, owner, parse) {
		return this.db.prepare(`SELECT body FROM ${table} WHERE owner=? ORDER BY rowid DESC`).all(owner).map((r) => parse(JSON.parse(String(r.body))));
	}
	getOwned(table, owner, id, parse, missing) {
		const row = this.db.prepare(`SELECT body FROM ${table} WHERE id=? AND owner=?`).get(id, owner);
		if (!row) throw new Error(missing);
		return parse(JSON.parse(String(row.body)));
	}
	insertOwned(table, id, owner, value) {
		this.db.prepare(`INSERT INTO ${table}(id, owner, body) VALUES(?,?,?)`).run(id, owner, JSON.stringify(value));
	}
	updateOwned(table, id, owner, value) {
		this.db.prepare(`UPDATE ${table} SET body=? WHERE id=? AND owner=?`).run(JSON.stringify(value), id, owner);
	}
	removeOwned(table, owner, id) {
		return this.db.prepare(`DELETE FROM ${table} WHERE id=? AND owner=?`).run(id, owner).changes > 0;
	}
	/** List all books on the learner's extracurricular reading shelf, reading first then most recently updated. */
	listBooks(owner) {
		return this.listOwned("study_reading_books", owner, (raw) => shelfBookSchema.parse(raw)).sort((a, b) => a.status !== b.status ? a.status === "reading" ? -1 : 1 : b.updatedAt - a.updatedAt);
	}
	/** Add a book to the reading shelf (deduplicating by catalogId or exact title). */
	addBook(owner, input) {
		const now = input.now ?? Date.now();
		const existing = this.listBooks(owner).find((b) => input.catalogId && b.catalogId === input.catalogId || b.title.trim().toLowerCase() === input.title.trim().toLowerCase());
		if (existing) return existing;
		const currentPage = Math.min(input.totalPages, Math.max(0, input.currentPage ?? 0)), finished = currentPage >= input.totalPages;
		const book = shelfBookSchema.parse({
			id: `rbook_${randomUUID().replace(/-/gu, "").slice(0, 14)}`,
			title: input.title,
			author: input.author ?? "",
			genre: input.genre,
			totalPages: input.totalPages,
			currentPage,
			charsPerPage: 220,
			status: finished ? "finished" : "reading",
			...input.catalogId ? { catalogId: input.catalogId } : {},
			note: input.note ?? "",
			startedAt: now,
			finishedAt: finished ? now : null,
			updatedAt: now
		});
		this.insertOwned("study_reading_books", book.id, owner, book);
		return book;
	}
	/** Update reading progress on one shelf book and return both the updated book and delta pages read. */
	updateBookProgress(owner, id, currentPage, note, now = Date.now()) {
		const prior = this.getOwned("study_reading_books", owner, id, (raw) => shelfBookSchema.parse(raw), "找不到书架上的这本书");
		const clamped = Math.min(prior.totalPages, Math.max(0, currentPage)), deltaPages = Math.max(0, clamped - prior.currentPage), finished = clamped >= prior.totalPages;
		const next = shelfBookSchema.parse({
			...prior,
			currentPage: clamped,
			status: finished ? "finished" : "reading",
			finishedAt: finished ? prior.finishedAt ?? now : null,
			note: note !== void 0 ? note : prior.note,
			updatedAt: now
		});
		this.updateOwned("study_reading_books", next.id, owner, next);
		return {
			book: next,
			deltaPages
		};
	}
	/** Remove one book from the reading shelf. */
	removeBook(owner, id) {
		return this.removeOwned("study_reading_books", owner, id);
	}
	/** List all imported/pasted passages in the learner's private reading library, newest first. */
	listPassages(owner) {
		return this.listOwned("study_reading_passages", owner, (raw) => readingPassageSchema.parse(raw)).sort((a, b) => b.createdAt - a.createdAt);
	}
	/** Lightweight passage metadata for profile and cadence summaries without reading full passage bodies. */
	listPassageMeta(owner) {
		return this.db.prepare(`SELECT id, json_extract(body, '$.genre') AS genre, json_extract(body, '$.readCount') AS read_count FROM study_reading_passages WHERE owner=? ORDER BY rowid DESC`).all(owner).map((row) => ({
			id: String(row.id),
			genre: String(row.genre ?? "story"),
			readCount: Number(row.read_count ?? 0)
		}));
	}
	/** Import one or more parsed passages, deduplicating identical title+content pairs. */
	importPassages(owner, genre, items, now = Date.now()) {
		const existingKeys = new Set(this.listPassages(owner).map((p) => `${p.title}::${p.content.slice(0, 120)}`));
		const added = [];
		for (const item of items) {
			const dedupKey = `${item.title}::${item.content.slice(0, 120)}`;
			if (existingKeys.has(dedupKey)) continue;
			existingKeys.add(dedupKey);
			const passage = readingPassageSchema.parse({
				id: `rpas_${randomUUID().replace(/-/gu, "").slice(0, 14)}`,
				title: item.title,
				author: "",
				genre,
				sourceLabel: item.sourceLabel,
				content: item.content,
				chars: item.chars,
				readCount: 0,
				lastReadAt: null,
				createdAt: now,
				updatedAt: now
			});
			this.insertOwned("study_reading_passages", passage.id, owner, passage);
			added.push(passage);
		}
		return added;
	}
	/** Increment read count for one private reading library passage. */
	markPassageRead(owner, id, now = Date.now()) {
		const prior = this.getOwned("study_reading_passages", owner, id, (raw) => readingPassageSchema.parse(raw), "找不到这篇课外阅读短文");
		const next = readingPassageSchema.parse({
			...prior,
			readCount: prior.readCount + 1,
			lastReadAt: now,
			updatedAt: now
		});
		this.updateOwned("study_reading_passages", next.id, owner, next);
		return next;
	}
	/** Delete one private reading library passage. */
	removePassage(owner, id) {
		return this.removeOwned("study_reading_passages", owner, id);
	}
};
//#endregion
//#region lib/types/student/records/store.js
/** Protected entity storage with document projections for the existing Student client. */
const json = JSON.stringify;
const legacyRecordPath = /^\.study\/(?:settings\.json$|state\.json$|collections\.json$|(?:worksheets|plans|archives|backups)(?:\/|$))/u;
const legacyGrades = [
	"",
	"一年级",
	"二年级",
	"三年级",
	"四年级",
	"五年级",
	"六年级"
];
function extractLegacyProfile(raw) {
	let parsed;
	try {
		parsed = JSON.parse(raw);
	} catch {
		return;
	}
	const profile = parsed && typeof parsed === "object" && "profile" in parsed ? parsed.profile : void 0;
	if (!profile || typeof profile !== "object") return void 0;
	const r = profile;
	const name = typeof r.nickname === "string" ? r.nickname.trim().slice(0, 40) : "";
	const region = typeof r.region === "string" ? r.region.trim() : "";
	const system = r.schoolSystem === "five-four" ? "五四学制" : r.schoolSystem === "six-three" ? "六三制" : "";
	const n = typeof r.grade === "number" && Number.isInteger(r.grade) && r.grade >= 1 ? r.grade : 0;
	const grade = [
		region,
		system,
		`${n >= 1 && n <= 6 ? legacyGrades[n] : n > 6 ? `${n}年级` : ""}${r.term === "first" ? "上册" : r.term === "second" ? "下册" : ""}`
	].filter(Boolean).join(" · ").slice(0, 40);
	return name || grade ? {
		name,
		grade
	} : void 0;
}
/** Fresh v2 database; prior versions are rejected without changing their records. */
var StudentRecordStore = class {
	path;
	workspace;
	db;
	documents;
	readCache = /* @__PURE__ */ new Map();
	readVersion = "";
	mistakes;
	audio;
	learningProfile;
	learningRewards;
	school;
	exams;
	workbooks;
	vocabulary;
	chineseWordbook;
	mathNotebook;
	practice;
	cadence;
	reading;
	constructor(path, workspace = dirname(path)) {
		this.path = path;
		this.workspace = workspace;
		mkdirSync(dirname(path), {
			recursive: true,
			mode: 448
		});
		if (existsSync(path) && lstatSync(path).isSymbolicLink()) throw new Error("Student database must not be a symbolic link.");
		this.db = new DatabaseSync(path);
		chmodSync(path, 384);
		try {
			const version = this.db.prepare("PRAGMA user_version").get()?.user_version;
			if (version !== 0 && version !== 2) throw new Error("Student requires a fresh v2 database. The existing database is unchanged; use a new workspace.");
			if (version === 0) {
				const source = fileURLToPath(new URL("./schema.sql", import.meta.url)), bundled = fileURLToPath(new URL("../schema.sql", import.meta.url));
				this.db.exec(readFileSync(existsSync(source) ? source : bundled, "utf8"));
			}
			this.db.exec("PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;");
		} catch (error) {
			this.db.close();
			throw error;
		}
		this.db.exec("CREATE TABLE IF NOT EXISTS interactive_courses (id TEXT PRIMARY KEY, admission TEXT NOT NULL, source TEXT NOT NULL, lesson TEXT NOT NULL, job TEXT, result TEXT, capture_key TEXT UNIQUE, capture TEXT) STRICT");
		this.db.exec("CREATE TABLE IF NOT EXISTS mistake_diagnosis_jobs (singleton INTEGER PRIMARY KEY CHECK (singleton = 1), payload TEXT NOT NULL CHECK (json_valid(payload) AND json_type(payload) = 'object'), updated_at INTEGER NOT NULL CHECK (updated_at >= 0)) STRICT");
		if (!this.db.prepare("PRAGMA table_info(interactive_courses)").all().some((row) => row.name === "images")) this.db.exec("ALTER TABLE interactive_courses ADD COLUMN images TEXT NOT NULL DEFAULT '[]'");
		this.db.exec("CREATE INDEX IF NOT EXISTS interactive_courses_owner ON interactive_courses(json_extract(admission,'$.learnerId'), json_extract(admission,'$.termId')); CREATE INDEX IF NOT EXISTS textbook_jobs_book_kind_created ON textbook_jobs(book_id, kind, created_at DESC); CREATE INDEX IF NOT EXISTS textbook_jobs_book_created ON textbook_jobs(book_id, created_at DESC)");
		this.documents = new StudentDocuments(this.db, workspace);
		this.mistakes = new MistakeStore(this.db, workspace);
		this.audio = new LessonAudioStore(this.db, workspace);
		this.learningProfile = new LearningProfileStore(this.db);
		this.learningRewards = new LearningRewardStore(this.db);
		this.school = new SchoolPaperStore(this.db, this.mistakes);
		this.exams = new ExamStore(this.db, workspace, this.mistakes);
		this.workbooks = new WorkbookStore(this.db, this.mistakes);
		this.vocabulary = new VocabularyStore(this.db);
		this.chineseWordbook = new ChineseWordbookStore(this.db);
		this.mathNotebook = new MathNotebookStore(this.db);
		this.practice = new PracticeStore(this.db);
		this.cadence = new CadenceStore(this.db);
		this.reading = new ReadingStore(this.db);
		this.unifyProfile();
	}
	runMigrationOnce(key, fn) {
		const done = () => !!this.db.prepare("SELECT 1 FROM storage_metadata WHERE key=?").get(key);
		if (done()) return;
		runImmediateTransaction(this.db, () => {
			if (done()) return;
			fn();
			this.db.prepare("INSERT INTO storage_metadata VALUES (?,'1')").run(key);
		});
	}
	/** Merge legacy term-settings profile fields into learning_profiles once and drop the duplicate copy. */
	unifyProfile() {
		this.runMigrationOnce("profile-unified-v1", () => {
			for (const row of this.db.prepare("SELECT learner_id, term_id, settings_json FROM terms WHERE settings_json <> '{}'").all()) {
				const legacy = extractLegacyProfile(String(row.settings_json));
				if (!legacy) continue;
				const owner = json({
					learnerId: String(row.learner_id),
					termId: String(row.term_id)
				});
				const current = this.learningProfile.read(owner);
				const name = current.fields.name || legacy.name, grade = current.fields.grade || legacy.grade;
				if (name !== current.fields.name || grade !== current.fields.grade) this.learningProfile.command(owner, {
					action: "save",
					revision: current.revision,
					fields: {
						...current.fields,
						name,
						grade
					}
				});
			}
			this.db.exec("UPDATE terms SET settings_json='{}' WHERE settings_json <> '{}'; DELETE FROM record_revisions WHERE path='.study/settings.json'");
		});
	}
	/** Remove only the superseded learning data on first use by the new Host. */
	cutover() {
		this.runMigrationOnce("interactive-course-cutover", () => {
			const guards = [
				"receipts_retained",
				"records_retained",
				"responses_retained",
				"assessments_retained",
				"source_chapters_retained",
				"question_delete_unsealed",
				"quote_delete_unsealed"
			];
			const definitions = guards.map((name) => String(this.db.prepare("SELECT sql FROM sqlite_schema WHERE type='trigger' AND name=?").get(name)?.sql ?? ""));
			if (definitions.some((sql) => !sql)) throw new Error("Unknown Student retention schema.");
			for (const name of guards) this.db.exec("DROP TRIGGER " + name);
			for (const table of [
				"assessments",
				"responses",
				"source_records",
				"source_sessions",
				"study_attempts",
				"question_sources",
				"course_questions",
				"course_chapters",
				"courses",
				"review_receipts"
			]) this.db.exec("DELETE FROM " + table);
			this.db.exec("DELETE FROM record_revisions WHERE path NOT LIKE '.study/textbooks/%'; DELETE FROM storage_metadata WHERE key LIKE '.study/activity-context/%'");
			for (const sql of definitions) this.db.exec(sql);
			this.verifyIntegrity();
			rmSync(join(dirname(this.path), "backups"), {
				recursive: true,
				force: true
			});
			const study = join(this.workspace, ".study");
			if (lstatSync(study, { throwIfNoEntry: false })?.isDirectory()) {
				const retired = /* @__PURE__ */ new Set([
					"backups",
					"blocks",
					"plans",
					"worksheets",
					"archives",
					"requests",
					"course-sources",
					"activity-context",
					"cleanup",
					"settings.json",
					"state.json",
					"v1-original.json",
					"collections.json",
					"openmaic-lessons.json",
					"openmaic-cookies.txt",
					"openmaic-headers.txt",
					"openmaic-generate-resp.json",
					"openmaic-poll.json"
				]);
				for (const name of readdirSync(study)) if (retired.has(name) || /^state\.json\.bak-\d+$/u.test(name)) rmSync(join(study, name), {
					recursive: true,
					force: true
				});
			}
		});
	}
	/** Save the selected material with its course before contacting the provider. */
	admitInteractive(id, admission, source, lesson, images = []) {
		this.db.prepare("INSERT INTO interactive_courses(id,admission,source,lesson,images) VALUES(?,?,?,?,?)").run(id, json(admission), source, json(lesson), json(images));
	}
	/** The current profile is optional. Unprofiled courses use a workspace-specific identity. */
	courseOwner() {
		const row = this.db.prepare("SELECT learner_id,active_term_id FROM workspace_settings WHERE singleton=1").get();
		return {
			learnerId: row ? String(row.learner_id) : recordHash(this.workspace).slice(0, 40),
			termId: row ? String(row.active_term_id) : "default"
		};
	}
	interactive(id) {
		return this.db.prepare("SELECT * FROM interactive_courses WHERE id=?").get(id);
	}
	interactiveOwned(cols, extraWhere = "", tail = "") {
		const owner = this.courseOwner();
		return this.db.prepare(`SELECT ${cols} FROM interactive_courses WHERE ${extraWhere}json_extract(admission,'$.learnerId')=? AND json_extract(admission,'$.termId')=?${tail}`).all(owner.learnerId, owner.termId);
	}
	interactiveCards() {
		return this.interactiveOwned("admission,lesson", "", " ORDER BY rowid DESC LIMIT 80");
	}
	/** All cached classroom evidence for the active learner; sidebar card limits do not discard history. */
	interactiveEvidence() {
		return this.interactiveOwned("admission,result", "result IS NOT NULL AND ");
	}
	saveInteractive(id, column, value) {
		if (!this.db.prepare(`UPDATE interactive_courses SET ${column}=? WHERE id=?`).run(json(value), id).changes) throw new Error("Course not found.");
	}
	/** Drop cached upload image payloads once a course has reached ready state. */
	clearInteractiveImages(id) {
		this.db.prepare("UPDATE interactive_courses SET images='[]' WHERE id=?").run(id);
	}
	/** Keep the current workspace's recoverable attribution job inside its protected database. */
	diagnosisJob(payload) {
		if (payload !== void 0) {
			const body = json(payload);
			if (Buffer.byteLength(body) > 8388608) throw new Error("Student diagnosis job exceeds the storage limit.");
			this.db.prepare("INSERT INTO mistake_diagnosis_jobs(singleton,payload,updated_at) VALUES(1,?,?) ON CONFLICT(singleton) DO UPDATE SET payload=excluded.payload,updated_at=excluded.updated_at").run(body, Date.now());
			return payload;
		}
		const row = this.db.prepare("SELECT payload FROM mistake_diagnosis_jobs WHERE singleton=1").get();
		return row ? JSON.parse(String(row.payload)) : void 0;
	}
	close() {
		this.db.close();
	}
	verifyIntegrity() {
		if (this.db.prepare("PRAGMA integrity_check").get()?.integrity_check !== "ok" || this.db.prepare("PRAGMA foreign_key_check").all().length) throw new Error("Student database integrity check failed.");
	}
	get initialized() {
		return true;
	}
	/** Read or save bounded provider job metadata for the admitted course. */
	job(id, payload) {
		const course = this.interactive(id);
		if (course) {
			if (payload !== void 0) this.db.prepare("UPDATE interactive_courses SET job=? WHERE id=?").run(json(payload), id);
			return payload ?? (course.job ? JSON.parse(String(course.job)) : void 0);
		}
		throw new Error("Unknown course generation job.");
	}
	/** Claim the original question capture once for its course. */
	questionCapture(key, payload) {
		if (payload !== void 0) {
			const owner = z.object({ binding: z.object({ blockId: z.string() }) }).parse(payload);
			if (this.interactive(owner.binding.blockId)) {
				this.db.prepare("UPDATE interactive_courses SET capture_key=?,capture=COALESCE(capture,?) WHERE id=? AND (capture_key IS NULL OR capture_key=?)").run(key, json(payload), owner.binding.blockId, key);
				return this.questionCapture(key);
			}
			throw new Error("Unknown or conflicting classroom capture.");
		}
		const current = this.db.prepare("SELECT capture FROM interactive_courses WHERE capture_key=?").get(key);
		if (current) return JSON.parse(String(current.capture));
	}
	/** Lightweight change token reflecting both local and cross-connection SQLite commits. */
	changeToken() {
		return `${this.db.prepare("PRAGMA data_version").get()?.data_version}:${this.db.prepare("SELECT total_changes() AS changes").get()?.changes}`;
	}
	/** Toggle SQLite query_only mode so read-only verification and guardrails fail immediately on any write. */
	setQueryOnly(enabled) {
		this.db.exec(enabled ? "PRAGMA query_only = ON" : "PRAGMA query_only = OFF");
	}
	read(path) {
		const version = this.changeToken();
		if (version !== this.readVersion) {
			this.readVersion = version;
			this.readCache.clear();
			this.documents.textbooks.clearReadCache();
		}
		const cached = this.readCache.get(path);
		if (cached) return { ...cached };
		const value = this.documents.read(path);
		if (value === void 0) return void 0;
		const row = {
			path,
			body: json(value),
			revision: Number(this.db.prepare("SELECT revision FROM record_revisions WHERE path=?").get(path)?.revision ?? 1)
		};
		this.readCache.set(path, row);
		return { ...row };
	}
	listRevisionPaths(prefix) {
		if (!prefix) return this.db.prepare("SELECT path FROM record_revisions ORDER BY path").all().map((row) => String(row.path));
		const upper = prefix.slice(0, -1) + String.fromCharCode(prefix.charCodeAt(prefix.length - 1) + 1);
		return this.db.prepare("SELECT path FROM record_revisions WHERE path >= ? AND path < ? ORDER BY path").all(prefix, upper).map((row) => String(row.path));
	}
	rows(prefix = ".study/") {
		return this.listRevisionPaths(prefix).flatMap((path) => {
			const value = this.read(path);
			return value ? [value] : [];
		});
	}
	commit(changes, snapshot) {
		runImmediateTransaction(this.db, () => {
			if (snapshot && json(this.rows().map(({ path, revision }) => ({
				path,
				revision
			}))) !== json(snapshot)) throw new Error("Student records changed during validation. Retry the original operation.");
			const paths = /* @__PURE__ */ new Set();
			for (const change of changes) {
				if (!formalRecordPath(change.path) || change.path.split("/").some((part) => part === ".." || part === ".")) throw new Error("Invalid Student record path.");
				if (Buffer.byteLength(change.body) > 8388608 || paths.has(change.path)) throw new Error("Duplicate or oversized Student record.");
				paths.add(change.path);
				const current = this.db.prepare("SELECT revision FROM record_revisions WHERE path=?").get(change.path);
				if ((current ? String(current.revision) : null) !== change.expected) throw new Error("Student records changed. Read the current entity before continuing.");
			}
			for (const change of changes) {
				const indexPath = /^\.study\/textbooks\/([^/]+)\/knowledge\.json$/u.exec(change.path);
				const prior = indexPath && this.documents.read(change.path);
				const value = JSON.parse(change.body);
				this.documents.write(change.path, value);
				if (indexPath && prior) {
					const before = knowledgeIndexSchema.parse(prior), after = knowledgeIndexSchema.parse(value);
					if (before.review.candidateSha256 !== after.review.candidateSha256) {
						const book = bookSchema.parse(this.documents.read(`.study/textbooks/${after.bookId}/book.json`));
						const migrate = catalogLinkMigration(book, before, after, new Map(this.db.prepare("SELECT page_id, printed_page FROM pages WHERE book_id=?").all(book.id).map((p) => [String(p.page_id), String(p.printed_page ?? "")])));
						for (const { question, revision } of this.mistakes.questionsWithRevision()) {
							if (!question.confirmed || !question.links.some((l) => l.bookId === book.id)) continue;
							const mapped = question.links.map(migrate);
							if (mapped.every((link, i) => link === question.links[i])) continue;
							const links = [...new Map(mapped.map((link) => [mistakeLinkKey(link), link])).values()];
							this.mistakes.writeSourceInTransaction("question/" + question.id, `catalog-${revision}-${after.review.candidateSha256.slice(0, 24)}`, {
								revision,
								links
							}, mistakeSchema.parse({
								...question,
								links
							}));
						}
					}
				}
				this.db.prepare("INSERT INTO record_revisions VALUES(?,1) ON CONFLICT(path) DO UPDATE SET revision=revision+1").run(change.path);
			}
		});
	}
	chapterCoursesByBook() {
		const byBook = /* @__PURE__ */ new Map();
		for (const row of this.interactiveCards()) {
			const { id, title, selection } = JSON.parse(String(row.admission));
			if (!selection?.bookId || !selection?.target?.lessonId) continue;
			const entry = {
				id,
				title,
				chapterId: selection.target.lessonId,
				state: JSON.parse(String(row.lesson)).status
			};
			const list = byBook.get(selection.bookId);
			if (list) list.push(entry);
			else byBook.set(selection.bookId, [entry]);
		}
		return byBook;
	}
	chapterCourses(bookId) {
		return this.chapterCoursesByBook().get(bookId) ?? [];
	}
	files(source) {
		const { remove: _remove, ...uncached } = source;
		return {
			...uncached,
			writeBatch: async (changes, signal) => {
				signal.throwIfAborted();
				this.commit(changes);
			},
			stat: async (path, signal) => {
				signal.throwIfAborted();
				if (legacyRecordPath.test(path)) return void 0;
				if (!formalRecordPath(path) && !path.startsWith(".study/course-sources/")) return source.stat(path, signal);
				const row = this.read(path);
				return row ? {
					type: "file",
					size: Buffer.byteLength(row.body),
					targetKey: `${this.path}:${path}`,
					version: String(row.revision)
				} : void 0;
			},
			list: async (path, signal) => {
				signal.throwIfAborted();
				if (legacyRecordPath.test(path)) return [];
				const entries = /* @__PURE__ */ new Map();
				if (!formalRecordPath(`${path}/`)) {
					for (const entry of await source.list(path, signal)) if (!legacyRecordPath.test(`${path}/${entry.name}`)) entries.set(entry.name, entry.type === "directory" ? "directory" : "file");
				}
				const prefix = `${path}/`;
				for (const fullPath of this.listRevisionPaths(prefix)) {
					const tail = fullPath.slice(prefix.length);
					entries.set(tail.split("/")[0], tail.includes("/") ? "directory" : "file");
				}
				return [...entries].map(([name, type]) => ({
					name,
					type
				}));
			},
			read: async (path, signal, limit) => {
				signal.throwIfAborted();
				if (legacyRecordPath.test(path)) throw new Error("Legacy Student learning records have been retired.");
				if (!formalRecordPath(path) && !path.startsWith(".study/course-sources/")) return source.read(path, signal, limit);
				const row = this.read(path);
				if (!row || Buffer.byteLength(row.body) > limit) throw new Error("Missing or oversized Student record.");
				return Buffer.from(row.body);
			},
			write: async (path, body, intent, signal) => {
				signal.throwIfAborted();
				if (legacyRecordPath.test(path)) throw new Error("Use Student Host operations to save records.");
				if (!formalRecordPath(path)) {
					if (!source.write) throw new Error("Workspace writes are unavailable.");
					return source.write(path, body, intent, signal);
				}
				this.commit([{
					path,
					body,
					expected: "version" in intent ? String(intent.version) : null
				}]);
				return String(this.read(path).revision);
			}
		};
	}
};
/** Content fingerprints and stable workspace keys share SHA-256. */
function recordHash(body) {
	return createHash("sha256").update(body).digest("hex");
}
/** Only entity metadata enters SQLite; textbook bytes remain workspace files. */
function formalRecordPath(path) {
	return /^\.study\/(?:openmaic-lessons\.json|(?:blocks|requests|activity-context)\/.*|textbooks\/(?:\.review\/ledger\.json|[^/]+\/(?:(?:book|knowledge|processing)\.json|pages\/[^/]+\/page\.json|(?:processing|reviews)\/[a-zA-Z0-9_./-]+\.json)))$/u.test(path);
}
//#endregion
//#region lib/types/student/files/application.js
/**
* Bind official-file reads and guarded textbook writes to the calling execution world.
* @param exec - current registered agent and cancellation signal.
* @returns filesystem adapter that preserves DSH containment and write policy.
*/
function workspaceStudyFiles(exec) {
	const agent = exec.agent;
	if (!agent?.session.header.cwd) throw new Error("Open a Student workspace before reading its files.");
	const availableFs = agent.ctx.get("fs");
	const policy = agent.ctx.get("sandboxPolicy");
	if (!availableFs || !policy) throw new Error("Student requires the DSH filesystem and sandbox policy services.");
	const fs = availableFs;
	const cwd = agent.session.header.cwd;
	async function target(path, signal) {
		const root = await fs.resolve(cwd, { signal });
		const resolved = await fs.resolve(path, {
			cwd,
			signal
		});
		if (!fs.contains(root, resolved)) throw new Error("学习档案必须位于当前工作区内。");
		return resolved;
	}
	return {
		async stat(path, signal) {
			const resolved = await target(path, signal);
			const info = await fs.stat(resolved, signal);
			return info ? {
				...info,
				targetKey: resolved.targetKey
			} : void 0;
		},
		async list(path, signal) {
			const resolved = await target(path, signal);
			if (!await fs.stat(resolved, signal)) return [];
			return (await fs.listDir(resolved, signal)).map((entry) => ({
				name: entry.name,
				type: entry.type
			}));
		},
		async read(path, signal, limit) {
			return fs.readBytes(await target(path, signal), signal, limit);
		},
		async write(path, content, intent, signal) {
			if (formalRecordPath(path)) agent.ctx.get("studentRecords")?.assertLegacyWrite(cwd);
			return (await fs.writeText(await target(path, signal), content, intent, signal, policy.resolve({ session: agent.session }))).version;
		},
		async remove(path, version, signal) {
			if (formalRecordPath(path)) agent.ctx.get("studentRecords")?.assertLegacyWrite(cwd);
			await fs.deleteFile(await target(path, signal), { version }, signal, policy.resolve({ session: agent.session }));
		}
	};
}
/** Use the protected database for active Student records when the Host is mounted.
* @param exec - Calling Agent and cancellation signal.
* @returns Validated Host writes and the active storage reader.
*/
function applicationStudyFiles(exec) {
	const source = workspaceStudyFiles(exec);
	const store = exec.agent?.ctx.get("studentRecords")?.current(exec.agent.session.header.cwd);
	if (!store) return source;
	const records = exec.agent.ctx.get("studentRecords");
	const files = store.files(source);
	return {
		...files,
		async writeBatch(changes, signal) {
			records.assertProtected(exec);
			await records.commit(store, changes, signal);
		},
		async write(path, body, intent, signal) {
			if (!formalRecordPath(path)) return files.write(path, body, intent, signal);
			records.assertProtected(exec);
			await records.commit(store, [{
				path,
				body,
				expected: "version" in intent ? String(intent.version) : null
			}], signal);
			return String(store.read(path).revision);
		}
	};
}
//#endregion
//#region lib/types/student/knowledge/read.js
const contentHashCache = /* @__PURE__ */ new Map();
const MAX_CONTENT_HASH_CACHE = 4096;
const sha256 = (value) => createHash("sha256").update(value).digest("hex");
async function safeFileStat(workspace, relativePath) {
	if (!relativePath || relativePath.startsWith("/") || relativePath.includes("\\")) return void 0;
	const parts = relativePath.split("/");
	if (parts.some((part) => !part || part === "." || part === "..")) return void 0;
	let current = workspace;
	let info;
	for (const part of parts) {
		current = join(current, part);
		info = await lstat(current).catch(() => void 0);
		if (!info || info.isSymbolicLink()) return void 0;
	}
	return info?.isFile() ? info : void 0;
}
async function pageContentSha256(workspace, store, relativePath) {
	const key = `${workspace}\0${relativePath}`;
	const info = await safeFileStat(workspace, relativePath);
	const hit = info ? contentHashCache.get(key) : void 0;
	if (info && hit && hit.ino === info.ino && hit.mtimeMs === info.mtimeMs && hit.ctimeMs === info.ctimeMs && hit.size === info.size) return hit.sha256;
	const digest = sha256(await store.bytes(relativePath));
	if (info) {
		contentHashCache.delete(key);
		contentHashCache.set(key, {
			ino: info.ino,
			mtimeMs: info.mtimeMs,
			ctimeMs: info.ctimeMs,
			size: info.size,
			sha256: digest
		});
		if (contentHashCache.size > MAX_CONTENT_HASH_CACHE) {
			const oldest = contentHashCache.keys().next().value;
			if (oldest !== void 0) contentHashCache.delete(oldest);
		}
	}
	return digest;
}
/** Resolve an explicit lesson against a current reviewed index and confirmed pages.
* @param books - Independently read catalog.
* @param selection - Observed book, lesson and index fingerprint.
* @param options - Allow a supplementary lesson for listening or vocabulary practice.
* @returns Exact lesson sources; throws when the selection needs refreshing or proofreading.
*/
function selectedKnowledgeLesson(books, selection, options = {}) {
	const { book, lessons } = selectedGenerationScope(books, {
		...selection,
		target: { lessonId: selection.lessonId }
	}, options);
	const lesson = lessons[0];
	if (lesson.pageIds.some((id) => !book.pages.some((page) => page.id === id && page.status === "confirmed" && page.hasContent))) throw new TextbookError("conflict", "本课还有待校对页面，请先核对原页");
	return {
		book: book.book,
		lesson,
		indexSha256: selection.indexSha256,
		pages: lesson.pageIds.map((id) => book.index.pages.find((page) => page.id === id)),
		concepts: book.index.concepts.filter((concept) => concept.sources.some((source) => source.lessonId === lesson.id))
	};
}
/** Resolve the selected chapter or unit against the exact directory shown by the library. */
function selectedGenerationScope(books, selection, options = {}) {
	const book = books.find((item) => item.book.id === selection.bookId);
	const { target } = selection;
	const lessons = book?.index?.lessons.filter((item) => (options.allowSupplemental === true || !item.supplemental) && ("unit" in target ? item.unit === target.unit : item.id === target.lessonId));
	if (!book || book.indexState !== "current" || book.index?.review.candidateSha256 !== selection.indexSha256 || !lessons?.length) throw new TextbookError("conflict", "课文目录已改变或尚未审核，请刷新后重新选择");
	if (!selection.pageIds) return {
		book,
		lessons
	};
	const selected = new Set(selection.pageIds);
	if (selected.size !== selection.pageIds.length || selection.pageIds.some((id) => !lessons.some((lesson) => lesson.pageIds.includes(id)))) throw new TextbookError("conflict", "所选页不属于当前教材范围");
	return {
		book,
		lessons: lessons.map((lesson) => ({
			...lesson,
			pageIds: lesson.pageIds.filter((id) => selected.has(id))
		})).filter((lesson) => lesson.pageIds.length)
	};
}
/** Read navigation or one exact page revision without activating a tutor or changing records. */
async function readKnowledge(workspace, files, request, signal) {
	if (request.kind === "audio") throw new TextbookError("unavailable", "请通过知识库读取已收录音频");
	const store = new TextbookStore(workspace, files, signal);
	signal.throwIfAborted();
	if (request.kind === "catalog") return {
		kind: "catalog",
		books: await Promise.all((await store.books()).map(async (book) => {
			signal.throwIfAborted();
			const pages = (await store.pages(book.id)).filter((page) => !page.excluded);
			const entry = {
				book,
				pages: pages.map((page) => ({
					id: page.id,
					position: page.position,
					printedPage: page.printedPage,
					revision: page.revision,
					status: page.status,
					hasContent: !!page.content
				})),
				index: null,
				indexState: "missing"
			};
			const path = `.study/textbooks/${book.id}/knowledge.json`;
			try {
				await Promise.all(pages.map(async (page) => {
					if (page.content) entry.pages.find((item) => item.id === page.id).contentSha256 = await pageContentSha256(workspace, store, page.content.path);
				}));
				if (await files.stat(path, signal)) {
					const index = knowledgeIndexSchema.parse(JSON.parse(Buffer.from(await files.read(path, signal, 2097152)).toString("utf8")));
					if (index.bookId !== book.id) throw new TextbookError("invalid", "知识目录不属于当前课本");
					const hash = (text) => createHash("sha256").update(text).digest("hex");
					if (index.review.candidateSha256 !== hash(JSON.stringify({
						bookId: index.bookId,
						pages: index.pages,
						lessons: index.lessons,
						concepts: index.concepts
					}))) throw new TextbookError("invalid", "知识目录与审核记录不一致，请重新审核");
					const pagesById = new Map(pages.map((page) => [page.id, page]));
					const catalogPages = new Map(entry.pages.map((page) => [page.id, page]));
					const current = index.pages.length === pages.length && index.pages.every((source) => {
						const page = pagesById.get(source.id);
						return !!page && page.sha256 === source.sha256 && (page.content?.path ?? "") === source.contentPath && page.position === source.position && (catalogPages.get(source.id)?.contentSha256 ?? hash("")) === source.contentSha256;
					});
					entry.index = index;
					for (const id of current ? index.review.adjudications ?? [] : []) {
						const receipt = (await store.record(`.study/textbooks/${book.id}/reviews/${id}.independent.json`, (value) => z.object({ receipt: adjudicationReceiptSchema }).parse(value).receipt)).value, source = index.pages.find((page) => page.id === receipt?.pageId);
						if (!receipt || receipt.id !== id || !index.review.requests.includes(receipt.requestId) || source?.sha256 !== receipt.photoSha256 || source.contentSha256 !== receipt.contentSha256 || receipt.result.checks.some((item) => item.verdict !== "accepted")) throw new TextbookError("invalid", "独立复核证据缺失或与当前来源不符，请重新审核");
					}
					entry.indexState = current ? (index.review.uncontestedMinimumScore ?? index.review.minimumScore) >= index.review.threshold ? "current" : "unreviewed" : "stale";
				}
			} catch (error) {
				signal.throwIfAborted();
				entry.indexState = "invalid";
				entry.error = error instanceof TextbookError ? error.message : "知识目录无法读取，请重新生成目录";
			}
			return entry;
		}))
	};
	const page = await store.page(textbookId.parse(request.bookId), textbookId.parse(request.pageId));
	if (page.excluded || page.revision !== request.revision) throw new TextbookError("conflict", "课页已更新，请刷新知识库");
	if (request.kind === "page") return {
		kind: "page",
		page,
		markdown: page.content ? (await store.bytes(page.content.path)).toString("utf8") : ""
	};
	const path = request.image === "original" ? page.original : page.content?.assets[request.index]?.path;
	if (!path || !Number.isSafeInteger(request.index) || request.index < 0) throw new TextbookError("missing", "课页图片不存在");
	const bytes = await store.bytes(path);
	if (request.image === "original" && createHash("sha256").update(bytes).digest("hex") !== page.sha256) throw new TextbookError("conflict", "原页图片与课本记录不一致，请重新导入并审核");
	return {
		kind: "image",
		data: bytes.toString("base64"),
		mediaType: request.image === "original" ? page.mediaType : "image/png"
	};
}
//#endregion
//#region lib/types/student/records/courses.js
/** Generate the classroom for a selection and retain the provider's own results. */
const requestSchema = z.object({
	id: z.string(),
	requestId: z.string(),
	hash: z.string(),
	sessionId: z.string(),
	learnerId: z.string(),
	termId: z.string(),
	selection: knowledgeGenerationSchema,
	title: z.string(),
	subject: z.enum([
		"math",
		"chinese",
		"english"
	]),
	sourcePath: z.string(),
	sourceHash: z.string(),
	audio: z.array(lessonAudioSchema).max(3).optional(),
	lessonId: z.string().optional(),
	createdAt: z.number()
}).strict();
const classroomAnswersSchema = z.array(z.object({
	id: z.string(),
	question: z.string(),
	answer: z.union([z.string(), z.array(z.string())]),
	grade: z.number().nullable(),
	feedback: z.string(),
	correct: z.boolean().nullable().optional(),
	at: z.number().optional()
}));
const commandSchema = z.object({
	action: z.enum([
		"list",
		"read",
		"review",
		"continue",
		"results",
		"capabilities",
		"media",
		"retry"
	]),
	id: z.string().min(1).max(160).optional(),
	requirement: z.string().trim().min(1).max(COURSE_REQUIREMENT_LIMIT).optional(),
	elementId: z.string().min(1).max(200).optional(),
	offset: z.number().int().nonnegative().optional()
}).strict();
function courseRequests(store) {
	return (store?.interactiveCards() ?? []).map((row) => requestSchema.parse(JSON.parse(String(row.admission))));
}
/** Read all cached results for this owner without fetching external classroom data. */
function courseEvidence(store) {
	return store.interactiveEvidence().map((row) => ({
		request: requestSchema.parse(JSON.parse(String(row.admission))),
		answers: classroomAnswersSchema.parse(JSON.parse(String(row.result)))
	}));
}
async function admitCourse(exec, requestId, hash, selection, books) {
	const agent = exec.agent;
	if (!agent?.session.header.cwd) throw new Error("Open a Student workspace.");
	const service = agent.ctx.get("studentRecords");
	const workspace = agent.session.header.cwd;
	return service.run(workspace, async () => {
		const store = service.ensure(exec), source = workspaceStudyFiles(exec);
		const id = recordHash(JSON.stringify([agent.session.id, requestId])).slice(0, 40);
		const saved = store.interactive(id);
		if (saved) {
			const prior = requestSchema.parse(JSON.parse(String(saved.admission)));
			if (prior.hash !== hash) throw new Error("This course request already belongs to different material.");
			return prior;
		}
		const { book, lessons } = selectedGenerationScope(books, selection);
		const availableAudio = store.audio.list(book.book.id).filter((item) => book.index.lessons.some((lesson) => lessons.some((selected) => selected.id === lesson.id) && audioBelongsToLesson(item, lesson)));
		const audio = selection.audioIds === void 0 ? availableAudio : selection.audioIds.map((id) => {
			const item = availableAudio.find((item) => item.id === id);
			if (!item) throw new Error("所选音频与当前单元不一致，请刷新后重新选择。");
			return item;
		});
		if (audio.length > 3 || new Set(audio.map((item) => item.id)).size !== audio.length) throw new Error("每节课最多选择三份不同的示范音频。");
		for (const item of audio) store.audio.bytes(item);
		if (![
			"math",
			"chinese",
			"english"
		].includes(book.book.subject)) throw new Error("Choose a Chinese, mathematics or English textbook.");
		const parts = [`# ${book.book.title}`];
		const textbooks = new TextbookStore(workspace, store.files(source));
		const images = [];
		let imageBytes = 0;
		if (lessons.flatMap((lesson) => lesson.pageIds).length > 20) throw new Error("Select at most 20 textbook pages for one course.");
		for (const lesson of lessons) {
			parts.push(`## ${lesson.title}`);
			for (const id of lesson.pageIds) {
				const page = book.index.pages.find((page) => page.id === id);
				if (!page.contentPath || !book.pages.some((page) => page.id === id && page.hasContent && page.status === "confirmed")) throw new Error("Confirm the selected textbook pages before generating a course.");
				const bytes = await source.read(page.contentPath, exec.signal, 49152);
				if (recordHash(Buffer.from(bytes).toString("utf8")) !== page.contentSha256) throw new Error("Textbook content changed. Refresh the selection.");
				const original = await textbooks.page(book.book.id, id);
				const photo = await source.read(original.original, exec.signal, 20971520);
				if (original.revision !== book.pages.find((row) => row.id === id).revision || original.sha256 !== page.sha256 || createHash("sha256").update(photo).digest("hex") !== original.sha256) throw new Error("Textbook image changed. Refresh the selection.");
				const image = await sharp(photo).rotate().resize({
					width: 2e3,
					height: 2e3,
					fit: "inside",
					withoutEnlargement: true
				}).webp({ quality: 85 }).toBuffer();
				imageBytes += image.length;
				if (image.length > 5242880 || imageBytes > 33554432) throw new Error("Selected page images exceed the attachment limit. Select fewer pages.");
				const filename = `page-${original.position}.webp`;
				images.push({
					filename,
					data: image.toString("base64")
				});
				parts.push(`### Page ${original.printedPage || original.position} (${filename})`, Buffer.from(bytes).toString("utf8"));
			}
		}
		if (audio.length) parts.push("## 配套示范音频", ...audio.map((item) => `### ${item.title}\n\n文件：${item.filename}\n时长：${item.duration.toFixed(1)} 秒\n用途：教材或老师示范朗读\n${item.description}`));
		const text = parts.join("\n\n");
		if (Buffer.byteLength(text) > 8388608) throw new Error("Selected material exceeds the 8 MiB attachment limit.");
		const { learnerId, termId } = store.courseOwner();
		const title = "unit" in selection.target ? selection.target.unit : lessons[0].title;
		const request = requestSchema.parse({
			id,
			requestId,
			hash,
			sessionId: agent.session.id,
			learnerId,
			termId,
			selection,
			title,
			subject: book.book.subject,
			sourcePath: selection.bookId,
			sourceHash: recordHash(text),
			...audio.length ? { audio } : {},
			lessonId: id,
			createdAt: Date.now()
		});
		const now = (/* @__PURE__ */ new Date()).toISOString();
		const lesson = lessonSchema.parse({
			id,
			blockId: id,
			title,
			learnerId,
			termId,
			createdAt: now,
			updatedAt: now,
			base: agent.ctx.get("studentOpenmaic").connection.baseUrl,
			requirement: selection.requirement ?? "请根据附件中的教材制作互动课程。",
			status: "planned",
			subject: book.book.subject,
			...audio.length ? { audioTitles: audio.map((item) => item.title) } : {}
		});
		exec.signal.throwIfAborted();
		store.admitInteractive(id, request, text, lesson, images);
		return request;
	});
}
const reviewResultSchema = z.object({
	reviewRequirement: z.string(),
	title: z.string(),
	audioTitles: z.array(z.string())
});
/**
* Wait for explicit human approval when a `continue` command introduces an unapproved course requirement.
* @param exec - Authorized Study agent and caller cancellation signal, unbounded by OpenMAIC wait timeout.
* @param raw - Course command; only `continue` may require confirmation.
* @returns Newly approved requirement text, or `undefined` when already approved, submitted, or ready.
*/
async function confirmCourseRequirement(exec, raw) {
	const command = commandSchema.parse(raw);
	if (command.action !== "continue") return void 0;
	const result = await runCourseCommand(exec, command, void 0, true);
	const review = reviewResultSchema.safeParse(result);
	if (!review.success) return void 0;
	const { reviewRequirement, title, audioTitles } = review.data;
	const questions = exec.agent?.ctx.get("userQuestions");
	if (!questions || !exec.agent) throw new Error("请在学习会话中打开制课要求并确认后生成。");
	let answers;
	try {
		({answers} = await questions.ask({
			agent: exec.agent,
			signal: exec.signal,
			questions: [{
				id: "course-requirement",
				header: "制课要求",
				question: `按以下要求生成《${title}》吗？`,
				detail: reviewRequirement + (audioTitles.length ? `\n\n随课上传的示范音频：\n${audioTitles.map((item) => `- ${item}`).join("\n")}` : ""),
				options: [{ label: "确认生成" }, { label: "暂不生成" }]
			}]
		}));
	} catch (error) {
		if (exec.signal.aborted) throw error;
		throw new Error("尚未收到用户点击“确认生成”，制课要求已保存且尚未提交到 OpenMAIC；请勿自动重试，等待用户在页面确认后再继续。");
	}
	const answer = answers.find((item) => item.id === "course-requirement");
	if (answer?.custom?.trim()) throw new Error(`请按用户意见修改制课要求，再展示完整新稿：\n${answer.custom.trim()}`);
	if (answer?.selected.length !== 1 || answer.selected[0] !== "确认生成") throw new Error("已保留制课要求，等待用户决定是否生成。");
	exec.signal.throwIfAborted();
	return reviewRequirement;
}
/**
* Execute one authorized course command, requesting user confirmation first when a `continue` draft is unapproved.
* @param exec - Authorized Study agent and cancellation signal.
* @param raw - Validated course command.
* @param approved - Optional requirement already confirmed by {@link confirmCourseRequirement}.
* @returns Persisted course record or read projection.
*/
async function courseOperation(exec, raw, approved) {
	const command = commandSchema.parse(raw);
	return runCourseCommand(exec, command, approved ?? await confirmCourseRequirement(exec, command));
}
const parseLesson = (raw) => lessonSchema.parse(JSON.parse(String(raw)));
function validateLessonCommand(target, command, requirement, approved) {
	if (command.action === "retry" && !command.elementId && (target.status !== "failed" || target.retryable === false)) throw new Error("Only a paused generation step can be retried.");
	if (command.action === "retry" && !target.jobId) throw new Error("The course has no accepted job to retry.");
	if (target.status === "ready" && command.action !== "retry") return "ready";
	if (requirement !== void 0) {
		if (approved !== void 0 && (approved !== target.requirement || approved !== requirement)) throw new Error("制课要求已更新，请查看并确认最新版本。");
		if (target.jobId && requirement !== target.requirement) throw new Error("This course already has a generation job. Resume with the original instructions.");
	}
	return "proceed";
}
async function runCourseCommand(exec, command, approved, reviewOnly = false) {
	const agent = exec.agent;
	if (!agent?.session.header.cwd) throw new Error("Open a Student workspace.");
	const workspace = agent.session.header.cwd, records = agent.ctx.get("studentRecords"), provider = agent.ctx.get("studentOpenmaic");
	if (command.action === "capabilities") return z.json().parse(await provider.connection.capabilities(exec.signal));
	const loaded = await records.run(workspace, async () => {
		const store = records.ensure(exec);
		if (command.action === "list") return {
			kind: "list",
			requests: courseRequests(store)
		};
		const row = store.interactive(command.id ?? "");
		if (!row) throw new Error("Select an existing textbook course.");
		const request = requestSchema.parse(JSON.parse(String(row.admission)));
		const lesson = parseLesson(row.lesson);
		const active = store.courseOwner();
		if (request.learnerId !== active.learnerId || request.termId !== active.termId) throw new Error("Course belongs to a different learner or term.");
		return {
			kind: "row",
			store,
			row,
			request,
			lesson
		};
	});
	if (loaded.kind === "list") return z.json().parse({ requests: loaded.requests });
	const { row, request, lesson } = loaded;
	const owner = {
		learnerId: request.learnerId,
		termId: request.termId,
		blockId: request.id
	};
	if (command.action === "read") {
		const source = String(row.source);
		return z.json().parse({
			request,
			lesson,
			source: source.slice(0, 16e3),
			sourceTruncated: source.length > 16e3
		});
	}
	if (command.action === "media") {
		if (!lesson.jobId || (await provider.connection.identity(exec.signal)).learnerKey !== lesson.learnerKey || provider.connection.baseUrl !== lesson.base) throw new OpenmaicError("identity-changed");
		const detail = await provider.connection.request(`/api/generation-runs/${encodeURIComponent(lesson.jobId)}`, {}, exec.signal);
		return z.json().parse(z.object({ run: z.object({ media: z.record(z.string(), z.object({
			status: z.string(),
			retryable: z.boolean().optional()
		})) }) }).parse(detail).run.media);
	}
	if (command.action === "results" || command.action === "review") {
		if (!lesson.classroomId || !lesson.learnerKey) throw new Error("The classroom is not ready.");
		const original = {
			...owner,
			classroomId: lesson.classroomId,
			learnerKey: lesson.learnerKey,
			base: lesson.base
		};
		const reader = provider.feedback(workspace);
		if (command.action === "review") {
			const { contentHash, scenes } = await reader.content(original, exec.signal);
			const content = JSON.stringify(scenes), offset = command.offset ?? 0, text = content.slice(offset, offset + 8e3), end = offset + text.length;
			return {
				contentHash,
				text,
				nextOffset: end < content.length ? end : null
			};
		}
		const saved = classroomAnswersSchema.parse(JSON.parse(String(row.result ?? "[]")));
		let observations;
		try {
			const { binding } = await reader.prepare(original, {
				goalId: request.id,
				familyId: request.id,
				scope: {
					id: request.id,
					description: request.title,
					modality: "written"
				}
			}, exec.signal);
			({observations} = await reader.read(original, binding, exec.signal));
		} catch (error) {
			if (row.result && error instanceof OpenmaicError && ["service-unavailable", "operation-timeout"].includes(error.code)) return z.json().parse({
				answers: saved,
				cached: true
			});
			throw error;
		}
		return records.run(workspace, async () => {
			const store = records.ensure(exec);
			const values = new Map(classroomAnswersSchema.parse(JSON.parse(String(store.interactive(request.id)?.result ?? "[]"))).map((item) => [item.id, item]));
			for (const obs of observations) {
				const q = officialQuestionSchema.safeParse(obs.question.snapshot), grade = obs.official?.result, prev = values.get(obs.responseId);
				if (prev && JSON.stringify(prev.answer) !== JSON.stringify(obs.source.submittedAnswer)) throw new Error("The original classroom answer changed.");
				values.set(obs.responseId, {
					id: obs.responseId,
					correct: grade?.correct ?? (obs.official ? null : prev?.correct ?? null),
					at: Date.parse(obs.source.submission.createdAt),
					question: q.data ? [q.data.question, ...(q.data.options ?? []).map((o) => `${o.value}. ${o.label}`)].join("\n") : obs.source.questionId,
					answer: obs.source.submittedAnswer,
					grade: grade?.earned ?? (obs.official ? null : prev?.grade ?? null),
					feedback: grade?.aiComment ?? (obs.official ? "" : prev?.feedback ?? "")
				});
			}
			const answers = [...values.values()];
			store.saveInteractive(request.id, "result", answers);
			store.learningProfile.synced(JSON.stringify(owner), request.id);
			return z.json().parse({ answers });
		});
	}
	if (validateLessonCommand(lesson, command) === "ready") return z.json().parse(lesson);
	const original = request.selection.requirement;
	const requirement = command.requirement === void 0 || command.requirement === lesson.requirement ? lesson.requirement : original && !command.requirement.includes(original) ? `用户要求：\n${original}\n\n制课说明：\n${command.requirement}` : command.requirement;
	lessonSchema.shape.requirement.parse(requirement);
	validateLessonCommand(lesson, command, requirement, approved);
	const prepared = await records.run(workspace, async () => {
		const store = records.ensure(exec), latestRow = store.interactive(request.id);
		if (!latestRow) throw new Error("Select an existing textbook course.");
		const latestLesson = parseLesson(latestRow.lesson);
		if (validateLessonCommand(latestLesson, command, requirement, approved) === "ready") return {
			kind: "ready",
			lesson: latestLesson
		};
		if (!latestLesson.jobId && latestLesson.approvedRequirementHash !== recordHash(requirement)) {
			if (approved === void 0) {
				store.saveInteractive(request.id, "lesson", {
					...latestLesson,
					requirement,
					approvedRequirementHash: void 0
				});
				return {
					kind: "review",
					reviewRequirement: requirement,
					title: latestLesson.title,
					audioTitles: (request.audio ?? []).map((item) => item.title)
				};
			}
			latestLesson.approvedRequirementHash = recordHash(requirement);
			store.saveInteractive(request.id, "lesson", latestLesson);
		}
		if (reviewOnly) return { kind: "proceed" };
		const audio = !latestLesson.jobId && request.audio?.length ? await Promise.all(request.audio.map(async (item) => ({
			filename: item.filename,
			mediaType: item.mediaType,
			data: (await store.audio.bytesAsync(item)).toString("base64")
		}))) : void 0;
		return {
			kind: "run",
			lesson: latestLesson,
			source: String(latestRow.source),
			images: String(latestRow.images ?? "[]"),
			audio
		};
	});
	if (prepared.kind === "ready") return z.json().parse(prepared.lesson);
	if (prepared.kind === "review") return {
		reviewRequirement: prepared.reviewRequirement,
		title: prepared.title,
		audioTitles: prepared.audioTitles
	};
	if (prepared.kind === "proceed") return null;
	const activeLesson = prepared.lesson;
	try {
		const result = await provider.generation(workspace).run({
			...owner,
			...activeLesson.jobId ? {
				jobId: activeLesson.jobId,
				...command.action === "retry" ? { retry: { elementId: command.elementId } } : {}
			} : {
				requirement,
				material: {
					filename: request.title.slice(0, 100) + ".md",
					text: prepared.source,
					images: z.array(z.object({
						filename: z.string(),
						data: z.string()
					})).parse(JSON.parse(prepared.images)),
					...prepared.audio ? { audio: prepared.audio } : {}
				}
			}
		}, exec.signal);
		return await records.run(workspace, async () => {
			const store = records.ensure(exec), latestRow = store.interactive(request.id);
			const latestLesson = latestRow ? parseLesson(latestRow.lesson) : activeLesson;
			if (latestLesson.status === "ready" && result.status !== "ready" && command.action !== "retry") return z.json().parse(JSON.parse(JSON.stringify(latestLesson)));
			const updated = lessonSchema.parse({
				...latestLesson,
				...owner,
				requirement,
				status: result.status,
				jobId: result.jobId,
				classroomId: result.classroomId,
				url: result.url,
				learnerKey: result.learnerKey,
				error: result.error?.slice(0, 500),
				warning: result.warning?.slice(0, 1e3),
				retryable: result.retryable,
				pollUrl: result.pollUrl,
				runId: result.jobId,
				updatedAt: (/* @__PURE__ */ new Date()).toISOString()
			});
			store.saveInteractive(request.id, "lesson", updated);
			if (updated.status === "ready") store.clearInteractiveImages(request.id);
			return z.json().parse(JSON.parse(JSON.stringify(updated)));
		});
	} catch (error) {
		await records.run(workspace, async () => {
			const store = records.ensure(exec), latestRow = store.interactive(request.id);
			if (!latestRow) return;
			const latestLesson = parseLesson(latestRow.lesson);
			if (latestLesson.status === "ready" || latestLesson.jobId && !activeLesson.jobId) return;
			store.saveInteractive(request.id, "lesson", {
				...latestLesson,
				requirement,
				error: String(error instanceof Error ? error.message : error).slice(0, 500)
			});
		}).catch(() => void 0);
		throw error;
	}
}
//#endregion
//#region lib/types/student/task-session.js
/** Session identities reserved for Student's single-use import workers. */
function isStudentTaskSession(id) {
	return /^(?:textbook-(?:(?:knowledge|review|assist|order)-)?|mistake-)[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u.test(id ?? "");
}
/** Background work directories never become a source in the learning library picker. */
function isStudentTaskWorkspace(cwd) {
	return /(?:^|[/\\])student-imports[/\\][0-9a-f]{64}$/u.test(cwd ?? "");
}
//#endregion
//#region lib/types/explainer-meta.js
/** Pure client-safe metadata schema and HyperFrames slideshow contract validator for `study_explainer`. */
/** Wire name of the `study_explainer` tool. */
const STUDY_EXPLAINER_TOOL_NAME = "study_explainer";
/** Script MIME type of the embedded HyperFrames slideshow JSON manifest. */
const EXPLAINER_ISLAND_TYPE = "application/hyperframes-slideshow+json";
/** Percentage hit region inside the 16:9 stage for a branching hotspot. */
const explainerHotspotRegionSchema = z.object({
	x: z.number().min(0).max(100),
	y: z.number().min(0).max(100),
	w: z.number().gt(0).max(100),
	h: z.number().gt(0).max(100)
}).strict();
/** Interactive hotspot jumping from a slide into a named branch sequence. */
const explainerHotspotSchema = z.object({
	id: z.string().trim().min(1).max(80),
	label: z.string().trim().min(1).max(120),
	target: z.string().trim().min(1).max(80),
	region: explainerHotspotRegionSchema.optional()
}).strict();
/** One slide entry in the HyperFrames slideshow JSON island. */
const explainerSlideSchema = z.object({
	sceneId: z.string().trim().min(1).max(80),
	label: z.string().trim().max(120).optional(),
	notes: z.string().trim().max(800).optional(),
	narration: z.string().trim().max(600).optional(),
	fragments: z.array(z.number().finite().nonnegative()).max(20).optional(),
	fragmentNarrations: z.array(z.string().trim().max(600)).max(20).optional(),
	hotspots: z.array(explainerHotspotSchema).max(8).optional(),
	speakLanguage: z.enum([
		"zh",
		"en",
		"auto"
	]).optional()
}).strict();
/** Named branch sequence reachable from slide hotspots. */
const explainerSequenceSchema = z.object({
	id: z.string().trim().min(1).max(80),
	label: z.string().trim().min(1).max(120),
	slides: z.array(explainerSlideSchema).min(1).max(12)
}).strict();
/** Validated HyperFrames slideshow manifest (`application/hyperframes-slideshow+json`). */
const explainerManifestSchema = z.object({
	slides: z.array(explainerSlideSchema).min(1).max(24),
	slideSequences: z.array(explainerSequenceSchema).max(12).default([])
}).strict();
/** Discovered `[data-composition-id]` scene metadata from the composition HTML. */
const explainerSceneSchema = z.object({
	id: z.string().trim().min(1).max(80),
	start: z.number().finite().nonnegative(),
	duration: z.number().finite().positive(),
	label: z.string().trim().max(120).optional()
}).strict();
/** Persisted meta payload for a rendered `study_explainer` card. */
const explainerMetaSchema = z.object({
	kind: z.literal("study-explainer"),
	title: z.string().trim().min(1).max(160),
	html: z.string().min(1),
	width: z.number().int().min(320).max(3840),
	height: z.number().int().min(240).max(2160),
	duration: z.number().finite().positive(),
	scenes: z.array(explainerSceneSchema).min(1).max(40),
	manifest: explainerManifestSchema
}).strict();
const DEFAULT_WIDTH = 1280;
const DEFAULT_HEIGHT = 720;
const TIME_EPSILON = .015;
const SLIDESHOW_ISLAND_RE = /<script\b[^>]*\btype\s*=\s*(?:"application\/hyperframes-slideshow\+json"|'application\/hyperframes-slideshow\+json')[^>]*>([\s\S]*?)<\/script>/iu;
function readAttr(tag, name) {
	const escaped = name.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
	const match = new RegExp(`\\b${escaped}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'=<>\`]+))`, "iu").exec(tag);
	return match ? match[1] ?? match[2] ?? match[3] : void 0;
}
function parseDimAttr(tag, attr, min, max) {
	const raw = readAttr(tag, attr);
	if (raw === void 0) return void 0;
	const parsed = Number(raw);
	return Number.isInteger(parsed) && parsed >= min && parsed <= max ? parsed : void 0;
}
/**
* Extract HyperFrames `[data-composition-id][data-start][data-duration]` scenes and canvas dimensions from HTML.
* @param html - Complete HyperFrames composition HTML.
* @returns Discovered scenes, dimensions, and any static contract errors.
*/
function extractScenesFromHtml(html) {
	const scenes = [];
	const errors = [];
	const seen = /* @__PURE__ */ new Set();
	let width;
	let height;
	const tagRe = /<[a-z][a-z0-9-]*\b[^>]*>/giu;
	let match;
	while ((match = tagRe.exec(html)) !== null) {
		const tag = match[0];
		if (width === void 0) width = parseDimAttr(tag, "data-width", 320, 3840);
		if (height === void 0) height = parseDimAttr(tag, "data-height", 240, 2160);
		const id = readAttr(tag, "data-composition-id")?.trim();
		if (!id) continue;
		const rawStart = readAttr(tag, "data-start");
		const rawDuration = readAttr(tag, "data-duration");
		if (rawStart === void 0 && rawDuration === void 0) continue;
		const start = Number(rawStart);
		const duration = Number(rawDuration);
		if (!Number.isFinite(start) || start < 0) {
			errors.push(`Scene "${id}" has invalid data-start (${rawStart ?? "missing"}).`);
			continue;
		}
		if (!Number.isFinite(duration) || duration <= 0) {
			errors.push(`Scene "${id}" has invalid data-duration (${rawDuration ?? "missing"}).`);
			continue;
		}
		if (seen.has(id)) {
			errors.push(`Duplicate data-composition-id "${id}".`);
			continue;
		}
		seen.add(id);
		const label = readAttr(tag, "data-label")?.trim();
		scenes.push({
			id,
			start,
			duration,
			...label ? { label } : {}
		});
	}
	return {
		scenes,
		width: width ?? DEFAULT_WIDTH,
		height: height ?? DEFAULT_HEIGHT,
		errors
	};
}
/**
* Extract the raw JSON inside `<script type="application/hyperframes-slideshow+json">`, if present.
* @param html - Composition HTML document.
* @returns Discovery flag and trimmed JSON text when found.
*/
function extractSlideshowIsland(html) {
	const match = SLIDESHOW_ISLAND_RE.exec(html);
	return match ? {
		found: true,
		raw: match[1]?.trim() ?? ""
	} : { found: false };
}
/**
* Embed or replace the HyperFrames slideshow JSON island in a composition HTML document.
* @param html - Composition HTML document.
* @param manifest - Validated slideshow manifest to serialize.
* @returns HTML document containing the serialized slideshow island.
*/
function upsertSlideshowIsland(html, manifest) {
	const safeJson = JSON.stringify(manifest, null, 2).replaceAll("<", "\\u003c");
	const island = `<script type="${EXPLAINER_ISLAND_TYPE}">\n${safeJson}\n<\/script>`;
	if (SLIDESHOW_ISLAND_RE.test(html)) return html.replace(SLIDESHOW_ISLAND_RE, () => island);
	const bodyOpen = /<body\b[^>]*>/iu.exec(html);
	if (!bodyOpen) return `${island}\n${html}`;
	const insertAt = bodyOpen.index + bodyOpen[0].length;
	return `${html.slice(0, insertAt)}\n${island}${html.slice(insertAt)}`;
}
function validateSlideFragments(slide, scene, errors) {
	if (!slide.fragments?.length) return;
	const sceneEnd = scene.start + scene.duration;
	let prev = -Infinity;
	for (const t of slide.fragments) {
		if (t < scene.start - TIME_EPSILON || t > sceneEnd + TIME_EPSILON) errors.push(`Fragment ${t}s in slide "${slide.sceneId}" is outside its scene range [${scene.start}, ${sceneEnd}].`);
		if (t < prev - TIME_EPSILON) {
			errors.push(`Fragments in slide "${slide.sceneId}" must be sorted in ascending timeline order.`);
			break;
		}
		prev = t;
	}
}
function validateSlideHotspots(slide, sequenceIds, errors) {
	if (!slide.hotspots) return;
	const seen = /* @__PURE__ */ new Set();
	for (const hotspot of slide.hotspots) {
		if (seen.has(hotspot.id)) errors.push(`Duplicate hotspot id "${hotspot.id}" in slide "${slide.sceneId}".`);
		seen.add(hotspot.id);
		if (!sequenceIds.has(hotspot.target)) errors.push(`Hotspot "${hotspot.id}" in slide "${slide.sceneId}" targets unknown slideSequence "${hotspot.target}".`);
	}
}
/**
* Validate a HyperFrames-compatible explainer document and manifest against static slideshow rules.
* @param html - Complete composition HTML document.
* @param manifestOverride - Optional pre-parsed manifest overriding/supplying the HTML island.
* @returns Normalized HTML, scenes, validated manifest, dimensions, and total main-line duration.
*/
function validateExplainerDocument(html, manifestOverride) {
	const trimmed = html.trim();
	if (!trimmed) throw new Error("study_explainer: html is required.");
	const { scenes, width, height, errors } = extractScenesFromHtml(trimmed);
	if (scenes.length === 0) errors.push("Composition must declare at least one scene element with data-composition-id, data-start, and data-duration.");
	const island = extractSlideshowIsland(trimmed);
	let rawManifest = manifestOverride;
	let shouldUpsertIsland = manifestOverride !== void 0;
	if (rawManifest === void 0) {
		if (island.found) try {
			rawManifest = JSON.parse(island.raw || "{}");
		} catch (err) {
			errors.push(`Invalid JSON in <script type="${EXPLAINER_ISLAND_TYPE}">: ${err instanceof Error ? err.message : String(err)}`);
		}
		else if (scenes.length > 0) {
			rawManifest = {
				slides: [...scenes].sort((a, b) => a.start - b.start).map((scene) => ({
					sceneId: scene.id,
					...scene.label ? { label: scene.label } : {}
				})),
				slideSequences: []
			};
			shouldUpsertIsland = true;
		}
	}
	let manifest;
	if (rawManifest !== void 0) {
		const parsed = explainerManifestSchema.safeParse(rawManifest);
		if (parsed.success) manifest = parsed.data;
		else for (const issue of parsed.error.issues) errors.push(`Slideshow manifest (${issue.path.length > 0 ? issue.path.join(".") : "manifest"}): ${issue.message}`);
	}
	const sceneById = new Map(scenes.map((scene) => [scene.id, scene]));
	if (manifest) {
		const sequenceIds = /* @__PURE__ */ new Set();
		for (const seq of manifest.slideSequences) {
			if (sequenceIds.has(seq.id)) errors.push(`Duplicate slideSequence id "${seq.id}".`);
			sequenceIds.add(seq.id);
		}
		const mainIds = /* @__PURE__ */ new Set();
		const mainScenes = [];
		const validateSlides = (slides, branchId) => {
			for (const slide of slides) {
				const scene = sceneById.get(slide.sceneId);
				if (!scene) {
					errors.push(`${branchId ? `Branch "${branchId}" slide` : "Main slide"} sceneId "${slide.sceneId}" does not match any data-composition-id in HTML.`);
					continue;
				}
				if (branchId) {
					if (mainIds.has(slide.sceneId)) errors.push(`Branch scene "${slide.sceneId}" in sequence "${branchId}" must not also appear in main slides.`);
				} else {
					mainIds.add(slide.sceneId);
					mainScenes.push(scene);
				}
				validateSlideFragments(slide, scene, errors);
				validateSlideHotspots(slide, sequenceIds, errors);
			}
		};
		validateSlides(manifest.slides);
		const sortedMain = [...mainScenes].sort((a, b) => a.start - b.start);
		for (let i = 1; i < sortedMain.length; i++) {
			const prev = sortedMain[i - 1];
			const curr = sortedMain[i];
			if (prev.start + prev.duration > curr.start + TIME_EPSILON) errors.push(`Main-line scenes "${prev.id}" (ends ${prev.start + prev.duration}s) and "${curr.id}" (starts ${curr.start}s) overlap.`);
		}
		for (const seq of manifest.slideSequences) validateSlides(seq.slides, seq.id);
	}
	if (errors.length > 0 || !manifest) throw new Error(`study_explainer contract check failed:\n- ${errors.join("\n- ")}`);
	const mainEndTimes = manifest.slides.map((slide) => sceneById.get(slide.sceneId)).filter((scene) => scene !== void 0).map((scene) => scene.start + scene.duration);
	const duration = Math.max(...mainEndTimes, .1);
	return {
		html: shouldUpsertIsland ? upsertSlideshowIsland(trimmed, manifest) : trimmed,
		width,
		height,
		duration,
		scenes,
		manifest
	};
}
/**
* Build ordered step hold points for either the main slide deck or a hotspot branch sequence.
* @param scenes - Discovered scenes in the composition.
* @param slides - Slide entries for the active track.
* @returns Flattened step list with transition ranges, narration text, and hotspots.
*/
function buildExplainerSteps(scenes, slides) {
	const sceneById = new Map(scenes.map((scene) => [scene.id, scene]));
	const steps = [];
	slides.forEach((slide, slideIndex) => {
		const scene = sceneById.get(slide.sceneId);
		if (!scene) return;
		const sceneStart = scene.start;
		const sceneEnd = scene.start + scene.duration;
		const label = slide.label ?? scene.label ?? scene.id;
		const hotspots = slide.hotspots ?? [];
		const notes = slide.notes ?? "";
		const speakLanguage = slide.speakLanguage ?? "auto";
		const hasFragments = Boolean(slide.fragments?.length);
		const points = hasFragments ? slide.fragments : [sceneEnd];
		points.forEach((t, fragmentIndex) => {
			const clamp = (value) => Math.max(sceneStart, Math.min(sceneEnd, value));
			const fromTime = fragmentIndex === 0 ? sceneStart : clamp(points[fragmentIndex - 1]);
			const narration = hasFragments ? slide.fragmentNarrations?.[fragmentIndex] ?? (fragmentIndex === 0 ? slide.narration ?? "" : "") : slide.narration ?? slide.fragmentNarrations?.[0] ?? "";
			steps.push({
				index: steps.length,
				sceneId: scene.id,
				slideIndex,
				fragmentIndex,
				label,
				fromTime,
				time: clamp(t),
				sceneStart,
				sceneEnd,
				narration,
				notes,
				speakLanguage,
				hotspots
			});
		});
	});
	return steps;
}
/**
* Extract a validated explainer meta block from persisted tool result meta.
* @param meta - Unknown persisted meta object.
* @returns Parsed ExplainerMeta or undefined when absent/invalid.
*/
function explainerMetaFrom(meta) {
	const parsed = explainerMetaSchema.safeParse(meta);
	return parsed.success ? parsed.data : void 0;
}
//#endregion
//#region lib/types/student/profile/tool.js
/** A tutor may describe an actual answer, but cannot create response evidence. */
/** Resolve allowed concept and target identities for an attempt so both inline admission and tool validation share one contract.
* @param store - Workspace SQLite records store.
* @param ownerKey - Serialized learner/term owner key.
* @param selection - Bound tutoring selection.
* @param books - Current knowledge catalog.
* @param attemptTargetId - Optional targetId supplied by the learner submission.
* @returns Validated concept list, target list and matched submittedTargetId.
*/
function resolveFeedbackScope(store, ownerKey, selection, books, attemptTargetId) {
	let concepts = [];
	if ("bookId" in selection && books.length) try {
		const { lesson } = selectedKnowledgeLesson(books, {
			bookId: selection.bookId,
			lessonId: selection.lessonId,
			indexSha256: selection.indexSha256
		}, { allowSupplemental: true });
		concepts = books.find((book) => book.book.id === selection.bookId).index.concepts.filter((item) => item.sources.some((source) => source.lessonId === lesson.id)).map(({ id, name }) => ({
			id,
			name
		}));
	} catch {}
	const targets = selection.kind === "mistakes" ? selection.questions.map(({ mistakeId }) => {
		const parsed = mistakeSchema.safeParse(store.mistakes.row("question/" + mistakeId)?.value).data;
		return {
			id: mistakeId,
			label: parsed ? `${parsed.number || mistakeId}: ${parsed.stem.slice(0, 80)}` : mistakeId
		};
	}) : selection.kind === "vocabulary" ? store.vocabulary.byIds(ownerKey, selection.entryIds).map((e) => ({
		id: e.id,
		label: e.term
	})) : selection.kind === "chinese-wordbook" ? store.chineseWordbook.byIds(ownerKey, selection.entryIds).map((e) => ({
		id: e.id,
		label: e.term
	})) : selection.kind === "math-notebook" ? store.mathNotebook.byIds(ownerKey, selection.entryIds).map((e) => ({
		id: e.id,
		label: e.title
	})) : [];
	if ("entryIds" in selection) {
		for (const id of selection.entryIds) if (!targets.some((item) => item.id === id)) targets.push({
			id,
			label: id
		});
	}
	return {
		concepts,
		targets,
		submittedTargetId: targets.find((item) => item.id === attemptTargetId)?.id ?? null
	};
}
/** Register the formative feedback tool for tutor assessments bound to native learner attempts.
* @param ctx - Preset-scoped host services.
*/
function registerLearningFeedback(ctx) {
	ctx.effect(() => ctx.tools.register(defineTool({
		name: "study_learning_feedback",
		description: "Record a formative judgment for an actual submitted answer in this conversation. This is tutor feedback, not an official grade or a mastery claim. When the user message already includes allowed concepts/targets, record directly in ONE call with attemptId, outcome, hint, reason (plus conceptId/targetId when applicable). Only call with attemptId alone to inspect older messages that lack inline scope. For audio-only attempts (no text answer), outcome must be unknown; do not assess unheard audio.",
		parameters: {
			attemptId: {
				type: "string",
				required: true,
				description: "The answer identity supplied with the learner submission."
			},
			outcome: {
				type: "string",
				enum: [
					"correct",
					"incorrect",
					"unknown"
				],
				description: "Omit only when inspecting an older message without inline scope. Use unknown if the question or response cannot be assessed (required for audio-only attempts)."
			},
			hint: {
				type: "string",
				enum: [
					"independent",
					"assisted",
					"unknown"
				],
				description: "Independent only when the observed conversation shows no help or answer exposure before this attempt. Unknown when not established."
			},
			reason: {
				type: "string",
				description: "Brief explanation tied to the original question and actual answer, up to 2000 characters."
			},
			conceptId: {
				type: "string",
				description: "Optional exact concept ID from the inline scope or inspection. Omit when evidence supports only the lesson."
			},
			targetId: {
				type: "string",
				description: "Optional exact target ID (mistakeId or notebook entryId) from the inline scope or inspection for grouped mistakes or batch notebook reviews."
			}
		},
		output: {
			schema: { type: "json" },
			render: (_args, value) => [{
				type: "text",
				text: JSON.stringify(value)
			}]
		},
		isConcurrencySafe: () => false,
		async execute(args, exec) {
			const agent = exec.agent;
			if (!agent || agent.session.header.parentSession || agent.session.header.origin === "subagent" || isStudentTaskSession(agent.session.id) || !agent.session.header.cwd) throw new Error("Use the original main learning conversation.");
			const records = agent.ctx.get("studentRecords");
			return records.run(agent.session.header.cwd, async () => {
				const store = records.ensure(exec), owner = store.courseOwner(), ownerKey = JSON.stringify(owner);
				const attempt = agent.ctx.get("studentRecent").attempts(agent.session).find((row) => row.id === args.attemptId);
				if (!attempt?.material || JSON.stringify(attempt.material.owner) !== ownerKey) throw new Error("No source-bound actual attempt for this learner and term.");
				const selection = attempt.material.selection;
				const catalog = await agent.ctx.get("student").knowledge(agent.session.id, { kind: "catalog" }, exec.signal);
				const { concepts, targets, submittedTargetId } = resolveFeedbackScope(store, ownerKey, selection, catalog.kind === "catalog" ? catalog.books : [], attempt.targetId);
				if (!args.outcome) return z.json().parse({
					question: attempt.question,
					answer: attempt.answer,
					recording: attempt.recording,
					audioOnly: Boolean(attempt.recording && !attempt.answer),
					concepts,
					targets,
					submittedTargetId,
					existing: store.learningProfile.assessment(ownerKey, agent.session.id, attempt.id) ?? null
				});
				const assessment = assessmentSchema.parse(args);
				if (assessment.conceptId && !concepts.some((item) => item.id === assessment.conceptId)) throw new Error("Choose a concept from the inspected lesson.");
				if (assessment.targetId && !targets.some((item) => item.id === assessment.targetId)) throw new Error("Choose a targetId from the inspected selection.");
				if (submittedTargetId && assessment.targetId && assessment.targetId !== submittedTargetId) throw new Error("Use the submittedTargetId for this answer.");
				if (attempt.recording && !attempt.answer && assessment.outcome !== "unknown") throw new Error("Audio-only attempts retain an unknown outcome; do not infer pronunciation scores.");
				exec.signal.throwIfAborted();
				store.learningProfile.assess(ownerKey, agent.session.id, assessment);
				return {
					recorded: true,
					attemptId: attempt.id,
					source: "tutor"
				};
			});
		}
	})), "student: formative feedback");
}
//#endregion
//#region lib/types/practice-pack-meta.js
/** Pure client-safe metadata schema for the `study_practice_pack` tool. */
const PRACTICE_PACK_TOOL_NAME = "study_practice_pack";
/** One structured question inside a multi-step practice pack. */
const practicePackItemSchema = z.object({
	id: z.string().trim().min(1).max(80),
	prompt: z.string().trim().min(1).max(2e3),
	kind: z.enum([
		"choice",
		"fill",
		"calc"
	]).default("fill"),
	checkKind: practiceCheckKindSchema.default("exact"),
	options: z.array(z.string().trim().min(1).max(400)).max(6).optional(),
	acceptedAnswers: z.array(z.string().trim().min(1).max(400)).max(10).optional(),
	answerRules: answerRulesSchema.optional(),
	displayAnswer: z.string().trim().max(1e3).optional(),
	hints: z.array(z.string().trim().min(1).max(400)).max(3).default([]),
	explanation: z.string().trim().max(1200).optional(),
	speakText: z.string().trim().max(600).optional(),
	speakLanguage: z.enum(["en", "zh"]).optional(),
	targetId: z.string().trim().min(1).max(160).optional(),
	conceptId: z.string().trim().min(1).max(160).optional(),
	mathDiagram: mathDiagramSchema.optional()
}).strict();
/** Persisted meta payload for a rendered practice pack card. */
const practicePackMetaSchema = z.object({
	kind: z.literal("study-practice-pack"),
	title: z.string().trim().min(1).max(160),
	subject: z.enum([
		"chinese",
		"math",
		"english",
		"other"
	]).default("other"),
	items: z.array(practicePackItemSchema).min(1).max(5)
}).strict().superRefine((meta, ctx) => {
	const ids = /* @__PURE__ */ new Set();
	meta.items.forEach((item, index) => {
		if (ids.has(item.id)) ctx.addIssue({
			code: "custom",
			path: [
				"items",
				index,
				"id"
			],
			message: "Duplicate practice item id"
		});
		ids.add(item.id);
	});
});
/** Extract a validated practice-pack meta block from persisted tool result meta.
* @param meta - Unknown persisted meta object.
* @returns Parsed PracticePackMeta or undefined when absent/invalid.
*/
function practicePackMetaFrom(meta) {
	const parsed = practicePackMetaSchema.safeParse(meta);
	return parsed.success ? parsed.data : void 0;
}
//#endregion
//#region lib/types/lab3d-math.js
/** Deterministic, dependency-free geometry and answer evaluation for the 3D lab. */
const VIEW_NAMES = {
	front: "前视图",
	left: "左视图",
	top: "俯视图"
};
const sumMasses = (weights) => weights.reduce((sum, value) => sum + value, 0);
const makeBoolGrid = (size) => Array.from({ length: size }, () => Array(size).fill(false));
const makeVerdict = (summaryAnswer) => (outcome, feedback) => ({
	outcome,
	feedback,
	summaryAnswer
});
/** Compute signed left-minus-right mass, substituting an answer without needing a stored solution. */
function balanceScaleDifference(spec, addedWeights = [], value) {
	let difference = sumMasses(spec.leftWeights) - sumMasses(spec.rightWeights);
	if (spec.unknown) difference += (spec.unknown.side === "left" ? 1 : -1) * spec.unknown.count * (value ?? spec.unknown.value ?? 0);
	if (spec.challenge?.kind === "balance-weights") difference += (spec.challenge.targetSide === "left" ? 1 : -1) * sumMasses(addedWeights);
	return difference;
}
/** Reject invalid masses and unsolvable authored balance challenges, including count-constrained pools. */
function validateBalanceScale(spec) {
	const validMass = (value) => Number.isFinite(value) && value > 0 && value <= 1e3;
	if ([spec.leftWeights, spec.rightWeights].some((weights) => weights.length > 10 || weights.some((value) => !validMass(value)))) throw new Error("砝码必须是 0 到 1000 之间的有限正数，每盘最多 10 个");
	if (spec.unknown && (!["left", "right"].includes(spec.unknown.side) || !Number.isInteger(spec.unknown.count) || spec.unknown.count < 1 || spec.unknown.count > 6 || spec.unknown.value === void 0 || !validMass(spec.unknown.value))) throw new Error("未知砝码需要合法的 side、1..6 个数及正数 value");
	if (spec.availableWeights && (spec.availableWeights.length < 1 || spec.availableWeights.length > 12 || spec.availableWeights.some((value) => !validMass(value)))) throw new Error("可用砝码池需要 1..12 个有限正数砝码");
	const challenge = spec.challenge;
	if (challenge?.kind === "solve-unknown") {
		if (!spec.unknown || Math.abs(balanceScaleDifference(spec)) >= 1e-6) throw new Error("求未知数挑战必须提供使初始方程平衡的 unknown.value");
	}
	if (challenge?.kind !== "balance-weights") return;
	if (!["left", "right"].includes(challenge.targetSide)) throw new Error("targetSide 必须是 left 或 right");
	for (const count of [challenge.exactCount, challenge.maxCount]) if (count !== void 0 && (!Number.isInteger(count) || count < 0 || count > 12)) throw new Error("砝码数量限制必须是 0..12 的整数");
	if (challenge.exactCount !== void 0 && challenge.maxCount !== void 0 && challenge.exactCount > challenge.maxCount) throw new Error("exactCount 不能大于 maxCount");
	const pool = spec.availableWeights;
	if (!pool?.length) throw new Error("配平挑战需要非空 availableWeights");
	const sign = challenge.targetSide === "left" ? 1 : -1;
	const feasible = (index, count, difference) => {
		if (challenge.maxCount !== void 0 && count > challenge.maxCount || challenge.exactCount !== void 0 && count > challenge.exactCount) return false;
		if (index === pool.length) return (challenge.exactCount === void 0 || count === challenge.exactCount) && Math.abs(difference) < 1e-6;
		return feasible(index + 1, count, difference) || feasible(index + 1, count + 1, difference + sign * pool[index]);
	};
	if (!feasible(0, 0, balanceScaleDifference(spec))) throw new Error("可用砝码中不存在满足数量限制的配平子集");
}
/** Check a balance answer against the public equation and the pool's multiset, never a client verdict. */
function evaluateBalanceScaleChallenge(spec, submission) {
	if (!spec.challenge || spec.challenge.kind !== submission.kind) throw new Error("提交类型与挑战类型不匹配");
	const summaryAnswer = submission.kind === "solve-unknown" ? `${spec.unknown?.symbol ?? "x"} = ${submission.value}` : `放入砝码：${submission.addedWeights.join("、") || "0"}`;
	const reply = makeVerdict(summaryAnswer);
	if (submission.kind === "balance-weights" && spec.challenge.kind === "balance-weights") {
		const remaining = [...spec.availableWeights ?? []];
		for (const weight of submission.addedWeights) {
			const index = remaining.indexOf(weight);
			if (!Number.isFinite(weight) || weight <= 0 || index < 0) return reply("incorrect", "请只使用砝码池里的砝码，每个砝码只能放入一次。");
			remaining.splice(index, 1);
		}
		if (spec.challenge.exactCount !== void 0 && submission.addedWeights.length !== spec.challenge.exactCount) return reply("incorrect", `需要恰好放入 ${spec.challenge.exactCount} 个砝码。`);
		if (spec.challenge.maxCount !== void 0 && submission.addedWeights.length > spec.challenge.maxCount) return reply("incorrect", `最多只能放入 ${spec.challenge.maxCount} 个砝码。`);
	} else if (submission.kind === "solve-unknown") {
		if (!spec.unknown) throw new Error("求未知数需要 unknown");
		if (!Number.isFinite(submission.value)) return reply("incorrect", "请代入一个有限数值。");
	}
	const difference = submission.kind === "solve-unknown" ? balanceScaleDifference(spec, [], submission.value) : balanceScaleDifference(spec, submission.addedWeights);
	if (Math.abs(difference) < 1e-6) return reply("correct", "两边一样重，天平平衡了。");
	const amount = Number(Math.abs(difference).toFixed(6));
	const direction = difference > 0 ? "左边比右边重" : "左边比右边轻";
	if (submission.kind === "solve-unknown") return reply("incorrect", `代入 ${summaryAnswer} 时${direction} ${amount}，试试${spec.unknown.side === "left" === difference < 0 ? "大" : "小"}一点的数。`);
	return reply("incorrect", `${direction} ${amount}，再调整一下砝码吧。`);
}
/** Validate bounded box geometry, pour counts and mode-specific volume challenges. */
function validateVolumeContainer(spec) {
	const kind = spec.challenge?.kind;
	if (spec.variant === "fill-box") {
		const dimensions = spec.dimensions;
		if (!dimensions || dimensions.length !== 3 || dimensions.some((value) => !Number.isInteger(value) || value < 1 || value > 5)) throw new Error("dimensions 必须是三个 1..5 的整数");
		const total = dimensions[0] * dimensions[1] * dimensions[2];
		if (total > 60) throw new Error("单位块总数不能超过 60");
		const prefilled = spec.prefilledCount ?? 0;
		if (!Number.isInteger(prefilled) || prefilled < 0 || prefilled >= total) throw new Error("prefilledCount 必须是小于总体积的非负整数");
		if (kind && kind !== "box-total-volume" && kind !== "box-remaining-blocks") throw new Error("铺块模式需要 box 类型挑战");
		if (spec.radius !== void 0 || spec.height !== void 0 || spec.cylinderVolume !== void 0 || spec.initialPours !== void 0) throw new Error("铺块模式不能包含圆锥参数");
	} else if (spec.variant === "cone-cylinder") {
		if (!Number.isFinite(spec.radius) || spec.radius < 1 || spec.radius > 10 || !Number.isFinite(spec.height) || spec.height < 1 || spec.height > 20) throw new Error("圆锥半径必须是 1..10，高必须是 1..20");
		if (spec.cylinderVolume !== void 0 && (!Number.isFinite(spec.cylinderVolume) || spec.cylinderVolume <= 0)) throw new Error("cylinderVolume 必须是有限正数");
		const pours = spec.initialPours ?? 0;
		if (!Number.isInteger(pours) || pours < 0 || pours > 3) throw new Error("initialPours 必须是 0..3 的整数");
		if (kind && kind !== "cone-pours-to-fill" && kind !== "cone-volume") throw new Error("倒水模式需要 cone 类型挑战");
		if (kind === "cone-volume" && spec.cylinderVolume === void 0) throw new Error("cone-volume 需要 cylinderVolume");
		if (spec.dimensions !== void 0 || spec.prefilledCount !== void 0 || spec.unitLabel !== void 0) throw new Error("倒水模式不能包含铺块参数");
	} else throw new Error("未知体积模式");
}
/** Compare a numerical volume answer to exact block counts or the cone's one-third volume. */
function evaluateVolumeContainerChallenge(spec, submission) {
	validateVolumeContainer(spec);
	if (!spec.challenge || submission.kind !== "volume-answer") throw new Error("提交类型与挑战类型不匹配");
	const expected = spec.variant === "fill-box" && spec.dimensions ? spec.dimensions[0] * spec.dimensions[1] * spec.dimensions[2] - (spec.challenge.kind === "box-remaining-blocks" ? spec.prefilledCount ?? 0 : 0) : spec.challenge.kind === "cone-volume" ? spec.cylinderVolume / 3 : 3;
	const correct = Number.isFinite(submission.value) && Math.abs(submission.value - expected) <= 1e-4;
	return makeVerdict(`体积作答：${submission.value}`)(correct ? "correct" : "incorrect", correct ? "观察和计算都正确。" : spec.variant === "fill-box" ? "数一数每排、每层的块数，再留意题目问的是全部还是剩余。" : "比较等底等高圆锥与圆柱的容积，再检查你的计算。");
}
/** Validate connectivity, fold a net from its base, and derive all opposite faces. */
function validateCubeNet(cells, baseCellId) {
	if (cells.length !== 5 && cells.length !== 6) throw new Error("展开图必须由 5 或 6 个正方形组成");
	const byId = /* @__PURE__ */ new Map(), byPosition = /* @__PURE__ */ new Map();
	for (const cell of cells) {
		if (!cell.id || byId.has(cell.id)) throw new Error("展开图面片 id 必须唯一且非空");
		const key = `${cell.row},${cell.col}`;
		if (byPosition.has(key)) throw new Error("展开图不能有重叠的平面格子");
		byId.set(cell.id, cell);
		byPosition.set(key, cell);
	}
	const base = byId.get(baseCellId);
	if (!base) throw new Error("找不到指定底面");
	const frames = /* @__PURE__ */ new Map([[base.id, {
		u: [
			1,
			0,
			0
		],
		v: [
			0,
			0,
			1
		],
		normal: [
			0,
			-1,
			0
		]
	}]]);
	const folds = /* @__PURE__ */ new Map([[base.id, {
		id: base.id,
		parentId: null,
		hingeEdge: null,
		normal: [
			0,
			-1,
			0
		]
	}]]);
	const queue = [base];
	const directions = [
		{
			dr: -1,
			dc: 0,
			edge: "top",
			axis: "u",
			sign: -1
		},
		{
			dr: 0,
			dc: 1,
			edge: "right",
			axis: "v",
			sign: 1
		},
		{
			dr: 1,
			dc: 0,
			edge: "bottom",
			axis: "u",
			sign: 1
		},
		{
			dr: 0,
			dc: -1,
			edge: "left",
			axis: "v",
			sign: -1
		}
	];
	const rotate = (vector, axis, sign) => {
		const dot = vector[0] * axis[0] + vector[1] * axis[1] + vector[2] * axis[2];
		const cross = [
			axis[1] * vector[2] - axis[2] * vector[1],
			axis[2] * vector[0] - axis[0] * vector[2],
			axis[0] * vector[1] - axis[1] * vector[0]
		];
		return [
			axis[0] * dot + sign * cross[0],
			axis[1] * dot + sign * cross[1],
			axis[2] * dot + sign * cross[2]
		];
	};
	while (queue.length) {
		const parent = queue.shift(), parentFrame = frames.get(parent.id);
		for (const direction of directions) {
			const child = byPosition.get(`${parent.row + direction.dr},${parent.col + direction.dc}`);
			if (!child || folds.has(child.id)) continue;
			const axis = direction.axis === "u" ? parentFrame.u : parentFrame.v;
			const frame = {
				u: rotate(parentFrame.u, axis, direction.sign),
				v: rotate(parentFrame.v, axis, direction.sign),
				normal: rotate(parentFrame.normal, axis, direction.sign)
			};
			frames.set(child.id, frame);
			folds.set(child.id, {
				id: child.id,
				parentId: parent.id,
				hingeEdge: direction.edge,
				normal: frame.normal
			});
			queue.push(child);
		}
	}
	if (folds.size !== cells.length) throw new Error("展开图中的所有面片必须四连通");
	const byNormal = /* @__PURE__ */ new Map();
	for (const fold of folds.values()) {
		const key = fold.normal.join(",");
		if (byNormal.has(key)) throw new Error(`折叠后面片 ${fold.id} 与 ${byNormal.get(key)} 重合`);
		byNormal.set(key, fold.id);
	}
	if (cells.length === 6 && byNormal.size !== 6) throw new Error("六面展开图必须覆盖立方体的六个方向");
	if (cells.length === 5 && byNormal.size !== 5) throw new Error("五面展开图必须覆盖五个不同方向");
	const oppositeMap = Object.fromEntries([...folds.values()].flatMap((fold) => {
		const opposite = byNormal.get(fold.normal.map((value) => -value).join(","));
		return opposite ? [[fold.id, opposite]] : [];
	}));
	return {
		folds: [...folds.values()],
		oppositeMap
	};
}
/** Return the unique opposite face for a valid six-square cube net. */
function findCubeNetOpposite(cells, baseCellId, targetCellId) {
	const opposite = validateCubeNet(cells, baseCellId).oppositeMap[targetCellId];
	if (!opposite) throw new Error("目标面不存在相对面");
	return opposite;
}
/** Check an opposite-face or five-face completion challenge without revealing the answer on a miss. */
function evaluateCubeNetChallenge(spec, submission) {
	if (spec.challenge.kind === "opposite-face" && submission.kind === "opposite-face") {
		const valid = submission.selectedCellId === findCubeNetOpposite(spec.cells, spec.baseCellId, spec.challenge.targetCellId);
		return makeVerdict(`选择面：${submission.selectedCellId}`)(valid ? "correct" : "incorrect", valid ? "正确，这两个面折叠后正好相对。" : "再观察折叠后的方向：它与目标面相邻，而不是相对。");
	}
	if (spec.challenge.kind === "complete-net" && submission.kind === "complete-net") {
		const reply = makeVerdict(`补入位置：${submission.row},${submission.col}`);
		if (new Set(spec.cells.map((cell) => `${cell.row},${cell.col}`)).has(`${submission.row},${submission.col}`)) return reply("incorrect", "这个格子已经有面片，请试试相邻的空格。");
		if (!spec.cells.some((cell) => Math.abs(cell.row - submission.row) + Math.abs(cell.col - submission.col) === 1)) return reply("incorrect", "新面片需要沿一条边连接现有展开图。");
		try {
			validateCubeNet([...spec.cells, {
				id: "__submitted__",
				row: submission.row,
				col: submission.col
			}], spec.baseCellId);
			return reply("correct", "补得很好，六个面可以折成一个立方体。");
		} catch (error) {
			const overlap = (error instanceof Error ? error.message : "").match(/面片 (.+) 与 (.+) 重合/u);
			return reply("incorrect", overlap ? `折起后新面会与「${spec.cells.find((cell) => cell.id === overlap[1])?.label ?? overlap[1]}」占据同一方向，换个位置试试。` : "这个位置折起后无法封成立方体，再换一个相邻空格试试。");
		}
	}
	throw new Error("提交类型与挑战类型不匹配");
}
/** Deduplicate and sort voxel coordinates by y, then z, then x; reject invalid grid coordinates. */
function normalizeVoxels(voxels, gridSize) {
	if (!Number.isInteger(gridSize) || gridSize < 2 || gridSize > 5) throw new Error("gridSize 必须是 2 到 5 的整数");
	const result = /* @__PURE__ */ new Map();
	for (const voxel of voxels) {
		if (voxel.length !== 3 || voxel.some((value) => !Number.isInteger(value) || value < 0 || value >= gridSize)) throw new Error("积木坐标必须是网格内的整数");
		result.set(voxel.join(","), [
			voxel[0],
			voxel[1],
			voxel[2]
		]);
	}
	return [...result.values()].sort((left, right) => left[1] - right[1] || left[2] - right[2] || left[0] - right[0]);
}
/** Return whether every voxel above the floor has a supporting voxel immediately below it. */
function hasValidSupport(voxels) {
	const occupied = new Set(voxels.map((voxel) => voxel.join(",")));
	return voxels.every(([x, y, z]) => y === 0 || occupied.has(`${x},${y - 1},${z}`));
}
/** Project voxels to front (+Z), left (-X), and top (+Y) views (`[row][column]`). */
function computeVoxelViews(voxels, gridSize) {
	const normalized = normalizeVoxels(voxels, gridSize);
	const front = makeBoolGrid(gridSize), left = makeBoolGrid(gridSize), top = makeBoolGrid(gridSize);
	for (const [x, y, z] of normalized) {
		front[gridSize - 1 - y][x] = true;
		left[gridSize - 1 - y][z] = true;
		top[z][x] = true;
	}
	return {
		front,
		left,
		top
	};
}
/** Evaluate a voxel build or a single orthographic projection against a validated target. */
function evaluateVoxelChallenge(spec, submission) {
	if (spec.challenge.kind === "build-from-views" && submission.kind === "build-from-views") {
		let voxels;
		try {
			voxels = normalizeVoxels(submission.voxels, spec.gridSize);
		} catch {
			return makeVerdict(`提交 ${submission.voxels.length} 块积木`)("incorrect", "有积木超出网格范围，请调整后再检查。");
		}
		const reply = makeVerdict(`提交 ${voxels.length} 块积木`);
		if (!voxels.length) return reply("incorrect", "先放入至少一块积木，再观察三个方向。");
		if (spec.challenge.requireGravity && !hasValidSupport(voxels)) return reply("incorrect", "有积木悬空了，请让每一层都由下方积木支撑。");
		if (spec.challenge.exactCount !== void 0 && voxels.length !== spec.challenge.exactCount) return reply("incorrect", `积木数量还不对，目前是 ${voxels.length} 块。`);
		if (spec.challenge.maxCount !== void 0 && voxels.length > spec.challenge.maxCount) return reply("incorrect", `积木不能超过 ${spec.challenge.maxCount} 块，目前是 ${voxels.length} 块。`);
		const actual = computeVoxelViews(voxels, spec.gridSize);
		for (const key of [
			"front",
			"left",
			"top"
		]) if (JSON.stringify(actual[key]) !== JSON.stringify(spec.challenge.targetViews[key])) return reply("incorrect", `${VIEW_NAMES[key]}还没有匹配，试着从这个方向检查轮廓。`);
		return reply("correct", "三个方向都匹配，搭建完成。");
	}
	if (spec.challenge.kind === "draw-projection" && submission.kind === "draw-projection") {
		const reply = makeVerdict("提交了一个投影网格");
		const grid = submission.grid;
		if (grid.length !== spec.gridSize || grid.some((row) => row.length !== spec.gridSize)) return reply("incorrect", `投影需要是 ${spec.gridSize} × ${spec.gridSize} 的网格。`);
		const target = spec.challenge.target;
		const valid = target.length === spec.gridSize && target.every((row) => row.length === spec.gridSize) && JSON.stringify(grid) === JSON.stringify(target);
		return reply(valid ? "correct" : "incorrect", valid ? "投影画对了。" : `投影还没有匹配${VIEW_NAMES[spec.challenge.view]}。`);
	}
	throw new Error("提交类型与挑战类型不匹配");
}
/** Validate scene placement and references without a rendering or schema dependency. */
function validateSceneDiorama(spec) {
	if (spec.props.length < 2 || spec.props.length > 8) throw new Error("情境盒需要 2 到 8 个物件");
	const ids = /* @__PURE__ */ new Set(), slots = /* @__PURE__ */ new Set();
	for (const prop of spec.props) {
		if (!prop.id.trim() || ids.has(prop.id)) throw new Error("物件 id 必须唯一且非空");
		if (!Number.isInteger(prop.slot) || prop.slot < 0 || prop.slot > 7 || slots.has(prop.slot)) throw new Error("物件 slot 必须是 0 到 7 的唯一整数");
		ids.add(prop.id);
		slots.add(prop.slot);
	}
	const challenge = spec.challenge;
	if (challenge?.kind === "find-item" && !ids.has(challenge.targetPropId)) throw new Error("寻宝目标必须在物件列表中");
	if (challenge?.kind === "light-imagery") {
		if (challenge.clues.length < 2 || challenge.clues.length > 6 || challenge.clues.length !== challenge.targetOrder.length) throw new Error("意象线索与目标顺序需要相同的 2 到 6 步");
		if (new Set(challenge.targetOrder).size !== challenge.targetOrder.length || challenge.targetOrder.some((id) => !ids.has(id))) throw new Error("意象目标必须存在且不重复");
	}
}
/** Check a scene choice or ordered imagery sequence without disclosing its solution. */
function evaluateSceneDioramaChallenge(spec, submission) {
	validateSceneDiorama(spec);
	const challenge = spec.challenge;
	if (challenge?.kind === "find-item" && submission.kind === "scene-pick") {
		const prop = spec.props.find((item) => item.id === submission.propId);
		const correct = prop?.id === challenge.targetPropId;
		return makeVerdict(prop ? `选择「${prop.label}」` : "选择了场景外的物件")(correct ? "correct" : "incorrect", correct ? "找到线索里的物件了！" : prop ? `你点的是「${prop.label}」，再听一遍线索找找别的物件吧。` : "这个物件不在情境盒里，请重新选择。");
	}
	if (challenge?.kind === "light-imagery" && submission.kind === "scene-sequence") {
		const ids = submission.propIds;
		const invalidStep = ids.findIndex((id, index) => !spec.props.some((prop) => prop.id === id) || ids.indexOf(id) !== index || challenge.targetOrder[index] !== id);
		const correct = invalidStep < 0 && ids.length === challenge.targetOrder.length;
		const step = invalidStep >= 0 ? invalidStep + 1 : Math.min(ids.length + 1, challenge.targetOrder.length);
		return makeVerdict(`依次点亮 ${ids.length} 处意象`)(correct ? "correct" : "incorrect", correct ? "所有意象都按顺序点亮了！" : `第 ${step} 处意象顺序还不对，再读读这一句线索吧。`);
	}
	throw new Error("提交类型与情境盒挑战不匹配");
}
//#endregion
//#region lib/types/lab3d-meta.js
/** Validated client-facing metadata for the Study 3D lab. */
/** Engine selector and public tool identity for the 3D lab. */
const LAB3D_TOOL_NAME = "study_3d_lab";
const linkageFields = {
	targetId: z.string().trim().min(1).max(160).optional(),
	conceptId: z.string().trim().min(1).max(160).optional()
};
const gridCoord = z.number().int().min(-20).max(20);
const cellId = z.string().min(1).max(80);
const voxelTuple = z.tuple([
	z.number().int(),
	z.number().int(),
	z.number().int()
]);
const boolGrid = z.array(z.array(z.boolean()));
const massSchema = z.number().finite().positive().max(1e3);
/** A square face in a cube-net exercise. */
const cubeNetCellSchema = z.object({
	id: z.string().trim().min(1).max(80),
	row: gridCoord,
	col: gridCoord,
	label: z.string().trim().max(100).optional(),
	color: z.string().trim().max(40).optional()
}).strict();
/** Cube-net reference shape and optional challenge definition. */
const cubeNetSpecSchema = z.object({
	engine: z.literal("cube-net"),
	...linkageFields,
	cells: z.array(cubeNetCellSchema).min(5).max(6),
	baseCellId: cellId,
	challenge: z.discriminatedUnion("kind", [z.object({
		kind: z.literal("opposite-face"),
		targetCellId: cellId
	}).strict(), z.object({ kind: z.literal("complete-net") }).strict()]).optional()
}).strict();
/** Voxel challenge constraints and generated target projections. */
const voxelViewsChallengeSchema = z.discriminatedUnion("kind", [z.object({
	kind: z.literal("build-from-views"),
	exactCount: z.number().int().positive().max(125).optional(),
	maxCount: z.number().int().positive().max(125).optional(),
	requireGravity: z.boolean().optional()
}).strict(), z.object({
	kind: z.literal("draw-projection"),
	view: z.enum([
		"front",
		"left",
		"top"
	])
}).strict()]);
/** Voxel reference shape and optional challenge definition. */
const voxelViewsSpecSchema = z.object({
	engine: z.literal("voxel-views"),
	...linkageFields,
	gridSize: z.number().int().min(2).max(5),
	voxels: z.array(voxelTuple).min(1).max(125),
	requireGravity: z.boolean().default(false),
	challenge: voxelViewsChallengeSchema.optional()
}).strict();
const unknownFields = {
	side: z.enum(["left", "right"]),
	count: z.number().int().min(1).max(6),
	symbol: z.string().trim().min(1).max(12).default("x")
};
const balanceFields = {
	engine: z.literal("balance-scale"),
	...linkageFields,
	leftWeights: z.array(massSchema).max(10),
	rightWeights: z.array(massSchema).max(10),
	availableWeights: z.array(massSchema).min(1).max(12).optional(),
	challenge: z.discriminatedUnion("kind", [z.object({
		kind: z.literal("balance-weights"),
		targetSide: z.enum(["left", "right"]),
		exactCount: z.number().int().min(0).max(12).optional(),
		maxCount: z.number().int().min(0).max(12).optional()
	}).strict(), z.object({ kind: z.literal("solve-unknown") }).strict()]).optional()
};
/** Authored balance exercise; the Host validates its reference equation before publication. */
const balanceScaleSpecSchema = z.object({
	...balanceFields,
	unknown: z.object({
		...unknownFields,
		value: massSchema
	}).strict().optional()
}).strict();
const publicBalanceSchema = z.object({
	...balanceFields,
	unknown: z.object({
		...unknownFields,
		value: massSchema.optional()
	}).strict().optional()
}).strict();
const dimInt = z.number().int().min(1).max(5);
const volumeFields = z.object({
	engine: z.literal("volume-container"),
	...linkageFields,
	variant: z.enum(["fill-box", "cone-cylinder"]),
	dimensions: z.tuple([
		dimInt,
		dimInt,
		dimInt
	]).optional(),
	prefilledCount: z.number().int().min(0).max(59).optional(),
	unitLabel: z.string().trim().min(1).max(30).optional(),
	radius: z.number().finite().min(1).max(10).optional(),
	height: z.number().finite().min(1).max(20).optional(),
	cylinderVolume: z.number().finite().positive().optional(),
	initialPours: z.number().int().min(0).max(3).optional(),
	challenge: z.object({ kind: z.enum([
		"box-total-volume",
		"box-remaining-blocks",
		"cone-pours-to-fill",
		"cone-volume"
	]) }).strict().optional()
}).strict();
function checkVolume(spec, ctx) {
	try {
		validateVolumeContainer(spec);
	} catch (error) {
		ctx.addIssue({
			code: z.ZodIssueCode.custom,
			message: error instanceof Error ? error.message : "Invalid volume exercise"
		});
	}
}
volumeFields.superRefine(checkVolume);
const sceneId = z.string().trim().min(1).max(40);
const sceneSpeech = {
	speakText: z.string().trim().min(1).max(200).optional(),
	speakLanguage: z.enum(["en", "zh"]).optional()
};
const sceneProps = z.array(z.object({
	id: sceneId,
	shape: z.enum([
		"book",
		"lamp",
		"chair",
		"table",
		"apple",
		"cup",
		"clock",
		"backpack",
		"tree",
		"bench",
		"bird",
		"flower",
		"cat",
		"ball",
		"moon",
		"boat",
		"mountain",
		"lantern",
		"pavilion",
		"bridge"
	]),
	label: z.string().trim().min(1).max(40),
	...sceneSpeech,
	slot: z.number().int().min(0).max(7)
}).strict()).min(2).max(8);
const sceneClues = z.array(z.string().trim().min(1).max(200)).min(2).max(6);
const findItemFields = {
	kind: z.literal("find-item"),
	prompt: z.string().trim().min(1).max(200),
	...sceneSpeech
};
const sceneFields = z.object({
	engine: z.literal("scene-diorama"),
	...linkageFields,
	scene: z.enum([
		"room",
		"park",
		"shop",
		"poem-landscape"
	]),
	props: sceneProps,
	challenge: z.discriminatedUnion("kind", [z.object({
		...findItemFields,
		targetPropId: sceneId
	}).strict(), z.object({
		kind: z.literal("light-imagery"),
		clues: sceneClues,
		targetOrder: z.array(sceneId).min(2).max(6)
	}).strict()]).optional()
}).strict();
function checkScene(spec, ctx) {
	try {
		validateSceneDiorama(spec);
	} catch (error) {
		ctx.addIssue({
			code: z.ZodIssueCode.custom,
			message: error instanceof Error ? error.message : "Invalid scene exercise"
		});
	}
}
/** Authored scene with unique slots and Host-only treasure or ordered imagery references. */
const sceneDioramaSpecSchema = sceneFields.superRefine(checkScene);
const publicSceneSchema = sceneFields.omit({ challenge: true }).extend({ challenge: z.discriminatedUnion("kind", [z.object(findItemFields).strict(), z.object({
	kind: z.literal("light-imagery"),
	clues: sceneClues
}).strict()]).optional() });
/** Complete model-authored 3D lab specification. */
const study3dLabSpecSchema = z.discriminatedUnion("engine", [
	cubeNetSpecSchema,
	voxelViewsSpecSchema,
	balanceScaleSpecSchema,
	volumeFields,
	sceneFields
]).superRefine((spec, ctx) => {
	if (spec.engine === "volume-container") checkVolume(spec, ctx);
	if (spec.engine === "scene-diorama") checkScene(spec, ctx);
});
/** Host-validated learner submission to one supported 3D challenge. */
const lab3dSubmissionSchema = z.discriminatedUnion("kind", [
	z.object({
		kind: z.literal("opposite-face"),
		selectedCellId: cellId
	}).strict(),
	z.object({
		kind: z.literal("complete-net"),
		row: gridCoord,
		col: gridCoord
	}).strict(),
	z.object({
		kind: z.literal("build-from-views"),
		voxels: z.array(voxelTuple).max(125)
	}).strict(),
	z.object({
		kind: z.literal("draw-projection"),
		grid: boolGrid.max(5)
	}).strict(),
	z.object({
		kind: z.literal("balance-weights"),
		addedWeights: z.array(massSchema).max(12)
	}).strict(),
	z.object({
		kind: z.literal("solve-unknown"),
		value: z.number().finite()
	}).strict(),
	z.object({
		kind: z.literal("volume-answer"),
		value: z.number().finite()
	}).strict(),
	z.object({
		kind: z.literal("scene-pick"),
		propId: sceneId
	}).strict(),
	z.object({
		kind: z.literal("scene-sequence"),
		propIds: z.array(sceneId).min(1).max(8)
	}).strict()
]);
const publicVoxelSchema = z.object({
	engine: z.literal("voxel-views"),
	...linkageFields,
	gridSize: z.number().int().min(2).max(5),
	voxels: z.array(voxelTuple).min(1).max(125).optional(),
	requireGravity: z.boolean(),
	challenge: z.discriminatedUnion("kind", [z.object({
		kind: z.literal("build-from-views"),
		targetViews: z.object({
			front: boolGrid,
			left: boolGrid,
			top: boolGrid
		}).strict(),
		exactCount: z.number().int().positive().optional(),
		maxCount: z.number().int().positive().optional(),
		requireGravity: z.boolean()
	}).strict(), z.object({
		kind: z.literal("draw-projection"),
		view: z.enum([
			"front",
			"left",
			"top"
		]),
		target: boolGrid
	}).strict()]).optional()
}).strict();
/** Validated persisted metadata exposed to the 3D client. */
const study3dLabMetaSchema = z.object({
	kind: z.literal("study-3d-lab"),
	title: z.string().trim().min(1).max(160),
	mode: z.enum(["demo", "challenge"]),
	spec: z.discriminatedUnion("engine", [
		cubeNetSpecSchema,
		publicVoxelSchema,
		publicBalanceSchema,
		volumeFields,
		publicSceneSchema
	]).superRefine((spec, ctx) => {
		if (spec.engine === "scene-diorama") try {
			validateSceneDiorama({ props: spec.props });
		} catch (error) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				message: error instanceof Error ? error.message : "Invalid scene placement"
			});
		}
		if (spec.engine === "volume-container") checkVolume(spec, ctx);
		if (spec.engine === "balance-scale" && spec.challenge?.kind === "solve-unknown" && (!spec.unknown || spec.unknown.value !== void 0)) ctx.addIssue({
			code: z.ZodIssueCode.custom,
			message: "Public equations require an unknown without a reference value"
		});
	})
}).strict().superRefine((meta, ctx) => {
	if (meta.spec.engine === "scene-diorama" && meta.mode === "challenge" && !meta.spec.challenge) ctx.addIssue({
		code: z.ZodIssueCode.custom,
		message: "Scene challenges require a challenge definition"
	});
});
/** Extract validated 3D lab metadata from a persisted tool result. */
function study3dLabMetaFrom(meta) {
	const parsed = study3dLabMetaSchema.safeParse(meta);
	return parsed.success ? parsed.data : void 0;
}
/** Build public challenge data without hidden scene solutions, reference voxels or equation values. */
function publicLab3dSpec(input, mode) {
	const parsePublic = study3dLabMetaSchema.shape.spec.parse;
	const spec = study3dLabSpecSchema.parse(input);
	if (mode === "challenge" && !spec.challenge) throw new Error("挑战模式必须提供 challenge");
	if (spec.engine === "scene-diorama") {
		const challenge = spec.challenge;
		return parsePublic({
			...spec,
			challenge: challenge?.kind === "find-item" ? {
				kind: challenge.kind,
				prompt: challenge.prompt,
				..."speakText" in challenge ? { speakText: challenge.speakText } : {},
				..."speakLanguage" in challenge ? { speakLanguage: challenge.speakLanguage } : {}
			} : challenge ? {
				kind: challenge.kind,
				clues: challenge.clues
			} : void 0
		});
	}
	if (spec.engine === "balance-scale" && spec.challenge?.kind === "solve-unknown" && spec.unknown) {
		const { side, count, symbol = "x" } = spec.unknown;
		return parsePublic({
			...spec,
			unknown: {
				side,
				count,
				symbol
			}
		});
	}
	if (spec.engine !== "voxel-views" || mode !== "challenge") return parsePublic(spec);
	const parsedChallenge = voxelViewsChallengeSchema.safeParse(spec.challenge);
	if (!parsedChallenge.success) return parsePublic(spec);
	const challenge = parsedChallenge.data;
	const targetViews = computeVoxelViews(spec.voxels, spec.gridSize);
	if (challenge.kind === "draw-projection") return parsePublic({
		...spec,
		challenge: {
			...challenge,
			target: targetViews[challenge.view]
		}
	});
	const gravity = spec.requireGravity || Boolean(challenge.requireGravity);
	return parsePublic({
		engine: "voxel-views",
		...spec.targetId ? { targetId: spec.targetId } : {},
		...spec.conceptId ? { conceptId: spec.conceptId } : {},
		gridSize: spec.gridSize,
		requireGravity: gravity,
		challenge: {
			...challenge,
			requireGravity: gravity,
			targetViews
		}
	});
}
//#endregion
export { ExamError as $, normalizeMathNotebookTitle as $t, confirmCourseRequirement as A, commandSchema$1 as At, recordHash as B, mistakeCommandSchema as Bt, STUDY_EXPLAINER_TOOL_NAME as C, conceptGroup as Ct, isStudentTaskSession as D, TextbookStore as Dt, validateExplainerDocument as E, knowledgeLinks as Et, selectedGenerationScope as F, ENGLISH_ERROR_TAGS as Ft, practiceCheckKindSchema as G, responseEvidenceSchema as Gt, readingCommandSchema as H, mistakeLinkSchema as Ht, selectedKnowledgeLesson as I, MATH_ERROR_TAGS as It, verifiedPracticeRecordInputSchema as J, attemptMaterialSchema as Jt, practiceCommandSchema as K, responsePartsSchema as Kt, applicationStudyFiles as L, captureSchema as Lt, courseOperation as M, isUnassignedAssessment as Mt, courseRequests as N, organizationSchema as Nt, isStudentTaskWorkspace as O, organizationKey as Ot, readKnowledge as P, CHINESE_ERROR_TAGS as Pt, classifyMistakeCheck as Q, mathNotebookCommandSchema as Qt, workspaceStudyFiles as R, errorTagSchema as Rt, resolveFeedbackScope as S, audioUploadSchema as St, explainerMetaFrom as T, consolidateConcepts as Tt, cadenceCommandSchema as U, mistakeSchema as Ut, READING_GENRES as V, mistakeLinkKey as Vt, cadencePaperRequestSchema as W, regionSchema as Wt, buildEnglishWordHints as X, tutoringSelectionSchema as Xt, buildChineseWordHints as Y, profileCommandSchema as Yt, buildMathHints as Z, inferMathNotebookCategory as Zt, validateVolumeContainer as _, schoolCommandSchema as _t, study3dLabMetaFrom as a, normalizeChineseTerm as an, examGenerationSchema as at, practicePackMetaSchema as b, transcriptSchema as bt, evaluateBalanceScaleChallenge as c, knowledgeIndexSchema as cn, examQuestionKindSchema as ct, evaluateVolumeContainerChallenge as d, adjudicationSchema as dn, inferExamQuestionKind as dt, validMathNotebookTitle as en, scoreExamAnswer as et, evaluateVoxelChallenge as f, textbookCommand as fn, makeAnswerRules as ft, validateCubeNet as g, mathDiagramSchema as gt, validateBalanceScale as h, workbookPaperRequestSchema as ht, sceneDioramaSpecSchema as i, chineseWordCommandSchema as in, examCommandSchema as it, courseEvidence as j, settled as jt, admitCourse as k, validateOrganization as kt, evaluateCubeNetChallenge as l, TextbookError as ln, examQuestionSchema as lt, normalizeVoxels as m, uploadSchema as mn, rubricStepSchema as mt, lab3dSubmissionSchema as n, validVocabularyTerm as nn, chineseDictationPaperRequestSchema as nt, study3dLabSpecSchema as o, validChineseTerm as on, examPageRanges as ot, hasValidSupport as p, textbookId as pn, mistakeExamRequestSchema as pt, prefetchedVariantSchema as q, rewardCommandSchema as qt, publicLab3dSpec as r, vocabularyCommandSchema as rn, englishDictationPaperRequestSchema as rt, computeVoxelViews as s, knowledgeGenerationSchema as sn, examPassageSchema as st, LAB3D_TOOL_NAME as t, normalizeVocabularyTerm as tn, SUBJECT_ANSWER_RULES as tt, evaluateSceneDioramaChallenge as u, adjudicationReceiptSchema as un, examVersionSchema as ut, PRACTICE_PACK_TOOL_NAME as v, schoolQuestionSchema as vt, buildExplainerSteps as w, conceptName as wt, registerLearningFeedback as x, audioBelongsToLesson as xt, practicePackMetaFrom as y, transcriptCommandSchema as yt, StudentRecordStore as z, missing as zt };
