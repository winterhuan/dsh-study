import { T as openmaicQuestionSchema, _ as feedbackBindingSchema, a as canonical, b as officialQuestionSchema, d as runImmediateTransaction, g as lessonSchema, m as COURSE_REQUIREMENT_LIMIT, n as OpenmaicError, s as migrateTables, v as feedbackCheckpointSchema } from "./connection-CMBiuhYi.js";
import { SessionId } from "@deepseek-ai/dsh-session";
import { z } from "zod";
import sharp from "sharp";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { chmodSync, closeSync, constants as constants$1, existsSync, fsyncSync, linkSync, lstatSync, mkdirSync, openSync, readFileSync, readdirSync, realpathSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { link, lstat, mkdir, open, readFile, realpath, rename, rm, unlink, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, join, relative, sep } from "node:path";
import { fromMarkdown } from "mdast-util-from-markdown";
import { DatabaseSync } from "node:sqlite";
import { isDeepStrictEqual } from "node:util";
import { parseBuffer } from "music-metadata";
import { fileURLToPath } from "node:url";
import { defineTool } from "@deepseek-ai/dsh-tools";
//#region lib/types/student/profile/history.js
/** Filter after session authorization. Course membership and reviewed knowledge links are independent dimensions. */
function scopeHistory(db, owner, rows, books, filter) {
	const { subject, bookId, unit, lessonId } = filter;
	const catalog = new Map(books.map((b) => [b.book.id, b]));
	const selected = !!(bookId || unit || lessonId);
	const matches = /* @__PURE__ */ new Set();
	if (selected) {
		const query = db.prepare(`WITH membership AS (
      SELECT p.question_id,l.book_id,l.unit_id,l.chapter_id FROM question_knowledge_points p
        JOIN lesson_knowledge_points k USING(knowledge_point_id) JOIN lessons l ON l.chapter_id=k.lesson_id WHERE l.retired_at IS NULL
      UNION ALL SELECT x.question_id,w.textbook_id,coalesce(l.unit_id,s.unit_id),l.chapter_id FROM workbook_questions x
        JOIN workbook_sections s ON s.id=x.section_id JOIN workbooks w ON w.id=s.workbook_id
        LEFT JOIN workbook_section_lessons sl ON sl.section_id=s.id LEFT JOIN lessons l ON l.chapter_id=sl.lesson_id
    ) SELECT DISTINCT m.question_id FROM membership m JOIN questions q ON q.id=m.question_id LEFT JOIN units u ON u.unit_id=m.unit_id
      WHERE q.owner=? AND (? IS NULL OR m.book_id=?) AND (? IS NULL OR u.title=?) AND (? IS NULL OR m.chapter_id=m.book_id||':'||?)`);
		for (const row of query.all(owner, bookId ?? null, bookId ?? null, unit ?? null, unit ?? null, lessonId ?? null, lessonId ?? null)) matches.add(String(row.question_id));
	}
	return rows.filter((row) => {
		const ref = row.selection && "bookId" in row.selection ? row.selection : row.courseMaterial;
		const book = ref && catalog.get(ref.bookId);
		if (subject && (row.subject ?? book?.book.subject) !== subject) return false;
		if (filter.pointId && !row.knowledgePoints?.some((point) => point.id === filter.pointId)) return false;
		if (!selected || row.questionId && matches.has(row.questionId)) return true;
		if (!ref || bookId && bookId !== ref.bookId || row.answerId && row.source !== "classroom" && row.source !== "practice") return false;
		const lesson = "lessonId" in ref ? ref.lessonId : void 0;
		const group = "unit" in ref ? ref.unit : book?.index?.lessons.find((l) => l.id === lesson)?.unit;
		return (!unit || group === unit) && (!lessonId || lessonId === lesson);
	});
}
/** Unknown dates count toward lifetime results only. Rates never use pending or ungraded rows. */
function historySummary(rows, now) {
	const result = {
		total: 0,
		correct: 0,
		wrong: 0,
		partial: 0,
		corrected: 0,
		consolidated: 0,
		recent: 0,
		recentCorrect: 0,
		previous: 0,
		previousCorrect: 0,
		latestAt: null
	};
	const week = 6048e5;
	for (const r of rows) {
		if (r.outcome === "unknown" || r.assessed === false) continue;
		result.total++;
		if (r.outcome === "correct") result.correct++;
		else if (r.judgment === "partial") result.partial++;
		else result.wrong++;
		if (r.correction || r.consolidation === "corrected") result.corrected++;
		if (r.consolidation === "consolidated") result.consolidated++;
		if (r.at === null) continue;
		result.latestAt = Math.max(result.latestAt ?? 0, r.at);
		if (r.at > now || r.at <= now - 2 * week) continue;
		if (r.at > now - week) {
			result.recent++;
			if (r.outcome === "correct") result.recentCorrect++;
		} else {
			result.previous++;
			if (r.outcome === "correct") result.previousCorrect++;
		}
	}
	return result;
}
//#endregion
//#region lib/types/student/textbooks/schema.js
/** Validated textbook files and commands shared by the desktop and phone. */
const textbookId = z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/u);
const revision$2 = z.number().int().min(0);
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
const schoolYear = {
	grade: z.int().min(1).max(12).optional(),
	semester: label.optional()
};
const bookSchema = z.object({
	...schoolYear,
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
	revision: revision$2,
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
	sha256: z.string().regex(/^[a-f0-9]{64}$/u).or(z.literal("")),
	mediaType: z.enum([
		"image/jpeg",
		"image/png",
		"image/webp",
		""
	]),
	width: z.number().int().nonnegative(),
	height: z.number().int().nonnegative(),
	original: z.string().max(300),
	revision: revision$2,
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
}).strict().refine((page) => page.original ? !!page.sha256 && !!page.mediaType && page.width > 0 && page.height > 0 : !!page.content && !page.sha256 && !page.mediaType && !page.width && !page.height, "An original image requires its complete descriptor. Only transcribed pages may omit it.");
const evidence$1 = z.string().trim().min(12).max(3e3);
const adjudicationSchema = z.object({ checks: z.array(z.object({
	check: z.string().min(1).max(100),
	verdict: z.enum([
		"accepted",
		"needs-correction",
		"uncertain"
	]),
	originalEvidence: evidence$1,
	transcriptionEvidence: z.string().trim().min(1).max(3e3),
	reason: evidence$1
}).strict()).min(1).max(1e3) }).strict();
/** Independent findings retain the rejected scores and exact source fingerprints. */
const adjudicationReceiptSchema = z.object({
	id: z.string().regex(/^[a-f0-9]{64}$/u),
	requestId: z.string().regex(/^[a-f0-9]{64}$/u),
	pageId: textbookId,
	photoSha256: z.string().regex(/^[a-f0-9]{64}$/u),
	contentSha256: z.string().regex(/^[a-f0-9]{64}$/u),
	revision: revision$2,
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
		...schoolYear,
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
		revision: revision$2,
		enabled: z.boolean()
	}).strict(),
	z.object({
		action: z.literal("configure"),
		grade: schoolYear.grade.nullable(),
		semester: schoolYear.semester.nullable(),
		bookId: textbookId,
		revision: revision$2,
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
		revision: revision$2,
		requestId: textbookId.optional()
	}).strict(),
	z.object({
		action: z.literal("exclude"),
		bookId: textbookId,
		pageId: textbookId,
		revision: revision$2,
		excluded: z.boolean()
	}).strict(),
	z.object({
		action: z.literal("duplicate"),
		bookId: textbookId,
		pageId: textbookId,
		revision: revision$2,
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
		revision: revision$2,
		markdown: z.string().min(1).max(262144),
		printedPage: z.string().max(40),
		position: z.number().int().min(1).max(2e3),
		confirm: z.boolean(),
		useCandidate: z.boolean()
	}).strict(),
	z.object({
		action: z.literal("complete"),
		bookId: textbookId,
		revision: revision$2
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
const text$7 = z.string().trim().min(1).max(2e3);
const digest$1 = z.string().regex(/^[a-f0-9]{64}$/u);
/** Explicit lesson choice; the Host checks this index revision before admitting teaching. */
const knowledgeLessonSelectionSchema = z.object({
	bookId: textbookId,
	lessonId: textbookId,
	indexSha256: digest$1
}).strict();
/** A directory lookup is pinned to the reviewed revision the learner saw. */
const knowledgeGenerationSchema = knowledgeLessonSelectionSchema.omit({ lessonId: true }).extend({
	target: z.union([z.object({ unit: text$7 }).strict(), z.object({ lessonId: textbookId }).strict()]),
	mode: z.literal("course"),
	requirement: text$7.optional(),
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
const lesson$1 = z.object({
	id: textbookId,
	unit: text$7,
	title: text$7,
	pageIds: z.array(textbookId).min(1).max(2e3),
	supplemental: z.boolean()
}).strict();
const source = z.object({
	lessonId: textbookId,
	pageId: textbookId
}).strict();
const concept = z.object({
	id: textbookId,
	name: text$7,
	definition: text$7,
	example: text$7,
	foundation: text$7,
	sources: z.array(source).min(1).max(100),
	related: z.array(textbookId).max(100)
}).strict();
const knowledgeIndexSchema = z.object({
	format: z.literal(1),
	bookId: textbookId,
	pages: z.array(fingerprint).min(1).max(2e3),
	lessons: z.array(lesson$1).min(1).max(1e3),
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
//#region lib/types/student/workbooks/scope.js
/** Explicit placements override the scan default for just the selected question. */
function assignedScope(page, index) {
	const override = page.assignments?.[index];
	if (override) return override;
	if (page.lessons.length) return {
		kind: "lessons",
		lessons: page.lessons
	};
	if (/(?:期末|期中|\bfinal\b|\bmid[ -]?term\b)/iu.test(page.title)) return {
		kind: "whole",
		title: page.title.trim()
	};
	return { kind: "pending" };
}
/** Validate and translate every lesson mentioned by the scan or any individual assignment. */
function referencedLessons(page) {
	const extra = page.assignments?.flatMap((item) => item?.kind === "lessons" ? item.lessons : []) ?? [];
	return [.../* @__PURE__ */ new Set([...page.lessons, ...extra])];
}
/** Navigation follows each question's resolved placement, including assignments outside the original scope. */
function placedLessons(page) {
	return page.questionLessons ? [...new Set(page.questionLessons.flat())] : page.lessons;
}
//#endregion
//#region lib/types/student/knowledge/point.js
/** Shared identity for a knowledge point in a learner’s subject. */
const knowledgePointSchema = z.object({
	id: z.string().uuid(),
	subject: z.enum([
		"math",
		"chinese",
		"english"
	]),
	name: z.string().trim().min(1).max(2e3)
}).strict();
//#endregion
//#region lib/types/student/mistakes/schema.js
/** Current paper mistakes and temporary intake data, without revision archives. */
const text$6 = z.string().max(8e3);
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
	firstResponse: text$6.nullable(),
	correctedResponse: text$6.nullable(),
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
	prompt: text$6,
	answer: text$6,
	reference: text$6,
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
	stem: text$6,
	answer: text$6,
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
		index: z.number().int().nonnegative(),
		points: z.array(knowledgePointSchema).min(1).max(20).optional(),
		noMatch: z.literal(true).optional()
	}).strict().optional(),
	parts: responsePartsSchema.optional(),
	responseEvidence: responseEvidenceSchema.optional(),
	reference: text$6,
	note: text$6,
	errorReason: z.string().max(2e3).optional(),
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
		action: z.literal("record"),
		operationId: textbookId,
		subject: captureSchema.shape.subject,
		date: z.iso.date().or(z.literal("")),
		stem: z.string().trim().min(1).max(8e3),
		reference: text$6,
		answer: text$6.nullable(),
		correction: text$6.optional(),
		judgment: z.enum(["wrong", "partial"]),
		note: text$6,
		errorReason: z.string().max(2e3).optional()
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
const hash$10 = z.string().length(64);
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
	sha256: hash$10,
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
const receiptSchema = z.object({
	requestId: hash$10,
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
	sha256: hash$10.nullable(),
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
	organizationReview: receiptSchema.nullable(),
	transcriptionReview: receiptSchema.nullable(),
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
	sha256: hash$10,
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
	indexHash: hash$10,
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
const text$5 = z.string().max(8e3);
const number = z.number().int().min(1).max(9999);
const question$1 = z.object({
	skillHint: z.string().trim().min(1).max(100).optional(),
	number: z.string().trim().min(1).max(40),
	prompt: text$5,
	reference: text$5,
	response: text$5,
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
		"wrong",
		"partial"
	])
}).strict();
const items = z.array(question$1).max(100);
const attributionIndex = z.number().int().min(0).max(99);
const targetFields = { name: z.string().trim().min(1).max(300) };
const attributionTarget = z.object({
	...targetFields,
	knowledgePointId: z.string().uuid(),
	lessonId: textbookId.optional(),
	conceptId: textbookId.optional()
}).strict();
const attribution = z.discriminatedUnion("status", [
	z.object({
		index: attributionIndex,
		status: z.literal("pending")
	}).strict(),
	z.object({
		index: attributionIndex,
		status: z.literal("no-match"),
		reviewedAt: z.number().int().nonnegative()
	}).strict(),
	z.object({
		index: attributionIndex,
		status: z.literal("linked"),
		reviewedAt: z.number().int().nonnegative(),
		targets: z.array(attributionTarget).min(1).max(20)
	}).strict()
]);
const attributionInput = z.discriminatedUnion("status", [
	z.object({
		index: attributionIndex,
		status: z.literal("pending")
	}).strict(),
	z.object({
		index: attributionIndex,
		status: z.literal("no-match")
	}).strict(),
	z.object({
		index: attributionIndex,
		status: z.literal("linked"),
		targets: z.array(z.object({
			knowledgePointId: z.string().uuid().optional(),
			...targetFields,
			lessonId: textbookId.optional(),
			conceptId: textbookId.optional()
		}).strict()).min(1).max(20)
	}).strict()
]);
const attributions = z.array(attribution).max(100);
const legacyBinding = z.discriminatedUnion("kind", [
	z.object({
		index: attributionIndex,
		...targetFields,
		kind: z.literal("textbook"),
		lessonId: textbookId,
		conceptId: textbookId
	}).strict(),
	z.object({
		index: attributionIndex,
		...targetFields,
		kind: z.literal("workbook"),
		lessonId: textbookId.optional(),
		skillId: z.string().uuid().optional()
	}).strict(),
	z.object({
		index: attributionIndex,
		...targetFields,
		kind: z.literal("general"),
		lessonId: textbookId.optional(),
		skillId: z.string().uuid().optional()
	}).strict(),
	z.object({
		index: attributionIndex,
		...targetFields,
		kind: z.literal("extension"),
		lessonId: textbookId.optional(),
		skillId: z.string().uuid().optional()
	}).strict()
]);
const date = z.string().date().or(z.literal(""));
const assignment = z.discriminatedUnion("kind", [
	z.object({
		kind: z.literal("lessons"),
		lessons: z.array(textbookId).min(1).max(20)
	}).strict(),
	z.object({
		kind: z.literal("unit"),
		unitId: z.number().int()
	}).strict(),
	z.object({
		kind: z.literal("whole"),
		title: z.string().trim().min(1).max(240)
	}).strict(),
	z.object({ kind: z.literal("pending") }).strict()
]);
const workbookMaterialSchema = z.object({
	pageId: textbookId,
	number,
	photoId: textbookId.nullable(),
	primary: z.boolean()
});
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
const result$1 = z.object({
	index: z.number().int().nonnegative(),
	round: z.number().int().nonnegative(),
	question: question$1,
	at: z.number().nullable(),
	sessionId: textbookId,
	links: z.array(mistakeLinkSchema),
	sourceId: textbookId,
	online: z.boolean()
}).strict();
const pageShape = z.object({
	attributions,
	materialPageIds: z.array(z.array(textbookId)).max(100).optional(),
	questionRounds: z.array(z.number().int().nonnegative()).max(100).optional(),
	assignments: z.array(assignment.nullable()).max(100).optional(),
	questionLessons: z.array(z.array(textbookId)).max(100).optional(),
	id: textbookId,
	workbookId: textbookId,
	number,
	revision: z.number().int().positive(),
	photos: z.array(sourcePageSchema).max(40),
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
	results: z.array(result$1),
	round: z.number().int().nonnegative(),
	date,
	submitted: z.number().nullable(),
	archived: z.boolean()
}).strict();
const pageSchema = pageShape.superRefine((page, ctx) => {
	if (page.attributions.length !== page.questions.length) ctx.addIssue({
		code: "custom",
		path: ["attributions"],
		message: "每道题都必须有一条知识点核对状态"
	});
	page.attributions.forEach((item, index) => {
		if (item.index !== index) ctx.addIssue({
			code: "custom",
			path: [
				"attributions",
				index,
				"index"
			],
			message: "知识点核对状态必须按题目顺序连续排列"
		});
	});
});
/** Pre-catalog page shape accepted only by the one-time SQLite migration. */
const legacyPageSchema = pageShape.omit({ attributions: true }).extend({
	bindings: z.array(legacyBinding).max(100).optional(),
	attributions: z.array(z.union([
		z.object({
			index: attributionIndex,
			status: z.literal("pending")
		}).strict(),
		z.object({
			index: attributionIndex,
			status: z.literal("no-match"),
			reviewedAt: z.number()
		}).strict(),
		z.object({
			index: attributionIndex,
			status: z.literal("linked"),
			reviewedAt: z.number(),
			target: z.object({
				...targetFields,
				kind: z.enum([
					"textbook",
					"workbook",
					"general",
					"extension"
				]).optional(),
				lessonId: textbookId.optional(),
				conceptId: textbookId.optional(),
				skillId: z.string().uuid().optional(),
				knowledgePointId: z.string().uuid().optional()
			}).strict()
		}).strict()
	])).optional()
});
const write$1 = {
	pageId: textbookId,
	revision: z.number().int().positive()
};
const image = z.string().min(1).max(28e6);
const commandSchema$1 = z.discriminatedUnion("action", [
	z.object({
		action: z.literal("section"),
		workbookId: textbookId,
		sectionId: textbookId
	}).strict(),
	z.object({
		action: z.literal("section-work"),
		workbookId: textbookId,
		sectionId: textbookId,
		operation: z.enum([
			"draft",
			"submit",
			"retake",
			"grade"
		]),
		items: z.array(z.object({
			questionId: textbookId,
			revision: z.number().int().positive(),
			response: text$5,
			judgment: z.enum([
				"correct",
				"wrong",
				"partial"
			]).optional()
		}).strict()).min(1).max(2e5)
	}).strict(),
	z.object({
		action: z.literal("materials"),
		...write$1,
		index: attributionIndex,
		pageIds: z.array(textbookId).max(100)
	}).strict(),
	z.object({
		action: z.literal("assign"),
		...write$1,
		assignments: z.array(assignment.nullable()).min(1).max(100),
		indexHash: z.string().length(64)
	}).strict(),
	z.object({ action: z.literal("list") }).strict(),
	z.object({
		action: z.literal("review-skills"),
		...write$1,
		indexHash: z.string().length(64),
		lessons: z.array(textbookId).min(1).max(20),
		attributions: z.array(attributionInput).max(100)
	}).strict(),
	z.object({
		action: z.literal("reconcile"),
		workbookId: textbookId,
		indexHash: z.string().length(64)
	}).strict(),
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
		lessons: z.array(textbookId).max(20),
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
		answers: z.array(text$5).max(100),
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
/** Mixed pages share progress, but a narrower reviewed assignment takes precedence. */
function inWorkbookLesson(page, index, lessonId) {
	if (page.questionLessons) return !!page.questionLessons[index]?.includes(lessonId);
	return page.lessons.includes(lessonId);
}
/** Confirmed questions cannot be overwritten by a later continuation. */
function settled(page) {
	return new Set(page.results.filter((item) => item.round === questionRound(page, item.index)).map((item) => item.index));
}
function questionRound(page, index) {
	return page.questionRounds?.[index] ?? page.round;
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
const hash$9 = (bytes) => createHash("sha256").update(bytes).digest("hex");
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
		for (const material of [...page.original ? [page.original] : [], ...[page.content, page.candidate].flatMap((content) => content ? [content.path, ...content.assets.map((asset) => asset.path)] : [])]) if (!material.startsWith(owned) || material.split("/").includes("..")) throw new TextbookError("invalid", "页面引用了不属于它的文件。");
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
				if (hash$9(await this.bytes(path)) !== hash$9(bytes)) throw new TextbookError("conflict", "文件标识已被不同内容使用。");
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
			if (existing.value.sha256 !== hash$9(bytes)) throw new TextbookError("conflict", "页面 ID 已用于其他照片。");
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
			sha256: hash$9(bytes),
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
				if (existing.value.title !== command.title || existing.value.subject !== command.subject || existing.value.expectedPages !== command.expectedPages || existing.value.grade !== command.grade || existing.value.semester !== command.semester) throw new TextbookError("conflict", "课本 ID 已存在。");
				return { book: existing.value };
			}
			const book = {
				format: 1,
				id: command.id,
				title: command.title,
				subject: command.subject,
				...command.grade && { grade: command.grade },
				...command.semester && { semester: command.semester },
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
			grade: command.grade === void 0 ? book.grade : command.grade ?? void 0,
			semester: command.semester === void 0 ? book.semester : command.semester ?? void 0,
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
					sha256: hash$9(markdown),
					previousSha256: hash$9(await this.bytes(content.path)),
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
		if (!(record && record.value.revision >= receipt.revision && JSON.stringify(record.value.content) === JSON.stringify(receipt.content) && hash$9(await this.bytes(relativePath)) === receipt.sha256)) {
			if (record && record.value.revision >= receipt.revision) throw new TextbookError("conflict", "正文恢复与已保存记录不一致，请保留恢复文件并核对。");
			try {
				await this.bytes(`${relativePath}.previous`);
				await rename(`${target}.previous`, target);
			} catch (error) {
				if (!(error instanceof Error && "code" in error && error.code === "ENOENT") || !receipt.previousSha256 || hash$9(await this.bytes(relativePath)) !== receipt.previousSha256) throw error;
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
//#region lib/types/student/records/learning-schema.js
/** Shared question and activity tables. A slot identifies one occurrence within an activity. */
const subjects = `
CREATE TABLE IF NOT EXISTS subjects(id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE) STRICT;
INSERT OR IGNORE INTO subjects VALUES('math','数学'),('chinese','语文'),('english','英语'),('other','其他');`;
const learningSchema = `
CREATE TABLE IF NOT EXISTS questions(
  id TEXT PRIMARY KEY, owner TEXT NOT NULL, subject_id TEXT NOT NULL REFERENCES subjects,
  variant_of TEXT REFERENCES questions, manual INTEGER NOT NULL DEFAULT 0 CHECK(manual IN (0,1)),
  type TEXT NOT NULL, stem TEXT NOT NULL, reference_answer TEXT, explanation TEXT, rubric TEXT, hint TEXT,
  normalize_spaces INTEGER, case_sensitive INTEGER,
  review_status TEXT NOT NULL DEFAULT 'pending' CHECK(review_status IN ('pending','linked','no-match')),
  reviewed_at INTEGER, created_at INTEGER NOT NULL, revision INTEGER NOT NULL DEFAULT 1,
  UNIQUE(owner,id)
) STRICT;
CREATE INDEX IF NOT EXISTS questions_scope ON questions(owner,subject_id,review_status);
CREATE TABLE IF NOT EXISTS question_knowledge_points(
  question_id TEXT NOT NULL REFERENCES questions ON DELETE CASCADE,
  knowledge_point_id TEXT NOT NULL REFERENCES knowledge_points,
  position INTEGER NOT NULL CHECK(position>=0), lesson_id TEXT, concept_id TEXT,
  PRIMARY KEY(question_id,knowledge_point_id), UNIQUE(question_id,position)
) STRICT;
CREATE INDEX IF NOT EXISTS point_questions ON question_knowledge_points(knowledge_point_id,question_id);
CREATE TABLE IF NOT EXISTS question_proposals(
  question_id TEXT NOT NULL REFERENCES questions ON DELETE CASCADE,
  knowledge_point_id TEXT REFERENCES knowledge_points ON DELETE CASCADE,
  name TEXT CHECK(name IS NULL OR length(trim(name))>0),
  reason TEXT NOT NULL, created_at INTEGER NOT NULL,
  CHECK((knowledge_point_id IS NULL) <> (name IS NULL)),
  UNIQUE(question_id,knowledge_point_id), UNIQUE(question_id,name)
) STRICT;
CREATE TABLE IF NOT EXISTS papers(
  id TEXT PRIMARY KEY, owner TEXT NOT NULL, subject_id TEXT NOT NULL REFERENCES subjects,
  title TEXT NOT NULL, source TEXT NOT NULL CHECK(source IN ('school','generated')),
  total_score REAL, duration_minutes INTEGER, exam_date TEXT, created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL, book_id TEXT, row_revision INTEGER NOT NULL DEFAULT 1,
  receipt TEXT, UNIQUE(owner,id)
) STRICT;
CREATE INDEX IF NOT EXISTS papers_owner_updated ON papers(owner,source,updated_at DESC);
CREATE TABLE IF NOT EXISTS attempts(
  id TEXT PRIMARY KEY, owner TEXT NOT NULL, learner_id TEXT NOT NULL, term_id TEXT NOT NULL,
  source TEXT NOT NULL CHECK(source IN ('workbook','generated','school','standalone','practice','redo','variant','targeted','correction','course')),
  paper_id TEXT, workbook_section_id TEXT REFERENCES workbook_sections(id),
  started_at INTEGER NOT NULL, submitted_at INTEGER, duration_minutes INTEGER, total_score REAL, status TEXT NOT NULL,
  source_session_id TEXT, mode TEXT, attempt_code TEXT UNIQUE, request_id TEXT UNIQUE,
  actual_date TEXT, row_revision INTEGER NOT NULL DEFAULT 1, confirm_request_id TEXT, confirm_hash TEXT,
  FOREIGN KEY(owner,paper_id) REFERENCES papers(owner,id),
  CHECK(paper_id IS NULL OR workbook_section_id IS NULL),
  CHECK((source IN ('generated','school'))=(paper_id IS NOT NULL))
) STRICT;
CREATE INDEX IF NOT EXISTS attempts_owner_started ON attempts(owner,source,started_at DESC);
CREATE INDEX IF NOT EXISTS attempts_status ON attempts(owner,source,status,started_at DESC);
CREATE INDEX IF NOT EXISTS attempts_paper ON attempts(paper_id,started_at DESC);
CREATE INDEX IF NOT EXISTS attempts_section ON attempts(workbook_section_id,started_at DESC);

CREATE TABLE IF NOT EXISTS answers(
  id TEXT PRIMARY KEY, attempt_id TEXT NOT NULL REFERENCES attempts ON DELETE CASCADE,
  question_id TEXT NOT NULL REFERENCES questions, slot TEXT NOT NULL, position INTEGER NOT NULL DEFAULT 0,
  response TEXT, display_response TEXT, judgment TEXT NOT NULL
    CHECK(judgment IN ('pending','unreadable','blank','unknown','correct','wrong','partial')),
  score REAL, grading TEXT, answered_at INTEGER, first_status TEXT, first_response TEXT, corrected_response TEXT,
  marking TEXT, feedback TEXT, hint TEXT, confirmed INTEGER NOT NULL DEFAULT 0 CHECK(confirmed IN (0,1)),
  number TEXT NOT NULL DEFAULT '', max_points REAL, seen_revision INTEGER, UNIQUE(attempt_id,slot)
) STRICT;
CREATE TABLE IF NOT EXISTS review_activities(
  answer_id TEXT PRIMARY KEY REFERENCES answers ON DELETE CASCADE,
  original_answer_id TEXT NOT NULL REFERENCES answers, CHECK(answer_id<>original_answer_id)
) STRICT;
CREATE INDEX IF NOT EXISTS review_by_origin ON review_activities(original_answer_id);
CREATE INDEX IF NOT EXISTS answers_question ON answers(question_id,confirmed,answered_at DESC);
CREATE INDEX IF NOT EXISTS answers_activity ON answers(attempt_id,position);
CREATE TRIGGER IF NOT EXISTS matching_answer_owner BEFORE INSERT ON answers
WHEN NOT EXISTS(SELECT 1 FROM attempts a JOIN questions q ON a.owner=q.owner WHERE a.id=NEW.attempt_id AND q.id=NEW.question_id)
BEGIN SELECT RAISE(ABORT, '作答与题目不属于同一学习档案'); END;
CREATE TRIGGER IF NOT EXISTS matching_answer_update BEFORE UPDATE OF attempt_id,question_id ON answers
WHEN NOT EXISTS(SELECT 1 FROM attempts a JOIN questions q ON a.owner=q.owner WHERE a.id=NEW.attempt_id AND q.id=NEW.question_id)
BEGIN SELECT RAISE(ABORT, '作答与题目不属于同一学习档案'); END;
CREATE TRIGGER IF NOT EXISTS matching_paper_source BEFORE INSERT ON attempts
WHEN NEW.paper_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM papers p WHERE p.id=NEW.paper_id AND p.source=NEW.source AND p.owner=NEW.owner)
BEGIN SELECT RAISE(ABORT, '作答与试卷来源不一致'); END;
` + ["question_knowledge_points", "question_proposals"].flatMap((table) => ["INSERT", "UPDATE"].map((event) => `
CREATE TRIGGER IF NOT EXISTS ${table}_${event} BEFORE ${event} ON ${table}
WHEN NEW.knowledge_point_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM questions q JOIN knowledge_points k USING(owner,subject_id)
  WHERE q.id=NEW.question_id AND k.id=NEW.knowledge_point_id)
BEGIN SELECT RAISE(ABORT, '题目与知识点必须属于同一档案和学科'); END;`)).join("");
//#endregion
//#region lib/types/student/records/learning.js
const scope$1 = z.object({
	learnerId: z.string().min(1),
	termId: z.string().min(1)
});
/** Decode the learner and term at the storage boundary. Earlier standalone stores had opaque owner IDs. */
function ownerParts(owner) {
	return owner.startsWith("{") ? scope$1.parse(JSON.parse(owner)) : {
		learnerId: owner,
		termId: "default"
	};
}
/** Initialize shared tables on the workspace transaction. */
function ensureLearningCore(db) {
	db.exec(subjects + learningSchema);
	const exists = db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name=?");
	for (const [table, key] of [["question_candidates", "knowledge_point_id"], ["question_suggestions", "name"]]) if (exists.get(table)) db.exec(`INSERT INTO question_proposals(question_id,${key},reason,created_at)
      SELECT question_id,${key},reason,created_at FROM ${table}; DROP TABLE ${table}`);
	db.exec("DROP TRIGGER IF EXISTS preserve_answer_material");
	if (exists.get("answer_material") && !db.prepare("SELECT 1 FROM answer_material LIMIT 1").get()) db.exec("DROP TABLE answer_material");
}
/** Clear proposals when their source text changes or an explicit decision supersedes them. */
function clearQuestionSuggestions(db, questionId) {
	db.prepare("DELETE FROM question_proposals WHERE question_id=?").run(questionId);
}
/** Replace a single question's complete decision. A null review time means it has not been reviewed. */
function replaceQuestionPoints(db, questionId, targets, reviewedAt) {
	if (targets.length > 20 || targets.length && reviewedAt === null) throw new Error("请核对知识点数量和确认状态");
	const status = reviewedAt === null ? "pending" : targets.length ? "linked" : "no-match";
	migrateTables(db, () => {
		const prior = db.prepare("SELECT review_status,reviewed_at FROM questions WHERE id=?").get(questionId);
		if (!prior) throw new Error("找不到题目");
		if (prior.review_status === status && prior.reviewed_at === reviewedAt) {
			const rows = db.prepare("SELECT * FROM question_knowledge_points WHERE question_id=? ORDER BY position").all(questionId);
			if (rows.length === targets.length && rows.every((r, i) => r.knowledge_point_id === targets[i].knowledgePointId && r.lesson_id === (targets[i].lessonId ?? null) && r.concept_id === (targets[i].conceptId ?? null))) return;
		}
		db.prepare("DELETE FROM question_knowledge_points WHERE question_id=?").run(questionId);
		const insert = db.prepare("INSERT INTO question_knowledge_points(question_id,knowledge_point_id,position,lesson_id,concept_id) VALUES(?,?,?,?,?)");
		targets.forEach((target, i) => insert.run(questionId, target.knowledgePointId, i, target.lessonId ?? null, target.conceptId ?? null));
		db.prepare("UPDATE questions SET review_status=?, reviewed_at=?, revision=revision+1 WHERE id=?").run(status, reviewedAt, questionId);
		clearQuestionSuggestions(db, questionId);
	});
}
//#endregion
//#region lib/types/student/records/identity.js
/** Resolve legacy identities without reassigning an existing term to another learner. */
function termId(db, owner) {
	if (!owner.startsWith("{")) return owner;
	const { learnerId, termId: id } = ownerParts(owner);
	if (!db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='terms'").get()) return owner;
	const find = db.prepare("SELECT learner_id FROM terms WHERE term_id=?");
	const prior = find.get(id);
	if (!prior) {
		db.prepare("INSERT INTO learners(learner_id,created_at) VALUES(?,?) ON CONFLICT DO NOTHING").run(learnerId, Date.now());
		const legacy = db.prepare("SELECT 1 FROM pragma_table_info('terms') WHERE name='settings_json'").get();
		db.prepare(legacy ? "INSERT INTO terms(term_id,learner_id,label,settings_json) VALUES(?,?,?,'{}') ON CONFLICT DO NOTHING" : "INSERT INTO terms(term_id,learner_id,label) VALUES(?,?,?) ON CONFLICT DO NOTHING").run(id, learnerId, id);
	}
	if ((prior ?? find.get(id))?.learner_id !== learnerId) throw new Error("学习者与学期不匹配");
	return id;
}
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
const schema$6 = `CREATE TABLE IF NOT EXISTS reward_settings (
  term_id TEXT PRIMARY KEY REFERENCES terms(term_id),
  theme TEXT CHECK(theme IS NULL OR theme IN ('ocean','forest','space')),
  started_at INTEGER,
  agreement_title TEXT,
  agreement_start_seq INTEGER CHECK(agreement_start_seq IS NULL OR agreement_start_seq >= 0),
  fulfilled_at INTEGER,
  revision INTEGER NOT NULL DEFAULT 0 CHECK(revision >= 0),
  CHECK((agreement_title IS NULL) = (agreement_start_seq IS NULL)),
  CHECK(agreement_title IS NOT NULL OR fulfilled_at IS NULL)
) STRICT;
CREATE TABLE IF NOT EXISTS reward_receipts (
  term_id TEXT NOT NULL REFERENCES terms(term_id),
  seq INTEGER NOT NULL CHECK(seq > 0),
  evidence_id TEXT NOT NULL,
  question_key TEXT NOT NULL,
  session_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('try','progress','remember')),
  claimed_at INTEGER NOT NULL,
  PRIMARY KEY(term_id, seq),
  UNIQUE(term_id, evidence_id),
  UNIQUE(term_id, question_key)
) STRICT;
CREATE TABLE IF NOT EXISTS reward_placements (
  term_id TEXT NOT NULL REFERENCES terms(term_id),
  theme TEXT NOT NULL CHECK(theme IN ('ocean','forest','space')),
  item_id TEXT NOT NULL,
  slot INTEGER NOT NULL CHECK(slot BETWEEN 0 AND 7),
  facing INTEGER NOT NULL CHECK(facing BETWEEN 0 AND 3),
  PRIMARY KEY(term_id, theme, item_id),
  UNIQUE(term_id, theme, slot)
) STRICT;`;
const legacyReceiptSchema = z.object({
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
const tableExists$3 = (db, table) => !!db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name=?").get(table);
const tableColumns$3 = (db, table) => db.prepare(`PRAGMA table_info(${table})`).all().map((row) => String(row.name));
/** SQLite-backed reward preferences, evidence receipts, and diorama placements. */
var LearningRewardStore = class {
	db;
	constructor(db) {
		this.db = db;
		migrateTables(this.db, () => this.ensure());
	}
	/** Create relational tables and migrate legacy owner/body rows in one idempotent step. */
	ensure() {
		if (tableExists$3(this.db, "learning_rewards") && tableColumns$3(this.db, "learning_rewards").includes("body")) this.db.exec("ALTER TABLE learning_rewards RENAME TO legacy_learning_rewards");
		if (tableExists$3(this.db, "learning_reward_receipts") && tableColumns$3(this.db, "learning_reward_receipts").includes("body")) this.db.exec("ALTER TABLE learning_reward_receipts RENAME TO legacy_learning_reward_receipts");
		this.db.exec(schema$6);
		if (tableExists$3(this.db, "legacy_learning_rewards")) {
			this.migrateSettings();
			this.db.exec("DROP TABLE legacy_learning_rewards");
		}
		if (tableExists$3(this.db, "legacy_learning_reward_receipts")) {
			this.migrateReceipts();
			this.db.exec("DROP TABLE legacy_learning_reward_receipts");
		}
	}
	migrateSettings() {
		const insertSettings = this.db.prepare(`INSERT INTO reward_settings(term_id,theme,started_at,agreement_title,agreement_start_seq,fulfilled_at,revision)
      VALUES(?,?,?,?,?,?,?)`);
		const insertPlacement = this.db.prepare("INSERT INTO reward_placements(term_id,theme,item_id,slot,facing) VALUES(?,?,?,?,?)");
		for (const row of this.db.prepare("SELECT owner,body FROM legacy_learning_rewards ORDER BY rowid").all()) {
			const settings = rewardSettingsSchema.parse(JSON.parse(String(row.body)));
			const term = termId(this.db, String(row.owner));
			const agreement = settings.agreement;
			insertSettings.run(term, settings.theme, settings.startedAt, agreement ? agreement.title : null, agreement ? agreement.start : null, agreement ? agreement.fulfilledAt : null, settings.revision);
			for (const [theme, items] of Object.entries(settings.diorama ?? {})) for (const [itemId, placement] of Object.entries(items ?? {})) insertPlacement.run(term, theme, itemId, placement.slot, placement.facing);
		}
	}
	migrateReceipts() {
		const insert = this.db.prepare(`INSERT INTO reward_receipts(term_id,seq,evidence_id,question_key,session_id,kind,claimed_at)
      VALUES(?,?,?,?,?,?,?)`);
		for (const row of this.db.prepare("SELECT owner,question,body FROM legacy_learning_reward_receipts ORDER BY rowid").all()) {
			const receipt = legacyReceiptSchema.parse(JSON.parse(String(row.body)));
			insert.run(termId(this.db, String(row.owner)), receipt.step, receipt.evidenceId, String(row.question), receipt.sessionId, receipt.kind, receipt.at);
		}
	}
	readSettings(term) {
		const row = this.db.prepare(`SELECT theme,started_at,agreement_title,agreement_start_seq,fulfilled_at,revision
      FROM reward_settings WHERE term_id=?`).get(term);
		const placements = this.db.prepare("SELECT theme,item_id,slot,facing FROM reward_placements WHERE term_id=? ORDER BY rowid").all(term);
		const diorama = {};
		for (const placement of placements) {
			const theme = String(placement.theme);
			const items = diorama[theme] ?? {};
			items[String(placement.item_id)] = {
				slot: Number(placement.slot),
				facing: Number(placement.facing)
			};
			diorama[theme] = items;
		}
		const agreement = row && row.agreement_title !== null ? {
			title: String(row.agreement_title),
			start: Number(row.agreement_start_seq),
			fulfilledAt: row.fulfilled_at === null ? null : Number(row.fulfilled_at)
		} : null;
		const value = {
			revision: row ? Number(row.revision) : 0,
			theme: row && row.theme !== null ? row.theme : null,
			startedAt: row && row.started_at !== null ? Number(row.started_at) : null,
			agreement
		};
		if (Object.keys(diorama).length) value.diorama = diorama;
		return rewardSettingsSchema.parse(value);
	}
	writeSettings(term, settings) {
		const agreement = settings.agreement;
		this.db.prepare(`INSERT INTO reward_settings(term_id,theme,started_at,agreement_title,agreement_start_seq,fulfilled_at,revision)
      VALUES(?,?,?,?,?,?,?)
      ON CONFLICT(term_id) DO UPDATE SET theme=excluded.theme,started_at=excluded.started_at,
        agreement_title=excluded.agreement_title,agreement_start_seq=excluded.agreement_start_seq,
        fulfilled_at=excluded.fulfilled_at,revision=excluded.revision`).run(term, settings.theme, settings.startedAt, agreement ? agreement.title : null, agreement ? agreement.start : null, agreement ? agreement.fulfilledAt : null, settings.revision);
	}
	/** Only currently unlocked placements are shown; locked legacy placements stay stored but hidden. */
	visibleSettings(settings, visibleCount) {
		const diorama = {};
		for (const [theme, items] of Object.entries(settings.diorama ?? {})) {
			const ids = REWARD_THEME_ITEM_IDS[theme];
			if (!ids || !items) continue;
			const unlocked = Math.min(ids.length, Math.floor(visibleCount / 5) + 1);
			const visible = {};
			for (const [itemId, placement] of Object.entries(items)) {
				const index = ids.indexOf(itemId);
				if (index >= 0 && index < unlocked) visible[itemId] = placement;
			}
			if (Object.keys(visible).length) diorama[theme] = visible;
		}
		const value = {
			revision: settings.revision,
			theme: settings.theme,
			startedAt: settings.startedAt,
			agreement: settings.agreement ? { ...settings.agreement } : null
		};
		if (Object.keys(diorama).length) value.diorama = diorama;
		return rewardSettingsSchema.parse(value);
	}
	ledger(term) {
		return this.db.prepare("SELECT seq,evidence_id,question_key,session_id,kind,claimed_at FROM reward_receipts WHERE term_id=? ORDER BY seq").all(term).map((row) => ({
			questionKey: String(row.question_key),
			receipt: {
				evidenceId: String(row.evidence_id),
				sessionId: SessionId(String(row.session_id)),
				kind: row.kind,
				at: Number(row.claimed_at),
				step: Number(row.seq)
			}
		}));
	}
	hash(row) {
		const key = rewardQuestion(row);
		return key ? createHash("sha256").update(key).digest("hex") : null;
	}
	eligible(settings, row, now) {
		return settings.startedAt !== null && row.at !== null && row.at > settings.startedAt && row.at <= now && !!row.feedback.trim() && this.hash(row) !== null;
	}
	view(owner, evidence, allows, now, offset = 0) {
		const term = termId(this.db, owner);
		const settings = this.readSettings(term), ledger = this.ledger(term), claimed = new Set(ledger.map((row) => row.questionKey));
		const visible = ledger.filter((row) => allows(row.receipt.sessionId));
		const pending = evidence.filter((row) => {
			const key = this.hash(row);
			if (!allows(row.sessionId) || !key || claimed.has(key) || !this.eligible(settings, row, now)) return false;
			claimed.add(key);
			return true;
		});
		const evidenceById = new Map(evidence.map((item) => [item.id, item]));
		const agreement = settings.agreement;
		return {
			settings: this.visibleSettings(settings, visible.length),
			count: visible.length,
			receipts: visible.map((row, index) => ({
				...row.receipt,
				step: index + 1,
				question: evidenceById.get(row.receipt.evidenceId)?.question.slice(0, 160) ?? null
			})).reverse().slice(offset, offset + 20),
			total: visible.length,
			offset,
			pending: pending.slice(0, 10),
			pendingTotal: pending.length,
			agreementProgress: agreement ? Math.min(5, visible.filter((row) => row.receipt.step > agreement.start).length) : 0
		};
	}
	/** Re-read settings and deduplication keys under one write lock; failure leaves all tables unchanged. */
	command(owner, raw, evidence, allows, now) {
		const command = rewardCommandSchema.parse(raw);
		let result = {
			receipt: null,
			added: false
		};
		migrateTables(this.db, () => {
			const term = termId(this.db, owner);
			const settings = this.readSettings(term), ledger = this.ledger(term);
			let receipt = null, added = false;
			if (command.action === "claim") {
				const prior = ledger.find((row) => row.receipt.evidenceId === command.evidenceId);
				if (prior && allows(prior.receipt.sessionId)) receipt = prior.receipt;
				else {
					const row = evidence.find((item) => item.id === command.evidenceId && allows(item.sessionId));
					if (!row || !this.eligible(settings, row, now)) throw new Error("这次作答暂不能记录成长，请先完成新题并查看反馈");
					const question = this.hash(row), duplicate = ledger.find((item) => item.questionKey === question);
					if (duplicate) {
						if (!allows(duplicate.receipt.sessionId)) throw new Error("这道题已经记录过成长印记");
						receipt = duplicate.receipt;
					} else {
						const seq = ledger.reduce((max, item) => Math.max(max, item.receipt.step), 0) + 1;
						receipt = {
							evidenceId: row.id,
							sessionId: row.sessionId,
							kind: rewardKind(row, evidence),
							at: now,
							step: seq
						};
						this.db.prepare(`INSERT INTO reward_receipts(term_id,seq,evidence_id,question_key,session_id,kind,claimed_at)
              VALUES(?,?,?,?,?,?,?)`).run(term, seq, row.id, question, String(row.sessionId), receipt.kind, now);
						added = true;
					}
				}
			} else {
				if (command.revision !== settings.revision) throw new Error("成长探险册已更新，请刷新后核对再保存");
				if (command.action === "diorama") {
					if (!settings.theme || settings.theme !== command.theme) throw new Error("只能摆放当前已选主题的收藏品");
					const ids = REWARD_THEME_ITEM_IDS[command.theme];
					const visibleCount = ledger.filter((row) => allows(row.receipt.sessionId)).length;
					const unlocked = Math.min(ids.length, Math.floor(visibleCount / 5) + 1), slots = /* @__PURE__ */ new Set();
					for (const [itemId, placement] of Object.entries(command.placements)) {
						const itemIndex = ids.indexOf(itemId);
						if (itemIndex < 0) throw new Error("收藏品不属于当前主题");
						if (itemIndex >= unlocked) throw new Error("这件收藏品还未解锁");
						if (slots.has(placement.slot)) throw new Error("同一个生态箱槽位不能摆放两件收藏品");
						slots.add(placement.slot);
					}
					const visibleItems = new Set(ids.slice(0, unlocked));
					const existing = this.db.prepare("SELECT item_id,slot FROM reward_placements WHERE term_id=? AND theme=?").all(term, command.theme);
					for (const row of existing) if (!visibleItems.has(String(row.item_id)) && slots.has(Number(row.slot))) throw new Error("成长探险册已更新，请刷新后核对再保存");
					const remove = this.db.prepare("DELETE FROM reward_placements WHERE term_id=? AND theme=? AND item_id=?");
					for (const row of existing) if (visibleItems.has(String(row.item_id))) remove.run(term, command.theme, String(row.item_id));
					const insert = this.db.prepare("INSERT INTO reward_placements(term_id,theme,item_id,slot,facing) VALUES(?,?,?,?,?)");
					for (const [itemId, placement] of Object.entries(command.placements)) insert.run(term, command.theme, itemId, placement.slot, placement.facing);
					settings.revision++;
					this.writeSettings(term, settings);
				} else if (command.action === "theme") {
					settings.theme = command.theme;
					settings.startedAt ??= now;
					settings.revision++;
					this.writeSettings(term, settings);
				} else {
					if (!settings.theme) throw new Error("请先选择探险主题");
					if (command.action === "agreement") {
						const maxSeq = ledger.reduce((max, item) => Math.max(max, item.receipt.step), 0);
						settings.agreement = {
							title: command.title,
							start: maxSeq,
							fulfilledAt: null
						};
					} else {
						const agreement = settings.agreement;
						const progress = agreement ? ledger.filter((row) => row.receipt.step > agreement.start && allows(row.receipt.sessionId)).length : 0;
						if (!agreement || progress < 5) throw new Error("约定还在积累中，完成五个新目标后再一起安排");
						agreement.fulfilledAt ??= now;
					}
					settings.revision++;
					this.writeSettings(term, settings);
				}
			}
			if (receipt) {
				const rank = this.ledger(term).filter((row) => row.receipt.step <= receipt.step && allows(row.receipt.sessionId)).length;
				receipt = {
					...receipt,
					step: rank
				};
			}
			result = {
				receipt,
				added
			};
		});
		return result;
	}
};
//#endregion
//#region lib/types/student/profile/store.js
const schema$5 = `CREATE TABLE IF NOT EXISTS learning_profiles (
  term_id TEXT PRIMARY KEY REFERENCES terms(term_id),
  preferred_name TEXT NOT NULL DEFAULT '',
  grade_label TEXT NOT NULL DEFAULT '',
  goal TEXT NOT NULL DEFAULT '',
  progress_note TEXT NOT NULL DEFAULT '',
  revision INTEGER NOT NULL DEFAULT 0 CHECK(revision >= 0),
  updated_at INTEGER NOT NULL DEFAULT 0 CHECK(updated_at >= 0)
) STRICT;
CREATE TABLE IF NOT EXISTS profile_notes (
  term_id TEXT NOT NULL REFERENCES terms(term_id),
  note_id TEXT NOT NULL,
  text TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY(term_id, note_id)
) STRICT;
CREATE TABLE IF NOT EXISTS course_progress (
  term_id TEXT NOT NULL REFERENCES terms(term_id),
  course_id TEXT NOT NULL,
  state TEXT CHECK(state IN ('active','done')),
  opened_at INTEGER,
  synced_at INTEGER,
  open_seq INTEGER CHECK(open_seq IS NULL OR open_seq > 0),
  PRIMARY KEY(term_id, course_id)
) STRICT;
CREATE INDEX IF NOT EXISTS course_progress_recent ON course_progress(term_id, open_seq DESC);
CREATE TABLE IF NOT EXISTS lesson_progress (
  term_id TEXT NOT NULL REFERENCES terms(term_id),
  subject_id TEXT NOT NULL,
  lesson_id TEXT NOT NULL,
  directory_hash TEXT,
  state TEXT NOT NULL CHECK(state IN ('active','done')),
  completed_at INTEGER,
  PRIMARY KEY(term_id, subject_id, lesson_id),
  CHECK((state = 'done') = (completed_at IS NOT NULL))
) STRICT;
CREATE UNIQUE INDEX IF NOT EXISTS lesson_progress_one_active ON lesson_progress(term_id, subject_id) WHERE state = 'active';
CREATE TABLE IF NOT EXISTS learning_assessments (
  term_id TEXT NOT NULL REFERENCES terms(term_id),
  session_id TEXT NOT NULL,
  native_attempt_id TEXT NOT NULL,
  outcome TEXT NOT NULL CHECK(outcome IN ('correct','incorrect','unknown')),
  hint TEXT NOT NULL CHECK(hint IN ('independent','assisted','unknown')),
  reason TEXT NOT NULL,
  concept_id TEXT,
  target_id TEXT,
  PRIMARY KEY(term_id, session_id, native_attempt_id)
) STRICT;`;
const tableExists$2 = (db, table) => !!db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name=?").get(table);
const tableColumns$2 = (db, table) => db.prepare(`PRAGMA table_info(${table})`).all().map((row) => String(row.name));
function transaction$1(db, fn) {
	let result;
	migrateTables(db, () => {
		result = fn();
	});
	return result;
}
/** Preserve the revision digest of a textbook topic key; opaque legacy keys have no directory hash. */
function parseTopicKey(lessonId) {
	if (!lessonId.startsWith("[")) return null;
	try {
		const parsed = JSON.parse(lessonId);
		if (!Array.isArray(parsed) || parsed.length < 3 || parsed.length > 4) return null;
		const [bookId, directoryHash, sourceLessonId, concept = ""] = parsed;
		if (typeof bookId !== "string" || typeof directoryHash !== "string" || typeof sourceLessonId !== "string" || typeof concept !== "string") return null;
		return {
			bookId,
			directoryHash,
			sourceLessonId,
			concept
		};
	} catch {
		return null;
	}
}
/** Resolve a verified legacy lesson topic key to the canonical chapter_id and textbook subject. */
function verifiedLesson(db, topic) {
	if (topic.concept !== "" || !tableExists$2(db, "lessons") || !tableExists$2(db, "textbooks")) return null;
	const chapterId = `${topic.bookId}:${topic.sourceLessonId}`;
	const row = db.prepare(`SELECT l.chapter_id,t.subject_id FROM lessons l JOIN textbooks t ON t.book_id=l.book_id
    WHERE l.chapter_id=? AND l.book_id=?`).get(chapterId, topic.bookId);
	return row ? {
		lessonId: String(row.chapter_id),
		subject: String(row.subject_id)
	} : null;
}
/** Old completed lesson maps did not carry a subject; recover it from the active map or textbook row. */
function subjectOf$1(db, lessonId, currentLessons) {
	for (const [subject, id] of Object.entries(currentLessons)) if (id === lessonId) return subject;
	const topic = parseTopicKey(lessonId);
	if (topic && tableExists$2(db, "textbooks")) {
		const row = db.prepare("SELECT subject_id FROM textbooks WHERE book_id=?").get(topic.bookId);
		if (row) return String(row.subject_id);
	}
	return "other";
}
/** New writes store canonical chapter ids when the book lesson is verified; unknown legacy keys stay intact. */
function lessonForWrite(db, raw) {
	const topic = parseTopicKey(raw);
	if (topic) {
		const verified = verifiedLesson(db, topic);
		if (verified) return {
			lessonId: verified.lessonId,
			directoryHash: topic.directoryHash
		};
		return {
			lessonId: raw,
			directoryHash: topic.directoryHash
		};
	}
	return {
		lessonId: raw,
		directoryHash: null
	};
}
/** Rebuild the public topic-key form from a canonical chapter id plus its recorded directory digest. */
function lessonApiKey(db, lessonId, directoryHash) {
	if (lessonId.startsWith("[") || directoryHash === null) return lessonId;
	if (tableExists$2(db, "lessons")) {
		const row = db.prepare("SELECT book_id FROM lessons WHERE chapter_id=?").get(lessonId);
		if (row) {
			const bookId = String(row.book_id);
			if (lessonId.startsWith(`${bookId}:`)) return JSON.stringify([
				bookId,
				directoryHash,
				lessonId.slice(bookId.length + 1),
				""
			]);
		}
	}
	const colon = lessonId.indexOf(":");
	return colon > 0 ? JSON.stringify([
		lessonId.slice(0, colon),
		directoryHash,
		lessonId.slice(colon + 1),
		""
	]) : lessonId;
}
/** Old profile read recovered launches from opened timestamps and the last pointer. */
function recoverLegacy(profile) {
	const opened = Object.keys(profile.courseOpenedAt ?? {});
	if (profile.lastCourseId) opened.push(profile.lastCourseId);
	for (const id of opened) (profile.courseProgress ??= {})[id] ??= "active";
	return profile;
}
/** Relational learner profile, observations, course/lesson progress and native-attempt assessments. */
var LearningProfileStore = class {
	db;
	constructor(db) {
		this.db = db;
		transaction$1(db, () => this.ensure());
	}
	/** Create new tables and migrate old owner/body rows in one idempotent step. */
	ensure() {
		if (tableExists$2(this.db, "learning_profiles") && tableColumns$2(this.db, "learning_profiles").includes("owner")) this.db.exec("ALTER TABLE learning_profiles RENAME TO legacy_learning_profiles");
		if (tableExists$2(this.db, "learning_assessments") && tableColumns$2(this.db, "learning_assessments").includes("owner")) this.db.exec("ALTER TABLE learning_assessments RENAME TO legacy_learning_assessments");
		this.db.exec(schema$5);
		if (tableExists$2(this.db, "legacy_learning_profiles")) {
			this.migrateProfiles();
			this.db.exec("DROP TABLE legacy_learning_profiles");
		}
		if (tableExists$2(this.db, "legacy_learning_assessments")) {
			this.migrateAssessments();
			this.db.exec("DROP TABLE legacy_learning_assessments");
		}
	}
	migrateProfiles() {
		const insertProfile = this.db.prepare(`INSERT INTO learning_profiles(term_id,preferred_name,grade_label,goal,progress_note,revision,updated_at)
      VALUES(?,?,?,?,?,?,0)`);
		const insertNote = this.db.prepare("INSERT INTO profile_notes(term_id,note_id,text,created_at) VALUES(?,?,?,?)");
		const insertCourse = this.db.prepare("INSERT INTO course_progress(term_id,course_id,state,opened_at,synced_at,open_seq) VALUES(?,?,?,?,?,?)");
		const insertLesson = this.db.prepare(`INSERT INTO lesson_progress(term_id,subject_id,lesson_id,directory_hash,state,completed_at) VALUES(?,?,?,?,?,?)
      ON CONFLICT(term_id,subject_id,lesson_id) DO UPDATE SET directory_hash=excluded.directory_hash,state=excluded.state,completed_at=excluded.completed_at`);
		for (const row of this.db.prepare("SELECT owner,revision,body FROM legacy_learning_profiles ORDER BY revision DESC, rowid").all()) {
			const profile = recoverLegacy(personalProfileSchema.parse({
				...JSON.parse(String(row.body)),
				revision: Number(row.revision)
			}));
			const term = termId(this.db, String(row.owner));
			if (this.db.prepare("SELECT 1 FROM learning_profiles WHERE term_id=?").get(term)) {
				if (row.revision || Object.values(profile.fields).some(Boolean) || profile.notes.length || profile.lastCourseId || [
					profile.courseProgress,
					profile.courseOpenedAt,
					profile.currentLessons,
					profile.completedLessons
				].some((map) => Object.keys(map ?? {}).length)) throw new Error("同一学期存在多份学习档案，无法自动合并");
				for (const [id, at] of Object.entries(profile.courseSyncedAt ?? {})) this.db.prepare(`INSERT INTO course_progress(term_id,course_id,synced_at) VALUES(?,?,?)
            ON CONFLICT(term_id,course_id) DO UPDATE SET synced_at=max(coalesce(synced_at,0),excluded.synced_at)`).run(term, id, at);
				continue;
			}
			insertProfile.run(term, profile.fields.name, profile.fields.grade, profile.fields.goal, profile.fields.progress, Number(row.revision));
			for (const note of profile.notes) insertNote.run(term, note.id, note.text, note.at);
			const courses = /* @__PURE__ */ new Map();
			const entry = (id) => {
				let value = courses.get(id);
				if (!value) {
					value = {
						openedAt: null,
						syncedAt: null,
						openSeq: null
					};
					courses.set(id, value);
				}
				return value;
			};
			for (const [id, state] of Object.entries(profile.courseProgress ?? {})) entry(id).state = state;
			for (const [id, at] of Object.entries(profile.courseOpenedAt ?? {})) entry(id).openedAt = at;
			for (const [id, at] of Object.entries(profile.courseSyncedAt ?? {})) entry(id).syncedAt = at;
			const others = [.../* @__PURE__ */ new Set([...Object.keys(profile.courseOpenedAt ?? {}), ...profile.lastCourseId ? [profile.lastCourseId] : []])].filter((id) => id !== profile.lastCourseId).sort((a, b) => (entry(a).openedAt ?? 0) - (entry(b).openedAt ?? 0) || a.localeCompare(b));
			const sequence = profile.lastCourseId ? [...others, profile.lastCourseId] : others;
			for (const [index, id] of sequence.entries()) {
				const course = entry(id);
				course.state ??= "active";
				course.openSeq = index + 1;
			}
			if (profile.lastCourseId) entry(profile.lastCourseId);
			for (const [id, course] of courses) insertCourse.run(term, id, course.state ?? null, course.openedAt, course.syncedAt, course.openSeq);
			const currentLessons = profile.currentLessons ?? {}, completedLessons = profile.completedLessons ?? {};
			for (const [subject, lessonKey] of Object.entries(currentLessons)) {
				const topic = parseTopicKey(lessonKey), verified = topic ? verifiedLesson(this.db, topic) : null;
				const lesson = lessonForWrite(this.db, lessonKey);
				insertLesson.run(term, verified?.subject ?? subject, lesson.lessonId, lesson.directoryHash, "active", null);
			}
			for (const [lessonKey, completedAt] of Object.entries(completedLessons)) {
				const topic = parseTopicKey(lessonKey), verified = topic ? verifiedLesson(this.db, topic) : null;
				const lesson = lessonForWrite(this.db, lessonKey);
				const subject = verified?.subject ?? subjectOf$1(this.db, lessonKey, currentLessons);
				insertLesson.run(term, subject, lesson.lessonId, lesson.directoryHash, "done", completedAt);
			}
		}
	}
	migrateAssessments() {
		const insert = this.db.prepare(`INSERT INTO learning_assessments(term_id,session_id,native_attempt_id,outcome,hint,reason,concept_id,target_id)
      VALUES(?,?,?,?,?,?,?,?)`);
		for (const row of this.db.prepare("SELECT owner,session_id,attempt_id,body FROM legacy_learning_assessments ORDER BY rowid").all()) {
			const value = assessmentSchema.parse(JSON.parse(String(row.body)));
			insert.run(termId(this.db, String(row.owner)), String(row.session_id), value.attemptId, value.outcome, value.hint, value.reason, value.conceptId ?? null, value.targetId ?? null);
		}
	}
	readTerm(term) {
		const profile = this.db.prepare("SELECT preferred_name,grade_label,goal,progress_note,revision FROM learning_profiles WHERE term_id=?").get(term);
		const notes = this.db.prepare("SELECT note_id,text,created_at FROM profile_notes WHERE term_id=? ORDER BY rowid").all(term).map((row) => ({
			id: String(row.note_id),
			text: String(row.text),
			at: Number(row.created_at)
		}));
		const courses = this.db.prepare("SELECT course_id,state,opened_at,synced_at,open_seq FROM course_progress WHERE term_id=? ORDER BY rowid").all(term);
		const lessons = this.db.prepare("SELECT subject_id,lesson_id,directory_hash,state,completed_at FROM lesson_progress WHERE term_id=? ORDER BY rowid").all(term);
		const courseProgress = {}, courseOpenedAt = {}, courseSyncedAt = {};
		for (const row of courses) {
			const id = String(row.course_id);
			if (row.state === "active" || row.state === "done") courseProgress[id] = row.state;
			if (row.opened_at !== null) courseOpenedAt[id] = Number(row.opened_at);
			if (row.synced_at !== null) courseSyncedAt[id] = Number(row.synced_at);
		}
		const sorted = (map) => Object.fromEntries(Object.entries(map).sort((a, b) => b[1] - a[1]));
		const last = this.db.prepare("SELECT course_id FROM course_progress WHERE term_id=? AND open_seq IS NOT NULL ORDER BY open_seq DESC, rowid DESC LIMIT 1").get(term);
		const currentLessons = {}, completedLessons = {};
		for (const row of lessons) {
			const lessonId = lessonApiKey(this.db, String(row.lesson_id), row.directory_hash === null ? null : String(row.directory_hash));
			if (row.state === "active") currentLessons[String(row.subject_id)] = lessonId;
			else if (row.state === "done") completedLessons[lessonId] = Number(row.completed_at);
		}
		const value = {
			revision: profile ? Number(profile.revision) : 0,
			fields: profile ? {
				name: String(profile.preferred_name),
				grade: String(profile.grade_label),
				progress: String(profile.progress_note),
				goal: String(profile.goal)
			} : {
				name: "",
				grade: "",
				progress: "",
				goal: ""
			},
			notes,
			lastCourseId: last ? String(last.course_id) : null,
			...Object.keys(courseProgress).length ? { courseProgress } : {},
			...Object.keys(courseOpenedAt).length ? { courseOpenedAt: sorted(courseOpenedAt) } : {},
			...Object.keys(courseSyncedAt).length ? { courseSyncedAt: sorted(courseSyncedAt) } : {},
			...Object.keys(currentLessons).length || Object.keys(completedLessons).length ? {
				currentLessons,
				completedLessons
			} : {}
		};
		return personalProfileSchema.parse(value);
	}
	read(owner) {
		return this.readTerm(termId(this.db, owner));
	}
	/** Whether this term has an explicitly saved learner profile. */
	hasProfile(owner) {
		const term = owner.startsWith("{") ? ownerParts(owner).termId : owner;
		return !!this.db.prepare("SELECT 1 FROM learning_profiles WHERE term_id=?").get(term);
	}
	/** Increment the manual revision guard; automatic opens and result syncs never call this. */
	bumpRevision(term, fields) {
		const now = Date.now();
		const row = this.db.prepare("SELECT revision FROM learning_profiles WHERE term_id=?").get(term);
		if (row) {
			if (!(fields ? this.db.prepare("UPDATE learning_profiles SET preferred_name=?,grade_label=?,progress_note=?,goal=?,revision=revision+1,updated_at=? WHERE term_id=? AND revision=?").run(fields.name, fields.grade, fields.progress, fields.goal, now, term, Number(row.revision)) : this.db.prepare("UPDATE learning_profiles SET revision=revision+1,updated_at=? WHERE term_id=? AND revision=?").run(now, term, Number(row.revision))).changes) throw new Error("学习档案已更新，请刷新后核对草稿再保存");
			return;
		}
		if (!(fields ? this.db.prepare("INSERT INTO learning_profiles(term_id,preferred_name,grade_label,progress_note,goal,revision,updated_at) VALUES(?,?,?,?,?,1,?) ON CONFLICT(term_id) DO NOTHING").run(term, fields.name, fields.grade, fields.progress, fields.goal, now) : this.db.prepare("INSERT INTO learning_profiles(term_id,preferred_name,grade_label,progress_note,goal,revision,updated_at) VALUES(?,'','','','',1,?) ON CONFLICT(term_id) DO NOTHING").run(term, now)).changes) throw new Error("学习档案已更新，请刷新后核对草稿再保存");
	}
	command(owner, raw) {
		const command = profileCommandSchema.parse(raw);
		const term = termId(this.db, owner);
		return transaction$1(this.db, () => {
			const current = this.readTerm(term);
			if (command.action !== "note" && command.revision !== current.revision) throw new Error("学习档案已更新，请刷新后核对草稿再保存");
			if (command.action === "course-progress") {
				this.db.prepare(`INSERT INTO course_progress(term_id,course_id,state) VALUES(?,?,?)
          ON CONFLICT(term_id,course_id) DO UPDATE SET state=excluded.state`).run(term, command.id, command.state === "clear" ? null : command.state);
				this.bumpRevision(term);
				return this.readTerm(term);
			}
			if (command.action === "lesson-progress") {
				const lesson = lessonForWrite(this.db, command.id);
				if (command.state === "active") {
					this.db.prepare("DELETE FROM lesson_progress WHERE term_id=? AND subject_id=? AND state='active' AND lesson_id<>?").run(term, command.subject, lesson.lessonId);
					this.db.prepare(`INSERT INTO lesson_progress(term_id,subject_id,lesson_id,directory_hash,state,completed_at) VALUES(?,?,?,?,'active',NULL)
            ON CONFLICT(term_id,subject_id,lesson_id) DO UPDATE SET directory_hash=excluded.directory_hash,state='active',completed_at=NULL`).run(term, command.subject, lesson.lessonId, lesson.directoryHash);
				} else if (command.state === "done") this.db.prepare(`INSERT INTO lesson_progress(term_id,subject_id,lesson_id,directory_hash,state,completed_at) VALUES(?,?,?,?,'done',?)
            ON CONFLICT(term_id,subject_id,lesson_id) DO UPDATE SET directory_hash=excluded.directory_hash,state='done',completed_at=excluded.completed_at`).run(term, command.subject, lesson.lessonId, lesson.directoryHash, Date.now());
				else this.db.prepare("DELETE FROM lesson_progress WHERE term_id=? AND subject_id=? AND lesson_id IN (?,?)").run(term, command.subject, lesson.lessonId, command.id);
				this.bumpRevision(term);
				return this.readTerm(term);
			}
			if (command.action === "save") {
				this.bumpRevision(term, command.fields);
				return this.readTerm(term);
			}
			const prior = this.db.prepare("SELECT text FROM profile_notes WHERE term_id=? AND note_id=?").get(term, command.id);
			if (prior) {
				if (String(prior.text) !== command.text) throw new Error("观察记录的请求身份已用于其他内容");
				return current;
			}
			if (Number(this.db.prepare("SELECT count(*) AS count FROM profile_notes WHERE term_id=?").get(term).count) >= 500) throw new Error("观察记录已达到 500 条，请将新的补充写入近期学习目标");
			this.db.prepare("INSERT INTO profile_notes(term_id,note_id,text,created_at) VALUES(?,?,?,?)").run(term, command.id, command.text, Date.now());
			this.bumpRevision(term);
			return this.readTerm(term);
		});
	}
	/** Opening records a monotonic sequence and starts an unset/cleared course without overriding completion. */
	opened(owner, id) {
		const term = termId(this.db, owner);
		transaction$1(this.db, () => {
			const next = Number(this.db.prepare("SELECT COALESCE(MAX(open_seq),0)+1 AS next FROM course_progress WHERE term_id=?").get(term).next);
			this.db.prepare(`INSERT INTO course_progress(term_id,course_id,state,opened_at,open_seq) VALUES(?,?,'active',?,?)
        ON CONFLICT(term_id,course_id) DO UPDATE SET
          state=CASE WHEN course_progress.state IS NULL THEN 'active' ELSE course_progress.state END,
          opened_at=excluded.opened_at, open_seq=excluded.open_seq`).run(term, id, Date.now(), next);
		});
	}
	/** Syncing result metadata never activates a cleared course, marks completion or changes the revision. */
	synced(owner, id) {
		const term = termId(this.db, owner);
		this.db.prepare(`INSERT INTO course_progress(term_id,course_id,synced_at) VALUES(?,?,?)
      ON CONFLICT(term_id,course_id) DO UPDATE SET synced_at=excluded.synced_at`).run(term, id, Date.now());
	}
	assessmentFromRow(row) {
		return assessmentSchema.parse({
			attemptId: String(row.native_attempt_id),
			outcome: row.outcome,
			hint: row.hint,
			reason: String(row.reason),
			...row.concept_id !== null ? { conceptId: String(row.concept_id) } : {},
			...row.target_id !== null ? { targetId: String(row.target_id) } : {}
		});
	}
	assess(owner, sessionId, raw) {
		const assessment = assessmentSchema.parse(raw);
		const term = termId(this.db, owner);
		transaction$1(this.db, () => {
			const prior = this.db.prepare(`SELECT native_attempt_id,outcome,hint,reason,concept_id,target_id FROM learning_assessments
        WHERE term_id=? AND session_id=? AND native_attempt_id=?`).get(term, sessionId, assessment.attemptId);
			if (prior) {
				const saved = this.assessmentFromRow(prior);
				if (saved.outcome !== assessment.outcome || saved.hint !== assessment.hint || saved.reason !== assessment.reason || saved.conceptId !== assessment.conceptId || saved.targetId !== assessment.targetId) throw new Error("This attempt already has an assessment; retain the original and evaluate a new attempt.");
				return;
			}
			this.db.prepare(`INSERT INTO learning_assessments(term_id,session_id,native_attempt_id,outcome,hint,reason,concept_id,target_id)
        VALUES(?,?,?,?,?,?,?,?)`).run(term, sessionId, assessment.attemptId, assessment.outcome, assessment.hint, assessment.reason, assessment.conceptId ?? null, assessment.targetId ?? null);
		});
	}
	assessment(owner, sessionId, attemptId) {
		const term = termId(this.db, owner);
		const row = this.db.prepare(`SELECT native_attempt_id,outcome,hint,reason,concept_id,target_id FROM learning_assessments
      WHERE term_id=? AND session_id=? AND native_attempt_id=?`).get(term, sessionId, attemptId);
		return row ? this.assessmentFromRow(row) : void 0;
	}
	assessmentsForSession(owner, sessionId) {
		const term = termId(this.db, owner), map = /* @__PURE__ */ new Map();
		const rows = this.db.prepare(`SELECT native_attempt_id,outcome,hint,reason,concept_id,target_id FROM learning_assessments
      WHERE term_id=? AND session_id=? ORDER BY rowid`).all(term, sessionId);
		for (const row of rows) map.set(String(row.native_attempt_id), this.assessmentFromRow(row));
		return map;
	}
};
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
//#region lib/types/student/knowledge/audio-tables.js
const hash$8 = (value) => createHash("sha256").update(value).digest("hex");
/** Stable file identity follows the existing protected-file convention. */
const fileKey = (path) => hash$8(path);
const audioTables = `
CREATE TABLE IF NOT EXISTS textbook_audio(
  audio_id TEXT PRIMARY KEY,
  lesson_id TEXT NOT NULL,
  file_id TEXT NOT NULL REFERENCES files(file_id),
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  filename TEXT NOT NULL,
  duration_seconds REAL NOT NULL,
  created_at INTEGER NOT NULL,
  retired_at INTEGER,
  book_id TEXT GENERATED ALWAYS AS (substr(lesson_id, 1, instr(lesson_id, ':') - 1)) VIRTUAL
) STRICT;
CREATE INDEX IF NOT EXISTS textbook_audio_book ON textbook_audio(book_id);
CREATE TABLE IF NOT EXISTS audio_pages(
  audio_id TEXT NOT NULL REFERENCES textbook_audio(audio_id),
  position INTEGER NOT NULL,
  page_id TEXT NOT NULL,
  PRIMARY KEY(audio_id, position)
) STRICT;
CREATE TABLE IF NOT EXISTS learning_transcripts(
  audio_id TEXT NOT NULL,
  revision INTEGER NOT NULL CHECK(revision > 0),
  source_sha256 TEXT NOT NULL,
  state TEXT NOT NULL CHECK(state IN ('draft', 'reviewed', 'stale')),
  reviewed_at INTEGER,
  duration_seconds REAL NOT NULL,
  PRIMARY KEY(audio_id, revision)
) STRICT;
CREATE TABLE IF NOT EXISTS transcript_segments(
  audio_id TEXT NOT NULL,
  revision INTEGER NOT NULL,
  segment_id TEXT NOT NULL,
  position INTEGER NOT NULL,
  start_seconds REAL NOT NULL,
  end_seconds REAL NOT NULL,
  text TEXT NOT NULL,
  note TEXT,
  words_declared INTEGER NOT NULL DEFAULT 0 CHECK(words_declared IN (0, 1)),
  PRIMARY KEY(audio_id, revision, segment_id),
  UNIQUE(audio_id, revision, position),
  FOREIGN KEY(audio_id, revision) REFERENCES learning_transcripts(audio_id, revision) ON DELETE CASCADE
) STRICT;
CREATE TABLE IF NOT EXISTS transcript_words(
  audio_id TEXT NOT NULL,
  revision INTEGER NOT NULL,
  segment_id TEXT NOT NULL,
  position INTEGER NOT NULL,
  start_seconds REAL NOT NULL,
  end_seconds REAL NOT NULL,
  text TEXT NOT NULL,
  PRIMARY KEY(audio_id, revision, segment_id, position),
  FOREIGN KEY(audio_id, revision, segment_id) REFERENCES transcript_segments(audio_id, revision, segment_id) ON DELETE CASCADE
) STRICT;
CREATE TABLE IF NOT EXISTS learning_receipts(
  id TEXT PRIMARY KEY,
  hash TEXT NOT NULL,
  result TEXT NOT NULL
) STRICT;`;
/** Shared projection used by library listings and course audio references. */
const audioColumns = `a.audio_id,a.lesson_id,a.title,a.description,a.filename,a.duration_seconds,a.created_at,
  f.relative_path,f.sha256,f.byte_length,f.media_type`;
function lessonAudioFromRow(db, row) {
	const lesson = String(row.lesson_id), split = lesson.indexOf(":");
	const bookId = split > 0 ? lesson.slice(0, split) : lesson;
	const lessonId = split > 0 ? lesson.slice(split + 1) : "";
	const pageIds = db.prepare("SELECT page_id FROM audio_pages WHERE audio_id=? ORDER BY position").all(String(row.audio_id)).map((item) => String(item.page_id));
	return lessonAudioSchema.parse({
		id: String(row.audio_id),
		bookId,
		lessonId,
		pageIds,
		title: String(row.title),
		description: String(row.description),
		filename: String(row.filename),
		path: String(row.relative_path),
		sha256: String(row.sha256),
		mediaType: String(row.media_type),
		byteLength: Number(row.byte_length),
		duration: Number(row.duration_seconds),
		createdAt: Number(row.created_at)
	});
}
/** Register a retained file row from metadata alone, used when migrating originals without workspace access. */
function registerFileMetadata(db, file) {
	const id = fileKey(file.path);
	db.prepare("INSERT OR IGNORE INTO files(file_id,relative_path,sha256,byte_length,media_type,created_at) VALUES(?,?,?,?,?,?)").run(id, file.path, file.sha256, file.byteLength, file.mediaType, file.createdAt);
	return id;
}
function saveTranscriptRows(db, value) {
	db.prepare("INSERT INTO learning_transcripts(audio_id,revision,source_sha256,state,reviewed_at,duration_seconds) VALUES(?,?,?,?,?,?)").run(value.audioId, value.revision, value.sha256, value.state, value.reviewedAt, value.duration);
	const segment = db.prepare(`INSERT INTO transcript_segments(audio_id,revision,segment_id,position,start_seconds,end_seconds,text,note,words_declared)
    VALUES(?,?,?,?,?,?,?,?,?)`);
	const word = db.prepare("INSERT INTO transcript_words(audio_id,revision,segment_id,position,start_seconds,end_seconds,text) VALUES(?,?,?,?,?,?,?)");
	value.segments.forEach((item, index) => {
		segment.run(value.audioId, value.revision, item.id, index, item.start, item.end, item.text, item.note ?? null, item.words === void 0 ? 0 : 1);
		item.words?.forEach((entry, position) => word.run(value.audioId, value.revision, item.id, position, entry.start, entry.end, entry.text));
	});
}
function readTranscriptRows(db, audioId, revision) {
	const row = db.prepare("SELECT * FROM learning_transcripts WHERE audio_id=? AND revision=?").get(audioId, revision);
	if (!row) return void 0;
	const words = db.prepare("SELECT start_seconds,end_seconds,text FROM transcript_words WHERE audio_id=? AND revision=? AND segment_id=? ORDER BY position");
	const segments = db.prepare("SELECT * FROM transcript_segments WHERE audio_id=? AND revision=? ORDER BY position").all(audioId, revision).map((item) => {
		const list = words.all(audioId, revision, String(item.segment_id));
		return {
			id: String(item.segment_id),
			start: Number(item.start_seconds),
			end: Number(item.end_seconds),
			text: String(item.text),
			...item.note !== null && { note: String(item.note) },
			...Number(item.words_declared) || list.length ? { words: list.map((entry) => ({
				start: Number(entry.start_seconds),
				end: Number(entry.end_seconds),
				text: String(entry.text)
			})) } : {}
		};
	});
	return transcriptSchema.parse({
		audioId: String(row.audio_id),
		sha256: String(row.source_sha256),
		revision: Number(row.revision),
		duration: Number(row.duration_seconds),
		state: String(row.state),
		segments,
		reviewedAt: row.reviewed_at === null ? null : Number(row.reviewed_at)
	});
}
function latestTranscriptRevision(db, audioId) {
	const row = db.prepare("SELECT revision FROM learning_transcripts WHERE audio_id=? ORDER BY revision DESC LIMIT 1").get(audioId);
	return row ? Number(row.revision) : void 0;
}
function insertLegacyAudio(db, row) {
	const value = lessonAudioSchema.parse(JSON.parse(String(row.body)));
	const fileId = registerFileMetadata(db, {
		path: value.path,
		sha256: value.sha256,
		byteLength: value.byteLength,
		mediaType: value.mediaType,
		createdAt: value.createdAt
	});
	db.prepare("INSERT INTO textbook_audio(audio_id,lesson_id,file_id,title,description,filename,duration_seconds,created_at) VALUES(?,?,?,?,?,?,?,?)").run(value.id, `${value.bookId}:${value.lessonId}`, fileId, value.title, value.description, value.filename, value.duration, value.createdAt);
	value.pageIds.forEach((pageId, index) => db.prepare("INSERT INTO audio_pages VALUES(?,?,?)").run(value.id, index, pageId));
}
/** Convert legacy full-transcript receipts into immutable revision references when the revision survived migration. */
function convertReceipts(db) {
	if (!db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='learning_receipts'").get()) return;
	for (const row of db.prepare("SELECT id,result FROM learning_receipts").all()) {
		let parsed;
		try {
			parsed = JSON.parse(String(row.result));
		} catch {
			continue;
		}
		if (!parsed || typeof parsed !== "object" || !("segments" in parsed)) continue;
		const audioId = parsed.audioId, revision = parsed.revision;
		if (typeof audioId !== "string" || typeof revision !== "number" || !Number.isInteger(revision)) continue;
		if (!db.prepare("SELECT 1 FROM learning_transcripts WHERE audio_id=? AND revision=?").get(audioId, revision)) continue;
		db.prepare("UPDATE learning_receipts SET result=? WHERE id=?").run(JSON.stringify({
			audioId,
			revision
		}), String(row.id));
	}
}
/** Create the relational audio tables and migrate legacy JSON bodies in place. */
function ensureAudioTables(db) {
	migrateTables(db, () => {
		const columns = (table) => db.prepare(`PRAGMA table_info(${table})`).all().map((row) => String(row.name));
		const audio = columns("textbook_audio"), transcripts = columns("learning_transcripts");
		const legacyAudio = audio.length > 0 && !audio.includes("audio_id");
		const legacyTranscripts = transcripts.length > 0 && !transcripts.includes("audio_id");
		if (!legacyAudio && !legacyTranscripts) {
			db.exec(audioTables);
			convertReceipts(db);
			return;
		}
		const oldAudio = legacyAudio ? db.prepare("SELECT * FROM textbook_audio ORDER BY rowid").all() : [];
		const oldTranscripts = legacyTranscripts ? db.prepare("SELECT * FROM learning_transcripts ORDER BY rowid").all() : [];
		if (legacyAudio) db.exec("DROP TABLE IF EXISTS audio_pages; DROP TABLE IF EXISTS textbook_audio;");
		if (legacyTranscripts) db.exec("DROP TABLE IF EXISTS transcript_words; DROP TABLE IF EXISTS transcript_segments; DROP TABLE IF EXISTS learning_transcripts;");
		db.exec(audioTables);
		for (const row of oldAudio) insertLegacyAudio(db, row);
		for (const row of oldTranscripts) saveTranscriptRows(db, transcriptSchema.parse(JSON.parse(String(row.body))));
		convertReceipts(db);
	});
}
//#endregion
//#region lib/types/student/records/course-files.js
/** Contained workspace files for saved course source material and submitted page images. */
function segments(path) {
	const parts = path.split("/");
	if (!parts.length || parts.some((part) => !part || part === "." || part === ".." || part.includes("\\") || part.includes(":") || part.includes("\0"))) throw new Error("Invalid material path.");
	return parts;
}
/** Write one protected material file without following symbolic links or replacing unrelated content. */
function writeMaterialFile(workspace, path, bytes) {
	const parts = segments(path);
	let directory = realpathSync(workspace);
	for (const part of parts.slice(0, -1)) {
		directory = join(directory, part);
		try {
			mkdirSync(directory);
		} catch (error) {
			if (!(error instanceof Error && "code" in error && error.code === "EEXIST")) throw error;
		}
		const stat = lstatSync(directory);
		if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error("Material directory must be inside the current workspace.");
	}
	const target = join(directory, parts.at(-1));
	let prior;
	try {
		prior = lstatSync(target);
	} catch (error) {
		if (!(error instanceof Error && "code" in error && error.code === "ENOENT")) throw error;
	}
	if (prior) {
		if (prior.isSymbolicLink() || !prior.isFile()) throw new Error("Material path must be a regular file.");
		if (prior.size === bytes.length && readFileSync(target).equals(bytes)) return;
		throw new Error("Course material already exists with different contents.");
	}
	const temporary = join(directory, randomUUID() + ".tmp");
	writeFileSync(temporary, bytes, {
		flag: "wx",
		mode: 384
	});
	try {
		linkSync(temporary, target);
	} finally {
		unlinkSync(temporary);
	}
}
//#endregion
//#region lib/types/student/records/textbook-metadata.js
const schema$4 = `CREATE TABLE IF NOT EXISTS textbook_organization (
  book_id TEXT PRIMARY KEY REFERENCES textbooks ON DELETE CASCADE,
  request_key TEXT NOT NULL, state TEXT NOT NULL, attempts INTEGER NOT NULL,
  session_id TEXT NOT NULL, message TEXT NOT NULL, retry_at INTEGER
) STRICT;
CREATE TABLE IF NOT EXISTS textbook_page_originals (
  page_id TEXT PRIMARY KEY REFERENCES pages ON DELETE CASCADE,
  relative_path TEXT NOT NULL, sha256 TEXT NOT NULL CHECK(length(sha256)=64),
  media_type TEXT NOT NULL CHECK(media_type IN ('image/jpeg','image/png','image/webp')),
  width INTEGER NOT NULL CHECK(width>0), height INTEGER NOT NULL CHECK(height>0)
) STRICT;
CREATE TABLE IF NOT EXISTS textbook_page_selection (
  page_id TEXT PRIMARY KEY REFERENCES pages ON DELETE CASCADE,
  source TEXT NOT NULL CHECK(source IN ('automatic','manual')), reason TEXT NOT NULL, replacement_id TEXT
) STRICT;
CREATE TABLE IF NOT EXISTS textbook_page_tasks (
  page_id TEXT PRIMARY KEY REFERENCES pages ON DELETE CASCADE,
  request_id TEXT NOT NULL, provider TEXT NOT NULL, model TEXT NOT NULL,
  session_id TEXT, started_at INTEGER, attempts INTEGER, retry_at INTEGER,
  correction_attempt INTEGER, correction_feedback TEXT,
  CHECK((correction_attempt IS NULL) = (correction_feedback IS NULL))
) STRICT;
CREATE TABLE IF NOT EXISTS textbook_page_content (
  page_id TEXT NOT NULL REFERENCES pages ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK(kind IN ('content','candidate')),
  path TEXT NOT NULL, source TEXT NOT NULL CHECK(source IN ('agent','manual')),
  published_path TEXT GENERATED ALWAYS AS (CASE WHEN kind='content' THEN path END) VIRTUAL REFERENCES files(relative_path),
  PRIMARY KEY(page_id,kind)
) STRICT;
CREATE TABLE IF NOT EXISTS textbook_page_issues (
  page_id TEXT NOT NULL, kind TEXT NOT NULL, position INTEGER NOT NULL,
  issue TEXT NOT NULL, PRIMARY KEY(page_id,kind,position),
  FOREIGN KEY(page_id,kind) REFERENCES textbook_page_content ON DELETE CASCADE
) STRICT;
CREATE TABLE IF NOT EXISTS page_assets (
  page_id TEXT NOT NULL, kind TEXT NOT NULL, position INTEGER NOT NULL,
  path TEXT NOT NULL, left_px INTEGER NOT NULL CHECK(left_px>=0), top_px INTEGER NOT NULL CHECK(top_px>=0),
  width INTEGER NOT NULL CHECK(width>0), height INTEGER NOT NULL CHECK(height>0),
  published_path TEXT GENERATED ALWAYS AS (CASE WHEN kind='content' THEN path END) VIRTUAL REFERENCES files(relative_path),
  PRIMARY KEY(page_id,kind,position),
  FOREIGN KEY(page_id,kind) REFERENCES textbook_page_content ON DELETE CASCADE
) STRICT;`;
/** Convert the old metadata columns and file references without consulting the workspace. */
function ensureTextbookMetadata(db) {
	if (db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='textbook_page_content'").get()) return;
	migrateTables(db, () => {
		const legacy = db.prepare("SELECT 1 FROM pragma_table_info('pages') WHERE name='metadata_json'").get();
		if (legacy) db.exec("ALTER TABLE page_assets RENAME TO legacy_page_assets");
		db.exec(schema$4);
		if (!legacy) return;
		db.exec(`ALTER TABLE textbooks ADD COLUMN enabled INTEGER CHECK(enabled IN (0,1));
      ALTER TABLE textbooks ADD COLUMN confirmed_at INTEGER;
      UPDATE textbooks SET enabled=json_extract(metadata_json,'$.enabled'), confirmed_at=json_extract(metadata_json,'$.confirmedAt');
      DROP TRIGGER page_revision;
      ALTER TABLE pages ADD COLUMN status TEXT NOT NULL DEFAULT 'received' CHECK(status IN ('received','queued','parsing','review','confirmed','failed'));
      ALTER TABLE pages ADD COLUMN updated_at INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE pages ADD COLUMN error TEXT;
      UPDATE pages SET status=json_extract(metadata_json,'$.status'),updated_at=json_extract(metadata_json,'$.updatedAt'),error=json_extract(metadata_json,'$.error');`);
		for (const row of db.prepare("SELECT * FROM textbooks").all()) saveOrganization(db, bookSchema.parse({
			...JSON.parse(String(row.metadata_json)),
			format: 1,
			id: row.book_id,
			title: row.title,
			subject: row.subject_id,
			expectedPages: row.expected_pages,
			revision: row.row_revision
		}));
		for (const row of db.prepare(`SELECT p.*,f.relative_path,f.sha256,f.media_type FROM pages p LEFT JOIN files f ON f.file_id=p.original_file_id`).all()) savePageMetadata(db, pageSchema$1.parse({
			...JSON.parse(String(row.metadata_json)),
			format: 1,
			id: row.page_id,
			bookId: row.book_id,
			position: row.position,
			printedPage: row.printed_page,
			original: row.relative_path,
			sha256: row.sha256,
			mediaType: row.media_type,
			revision: row.row_revision,
			excluded: !!row.excluded,
			duplicateOf: row.duplicate_of ?? void 0
		}));
		db.exec(`DROP TABLE legacy_page_assets;
      ALTER TABLE textbooks DROP COLUMN metadata_json;
      DROP TRIGGER page_file_type;
      ALTER TABLE pages DROP COLUMN original_file_id;
      ALTER TABLE pages DROP COLUMN metadata_json;
      CREATE TRIGGER page_revision BEFORE UPDATE ON pages
      WHEN NEW.page_id IS NOT OLD.page_id OR NEW.book_id IS NOT OLD.book_id OR
        (OLD.markdown_file_id IS NOT NULL AND NEW.markdown_file_id IS NOT OLD.markdown_file_id) OR NEW.row_revision <> OLD.row_revision + 1
      BEGIN SELECT RAISE(ABORT, 'Keep page identity and increment its row revision'); END;`);
	});
}
/** Replace an optional organization task in the same transaction as the book. */
function saveOrganization(db, book) {
	const o = book.organization;
	db.prepare("DELETE FROM textbook_organization WHERE book_id=?").run(book.id);
	if (o) db.prepare("INSERT INTO textbook_organization VALUES(?,?,?,?,?,?,?)").run(book.id, o.key, o.state, o.attempts, o.sessionId, o.message, o.retryAt ?? null);
}
/** Project one book and its current organization task. */
function readBook$1(db, id) {
	const b = db.prepare("SELECT * FROM textbooks WHERE book_id=?").get(id);
	if (!b) return;
	const o = db.prepare("SELECT * FROM textbook_organization WHERE book_id=?").get(id);
	return bookSchema.parse({
		format: 1,
		id,
		title: b.title,
		subject: b.subject_id,
		expectedPages: b.expected_pages,
		revision: b.row_revision,
		...b.grade != null && { grade: b.grade },
		...b.semester != null && { semester: b.semester },
		...b.enabled !== null && { enabled: !!b.enabled },
		...b.confirmed_at !== null && { confirmedAt: b.confirmed_at },
		...o && { organization: {
			key: o.request_key,
			state: o.state,
			attempts: o.attempts,
			sessionId: o.session_id,
			message: o.message,
			retryAt: o.retry_at ?? void 0
		} }
	});
}
/** Retain the original upload descriptor separately from mutable proofreading data. */
function savePageMetadata(db, page) {
	const { id, selection, job } = page;
	if (page.original) db.prepare("INSERT INTO textbook_page_originals VALUES(?,?,?,?,?,?) ON CONFLICT(page_id) DO NOTHING").run(id, page.original, page.sha256, page.mediaType, page.width, page.height);
	db.prepare("DELETE FROM textbook_page_selection WHERE page_id=?").run(id);
	if (selection) db.prepare("INSERT INTO textbook_page_selection VALUES(?,?,?,?)").run(id, selection.source, selection.reason, selection.replacementId ?? null);
	db.prepare("DELETE FROM textbook_page_tasks WHERE page_id=?").run(id);
	if (job) db.prepare("INSERT INTO textbook_page_tasks VALUES(?,?,?,?,?,?,?,?,?,?)").run(id, job.id, job.model.provider, job.model.model, job.sessionId ?? null, job.startedAt ?? null, job.attempts ?? null, job.retryAt ?? null, job.correction?.attempt ?? null, job.correction?.feedback ?? null);
	db.prepare("DELETE FROM textbook_page_content WHERE page_id=?").run(id);
	for (const kind of ["content", "candidate"]) {
		const content = page[kind];
		if (!content) continue;
		db.prepare("INSERT INTO textbook_page_content VALUES(?,?,?,?)").run(id, kind, content.path, content.source);
		const issue = db.prepare("INSERT INTO textbook_page_issues VALUES(?,?,?,?)");
		content.issues.forEach((message, i) => issue.run(id, kind, i, message));
		const asset = db.prepare("INSERT INTO page_assets VALUES(?,?,?,?,?,?,?,?)");
		content.assets.forEach((a, i) => asset.run(id, kind, i, a.path, a.left, a.top, a.width, a.height));
	}
}
/** Assemble editable page data without reading the original image. */
function readTextbookPage(db, bookId, id) {
	const p = db.prepare("SELECT * FROM pages WHERE book_id=? AND page_id=?").get(bookId, id);
	if (!p) return;
	const original = db.prepare("SELECT * FROM textbook_page_originals WHERE page_id=?").get(id);
	const selection = db.prepare("SELECT * FROM textbook_page_selection WHERE page_id=?").get(id);
	const job = db.prepare("SELECT * FROM textbook_page_tasks WHERE page_id=?").get(id);
	const contents = db.prepare("SELECT * FROM textbook_page_content WHERE page_id=?").all(id);
	const assets = db.prepare("SELECT * FROM page_assets WHERE page_id=? ORDER BY position").all(id);
	const issues = db.prepare("SELECT * FROM textbook_page_issues WHERE page_id=? ORDER BY position").all(id);
	return pageSchema$1.parse({
		format: 1,
		id,
		bookId,
		position: p.position,
		printedPage: p.printed_page,
		status: p.status,
		updatedAt: p.updated_at,
		original: original?.relative_path ?? "",
		sha256: original?.sha256 ?? "",
		mediaType: original?.media_type ?? "",
		width: original?.width ?? 0,
		height: original?.height ?? 0,
		revision: p.row_revision,
		excluded: !!p.excluded,
		...p.duplicate_of && { duplicateOf: p.duplicate_of },
		...p.error !== null && { error: p.error },
		...selection && { selection: {
			source: selection.source,
			reason: selection.reason,
			replacementId: selection.replacement_id ?? void 0
		} },
		...job && { job: {
			id: job.request_id,
			model: {
				provider: job.provider,
				model: job.model
			},
			sessionId: job.session_id ?? void 0,
			startedAt: job.started_at ?? void 0,
			attempts: job.attempts ?? void 0,
			retryAt: job.retry_at ?? void 0,
			...job.correction_attempt !== null && { correction: {
				attempt: job.correction_attempt,
				feedback: job.correction_feedback
			} }
		} },
		...Object.fromEntries(contents.map((c) => [c.kind, {
			path: c.path,
			source: c.source,
			assets: assets.filter((a) => a.kind === c.kind).map((a) => ({
				path: a.path,
				left: a.left_px,
				top: a.top_px,
				width: a.width,
				height: a.height
			})),
			issues: issues.filter((i) => i.kind === c.kind).map((i) => i.issue)
		}]))
	});
}
//#endregion
//#region lib/types/student/records/legacy-directory.js
/** Decode the previous relational layout during upgrade only. */
function readV3Directory(db, bookId, indexHash) {
	const key = [bookId, indexHash];
	const row = db.prepare("SELECT * FROM textbook_directory_versions WHERE book_id=? AND index_hash=?").get(...key);
	if (!row) return;
	const requests = db.prepare("SELECT kind,digest FROM textbook_directory_requests WHERE book_id=? AND index_hash=? ORDER BY ordinal").all(...key);
	const lessons = /* @__PURE__ */ new Map();
	for (const l of db.prepare("SELECT * FROM textbook_lessons WHERE book_id=? AND index_hash=? ORDER BY ordinal").all(...key)) {
		const id = String(l.lesson_id);
		lessons.set(id, {
			id,
			unit: String(l.unit),
			title: String(l.title),
			supplemental: !!l.supplemental,
			pageIds: []
		});
	}
	const pages = db.prepare("SELECT * FROM textbook_directory_pages WHERE book_id=? AND index_hash=? ORDER BY position").all(...key).map((p) => {
		lessons.get(String(p.lesson_id)).pageIds.push(String(p.page_id));
		return {
			id: p.page_id,
			sha256: p.archived_photo_hash,
			contentSha256: p.content_hash,
			contentPath: p.content_path,
			position: p.position
		};
	});
	const concepts = /* @__PURE__ */ new Map();
	for (const c of db.prepare("SELECT * FROM textbook_concept_versions WHERE book_id=? AND index_hash=? ORDER BY ordinal").all(...key)) {
		const id = String(c.concept_id);
		concepts.set(id, {
			id,
			name: String(c.name),
			definition: String(c.definition),
			example: String(c.example),
			foundation: String(c.foundation),
			sources: [],
			related: []
		});
	}
	for (const s of db.prepare("SELECT * FROM textbook_concept_source_order WHERE book_id=? AND index_hash=? ORDER BY concept_id,ordinal").all(...key)) concepts.get(String(s.concept_id)).sources.push({
		lessonId: String(s.lesson_id),
		pageId: String(s.page_id)
	});
	for (const r of db.prepare("SELECT * FROM textbook_concept_relations WHERE book_id=? AND index_hash=? ORDER BY concept_id,ordinal").all(...key)) concepts.get(String(r.concept_id)).related.push(String(r.related_id));
	return knowledgeIndexSchema.parse({
		format: 1,
		bookId,
		pages,
		lessons: [...lessons.values()],
		concepts: [...concepts.values()],
		review: {
			model: row.model,
			candidateSha256: indexHash,
			at: row.reviewed_at,
			minimumScore: row.minimum_score,
			threshold: row.threshold,
			requests: requests.filter((r) => r.kind === "request").map((r) => r.digest),
			...row.uncontested_minimum_score !== null ? {
				uncontestedMinimumScore: row.uncontested_minimum_score,
				adjudications: requests.filter((r) => r.kind === "adjudication").map((r) => r.digest)
			} : {}
		}
	});
}
/** Keep only the outgoing content needed to resolve existing references during this transaction. */
function legacyReferences(db) {
	const has = (table) => db.prepare("SELECT 1 FROM sqlite_schema WHERE name=?").get(table);
	const result = [];
	if (!has("workbook_catalog_history") && !has("textbook_directory_versions")) return result;
	const used = /* @__PURE__ */ new Set();
	const collect = (sql) => {
		for (const row of db.prepare(sql).all()) if (row.digest) used.add(JSON.stringify([row.book, row.digest]));
	};
	if (has("workbook_pages")) collect(db.prepare("SELECT 1 FROM pragma_table_info('workbook_pages') WHERE name='body'").get() ? "SELECT DISTINCT json_extract(w.body,'$.bookId') book,json_extract(p.body,'$.indexHash') digest FROM workbook_pages p JOIN workbooks w ON p.workbook=w.id" : "SELECT DISTINCT w.book_id book,p.index_hash digest FROM workbook_pages p JOIN workbooks w ON p.workbook=w.id");
	if (has("mistake_links")) collect("SELECT DISTINCT bookId book,indexSha256 digest FROM mistake_links");
	else if (has("mistake_current")) collect("SELECT DISTINCT json_extract(l.value,'$.bookId') book,json_extract(l.value,'$.indexSha256') digest FROM mistake_current m,json_each(m.body,'$.links') l");
	if (has("workbook_catalog_history")) {
		for (const row of db.prepare("SELECT * FROM workbook_catalog_history").all()) {
			if (!used.has(JSON.stringify([row.book_id, row.index_hash]))) continue;
			const index = knowledgeIndexSchema.parse(JSON.parse(String(row.index_json)));
			if (index.bookId !== row.book_id || index.review.candidateSha256 !== row.index_hash) throw new Error("Invalid historical textbook reference");
			result.push(index);
		}
		db.exec("DROP TABLE workbook_catalog_history");
	}
	if (has("textbook_directory_versions")) for (const row of db.prepare("SELECT book_id,index_hash FROM textbook_directory_versions JOIN books USING(book_id) WHERE index_hash<>directory_hash").all()) {
		if (!used.has(JSON.stringify([row.book_id, row.index_hash]))) continue;
		const index = readV3Directory(db, String(row.book_id), String(row.index_hash));
		if (index) result.push(index);
	}
	return result;
}
//#endregion
//#region lib/types/student/records/directory.js
const tables$3 = `CREATE TABLE IF NOT EXISTS units (
  unit_id INTEGER PRIMARY KEY, book_id TEXT NOT NULL REFERENCES textbooks(book_id), title TEXT NOT NULL,
  position INTEGER NOT NULL, UNIQUE(book_id,title), UNIQUE(book_id,unit_id)
) STRICT;
CREATE TABLE textbook_reviews (
  book_id TEXT PRIMARY KEY REFERENCES textbooks(book_id), model TEXT NOT NULL, reviewed_at TEXT NOT NULL,
  minimum_score REAL NOT NULL, threshold REAL NOT NULL, uncontested_minimum_score REAL
) STRICT;
CREATE TABLE textbook_review_requests (
  book_id TEXT NOT NULL REFERENCES textbook_reviews, kind TEXT NOT NULL CHECK(kind IN ('request','adjudication')),
  ordinal INTEGER NOT NULL, digest TEXT NOT NULL, PRIMARY KEY(book_id,kind,ordinal)
) STRICT;
CREATE TABLE textbook_review_pages (
  book_id TEXT NOT NULL REFERENCES textbook_reviews, page_id TEXT NOT NULL, position INTEGER NOT NULL,
  content_path TEXT NOT NULL, content_hash TEXT NOT NULL, archived_photo_hash TEXT NOT NULL,
  PRIMARY KEY(book_id,page_id), UNIQUE(book_id,position),
  FOREIGN KEY(book_id,page_id) REFERENCES pages(book_id,page_id)
) STRICT;
CREATE UNIQUE INDEX chapter_source ON chapter_pages(book_id,chapter_id,page_id);
CREATE TABLE textbook_concepts (
  book_id TEXT NOT NULL REFERENCES textbooks(book_id), concept_id TEXT NOT NULL, ordinal INTEGER NOT NULL,
  name TEXT NOT NULL, definition TEXT NOT NULL, example TEXT NOT NULL, foundation TEXT NOT NULL, retired_at INTEGER,
  PRIMARY KEY(book_id,concept_id)
) STRICT;
CREATE TABLE textbook_concept_sources (
  book_id TEXT NOT NULL, concept_id TEXT NOT NULL, ordinal INTEGER NOT NULL, chapter_id TEXT NOT NULL, page_id TEXT NOT NULL,
  PRIMARY KEY(book_id,concept_id,ordinal),
  FOREIGN KEY(book_id,concept_id) REFERENCES textbook_concepts,
  FOREIGN KEY(book_id,chapter_id,page_id) REFERENCES chapter_pages(book_id,chapter_id,page_id)
) STRICT;
CREATE TABLE textbook_concept_relations (
  book_id TEXT NOT NULL, concept_id TEXT NOT NULL, ordinal INTEGER NOT NULL, related_id TEXT NOT NULL CHECK(related_id<>concept_id),
  PRIMARY KEY(book_id,concept_id,ordinal), UNIQUE(book_id,concept_id,related_id),
  FOREIGN KEY(book_id,concept_id) REFERENCES textbook_concepts,
  FOREIGN KEY(book_id,related_id) REFERENCES textbook_concepts
) STRICT;`;
/** Collapse legacy snapshots to the reviewed content of each book in the upgrade transaction. */
function ensureDirectories(db) {
	const exists = (table) => db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name=?").get(table);
	if (exists("textbook_reviews")) return;
	migrateTables(db, () => {
		if (exists("textbook_reviews")) return;
		const indexes = [];
		if (exists("textbook_directory_versions")) {
			for (const b of db.prepare("SELECT book_id,directory_hash FROM textbooks WHERE directory_hash IS NOT NULL").all()) {
				const index = readV3Directory(db, String(b.book_id), String(b.directory_hash));
				if (!index) throw new Error("Missing published textbook content");
				indexes.push(index);
			}
			db.exec(`CREATE TEMP TABLE previous_points AS SELECT DISTINCT owner,book_id,concept_id,knowledge_point_id
        FROM textbook_knowledge_point_sources JOIN textbooks USING(book_id) WHERE index_hash=directory_hash;
        DROP TABLE textbook_knowledge_point_sources; DROP TABLE textbook_concept_relations;
        DROP TABLE textbook_concept_source_order; DROP TABLE textbook_concept_sources; DROP TABLE textbook_concept_versions;
        DROP TABLE textbook_directory_pages; DROP TABLE textbook_lessons; DROP TABLE textbook_directory_requests;
        DROP TABLE textbook_directory_versions;`);
		}
		if (db.prepare("SELECT 1 FROM pragma_table_info('textbooks') WHERE name='index_json'").get()) {
			for (const b of db.prepare("SELECT book_id,directory_hash,index_json FROM textbooks WHERE index_json IS NOT NULL").all()) {
				const index = knowledgeIndexSchema.parse(JSON.parse(String(b.index_json)));
				if (b.book_id !== index.bookId || b.directory_hash !== index.review.candidateSha256) throw new Error("Directory key does not match its content.");
				indexes.push(index);
			}
			db.exec("ALTER TABLE textbooks DROP COLUMN index_json");
		}
		db.exec(tables$3);
		if (db.prepare("SELECT 1 FROM pragma_table_info('lessons') WHERE name='unit_title'").get()) db.exec(`ALTER TABLE lessons ADD COLUMN unit_id INTEGER REFERENCES units;
      INSERT INTO units(book_id,title,position) SELECT book_id,unit_title,min(position) FROM lessons GROUP BY book_id,unit_title;
      UPDATE lessons SET unit_id=(SELECT unit_id FROM units u WHERE u.book_id=lessons.book_id AND u.title=lessons.unit_title);
      ALTER TABLE lessons DROP COLUMN unit_title;`);
		for (const index of indexes) writeDirectory(db, index);
	});
}
/** An unambiguous set of surviving lesson IDs identifies its unit even when two titles swap. */
function alignUnits(db, index) {
	const prior = db.prepare(`SELECT u.unit_id,u.title,l.chapter_id FROM units u LEFT JOIN lessons l
    ON l.unit_id=u.unit_id AND l.retired_at IS NULL WHERE u.book_id=?`).all(index.bookId);
	const names = new Map(prior.map((r) => [String(r.title), Number(r.unit_id)]));
	const previous = new Map(prior.map((r) => [String(r.chapter_id), Number(r.unit_id)]));
	const origins = /* @__PURE__ */ new Map(), destinations = /* @__PURE__ */ new Map();
	for (const lesson of index.lessons) {
		const unit = previous.get(index.bookId + ":" + lesson.id);
		if (unit === void 0) continue;
		const from = origins.get(lesson.unit) ?? /* @__PURE__ */ new Set();
		origins.set(lesson.unit, from.add(unit));
		const to = destinations.get(unit) ?? /* @__PURE__ */ new Set();
		destinations.set(unit, to.add(lesson.unit));
	}
	const moves = /* @__PURE__ */ new Map();
	for (const [id, titles] of destinations) {
		const [title] = titles;
		if (title && titles.size === 1 && origins.get(title)?.size === 1 && names.get(title) !== id) moves.set(id, title);
	}
	for (let changed = true; changed;) {
		changed = false;
		for (const [id, title] of moves) {
			const occupied = names.get(title);
			if (occupied !== void 0 && !moves.has(occupied)) {
				moves.delete(id);
				changed = true;
			}
		}
	}
	for (const id of moves.keys()) db.prepare("UPDATE units SET title=char(1)||unit_id WHERE unit_id=?").run(id);
	for (const [id, title] of moves) db.prepare("UPDATE units SET title=? WHERE unit_id=?").run(title, id);
}
/** Keep chapter and concept identities while replacing current review data and ordered edges. */
function writeDirectory(db, index) {
	if (!db.isTransaction) return runImmediateTransaction(db, () => writeDirectory(db, index));
	const { bookId, review } = index;
	for (const table of [
		"textbook_concept_sources",
		"textbook_concept_relations",
		"chapter_pages",
		"textbook_review_requests",
		"textbook_review_pages"
	]) db.prepare(`DELETE FROM ${table} WHERE book_id=?`).run(bookId);
	db.prepare(`INSERT INTO textbook_reviews VALUES(?,?,?,?,?,?) ON CONFLICT(book_id) DO UPDATE SET
    model=excluded.model,reviewed_at=excluded.reviewed_at,minimum_score=excluded.minimum_score,
    threshold=excluded.threshold,uncontested_minimum_score=excluded.uncontested_minimum_score`).run(bookId, review.model, review.at, review.minimumScore, review.threshold, review.uncontestedMinimumScore ?? null);
	const request = db.prepare("INSERT INTO textbook_review_requests VALUES(?,?,?,?)");
	review.requests.forEach((digest, i) => request.run(bookId, "request", i, digest));
	review.adjudications?.forEach((digest, i) => request.run(bookId, "adjudication", i, digest));
	const page = db.prepare("INSERT INTO textbook_review_pages VALUES(?,?,?,?,?,?)");
	for (const p of index.pages) page.run(bookId, p.id, p.position, p.contentPath, p.contentSha256, p.sha256);
	alignUnits(db, index);
	const units = /* @__PURE__ */ new Map();
	const unit = db.prepare(`INSERT INTO units(book_id,title,position) VALUES(?,?,?)
    ON CONFLICT(book_id,title) DO UPDATE SET position=excluded.position RETURNING unit_id`);
	const lesson = db.prepare(`INSERT INTO lessons(chapter_id,book_id,title,unit_id,position,supplemental) VALUES(?,?,?,?,?,?)
    ON CONFLICT(chapter_id) DO UPDATE SET title=excluded.title,unit_id=excluded.unit_id,position=excluded.position,
    supplemental=excluded.supplemental,retired_at=NULL`);
	const assignment = db.prepare("INSERT INTO chapter_pages VALUES(?,?,?,?)");
	const now = Date.now();
	db.prepare("UPDATE lessons SET retired_at=? WHERE book_id=? AND retired_at IS NULL").run(now, bookId);
	index.lessons.forEach((l, i) => {
		if (!units.has(l.unit)) units.set(l.unit, Number(unit.get(bookId, l.unit, units.size + 1).unit_id));
		const id = bookId + ":" + l.id;
		lesson.run(id, bookId, l.title, units.get(l.unit), i + 1, Number(l.supplemental));
		l.pageIds.forEach((p, j) => assignment.run(bookId, id, p, j + 1));
	});
	const linked = db.prepare("SELECT 1 FROM sqlite_schema WHERE name='workbook_sections'").get();
	if (linked) db.prepare(`UPDATE workbook_sections SET title=(SELECT title||' · 综合练习' FROM units WHERE unit_id=workbook_sections.unit_id)
      WHERE scope='unit' AND unit_id IN (SELECT unit_id FROM units WHERE book_id=?)`).run(bookId);
	db.prepare(`DELETE FROM units WHERE book_id=? AND NOT EXISTS (SELECT 1 FROM lessons WHERE lessons.unit_id=units.unit_id)
    ${linked ? "AND NOT EXISTS (SELECT 1 FROM workbook_sections WHERE unit_id=units.unit_id)" : ""}`).run(bookId);
	db.prepare("UPDATE textbook_concepts SET retired_at=? WHERE book_id=? AND retired_at IS NULL").run(now, bookId);
	const concept = db.prepare(`INSERT INTO textbook_concepts VALUES(?,?,?,?,?,?,?,NULL) ON CONFLICT(book_id,concept_id)
    DO UPDATE SET ordinal=excluded.ordinal,name=excluded.name,definition=excluded.definition,example=excluded.example,foundation=excluded.foundation,retired_at=NULL`);
	index.concepts.forEach((c, i) => concept.run(bookId, c.id, i, c.name, c.definition, c.example, c.foundation));
	const source = db.prepare("INSERT INTO textbook_concept_sources VALUES(?,?,?,?,?)");
	const relation = db.prepare("INSERT INTO textbook_concept_relations VALUES(?,?,?,?)");
	for (const c of index.concepts) {
		c.sources.forEach((s, i) => source.run(bookId, c.id, i, bookId + ":" + s.lessonId, s.pageId));
		c.related.forEach((id, i) => relation.run(bookId, c.id, i, id));
	}
}
/** Reassemble the original review order so that the sealed candidate digest remains verifiable. */
function readDirectory(db, bookId) {
	const key = [bookId];
	const row = db.prepare("SELECT * FROM textbook_reviews JOIN textbooks USING(book_id) WHERE book_id=?").get(...key);
	if (!row) return;
	const requests = db.prepare("SELECT kind,digest FROM textbook_review_requests WHERE book_id=? ORDER BY ordinal").all(...key);
	const lessons = /* @__PURE__ */ new Map();
	for (const l of db.prepare("SELECT c.*,u.title AS unit FROM lessons c JOIN units u USING(book_id,unit_id) WHERE book_id=? AND retired_at IS NULL ORDER BY c.position").all(...key)) {
		const id = String(l.chapter_id).slice(bookId.length + 1);
		lessons.set(id, {
			id,
			unit: String(l.unit),
			title: String(l.title),
			supplemental: !!l.supplemental,
			pageIds: []
		});
	}
	const pages = db.prepare("SELECT p.*,c.chapter_id FROM textbook_review_pages p JOIN chapter_pages c USING(book_id,page_id) WHERE book_id=? ORDER BY p.position").all(...key).map((p) => {
		lessons.get(String(p.chapter_id).slice(bookId.length + 1)).pageIds.push(String(p.page_id));
		return {
			id: p.page_id,
			sha256: p.archived_photo_hash,
			contentSha256: p.content_hash,
			contentPath: p.content_path,
			position: p.position
		};
	});
	const concepts = /* @__PURE__ */ new Map();
	for (const c of db.prepare("SELECT * FROM textbook_concepts WHERE book_id=? AND retired_at IS NULL ORDER BY ordinal").all(...key)) {
		const id = String(c.concept_id);
		concepts.set(id, {
			id,
			name: String(c.name),
			definition: String(c.definition),
			example: String(c.example),
			foundation: String(c.foundation),
			sources: [],
			related: []
		});
	}
	for (const s of db.prepare("SELECT * FROM textbook_concept_sources WHERE book_id=? ORDER BY concept_id,ordinal").all(...key)) concepts.get(String(s.concept_id)).sources.push({
		lessonId: String(s.chapter_id).slice(bookId.length + 1),
		pageId: String(s.page_id)
	});
	for (const r of db.prepare("SELECT * FROM textbook_concept_relations WHERE book_id=? ORDER BY concept_id,ordinal").all(...key)) concepts.get(String(r.concept_id)).related.push(String(r.related_id));
	return knowledgeIndexSchema.parse({
		format: 1,
		bookId,
		pages,
		lessons: [...lessons.values()],
		concepts: [...concepts.values()],
		review: {
			model: row.model,
			candidateSha256: row.directory_hash,
			at: row.reviewed_at,
			minimumScore: row.minimum_score,
			threshold: row.threshold,
			requests: requests.filter((r) => r.kind === "request").map((r) => r.digest),
			...row.uncontested_minimum_score !== null ? {
				uncontestedMinimumScore: row.uncontested_minimum_score,
				adjudications: requests.filter((r) => r.kind === "adjudication").map((r) => r.digest)
			} : {}
		}
	});
}
/** Keep only the latest unresolved review draft and the review evidence. */
function clearPublishedCandidates(db, bookId) {
	const rows = db.prepare(`DELETE FROM textbook_job_artifacts WHERE purpose='knowledge-candidate' AND job_id IN (
    SELECT j.job_id FROM textbook_jobs j WHERE j.kind='index' AND (? IS NULL OR j.book_id=?)
      AND (j.state='ready' OR EXISTS (
        SELECT 1 FROM textbook_jobs newer WHERE newer.book_id=j.book_id AND newer.kind='index'
          AND (newer.created_at,newer.rowid)>(j.created_at,j.rowid)
      ))) RETURNING path`).all(bookId ?? null, bookId ?? null);
	const remove = db.prepare("DELETE FROM record_revisions WHERE path=? AND NOT EXISTS (SELECT 1 FROM textbook_job_artifacts WHERE path=?)");
	for (const row of rows) remove.run(row.path, row.path);
}
//#endregion
//#region lib/types/student/records/textbook-jobs.js
const activeIndex = "kind='index' AND state IN ('queued','reviewing','generating','checking')";
const jobTable = `CREATE TABLE IF NOT EXISTS textbook_jobs (
  job_id TEXT PRIMARY KEY,
  book_id TEXT NOT NULL REFERENCES textbooks(book_id),
  page_id TEXT,
  kind TEXT NOT NULL CHECK (kind IN ('parse', 'index')),
  request_key TEXT NOT NULL,
  input_hash TEXT NOT NULL CHECK (length(input_hash) = 64 AND input_hash NOT GLOB '*[^0-9a-f]*'),
  base_revision INTEGER NOT NULL CHECK (base_revision > 0),
  provider TEXT NOT NULL,
  model TEXT NOT NULL,
  state TEXT NOT NULL,
  session_id TEXT,
  page_position INTEGER CHECK (page_position IS NULL OR page_position > 0),
  completed_pages INTEGER NOT NULL DEFAULT 0 CHECK (completed_pages >= 0),
  total_pages INTEGER NOT NULL DEFAULT 0 CHECK (total_pages >= 0),
  source_key TEXT,
  attempts INTEGER CHECK (attempts IS NULL OR attempts >= 0),
  retry_at INTEGER,
  automatic INTEGER CHECK (automatic IS NULL OR automatic IN (0, 1)),
  retry_uncertain INTEGER NOT NULL DEFAULT 0 CHECK (retry_uncertain IN (0, 1)),
  message TEXT,
  error TEXT,
  created_at INTEGER NOT NULL CHECK (created_at >= 0),
  updated_at INTEGER NOT NULL CHECK (updated_at >= created_at),
  UNIQUE (book_id, request_key),
  FOREIGN KEY (book_id, page_id) REFERENCES pages (book_id, page_id),
  CHECK ((kind = 'parse' AND page_id IS NOT NULL AND state IN ('queued','running','succeeded','failed','uncertain','conflict','cancelled'))
    OR (kind = 'index' AND page_id IS NULL AND state IN (${processingSchema.shape.state.options.map((state) => `'${state}'`).join(", ")})))
) STRICT;`;
const artifactTable = `CREATE TABLE IF NOT EXISTS textbook_job_artifacts (
  job_id TEXT NOT NULL REFERENCES textbook_jobs(job_id) ON DELETE CASCADE,
  purpose TEXT NOT NULL CHECK (purpose IN ('review', 'adjudication', 'page-checkpoint', 'knowledge-candidate', 'other')),
  path TEXT NOT NULL,
  file_id TEXT NOT NULL REFERENCES files(file_id),
  PRIMARY KEY (job_id, path)
) STRICT;`;
const indexes = `
CREATE INDEX IF NOT EXISTS textbook_jobs_book_kind_created ON textbook_jobs(book_id, kind, created_at DESC);
CREATE INDEX IF NOT EXISTS textbook_jobs_book_created ON textbook_jobs(book_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS one_page_job ON textbook_jobs(page_id) WHERE kind = 'parse' AND state IN ('queued', 'running');
CREATE UNIQUE INDEX IF NOT EXISTS one_index_job ON textbook_jobs(book_id) WHERE ${activeIndex};
CREATE INDEX IF NOT EXISTS textbook_job_artifacts_path ON textbook_job_artifacts(path);
CREATE INDEX IF NOT EXISTS textbook_job_artifacts_file ON textbook_job_artifacts(file_id);
CREATE INDEX IF NOT EXISTS textbook_job_artifacts_job_purpose ON textbook_job_artifacts(job_id, purpose);`;
function artifactPurpose(path) {
	if (/\/reviews\/[^/]+\.independent\.json$/u.test(path)) return "adjudication";
	if (/\/reviews\/[^/]+\.json$/u.test(path)) return "review";
	if (path.endsWith("/knowledge-candidate.json")) return "knowledge-candidate";
	if (path.endsWith("/review-summary.json")) return "other";
	if (/\/processing\/[^/]+\/[^/]+\.json$/u.test(path)) return "page-checkpoint";
	return "other";
}
const artifacts = z.record(z.string(), z.json());
const emptyCheckpoint = z.strictObject({});
function migrateLegacyJobs(db, save) {
	const insert = db.prepare(`INSERT INTO textbook_jobs(rowid,job_id,book_id,page_id,kind,request_key,input_hash,base_revision,provider,model,state,
    session_id,page_position,completed_pages,total_pages,source_key,attempts,retry_at,automatic,retry_uncertain,message,error,created_at,updated_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
	const revision = db.prepare("INSERT INTO record_revisions(path,revision) VALUES(?,1) ON CONFLICT(path) DO NOTHING");
	for (const row of db.prepare("SELECT * FROM temp.textbook_jobs_legacy ORDER BY old_rowid").iterate()) {
		const model = modelSchema.parse(JSON.parse(String(row.model_json)));
		const checkpoint = JSON.parse(String(row.checkpoint_json));
		const job = row.kind === "index" ? processingSchema.parse(checkpoint) : void 0;
		if (job) {
			if (job.id !== row.request_key || job.bookId !== row.book_id || model.provider !== job.model.provider || model.model !== job.model.model) throw new Error("Textbook checkpoint does not match its task.");
			revision.run(`.study/textbooks/${job.bookId}/processing.json`);
		} else emptyCheckpoint.parse(checkpoint);
		insert.run(row.old_rowid, row.job_id, row.book_id, row.page_id, row.kind, row.request_key, row.input_hash, row.base_revision, model.provider, model.model, job?.state ?? row.state, job?.sessionId ?? null, job?.pagePosition ?? null, job?.completedPages ?? 0, job?.totalPages ?? 0, job?.sourceKey ?? null, job?.attempts ?? null, job?.retryAt ?? null, job?.automatic === void 0 ? null : Number(job.automatic), Number(job?.retryUncertain ?? false), job?.message ?? null, row.error, row.created_at, job?.updatedAt ?? row.updated_at);
		for (const [path, value] of Object.entries(artifacts.parse(JSON.parse(String(row.artifacts_json))))) {
			save(String(row.job_id), String(row.book_id), path, value);
			revision.run(path);
		}
	}
	db.exec(`DROP TABLE temp.textbook_jobs_legacy;
    UPDATE textbook_jobs SET state='stale' WHERE ${activeIndex} AND rowid NOT IN (
      SELECT rowid FROM (SELECT rowid, row_number() OVER (PARTITION BY book_id ORDER BY created_at DESC,rowid DESC) AS rank
        FROM textbook_jobs WHERE kind='index') WHERE rank=1
    )`);
}
/** Stage old rows without renaming tables while other workspace triggers are still being installed. */
function ensureTextbookJobs(db, save) {
	migrateTables(db, () => {
		const legacy = db.prepare("SELECT 1 FROM pragma_table_info('textbook_jobs') WHERE name='model_json'").get();
		const inline = db.prepare("SELECT 1 FROM pragma_table_info('textbook_job_artifacts') WHERE name='body'").get();
		if (legacy && db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='textbook_job_artifacts'").get() && db.prepare("SELECT 1 FROM textbook_job_artifacts LIMIT 1").get()) throw new Error("Conflicting textbook artifact tables.");
		if (inline) db.exec(`CREATE TEMP TABLE textbook_inline_artifacts AS SELECT * FROM textbook_job_artifacts;
      DROP TABLE textbook_job_artifacts`);
		if (legacy) db.exec(`CREATE TEMP TABLE textbook_jobs_legacy AS SELECT rowid AS old_rowid,* FROM textbook_jobs;
      DROP TABLE textbook_jobs`);
		db.exec(jobTable + artifactTable);
		if (legacy) migrateLegacyJobs(db, save);
		if (inline) {
			const revision = db.prepare("INSERT INTO record_revisions(path,revision) VALUES(?,1) ON CONFLICT(path) DO NOTHING");
			for (const row of db.prepare("SELECT job_id,book_id,path,body FROM temp.textbook_inline_artifacts LEFT JOIN textbook_jobs USING(job_id)").iterate()) {
				if (row.book_id === null) throw new Error("Textbook artifact has no matching job.");
				save(String(row.job_id), String(row.book_id), String(row.path), JSON.parse(String(row.body)));
				revision.run(row.path);
			}
			db.exec("DROP TABLE temp.textbook_inline_artifacts");
		}
		db.exec(indexes);
		if (legacy || inline) clearPublishedCandidates(db);
	});
}
//#endregion
//#region lib/types/student/records/review-ledger.js
/** Workspace review budget, per-request reservations and per-item scores in fixed nanodollars. */
const REVIEW_MODEL = "jev-1.14.0";
const REVIEW_LEDGER_PATH = ".study/textbooks/.review/ledger.json";
const REVIEW_RESERVE_NANO = 2752512;
const NANO_DOLLARS = 1e9;
const REVIEW_RESERVE = REVIEW_RESERVE_NANO / NANO_DOLLARS;
function dollarsToNano(dollars) {
	const amount = Math.round(dollars * NANO_DOLLARS);
	if (!Number.isSafeInteger(amount)) throw new Error("Review amount exceeds safe precision.");
	return amount;
}
const nanoToDollars = (nano) => nano / NANO_DOLLARS;
const reviewResponseSchema = z.object({
	model: z.literal(REVIEW_MODEL),
	usage: z.object({ input_tokens: z.number().int().min(0).max(65536) }),
	answers: z.record(z.string(), z.object({
		type: z.literal("noul"),
		noul: z.number().min(0).max(1)
	}))
});
const ledgerSchema = z.object({
	spent: z.number().nonnegative(),
	requests: z.record(z.string(), z.object({
		job: z.string(),
		state: z.enum(["pending", "done"]),
		response: reviewResponseSchema.optional()
	}))
});
const schema$3 = `CREATE TABLE IF NOT EXISTS textbook_review_budget (
  singleton INTEGER PRIMARY KEY CHECK(singleton = 1),
  occupied_nano INTEGER NOT NULL CHECK(occupied_nano >= 0),
  updated_at INTEGER NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS textbook_review_reservations (
  reservation_id INTEGER PRIMARY KEY,
  request_hash TEXT NOT NULL CHECK(length(request_hash) = 64 AND request_hash NOT GLOB '*[^0-9a-f]*'),
  cached INTEGER NOT NULL DEFAULT 1 CHECK(cached IN (0,1)),
  job_id TEXT NOT NULL,
  state TEXT NOT NULL CHECK(state IN ('pending', 'done')),
  reserved_nano INTEGER NOT NULL CHECK(reserved_nano >= 0),
  model TEXT NOT NULL,
  input_tokens INTEGER CHECK(input_tokens IS NULL OR input_tokens BETWEEN 0 AND 65536),
  actual_nano INTEGER CHECK(actual_nano IS NULL OR actual_nano >= 0),
  response_hash TEXT CHECK(response_hash IS NULL OR (length(response_hash) = 64 AND response_hash NOT GLOB '*[^0-9a-f]*')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS textbook_review_scores (
  reservation_id INTEGER NOT NULL REFERENCES textbook_review_reservations(reservation_id),
  item_key TEXT NOT NULL,
  noul REAL NOT NULL CHECK(noul >= 0 AND noul <= 1),
  PRIMARY KEY (reservation_id, item_key)
) STRICT;
CREATE UNIQUE INDEX IF NOT EXISTS textbook_review_cached ON textbook_review_reservations(request_hash) WHERE cached=1;
CREATE INDEX IF NOT EXISTS textbook_review_reservations_job ON textbook_review_reservations(job_id);`;
const responseHash = (response) => createHash("sha256").update(JSON.stringify(response)).digest("hex");
/** The cumulative occupancy already contains pending reservations, so writes replace it directly. */
function writeReviewLedger(db, raw) {
	const ledger = ledgerSchema.parse(raw);
	migrateTables(db, () => {
		const now = Date.now();
		db.prepare(`INSERT INTO textbook_review_budget(singleton,occupied_nano,updated_at) VALUES(1,?,?)
      ON CONFLICT(singleton) DO UPDATE SET occupied_nano=excluded.occupied_nano,updated_at=excluded.updated_at`).run(dollarsToNano(ledger.spent), now);
		const existing = new Map(db.prepare(`SELECT reservation_id,request_hash,job_id,state,response_hash
      FROM textbook_review_reservations WHERE cached=1`).all().map((row) => [String(row.request_hash), row]));
		const insert = db.prepare(`INSERT INTO textbook_review_reservations(request_hash,job_id,state,reserved_nano,model,input_tokens,actual_nano,response_hash,created_at,updated_at)
      VALUES(?,?,?,?,?,?,?,?,?,?)`);
		const settle = db.prepare(`UPDATE textbook_review_reservations SET state='done',model=?,input_tokens=?,actual_nano=?,response_hash=?,updated_at=? WHERE reservation_id=?`);
		const retire = db.prepare("UPDATE textbook_review_reservations SET cached=0 WHERE reservation_id=?");
		const insertScore = db.prepare("INSERT INTO textbook_review_scores(reservation_id,item_key,noul) VALUES(?,?,?)");
		for (const [id, entry] of Object.entries(ledger.requests)) {
			const response = entry.response;
			const input = response?.usage.input_tokens ?? null;
			const actual = input === null ? null : input * 42;
			const hash = response ? responseHash(response) : null;
			const previous = existing.get(id);
			existing.delete(id);
			if (previous?.job_id === entry.job && previous.state === entry.state && previous.response_hash === hash) continue;
			let reservation;
			if (previous?.job_id === entry.job && previous.state === "pending" && entry.state === "done" && response) {
				reservation = previous.reservation_id;
				settle.run(response.model, input, actual, hash, now, reservation);
			} else {
				if (previous) retire.run(previous.reservation_id);
				reservation = insert.run(id, entry.job, entry.state, REVIEW_RESERVE_NANO, REVIEW_MODEL, input, actual, hash, now, now).lastInsertRowid;
			}
			if (response) for (const [key, answer] of Object.entries(response.answers)) insertScore.run(reservation, key, answer.noul);
		}
		for (const row of existing.values()) {
			if (row.state === "pending") throw new Error("Cannot trim a pending review reservation.");
			retire.run(row.reservation_id);
		}
	});
}
/** Reassemble the legacy single-document projection from the split tables. */
function readReviewLedger(db) {
	const budget = db.prepare("SELECT occupied_nano FROM textbook_review_budget WHERE singleton=1").get();
	if (!budget) return void 0;
	const answers = /* @__PURE__ */ new Map();
	for (const row of db.prepare(`SELECT request_hash,item_key,noul FROM textbook_review_reservations
    CROSS JOIN textbook_review_scores s USING(reservation_id) WHERE cached=1 ORDER BY s.rowid`).all()) {
		const id = String(row.request_hash);
		let items = answers.get(id);
		if (!items) {
			items = {};
			answers.set(id, items);
		}
		items[String(row.item_key)] = {
			type: "noul",
			noul: Number(row.noul)
		};
	}
	const requests = {};
	for (const row of db.prepare("SELECT request_hash,job_id,state,model,input_tokens FROM textbook_review_reservations WHERE cached=1 ORDER BY reservation_id").all()) {
		const id = String(row.request_hash);
		requests[id] = {
			job: row.job_id,
			state: row.state,
			...row.input_tokens !== null && { response: {
				model: row.model,
				usage: { input_tokens: row.input_tokens },
				answers: answers.get(id) ?? {}
			} }
		};
	}
	return ledgerSchema.parse({
		spent: nanoToDollars(budget.occupied_nano),
		requests
	});
}
/** Migrate the legacy single-row ledger table; cumulative spend is authoritative and not re-added. */
function ensureReviewLedger(db, readLegacyFile) {
	const exists = (name) => !!db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name=?").get(name);
	migrateTables(db, () => {
		const legacy = exists("textbook_review_ledger");
		const singleAttempt = db.prepare("SELECT 1 FROM pragma_table_info('textbook_review_reservations') WHERE name='request_hash' AND pk=1").get();
		if (singleAttempt) db.exec(`CREATE TEMP TABLE textbook_review_legacy_scores AS SELECT * FROM textbook_review_scores ORDER BY rowid;
      CREATE TEMP TABLE textbook_review_legacy_reservations AS SELECT rowid AS old_rowid,* FROM textbook_review_reservations;
      DROP TABLE textbook_review_scores; DROP TABLE textbook_review_reservations`);
		db.exec(schema$3);
		if (singleAttempt) {
			db.prepare(`INSERT INTO textbook_review_reservations(reservation_id,request_hash,job_id,state,reserved_nano,model,input_tokens,actual_nano,response_hash,created_at,updated_at)
        SELECT old_rowid,request_hash,job_id,state,reserved_nano,coalesce(model,?),input_tokens,actual_nano,response_hash,created_at,updated_at
        FROM temp.textbook_review_legacy_reservations`).run(REVIEW_MODEL);
			db.exec(`INSERT INTO textbook_review_scores SELECT r.reservation_id,s.item_key,s.noul FROM temp.textbook_review_legacy_scores s
        LEFT JOIN textbook_review_reservations r USING(request_hash) ORDER BY s.rowid;
        DROP TABLE temp.textbook_review_legacy_scores; DROP TABLE temp.textbook_review_legacy_reservations`);
		}
		const occupied = db.prepare("SELECT 1 FROM textbook_review_budget WHERE singleton=1").get();
		if (!occupied && db.prepare("SELECT 1 FROM textbook_review_reservations LIMIT 1").get()) throw new Error("Textbook review reservations have no workspace total.");
		const row = legacy && db.prepare("SELECT body FROM textbook_review_ledger WHERE singleton=1").get();
		const raw = row ? JSON.parse(String(row.body)) : !occupied ? readLegacyFile?.() : void 0;
		if (raw !== void 0) {
			const saved = ledgerSchema.parse(raw);
			saved.spent = nanoToDollars(dollarsToNano(saved.spent));
			if (!occupied) writeReviewLedger(db, saved);
			else if (!isDeepStrictEqual(readReviewLedger(db), saved)) throw new Error("Conflicting textbook review ledgers.");
		}
		if ((occupied || raw !== void 0) && exists("record_revisions")) db.prepare("INSERT INTO record_revisions(path,revision) VALUES(?,1) ON CONFLICT(path) DO NOTHING").run(REVIEW_LEDGER_PATH);
		if (legacy) db.exec("DROP TABLE textbook_review_ledger");
	});
}
//#endregion
//#region lib/types/student/records/textbooks.js
const artifactPath = /^\.study\/textbooks\/([a-zA-Z0-9_-]+)\/(processing\/([a-zA-Z0-9_-]+)|reviews)\/[a-zA-Z0-9_.-]+\.json$/u;
const hash$7 = (value) => createHash("sha256").update(value).digest("hex");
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
/** Publish without overwriting a file that a committed checkpoint may still reference. */
function publishArtifact(workspace, path, bytes) {
	const temporary = `${path}.${randomUUID()}.tmp`;
	writeMaterialFile(workspace, temporary, bytes);
	try {
		const fd = openSync(join(workspace, temporary), "r+");
		try {
			if (!readFileSync(fd).equals(bytes)) throw new Error("Incomplete textbook artifact.");
			fsyncSync(fd);
		} finally {
			closeSync(fd);
		}
		try {
			linkSync(join(workspace, temporary), join(workspace, path));
		} catch (error) {
			if (!(error instanceof Error && "code" in error && error.code === "EEXIST")) throw error;
			if (!materialBytes(workspace, path).equals(bytes)) throw new Error("Conflicting textbook artifact.");
		}
	} finally {
		unlinkSync(join(workspace, temporary));
	}
	if (process.platform !== "win32") {
		const directory = openSync(dirname(join(workspace, path)), "r");
		try {
			fsyncSync(directory);
		} finally {
			closeSync(directory);
		}
	}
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
		ensureDirectories(db);
		ensureTextbookMetadata(db);
		ensureTextbookJobs(db, (job, book, path, value) => this.saveArtifact(job, book, path, value));
		ensureReviewLedger(db, () => {
			try {
				return JSON.parse(materialBytes(workspace, REVIEW_LEDGER_PATH).toString("utf8"));
			} catch (error) {
				if (error instanceof Error && "code" in error && error.code === "ENOENT") return void 0;
				throw error;
			}
		});
	}
	saveArtifact(job, book, path, value) {
		if (artifactPath.exec(path)?.[1] !== book) throw new Error("Textbook artifact belongs to another book.");
		const bytes = Buffer.from(JSON.stringify(value)), sha256 = hash$7(bytes);
		const file = `.study/textbooks/${book}/.artifacts/${sha256}.json`;
		publishArtifact(this.workspace, file, bytes);
		const id = registerFileMetadata(this.db, {
			path: file,
			sha256,
			byteLength: bytes.length,
			mediaType: "application/json",
			createdAt: Date.now()
		});
		if (!this.db.prepare(`SELECT 1 FROM files WHERE file_id=? AND relative_path=? AND sha256=?
      AND byte_length=? AND media_type='application/json'`).get(id, file, sha256, bytes.length)) throw new Error("Conflicting textbook artifact metadata.");
		this.db.prepare(`INSERT INTO textbook_job_artifacts(job_id,purpose,path,file_id) VALUES(?,?,?,?)
      ON CONFLICT(job_id,path) DO UPDATE SET purpose=excluded.purpose,file_id=excluded.file_id`).run(job, artifactPurpose(path), path, id);
		this.artifacts.delete(path);
	}
	read(path) {
		if (path === ".study/textbooks/.review/ledger.json") return readReviewLedger(this.db);
		const artifact = artifactPath.exec(path);
		if (artifact) {
			if (this.artifacts.has(path)) return this.artifacts.get(path);
			const row = this.db.prepare(`SELECT f.relative_path,f.sha256,f.byte_length FROM textbook_job_artifacts a
        JOIN textbook_jobs j USING(job_id) JOIN files f USING(file_id) WHERE a.path=? AND j.book_id=?
        ORDER BY j.created_at DESC,j.rowid DESC LIMIT 1`).get(path, artifact[1]);
			if (!row) return void 0;
			const bytes = materialBytes(this.workspace, String(row.relative_path));
			if (bytes.length !== row.byte_length || hash$7(bytes) !== row.sha256) throw new Error("Textbook artifact checksum differs.");
			const value = JSON.parse(bytes.toString("utf8"));
			this.artifacts.set(path, value);
			return value;
		}
		const match = /^\.study\/textbooks\/([^/]+)\/(book|knowledge|processing)\.json$/u.exec(path);
		if (match) {
			if (match[2] === "book") return readBook$1(this.db, match[1]);
			const book = this.db.prepare("SELECT directory_hash FROM textbooks WHERE book_id=?").get(match[1]);
			if (!book) return void 0;
			if (match[2] === "knowledge") return book.directory_hash ? readDirectory(this.db, match[1]) : void 0;
			const job = this.db.prepare(`SELECT request_key,book_id,provider,model,state,session_id,page_position,completed_pages,total_pages,
        source_key,attempts,retry_at,automatic,retry_uncertain,message,updated_at
        FROM textbook_jobs WHERE book_id=? AND kind='index' ORDER BY created_at DESC, rowid DESC LIMIT 1`).get(match[1]);
			if (!job) return void 0;
			return processingSchema.parse({
				format: 1,
				id: String(job.request_key),
				bookId: String(job.book_id),
				model: {
					provider: String(job.provider),
					model: String(job.model)
				},
				state: job.state,
				updatedAt: Number(job.updated_at),
				completedPages: Number(job.completed_pages),
				totalPages: Number(job.total_pages),
				retryUncertain: Boolean(job.retry_uncertain),
				...job.session_id !== null ? { sessionId: String(job.session_id) } : {},
				...job.page_position !== null ? { pagePosition: Number(job.page_position) } : {},
				...job.source_key !== null ? { sourceKey: String(job.source_key) } : {},
				...job.message !== null ? { message: String(job.message) } : {},
				...job.automatic !== null ? { automatic: Boolean(job.automatic) } : {},
				...job.attempts !== null ? { attempts: Number(job.attempts) } : {},
				...job.retry_at !== null ? { retryAt: Number(job.retry_at) } : {}
			});
		}
		const page = /^\.study\/textbooks\/([^/]+)\/pages\/([^/]+)\/page\.json$/u.exec(path);
		if (!page) return void 0;
		return readTextbookPage(this.db, page[1], page[2]);
	}
	register(path, mediaType) {
		const bytes = materialBytes(this.workspace, path), digest = hash$7(bytes), id = hash$7(path);
		const prior = this.db.prepare("SELECT * FROM files WHERE file_id=?").get(id);
		if (!prior) this.db.prepare("INSERT INTO files VALUES(?,?,?,?,?,?)").run(id, path, digest, bytes.length, mediaType, Date.now());
		else if (prior.sha256 !== digest || prior.byte_length !== bytes.length) this.db.prepare("UPDATE files SET sha256=?,byte_length=? WHERE file_id=?").run(digest, bytes.length, id);
		return id;
	}
	write(path, raw) {
		if (path === ".study/textbooks/.review/ledger.json") {
			writeReviewLedger(this.db, raw);
			return;
		}
		const artifact = artifactPath.exec(path);
		if (artifact) {
			const bookId = artifact[1];
			const job = this.db.prepare(`SELECT job_id,request_key FROM textbook_jobs WHERE book_id=? AND kind='index'
        ORDER BY created_at DESC,rowid DESC LIMIT 1`).get(bookId);
			if (!job || artifact[3] && job.request_key !== artifact[3]) throw new Error("Unknown textbook processing task.");
			this.saveArtifact(String(job.job_id), bookId, path, raw);
			return;
		}
		if (path.endsWith("/book.json")) {
			const book = bookSchema.parse(raw);
			if (path !== `.study/textbooks/${book.id}/book.json`) throw new Error("Textbook path and identity differ.");
			const { id, title, subject, expectedPages, revision, enabled, confirmedAt } = book;
			this.db.prepare(`INSERT INTO textbooks(book_id,title,subject_id,expected_pages,row_revision,created_at,enabled,confirmed_at,grade,semester) VALUES(?,?,?,?,?,?,?,?,?,?)
        ON CONFLICT(book_id) DO UPDATE SET title=excluded.title,subject_id=excluded.subject_id,expected_pages=excluded.expected_pages,grade=excluded.grade,semester=excluded.semester,
        row_revision=excluded.row_revision,enabled=excluded.enabled,confirmed_at=excluded.confirmed_at`).run(id, title, subject, expectedPages, revision, Date.now(), enabled === void 0 ? null : Number(enabled), confirmedAt ?? null, book.grade ?? null, book.semester ?? null);
			saveOrganization(this.db, book);
			return;
		}
		if (path.endsWith("/page.json")) {
			const page = pageSchema$1.parse(raw);
			const directory = `.study/textbooks/${page.bookId}/pages/${page.id}/`;
			if (path !== `${directory}page.json`) throw new Error("Page path and identity differ.");
			if ([...page.original ? [page.original] : [], ...[page.content, page.candidate].flatMap((content) => content ? [content.path, ...content.assets.map((asset) => asset.path)] : [])].some((path) => !path.startsWith(directory) || !/^[a-zA-Z0-9_./-]+$/u.test(path) || path.split("/").some((part) => !part || part === "." || part === ".."))) throw new Error("Page material must belong to its page.");
			const archived = this.db.prepare("SELECT 1 FROM textbook_page_originals WHERE page_id=?").get(page.id);
			if (page.original && !archived && hash$7(materialBytes(this.workspace, page.original)) !== page.sha256) throw new Error("Original photo hash differs.");
			const current = page.content ? this.register(page.content.path, "text/markdown") : null;
			const confirmed = page.status === "confirmed" ? page.updatedAt : null;
			const { id, bookId, position, printedPage, revision, excluded, duplicateOf } = page;
			this.db.prepare(`INSERT INTO pages(page_id,book_id,position,printed_page,excluded,duplicate_of,markdown_file_id,confirmed_at,row_revision,created_at,status,updated_at,error)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(page_id) DO UPDATE SET position=excluded.position,printed_page=excluded.printed_page,
        excluded=excluded.excluded,duplicate_of=excluded.duplicate_of,markdown_file_id=excluded.markdown_file_id,confirmed_at=excluded.confirmed_at,
        row_revision=excluded.row_revision,status=excluded.status,updated_at=excluded.updated_at,error=excluded.error`).run(id, bookId, position, printedPage, excluded ? 1 : 0, duplicateOf ?? null, current, confirmed, revision, page.updatedAt, page.status, page.updatedAt, page.error ?? null);
			for (const asset of page.content?.assets ?? []) this.register(asset.path, "image/png");
			savePageMetadata(this.db, page);
			if (page.job && page.sha256) {
				const state = page.excluded || page.status === "received" ? "cancelled" : page.status === "queued" ? "queued" : page.status === "parsing" ? "running" : page.status === "failed" ? "failed" : "succeeded";
				if (!this.db.prepare(`INSERT INTO textbook_jobs(job_id,book_id,page_id,kind,request_key,input_hash,base_revision,provider,model,state,created_at,updated_at)
          VALUES(?,?,?,'parse',?,?,?,?,?,?,?,?)
          ON CONFLICT(job_id) DO UPDATE SET provider=excluded.provider,model=excluded.model,state=excluded.state,updated_at=max(textbook_jobs.updated_at,excluded.updated_at)
          WHERE textbook_jobs.kind='parse' AND textbook_jobs.page_id=excluded.page_id AND textbook_jobs.input_hash=excluded.input_hash`).run(`${bookId}:${page.job.id}`, bookId, id, page.job.id, page.sha256, revision, page.job.model.provider, page.job.model.model, state, page.updatedAt, page.updatedAt).changes) throw new Error("Textbook request key belongs to another task.");
			}
			return;
		}
		if (path.endsWith("/processing.json")) {
			const job = processingSchema.parse(raw), book = this.db.prepare("SELECT row_revision FROM textbooks WHERE book_id=?").get(job.bookId);
			if (!book || path !== `.study/textbooks/${job.bookId}/processing.json`) throw new Error("Unknown processing book.");
			const jobId = `${job.bookId}:${job.id}`;
			const latest = this.db.prepare(`SELECT job_id,created_at FROM textbook_jobs WHERE book_id=? AND kind='index'
        ORDER BY created_at DESC,rowid DESC LIMIT 1`).get(job.bookId);
			if (latest?.job_id !== jobId) {
				if (this.db.prepare("SELECT 1 FROM textbook_jobs WHERE job_id=?").get(jobId)) throw new Error("Textbook request key belongs to a different or superseded task.");
				this.db.prepare(`UPDATE textbook_jobs SET state='stale' WHERE book_id=? AND ${activeIndex}`).run(job.bookId);
			}
			const timestamp = Math.max(Number(latest?.created_at ?? 0), job.updatedAt);
			this.db.prepare(`INSERT INTO textbook_jobs(job_id,book_id,kind,request_key,input_hash,base_revision,provider,model,state,
        session_id,page_position,completed_pages,total_pages,source_key,attempts,retry_at,automatic,retry_uncertain,message,created_at,updated_at)
        VALUES(?,?,'index',?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
        ON CONFLICT(job_id) DO UPDATE SET provider=excluded.provider,model=excluded.model,state=excluded.state,
          session_id=excluded.session_id,page_position=excluded.page_position,completed_pages=excluded.completed_pages,
          total_pages=excluded.total_pages,source_key=excluded.source_key,attempts=excluded.attempts,retry_at=excluded.retry_at,
          automatic=excluded.automatic,retry_uncertain=excluded.retry_uncertain,message=excluded.message,updated_at=max(textbook_jobs.updated_at,excluded.updated_at)`).run(jobId, job.bookId, job.id, hash$7(job.sourceKey ?? job.id), book.row_revision, job.model.provider, job.model.model, job.state, job.sessionId ?? null, job.pagePosition ?? null, job.completedPages, job.totalPages, job.sourceKey ?? null, job.attempts ?? null, job.retryAt ?? null, job.automatic === void 0 ? null : Number(job.automatic), Number(job.retryUncertain), job.message ?? null, timestamp, timestamp);
			if (job.state === "ready" || job.state === "queued") {
				clearPublishedCandidates(this.db, job.bookId);
				this.clearReadCache();
			}
			return;
		}
		const index = knowledgeIndexSchema.parse(raw);
		if (path !== `.study/textbooks/${index.bookId}/knowledge.json`) throw new Error("Unknown directory book.");
		for (const page of index.pages) if (this.db.prepare("SELECT files.sha256 FROM pages JOIN files ON files.file_id=pages.markdown_file_id WHERE book_id=? AND page_id=? AND excluded=0").get(index.bookId, page.id)?.sha256 !== page.contentSha256 || hash$7(materialBytes(this.workspace, page.contentPath)) !== page.contentSha256) throw new Error("Directory requires current confirmed Markdown.");
		writeDirectory(this.db, index);
		this.db.prepare("UPDATE textbooks SET directory_revision=directory_revision+1,directory_hash=? WHERE book_id=?").run(index.review.candidateSha256, index.bookId);
	}
};
//#endregion
//#region lib/types/student/records/classroom.js
/** Course admissions, selected pages, recordings and classroom captures stored as relational rows. */
const classroomAnswersSchema = z.array(z.object({
	id: z.string(),
	question: z.string(),
	answer: z.union([z.string(), z.array(z.string())]),
	grade: z.number().nullable(),
	feedback: z.string(),
	correct: z.boolean().nullable().optional(),
	at: z.number().optional()
}));
const capture = z.object({
	binding: feedbackBindingSchema,
	stageId: z.string(),
	base: z.string(),
	learnerKey: z.string(),
	heads: feedbackCheckpointSchema.shape.attempts,
	questions: z.array(openmaicQuestionSchema)
});
const scope = ({ learnerId, termId }) => JSON.stringify({
	learnerId,
	termId
});
const hash$6 = (value) => createHash("sha256").update(value).digest("hex");
const text$4 = (value) => typeof value === "string" ? value : null;
const integer = (value) => typeof value === "number" && Number.isFinite(value) ? Math.trunc(value) : null;
const record = (value) => value !== null && typeof value === "object" && !Array.isArray(value) ? value : void 0;
const list = (value) => Array.isArray(value) ? value : void 0;
const flag = (value) => typeof value === "boolean" ? Number(value) : null;
const parseStamp = (value) => {
	if (typeof value !== "string") return null;
	const at = Date.parse(value);
	return Number.isFinite(at) ? at : null;
};
const parseJson = (value) => typeof value === "string" ? JSON.parse(value) : value;
const tables$2 = `
CREATE TABLE IF NOT EXISTS interactive_courses(
  course_id TEXT PRIMARY KEY,
  term_id TEXT,
  learner_id TEXT,
  session_id TEXT,
  request_id TEXT,
  input_hash TEXT,
  book_id TEXT,
  directory_hash TEXT,
  lesson_id TEXT,
  unit_id INTEGER,
  unit_title TEXT,
  selection_mode TEXT,
  selection_requirement TEXT,
  has_selection_page_ids INTEGER NOT NULL DEFAULT 0 CHECK(has_selection_page_ids IN (0,1)),
  has_selection_audio_ids INTEGER NOT NULL DEFAULT 0 CHECK(has_selection_audio_ids IN (0,1)),
  title TEXT,
  lesson_title TEXT,
  requirement TEXT,
  approved_requirement_hash TEXT,
  subject TEXT,
  lesson_subject TEXT,
  source_path TEXT,
  source_hash TEXT,
  source_file_id TEXT REFERENCES files(file_id),
  status TEXT,
  base TEXT,
  lesson_learner_id TEXT,
  lesson_term_id TEXT,
  lesson_block_id TEXT,
  learner_key TEXT,
  job_id TEXT,
  poll_url TEXT,
  run_id TEXT,
  command_id TEXT,
  retryable INTEGER CHECK(retryable IN (0,1)),
  classroom_id TEXT,
  url TEXT,
  warning TEXT,
  error TEXT,
  objective_id TEXT,
  lesson_created_at TEXT,
  lesson_updated_at TEXT,
  results_seen INTEGER NOT NULL DEFAULT 0 CHECK(results_seen IN (0,1)),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS interactive_courses_owner ON interactive_courses(learner_id, term_id);
CREATE TABLE IF NOT EXISTS course_selection_pages(
  course_id TEXT NOT NULL REFERENCES interactive_courses(course_id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  page_id TEXT NOT NULL,
  PRIMARY KEY(course_id, position)
) STRICT;
CREATE TABLE IF NOT EXISTS course_pages(
  course_id TEXT NOT NULL REFERENCES interactive_courses(course_id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  lesson_id TEXT,
  page_id TEXT,
  filename TEXT,
  image_file_id TEXT REFERENCES files(file_id),
  PRIMARY KEY(course_id, position)
) STRICT;
CREATE TABLE IF NOT EXISTS course_audio(
  course_id TEXT NOT NULL REFERENCES interactive_courses(course_id) ON DELETE CASCADE,
  audio_id TEXT NOT NULL REFERENCES textbook_audio(audio_id),
  position INTEGER NOT NULL,
  PRIMARY KEY(course_id, audio_id),
  UNIQUE(course_id, position)
) STRICT;
CREATE TABLE IF NOT EXISTS lesson_audio_titles(
  course_id TEXT NOT NULL REFERENCES interactive_courses(course_id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  title TEXT NOT NULL,
  PRIMARY KEY(course_id, position)
) STRICT;
CREATE TABLE IF NOT EXISTS course_jobs(
  course_id TEXT PRIMARY KEY REFERENCES interactive_courses(course_id) ON DELETE CASCADE,
  key_order TEXT NOT NULL,
  learner_id TEXT, term_id TEXT, block_id TEXT, learner_key TEXT, base_url TEXT, requirement_hash TEXT,
  status TEXT, job_id TEXT, poll_url TEXT, classroom_id TEXT, url TEXT, warning TEXT, error TEXT,
  retryable INTEGER CHECK(retryable IN (0,1)),
  pending_retry_command_id TEXT, pending_retry_element_id TEXT
) STRICT;
CREATE TABLE IF NOT EXISTS course_feedback(
  course_id TEXT PRIMARY KEY REFERENCES interactive_courses(course_id) ON DELETE CASCADE,
  binding_id TEXT, learner_id TEXT, term_id TEXT, block_id TEXT, goal_id TEXT, family_id TEXT,
  scope_id TEXT, description TEXT, modality TEXT, number_max INTEGER
) STRICT;
CREATE TABLE IF NOT EXISTS course_feedback_vocabulary(
  course_id TEXT NOT NULL REFERENCES course_feedback(course_id) ON DELETE CASCADE,
  position INTEGER NOT NULL, term TEXT NOT NULL, PRIMARY KEY(course_id, position)
) STRICT;
CREATE TABLE IF NOT EXISTS course_checkpoint(
  course_id TEXT PRIMARY KEY REFERENCES interactive_courses(course_id) ON DELETE CASCADE,
  binding_id TEXT
) STRICT;
CREATE TABLE IF NOT EXISTS course_checkpoint_attempts(
  course_id TEXT NOT NULL REFERENCES course_checkpoint(course_id) ON DELETE CASCADE,
  position INTEGER NOT NULL, attempt_id TEXT NOT NULL, seq INTEGER NOT NULL, PRIMARY KEY(course_id, position)
) STRICT;
CREATE TABLE IF NOT EXISTS course_summary(
  course_id TEXT PRIMARY KEY REFERENCES interactive_courses(course_id) ON DELETE CASCADE,
  fetched_at TEXT, outline TEXT
) STRICT;
CREATE TABLE IF NOT EXISTS course_summary_scenes(
  course_id TEXT NOT NULL REFERENCES course_summary(course_id) ON DELETE CASCADE,
  position INTEGER NOT NULL, title TEXT NOT NULL, summary TEXT, PRIMARY KEY(course_id, position)
) STRICT;
CREATE TABLE IF NOT EXISTS classroom_captures(
  course_id TEXT PRIMARY KEY REFERENCES interactive_courses(course_id), capture_key TEXT NOT NULL UNIQUE,
  binding TEXT NOT NULL, stage_id TEXT NOT NULL, base TEXT NOT NULL, learner_key TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS classroom_heads(
  course_id TEXT REFERENCES classroom_captures(course_id), position INTEGER, attempt TEXT NOT NULL, seq INTEGER NOT NULL,
  PRIMARY KEY(course_id,position)
) STRICT;
CREATE TABLE IF NOT EXISTS classroom_items(
  question_id TEXT PRIMARY KEY REFERENCES questions, course_id TEXT NOT NULL REFERENCES classroom_captures(course_id),
  position INTEGER NOT NULL, scene TEXT NOT NULL, slot TEXT NOT NULL, snapshot_hash TEXT NOT NULL,
  stage_revision INTEGER, scene_revision INTEGER, points REAL, comment_prompt TEXT, has_answer INTEGER,
  has_options INTEGER NOT NULL, multiple_keys INTEGER NOT NULL, extensions TEXT,
  UNIQUE(course_id,position), UNIQUE(course_id,scene,slot)
) STRICT;
CREATE TABLE IF NOT EXISTS question_options(
  question_id TEXT REFERENCES questions, position INTEGER, value TEXT NOT NULL, label TEXT NOT NULL, extensions TEXT,
  PRIMARY KEY(question_id,position)
) STRICT;
CREATE TABLE IF NOT EXISTS question_keys(
  question_id TEXT NOT NULL REFERENCES questions, part_id TEXT, position INTEGER NOT NULL, value TEXT NOT NULL
) STRICT;
CREATE UNIQUE INDEX IF NOT EXISTS question_keys_whole ON question_keys(question_id, position) WHERE part_id IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS question_keys_part ON question_keys(question_id, part_id, position) WHERE part_id IS NOT NULL;
CREATE TABLE IF NOT EXISTS classroom_responses(
  answer_id TEXT PRIMARY KEY REFERENCES answers, course_id TEXT NOT NULL REFERENCES interactive_courses(course_id), response_id TEXT NOT NULL,
  position INTEGER NOT NULL, multiple INTEGER NOT NULL, supplied_grade INTEGER NOT NULL, source_attempt TEXT, submission TEXT,
  UNIQUE(course_id,response_id), UNIQUE(course_id,position)
) STRICT;
CREATE TABLE IF NOT EXISTS answer_choices(
  answer_id TEXT REFERENCES answers, position INTEGER, value TEXT NOT NULL, PRIMARY KEY(answer_id,position)
) STRICT;`;
const tableExists$1 = (db, name) => !!db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name=?").get(name);
const insertRow = (db, table, values) => {
	const columns = Object.keys(values);
	db.prepare(`INSERT INTO ${table}(${columns.join(",")}) VALUES(${columns.map(() => "?").join(",")})`).run(...columns.map((column) => values[column]));
};
function dirName(id) {
	return /^[a-zA-Z0-9_-]{1,80}$/u.test(id) ? id : hash$6(id).slice(0, 40);
}
function fileName(name, fallback) {
	return name.length > 0 && name.length <= 120 && name !== "." && name !== ".." && !/[\\/:\0\r\n]/u.test(name) ? name : fallback;
}
function imageMediaType(name) {
	const extension = name.split(".").at(-1)?.toLowerCase();
	return extension === "webp" ? "image/webp" : extension === "png" ? "image/png" : extension === "jpg" || extension === "jpeg" ? "image/jpeg" : extension === "gif" ? "image/gif" : "application/octet-stream";
}
function putMaterial(db, workspace, path, bytes, mediaType, createdAt) {
	writeMaterialFile(workspace, path, bytes);
	return registerFileMetadata(db, {
		path,
		sha256: hash$6(bytes),
		byteLength: bytes.length,
		mediaType,
		createdAt
	});
}
function readAdmission(db, id) {
	const course = db.prepare("SELECT learner_id,term_id,subject,session_id,created_at FROM interactive_courses WHERE course_id=?").get(id);
	if (!course) throw new Error("Course not found.");
	return {
		learnerId: String(course.learner_id ?? ""),
		termId: String(course.term_id ?? ""),
		subject: String(course.subject ?? ""),
		sessionId: String(course.session_id ?? ""),
		createdAt: Number(course.created_at ?? 0)
	};
}
function insertQuestion(db, course, type, stem, key, explanation) {
	const id = randomUUID();
	db.prepare(`INSERT INTO questions(id,owner,subject_id,type,stem,reference_answer,explanation,created_at) VALUES(?,?,?,?,?,?,?,?)`).run(id, scope(course), course.subject, type, stem, key ?? null, explanation ?? null, course.createdAt);
	return id;
}
const extraFields = (fields) => Object.keys(fields).length ? JSON.stringify(fields) : null;
function saveCapture(db, key, raw) {
	const value = capture.parse(raw), id = value.binding.blockId, course = readAdmission(db, id);
	if (course.learnerId !== value.binding.learnerId || course.termId !== value.binding.termId) throw new Error("Course owner changed.");
	const prior = db.prepare("SELECT capture_key FROM classroom_captures WHERE course_id=?").get(id);
	if (prior?.capture_key === key) return;
	if (prior) throw new Error("Conflicting classroom capture.");
	db.prepare("INSERT INTO classroom_captures VALUES(?,?,?,?,?,?)").run(id, key, JSON.stringify(value.binding), value.stageId, value.base, value.learnerKey);
	value.heads.forEach((head, i) => db.prepare("INSERT INTO classroom_heads VALUES(?,?,?,?)").run(id, i, head.attemptId, head.seq));
	value.questions.forEach((item, i) => {
		const { id: slot, type, question, options, answer, analysis, points, commentPrompt, hasAnswer, ...extra } = officialQuestionSchema.parse(item.snapshot);
		if (item.bindingId !== value.binding.bindingId || slot !== item.questionId) throw new Error("Conflicting classroom question ID.");
		const q = insertQuestion(db, course, type, question, typeof answer === "string" ? answer : void 0, analysis);
		const rev = item.revision.kind === "manifest" ? item.revision : void 0;
		db.prepare("INSERT INTO classroom_items VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)").run(q, id, i, item.sceneId, slot, item.snapshotHash, rev?.stageRev ?? null, rev?.sceneRev ?? null, points ?? null, commentPrompt ?? null, hasAnswer === void 0 ? null : Number(hasAnswer), Number(!!options), Number(Array.isArray(answer)), extraFields(extra));
		options?.forEach(({ value, label, ...fields }, j) => db.prepare("INSERT INTO question_options VALUES(?,?,?,?,?)").run(q, j, value, label, extraFields(fields)));
		if (Array.isArray(answer)) answer.forEach((v, j) => db.prepare("INSERT INTO question_keys(question_id,part_id,position,value) VALUES(?,NULL,?,?)").run(q, j, v));
	});
}
function choices(db, questionId) {
	return db.prepare("SELECT value,label,extensions FROM question_options WHERE question_id=? ORDER BY position").all(questionId).map((row) => ({
		value: String(row.value),
		label: String(row.label),
		...JSON.parse(String(row.extensions ?? "{}"))
	}));
}
/** Return the exact provider DTO, including extension fields and empty option lists. */
function courseCapture(db, key, raw) {
	if (raw !== void 0) migrateTables(db, () => saveCapture(db, key, raw));
	const header = db.prepare("SELECT * FROM classroom_captures WHERE capture_key=?").get(key);
	if (!header) return void 0;
	const binding = feedbackBindingSchema.parse(JSON.parse(String(header.binding))), id = binding.blockId;
	const heads = db.prepare("SELECT attempt AS attemptId,seq FROM classroom_heads WHERE course_id=? ORDER BY position").all(id);
	const questions = db.prepare(`SELECT * FROM classroom_items i JOIN questions q ON q.id=i.question_id
    WHERE course_id=? ORDER BY position`).all(id).map((r) => ({
		bindingId: binding.bindingId,
		sceneId: r.scene,
		questionId: r.slot,
		snapshotHash: r.snapshot_hash,
		revision: r.stage_revision === null ? { kind: "unavailable" } : {
			kind: "manifest",
			stageRev: r.stage_revision,
			sceneRev: r.scene_revision
		},
		snapshot: {
			id: r.slot,
			type: r.type,
			question: r.stem,
			...r.has_options && { options: choices(db, String(r.question_id)) },
			...r.multiple_keys ? { answer: db.prepare("SELECT value FROM question_keys WHERE question_id=? AND part_id IS NULL ORDER BY position").all(r.question_id).map((x) => x.value) } : r.reference_answer !== null && { answer: r.reference_answer },
			...r.explanation !== null && { analysis: r.explanation },
			...r.comment_prompt !== null && { commentPrompt: r.comment_prompt },
			...r.has_answer !== null && { hasAnswer: !!r.has_answer },
			...r.points !== null && { points: r.points },
			...JSON.parse(String(r.extensions ?? "{}"))
		}
	}));
	return capture.parse({
		binding,
		stageId: header.stage_id,
		base: header.base,
		learnerKey: header.learner_key,
		heads,
		questions
	});
}
function prompt(db, row) {
	return [String(row.stem), ...choices(db, String(row.question_id)).map((o) => `${o.value}. ${o.label}`)].join("\n");
}
function courseResults(db, id) {
	const items = db.prepare(`SELECT c.*,a.*,q.stem FROM classroom_responses c JOIN answers a ON a.id=c.answer_id
    JOIN questions q ON q.id=a.question_id WHERE c.course_id=? ORDER BY c.position`).all(id);
	return classroomAnswersSchema.parse(items.map((r) => ({
		id: r.response_id,
		question: prompt(db, r),
		grade: r.score,
		feedback: r.feedback,
		answer: r.multiple ? db.prepare("SELECT value FROM answer_choices WHERE answer_id=? ORDER BY position").all(r.answer_id).map((x) => x.value) : r.response,
		...r.answered_at !== null && { at: r.answered_at },
		...r.supplied_grade && { correct: r.judgment === "unknown" ? null : r.judgment === "correct" }
	})));
}
/** Old caches contain the complete rendering and submission time, but no provider attempt key. */
function saveCourseResults(db, id, raw, observations = []) {
	const rows = classroomAnswersSchema.parse(raw);
	const sources = new Map(observations.map((r) => [r.responseId, r.source]));
	migrateTables(db, () => {
		const course = readAdmission(db, id);
		const items = db.prepare(`SELECT i.*,q.stem FROM classroom_items i JOIN questions q ON q.id=i.question_id WHERE course_id=?`).all(id).map((row) => ({
			row,
			text: prompt(db, row)
		}));
		const previous = new Map(courseResults(db, id).map((row) => [row.id, row]));
		const activities = /* @__PURE__ */ new Map();
		for (const [i, r] of rows.entries()) {
			const source = sources.get(r.id), prior = previous.get(r.id);
			const judgment = r.correct == null ? "unknown" : r.correct ? "correct" : "wrong";
			if (prior) {
				if (JSON.stringify(prior.answer) !== JSON.stringify(r.answer) || prior.at !== r.at || r.question !== prior.question) throw new Error("The original classroom answer changed.");
				db.prepare(`UPDATE answers SET judgment=?,score=?,feedback=?,confirmed=? WHERE id=(SELECT answer_id FROM classroom_responses WHERE course_id=? AND response_id=?)`).run(judgment, r.grade, r.feedback, Number(r.correct != null), id, r.id);
				db.prepare("UPDATE classroom_responses SET supplied_grade=? WHERE course_id=? AND response_id=?").run(Number(r.correct !== void 0), id, r.id);
				continue;
			}
			const matching = items.filter(({ row, text }) => text === r.question && (!source || row.scene === source.sceneId && row.slot === source.questionId));
			const q = matching.length === 1 ? String(matching[0].row.question_id) : insertQuestion(db, course, "classroom", r.question);
			const group = source?.attemptId ? "attempt/" + source.attemptId : r.at !== void 0 ? "time/" + r.at : "response/" + r.id;
			let attempt = activities.get(group);
			if (!attempt && source?.attemptId) {
				const earlier = db.prepare(`SELECT a.attempt_id FROM answers a JOIN classroom_responses c ON c.answer_id=a.id
          WHERE c.course_id=? AND c.source_attempt=?`).get(id, source.attemptId);
				if (earlier) attempt = String(earlier.attempt_id);
			}
			if (!attempt) {
				attempt = randomUUID();
				db.prepare(`INSERT INTO attempts(id,owner,learner_id,term_id,source,started_at,submitted_at,status,source_session_id)
          VALUES(?,?,?,?,'course',?,?,'submitted',?)`).run(attempt, scope(course), course.learnerId, course.termId, r.at ?? course.createdAt, r.at ?? null, course.sessionId);
			}
			activities.set(group, attempt);
			const answer = randomUUID(), multiple = Array.isArray(r.answer);
			db.prepare(`INSERT INTO answers(id,attempt_id,question_id,slot,position,response,judgment,score,grading,answered_at,feedback,confirmed)
        VALUES(?,?,?,?,?,?,?,?,'classroom',?,?,?)`).run(answer, attempt, q, r.id, i, typeof r.answer === "string" ? r.answer : null, judgment, r.grade, r.at ?? null, r.feedback, Number(r.correct != null));
			db.prepare("INSERT INTO classroom_responses VALUES(?,?,?,?,?,?,?,?)").run(answer, id, r.id, i, Number(multiple), Number(r.correct !== void 0), source?.attemptId ?? null, source?.submission.id ?? null);
			if (Array.isArray(r.answer)) r.answer.forEach((value, j) => db.prepare("INSERT INTO answer_choices VALUES(?,?,?)").run(answer, j, value));
		}
		db.prepare("UPDATE interactive_courses SET results_seen=1 WHERE course_id=?").run(id);
	});
}
function lessonValues(value) {
	return {
		status: text$4(value.status),
		lesson_created_at: text$4(value.createdAt),
		lesson_updated_at: text$4(value.updatedAt),
		lesson_title: text$4(value.title),
		requirement: text$4(value.requirement),
		approved_requirement_hash: text$4(value.approvedRequirementHash),
		lesson_subject: text$4(value.subject),
		objective_id: text$4(value.objectiveId),
		base: text$4(value.base),
		lesson_learner_id: text$4(value.learnerId),
		lesson_term_id: text$4(value.termId),
		lesson_block_id: text$4(value.blockId),
		learner_key: text$4(value.learnerKey),
		job_id: text$4(value.jobId),
		poll_url: text$4(value.pollUrl),
		run_id: text$4(value.runId),
		command_id: text$4(value.commandId),
		retryable: flag(value.retryable),
		classroom_id: text$4(value.classroomId),
		url: text$4(value.url),
		warning: text$4(value.warning),
		error: text$4(value.error)
	};
}
function saveLessonExtras(db, courseId, value) {
	db.prepare("DELETE FROM lesson_audio_titles WHERE course_id=?").run(courseId);
	db.prepare("DELETE FROM course_feedback_vocabulary WHERE course_id=?").run(courseId);
	db.prepare("DELETE FROM course_feedback WHERE course_id=?").run(courseId);
	db.prepare("DELETE FROM course_checkpoint_attempts WHERE course_id=?").run(courseId);
	db.prepare("DELETE FROM course_checkpoint WHERE course_id=?").run(courseId);
	db.prepare("DELETE FROM course_summary_scenes WHERE course_id=?").run(courseId);
	db.prepare("DELETE FROM course_summary WHERE course_id=?").run(courseId);
	list(value.audioTitles)?.forEach((title, position) => {
		if (typeof title === "string") db.prepare("INSERT INTO lesson_audio_titles VALUES(?,?,?)").run(courseId, position, title);
	});
	const feedback = record(value.feedback);
	if (feedback) {
		const bind = record(feedback.scope) ?? {};
		db.prepare(`INSERT INTO course_feedback(course_id,binding_id,learner_id,term_id,block_id,goal_id,family_id,scope_id,description,modality,number_max)
      VALUES(?,?,?,?,?,?,?,?,?,?,?)`).run(courseId, text$4(feedback.bindingId), text$4(feedback.learnerId), text$4(feedback.termId), text$4(feedback.blockId), text$4(feedback.goalId), text$4(feedback.familyId), text$4(bind.id), text$4(bind.description), text$4(bind.modality), integer(bind.numberMax));
		list(bind.vocabulary)?.forEach((term, position) => {
			if (typeof term === "string") db.prepare("INSERT INTO course_feedback_vocabulary VALUES(?,?,?)").run(courseId, position, term);
		});
	}
	const checkpoint = record(value.checkpoint);
	if (checkpoint) {
		db.prepare("INSERT INTO course_checkpoint VALUES(?,?)").run(courseId, text$4(checkpoint.bindingId));
		list(checkpoint.attempts)?.forEach((attempt, position) => {
			const entry = record(attempt);
			if (entry && typeof entry.attemptId === "string" && typeof entry.seq === "number") db.prepare("INSERT INTO course_checkpoint_attempts VALUES(?,?,?,?)").run(courseId, position, entry.attemptId, Math.trunc(entry.seq));
		});
	}
	const summary = record(value.summary);
	if (summary) {
		db.prepare("INSERT INTO course_summary VALUES(?,?,?)").run(courseId, text$4(summary.fetchedAt), text$4(summary.outline));
		list(summary.scenes)?.forEach((scene, position) => {
			const entry = record(scene);
			if (entry && typeof entry.title === "string") db.prepare("INSERT INTO course_summary_scenes VALUES(?,?,?,?)").run(courseId, position, entry.title, text$4(entry.summary));
		});
	}
}
const jobColumns = {
	learnerId: "learner_id",
	termId: "term_id",
	blockId: "block_id",
	learnerKey: "learner_key",
	baseUrl: "base_url",
	requirementHash: "requirement_hash",
	status: "status",
	jobId: "job_id",
	pollUrl: "poll_url",
	classroomId: "classroom_id",
	url: "url",
	warning: "warning",
	error: "error"
};
const canonicalJobKeys = [
	"learnerId",
	"termId",
	"blockId",
	"learnerKey",
	"baseUrl",
	"requirementHash",
	"status",
	"jobId",
	"pollUrl",
	"classroomId",
	"url",
	"warning",
	"error",
	"retryable",
	"pendingRetry"
];
function saveJobRow(db, courseId, payload) {
	db.prepare("DELETE FROM course_jobs WHERE course_id=?").run(courseId);
	const job = record(payload);
	if (!job) throw new Error("Invalid course generation job.");
	const pending = record(job.pendingRetry);
	const values = {
		course_id: courseId,
		key_order: Object.keys(job).join("\n"),
		retryable: flag(job.retryable),
		pending_retry_command_id: pending ? text$4(pending.commandId) : null,
		pending_retry_element_id: pending ? text$4(pending.elementId) : null
	};
	for (const [key, column] of Object.entries(jobColumns)) values[column] = text$4(job[key]);
	insertRow(db, "course_jobs", values);
}
function jobFromRow(db, courseId) {
	const row = db.prepare("SELECT * FROM course_jobs WHERE course_id=?").get(courseId);
	if (!row) return null;
	const getters = {
		retryable: () => {
			const value = integer(row.retryable);
			return value === null ? void 0 : value !== 0;
		},
		pendingRetry: () => {
			const commandId = text$4(row.pending_retry_command_id);
			if (commandId === null) return void 0;
			const elementId = text$4(row.pending_retry_element_id);
			return {
				commandId,
				...elementId === null ? {} : { elementId }
			};
		}
	};
	for (const [key, column] of Object.entries(jobColumns)) getters[key] = () => {
		const value = text$4(row[column]);
		return value === null ? void 0 : value;
	};
	const order = String(row.key_order ?? "").split("\n").filter(Boolean);
	const out = {};
	for (const key of /* @__PURE__ */ new Set([...order, ...canonicalJobKeys])) {
		const value = getters[key]?.();
		if (value !== void 0) out[key] = value;
	}
	return JSON.stringify(out);
}
function feedbackFromRow(db, row) {
	const out = {};
	const bindingId = text$4(row.binding_id);
	if (bindingId !== null) out.bindingId = bindingId;
	const learnerId = text$4(row.learner_id);
	if (learnerId !== null) out.learnerId = learnerId;
	const termId = text$4(row.term_id);
	if (termId !== null) out.termId = termId;
	const blockId = text$4(row.block_id);
	if (blockId !== null) out.blockId = blockId;
	const goalId = text$4(row.goal_id);
	if (goalId !== null) out.goalId = goalId;
	const familyId = text$4(row.family_id);
	if (familyId !== null) out.familyId = familyId;
	const scopeValue = {};
	const scopeId = text$4(row.scope_id);
	if (scopeId !== null) scopeValue.id = scopeId;
	const description = text$4(row.description);
	if (description !== null) scopeValue.description = description;
	const modality = text$4(row.modality);
	if (modality !== null) scopeValue.modality = modality;
	const numberMax = integer(row.number_max);
	if (numberMax !== null) scopeValue.numberMax = numberMax;
	const vocabulary = db.prepare("SELECT term FROM course_feedback_vocabulary WHERE course_id=? ORDER BY position").all(String(row.course_id)).map((item) => String(item.term));
	if (vocabulary.length) scopeValue.vocabulary = vocabulary;
	if (Object.keys(scopeValue).length) out.scope = scopeValue;
	return out;
}
function checkpointFromRow(db, row) {
	const out = {};
	const bindingId = text$4(row.binding_id);
	if (bindingId !== null) out.bindingId = bindingId;
	out.attempts = db.prepare("SELECT attempt_id,seq FROM course_checkpoint_attempts WHERE course_id=? ORDER BY position").all(String(row.course_id)).map((item) => ({
		attemptId: String(item.attempt_id),
		seq: Number(item.seq)
	}));
	return out;
}
function summaryFromRow(db, row) {
	const out = {};
	const fetchedAt = text$4(row.fetched_at);
	if (fetchedAt !== null) out.fetchedAt = fetchedAt;
	const outline = text$4(row.outline);
	if (outline !== null) out.outline = outline;
	out.scenes = db.prepare("SELECT title,summary FROM course_summary_scenes WHERE course_id=? ORDER BY position").all(String(row.course_id)).map((item) => ({
		title: String(item.title),
		...item.summary === null ? {} : { summary: String(item.summary) }
	}));
	return out;
}
function courseAudio(db, courseId) {
	return db.prepare(`SELECT ${audioColumns} FROM course_audio c JOIN textbook_audio a ON a.audio_id=c.audio_id
    JOIN files f ON f.file_id=a.file_id WHERE c.course_id=? ORDER BY c.position`).all(courseId).map((row) => lessonAudioFromRow(db, row));
}
function sourceLessonId(bookId, lessonId) {
	return bookId !== null && lessonId.startsWith(bookId + ":") ? lessonId.slice(bookId.length + 1) : lessonId;
}
function lessonFromRow(db, row) {
	const id = String(row.course_id);
	const out = {};
	const titles = db.prepare("SELECT title FROM lesson_audio_titles WHERE course_id=? ORDER BY position").all(id).map((item) => String(item.title));
	const feedback = db.prepare("SELECT * FROM course_feedback WHERE course_id=?").get(id);
	const checkpoint = db.prepare("SELECT * FROM course_checkpoint WHERE course_id=?").get(id);
	const summary = db.prepare("SELECT * FROM course_summary WHERE course_id=?").get(id);
	const status = text$4(row.status), createdAt = text$4(row.lesson_created_at), updatedAt = text$4(row.lesson_updated_at);
	const title = text$4(row.lesson_title), requirement = text$4(row.requirement), approved = text$4(row.approved_requirement_hash);
	const subject = text$4(row.lesson_subject), objectiveId = text$4(row.objective_id), base = text$4(row.base);
	const learnerId = text$4(row.lesson_learner_id), termId = text$4(row.lesson_term_id), blockId = text$4(row.lesson_block_id);
	const learnerKey = text$4(row.learner_key), jobId = text$4(row.job_id), pollUrl = text$4(row.poll_url), runId = text$4(row.run_id);
	const commandId = text$4(row.command_id), retryable = integer(row.retryable), classroomId = text$4(row.classroom_id);
	const url = text$4(row.url), warning = text$4(row.warning), error = text$4(row.error);
	if ([
		status,
		createdAt,
		updatedAt,
		title,
		requirement,
		approved,
		subject,
		objectiveId,
		base,
		learnerId,
		termId,
		blockId,
		learnerKey,
		jobId,
		pollUrl,
		runId,
		commandId,
		retryable,
		classroomId,
		url,
		warning,
		error
	].every((value) => value === null) && !titles.length && !feedback && !checkpoint && !summary) return "{}";
	out.id = id;
	if (status !== null) out.status = status;
	if (createdAt !== null) out.createdAt = createdAt;
	if (updatedAt !== null) out.updatedAt = updatedAt;
	if (title !== null) out.title = title;
	if (requirement !== null) out.requirement = requirement;
	if (approved !== null) out.approvedRequirementHash = approved;
	if (subject !== null) out.subject = subject;
	if (titles.length) out.audioTitles = titles;
	if (objectiveId !== null) out.objectiveId = objectiveId;
	if (base !== null) out.base = base;
	if (learnerId !== null) out.learnerId = learnerId;
	if (termId !== null) out.termId = termId;
	if (blockId !== null) out.blockId = blockId;
	if (learnerKey !== null) out.learnerKey = learnerKey;
	if (jobId !== null) out.jobId = jobId;
	if (pollUrl !== null) out.pollUrl = pollUrl;
	if (runId !== null) out.runId = runId;
	if (commandId !== null) out.commandId = commandId;
	if (retryable !== null) out.retryable = retryable !== 0;
	if (classroomId !== null) out.classroomId = classroomId;
	if (url !== null) out.url = url;
	if (warning !== null) out.warning = warning;
	if (error !== null) out.error = error;
	if (feedback) out.feedback = feedbackFromRow(db, feedback);
	if (checkpoint) out.checkpoint = checkpointFromRow(db, checkpoint);
	if (summary) out.summary = summaryFromRow(db, summary);
	return JSON.stringify(out);
}
function admissionFromRow(db, row) {
	const id = String(row.course_id);
	const selection = {};
	const bookId = text$4(row.book_id), directoryHash = text$4(row.directory_hash), lessonId = text$4(row.lesson_id);
	if (bookId !== null) selection.bookId = bookId;
	if (directoryHash !== null) selection.indexSha256 = directoryHash;
	if (lessonId !== null) selection.target = { lessonId: sourceLessonId(bookId, lessonId) };
	else {
		const unit = text$4(row.unit_title);
		if (unit !== null) selection.target = { unit };
	}
	const mode = text$4(row.selection_mode), requirement = text$4(row.selection_requirement);
	if (mode !== null) selection.mode = mode;
	if (requirement !== null) selection.requirement = requirement;
	if (Number(row.has_selection_page_ids ?? 0)) selection.pageIds = db.prepare("SELECT page_id FROM course_selection_pages WHERE course_id=? ORDER BY position").all(id).map((item) => String(item.page_id));
	if (Number(row.has_selection_audio_ids ?? 0)) selection.audioIds = db.prepare("SELECT audio_id FROM course_audio WHERE course_id=? ORDER BY position").all(id).map((item) => String(item.audio_id));
	const out = { id };
	const requestId = text$4(row.request_id), inputHash = text$4(row.input_hash), sessionId = text$4(row.session_id);
	const learnerId = text$4(row.learner_id), termId = text$4(row.term_id), title = text$4(row.title), subject = text$4(row.subject);
	const sourcePath = text$4(row.source_path), sourceHash = text$4(row.source_hash);
	if (requestId !== null) out.requestId = requestId;
	if (inputHash !== null) out.hash = inputHash;
	if (sessionId !== null) out.sessionId = sessionId;
	if (learnerId !== null) out.learnerId = learnerId;
	if (termId !== null) out.termId = termId;
	if (Object.keys(selection).length) out.selection = selection;
	if (title !== null) out.title = title;
	if (subject !== null) out.subject = subject;
	if (sourcePath !== null) out.sourcePath = sourcePath;
	if (sourceHash !== null) out.sourceHash = sourceHash;
	const audio = courseAudio(db, id);
	if (audio.length) out.audio = audio;
	out.lessonId = id;
	const createdAt = integer(row.created_at);
	if (createdAt !== null) out.createdAt = createdAt;
	return JSON.stringify(out);
}
function courseImages(db, workspace, courseId) {
	const rows = db.prepare(`SELECT p.filename,f.relative_path FROM course_pages p JOIN files f ON f.file_id=p.image_file_id
    WHERE p.course_id=? AND p.image_file_id IS NOT NULL ORDER BY p.position`).all(courseId);
	return JSON.stringify(rows.map((row) => ({
		filename: String(row.filename),
		data: materialBytes(workspace, String(row.relative_path)).toString("base64")
	})));
}
function ensureCourseAudio(db, snapshot, createdAt) {
	const id = text$4(snapshot.id);
	if (!id) return false;
	if (db.prepare("SELECT 1 FROM textbook_audio WHERE audio_id=?").get(id)) return true;
	const bookId = text$4(snapshot.bookId), lessonId = text$4(snapshot.lessonId), path = text$4(snapshot.path);
	const sha256 = text$4(snapshot.sha256), mediaType = text$4(snapshot.mediaType), byteLength = integer(snapshot.byteLength);
	const duration = typeof snapshot.duration === "number" && Number.isFinite(snapshot.duration) ? snapshot.duration : null;
	if (!bookId || !lessonId || !path || !sha256 || !mediaType || byteLength === null || duration === null) return false;
	const audioCreated = integer(snapshot.createdAt) ?? createdAt;
	const fileId = registerFileMetadata(db, {
		path,
		sha256,
		byteLength,
		mediaType,
		createdAt: audioCreated
	});
	db.prepare(`INSERT INTO textbook_audio(audio_id,lesson_id,file_id,title,description,filename,duration_seconds,created_at,retired_at)
    VALUES(?,?,?,?,?,?,?,?,?)`).run(id, `${bookId}:${lessonId}`, fileId, text$4(snapshot.title) ?? "", text$4(snapshot.description) ?? "", text$4(snapshot.filename) ?? "", duration, audioCreated, audioCreated);
	list(snapshot.pageIds)?.forEach((pageId, position) => {
		if (typeof pageId === "string") db.prepare("INSERT INTO audio_pages VALUES(?,?,?)").run(id, position, pageId);
	});
	return true;
}
function resolveLesson(db, bookId, sourceLesson) {
	if (sourceLesson === null) return null;
	if (bookId === null || !tableExists$1(db, "lessons")) return sourceLesson;
	const candidate = sourceLesson.startsWith(bookId + ":") ? sourceLesson : `${bookId}:${sourceLesson}`;
	return db.prepare("SELECT 1 FROM lessons WHERE chapter_id=? AND book_id=?").get(candidate, bookId) ? candidate : sourceLesson;
}
function resolveUnit(db, bookId, unitTitle) {
	if (bookId === null || unitTitle === null || !tableExists$1(db, "units")) return null;
	const row = db.prepare("SELECT unit_id FROM units WHERE book_id=? AND title=?").get(bookId, unitTitle);
	return row ? Number(row.unit_id) : null;
}
function selectedPages(db, bookId, sourceLesson, unitTitle, pageIds) {
	if (bookId === null || !tableExists$1(db, "lessons") || !tableExists$1(db, "chapter_pages")) return [];
	let lessons = [];
	if (sourceLesson !== null) {
		const candidate = sourceLesson.startsWith(bookId + ":") ? sourceLesson : `${bookId}:${sourceLesson}`;
		const row = db.prepare("SELECT chapter_id FROM lessons WHERE chapter_id=? AND book_id=?").get(candidate, bookId);
		if (row) lessons = [row];
	} else if (unitTitle !== null) {
		const unit = db.prepare("SELECT unit_id FROM units WHERE book_id=? AND title=?").get(bookId, unitTitle);
		if (unit) lessons = db.prepare("SELECT chapter_id FROM lessons WHERE unit_id=? AND retired_at IS NULL ORDER BY position").all(Number(unit.unit_id));
	}
	const selected = pageIds ? new Set(pageIds) : void 0, pages = [];
	for (const lesson of lessons) for (const page of db.prepare("SELECT page_id FROM chapter_pages WHERE book_id=? AND chapter_id=? ORDER BY position").all(bookId, String(lesson.chapter_id))) {
		const pageId = String(page.page_id);
		if (!selected || selected.has(pageId)) pages.push({
			lesson_id: String(lesson.chapter_id),
			page_id: pageId
		});
	}
	return pages;
}
function insertPages(db, workspace, courseId, createdAt, bookId, sourceLesson, unitTitle, pageIds, images) {
	const pages = selectedPages(db, bookId, sourceLesson, unitTitle, pageIds);
	const count = Math.max(pages.length, images.length);
	for (let position = 0; position < count; position++) {
		const page = pages[position], image = record(images[position]);
		let filename = null, fileId = null;
		if (image) {
			const original = text$4(image.filename) ?? `page-${position}.webp`;
			const bytes = Buffer.from(typeof image.data === "string" ? image.data : "", "base64");
			fileId = putMaterial(db, workspace, `.study/courses/${dirName(courseId)}/pages/${position}/${fileName(original, `image-${position}.bin`)}`, bytes, imageMediaType(original), createdAt);
			filename = original;
		}
		db.prepare("INSERT INTO course_pages(course_id,position,lesson_id,page_id,filename,image_file_id) VALUES(?,?,?,?,?,?)").run(courseId, position, page?.lesson_id ?? null, page?.page_id ?? null, filename, fileId);
	}
}
function insertCourseRow(db, workspace, input) {
	const id = input.id;
	const admission = record(input.admission) ?? {}, selection = record(admission.selection) ?? {}, target = record(selection.target) ?? {};
	const lesson = record(input.lesson) ?? {}, images = list(input.images) ?? [];
	const bookId = text$4(selection.bookId), sourceLesson = text$4(target.lessonId), unitTitle = text$4(target.unit);
	const createdAt = integer(admission.createdAt) ?? parseStamp(lesson.createdAt) ?? Date.now();
	const updatedAt = parseStamp(lesson.updatedAt) ?? createdAt;
	const source = typeof input.source === "string" ? input.source : input.source === void 0 || input.source === null ? "" : String(input.source);
	const sourceFile = putMaterial(db, workspace, `.study/courses/${dirName(id)}/source.md`, Buffer.from(source, "utf8"), "text/markdown", createdAt);
	const pageIds = list(selection.pageIds)?.filter((item) => typeof item === "string");
	insertRow(db, "interactive_courses", {
		course_id: id,
		term_id: text$4(admission.termId),
		learner_id: text$4(admission.learnerId),
		session_id: text$4(admission.sessionId),
		request_id: text$4(admission.requestId),
		input_hash: text$4(admission.hash),
		book_id: bookId,
		directory_hash: text$4(selection.indexSha256),
		lesson_id: resolveLesson(db, bookId, sourceLesson),
		unit_id: resolveUnit(db, bookId, unitTitle),
		unit_title: unitTitle,
		selection_mode: text$4(selection.mode),
		selection_requirement: text$4(selection.requirement),
		has_selection_page_ids: pageIds === void 0 ? 0 : 1,
		has_selection_audio_ids: list(selection.audioIds) === void 0 ? 0 : 1,
		title: text$4(admission.title),
		subject: text$4(admission.subject),
		source_path: text$4(admission.sourcePath),
		source_hash: text$4(admission.sourceHash),
		source_file_id: sourceFile,
		results_seen: input.resultsSeen ? 1 : 0,
		created_at: createdAt,
		updated_at: updatedAt,
		...lessonValues(lesson)
	});
	if (pageIds) pageIds.forEach((pageId, position) => db.prepare("INSERT INTO course_selection_pages VALUES(?,?,?)").run(id, position, pageId));
	let audioPosition = 0;
	for (const item of list(admission.audio) ?? []) {
		const snapshot = record(item);
		if (!snapshot) continue;
		const audioId = text$4(snapshot.id);
		if (!audioId || !ensureCourseAudio(db, snapshot, createdAt)) continue;
		db.prepare("INSERT INTO course_audio(course_id,audio_id,position) VALUES(?,?,?)").run(id, audioId, audioPosition++);
	}
	saveLessonExtras(db, id, lesson);
	insertPages(db, workspace, id, createdAt, bookId, sourceLesson, unitTitle, pageIds, images);
	if (input.job !== void 0 && input.job !== null) saveJobRow(db, id, input.job);
}
function saveLesson(db, id, raw) {
	if (!db.prepare("SELECT 1 FROM interactive_courses WHERE course_id=?").get(id)) throw new Error("Course not found.");
	const value = record(raw) ?? {};
	const values = lessonValues(value);
	const columns = Object.keys(values);
	const updatedAt = parseStamp(value.updatedAt) ?? Date.now();
	db.prepare(`UPDATE interactive_courses SET ${columns.map((column) => `${column}=?`).join(",")}, updated_at=? WHERE course_id=?`).run(...columns.map((column) => values[column]), updatedAt, id);
	saveLessonExtras(db, id, value);
}
function migrateLegacyQuestionTables(db) {
	const exists = (name) => tableExists$1(db, name);
	const options = exists("question_choices") ? db.prepare("SELECT * FROM question_choices ORDER BY rowid").all() : [];
	const keys = exists("question_reference_parts") ? db.prepare("SELECT * FROM question_reference_parts ORDER BY rowid").all() : [];
	db.exec(tables$2);
	for (const row of options) db.prepare("INSERT OR IGNORE INTO question_options(question_id,position,value,label,extensions) VALUES(?,?,?,?,?)").run(row.question_id, row.position, row.value, row.label, row.extensions ?? null);
	for (const row of keys) db.prepare("INSERT OR IGNORE INTO question_keys(question_id,part_id,position,value) VALUES(?,NULL,?,?)").run(row.question_id, row.position, row.value);
	db.exec("DROP TABLE IF EXISTS question_choices; DROP TABLE IF EXISTS question_reference_parts;");
}
function migrateLegacyCourses(db, workspace, columns) {
	const rows = db.prepare("SELECT * FROM interactive_courses ORDER BY rowid").all();
	const hasCapture = columns.includes("capture");
	const child = (name) => !hasCapture && tableExists$1(db, name) ? db.prepare(`SELECT * FROM ${name} ORDER BY rowid`).all() : [];
	const captures = child("classroom_captures"), heads = child("classroom_heads"), items = child("classroom_items");
	const options = child("question_choices"), keys = child("question_reference_parts"), responses = child("classroom_responses");
	db.exec(`DROP TABLE IF EXISTS classroom_heads; DROP TABLE IF EXISTS classroom_items; DROP TABLE IF EXISTS classroom_responses;
    DROP TABLE IF EXISTS classroom_captures; DROP TABLE IF EXISTS question_choices; DROP TABLE IF EXISTS question_reference_parts;
    DROP TABLE IF EXISTS interactive_courses;`);
	db.exec(tables$2);
	for (const row of rows) {
		const id = String(row.id);
		const admission = parseJson(row.admission), lesson = parseJson(row.lesson);
		const images = row.images === null || row.images === void 0 ? [] : parseJson(row.images);
		const job = row.job === null || row.job === void 0 ? void 0 : parseJson(row.job);
		insertCourseRow(db, workspace, {
			id,
			admission,
			source: row.source,
			lesson,
			images,
			job,
			resultsSeen: hasCapture ? 0 : Number(row.results_seen ?? 0)
		});
		if (hasCapture) {
			if (row.capture !== null && row.capture !== void 0) saveCapture(db, String(row.capture_key), parseJson(row.capture));
			if (row.result !== null && row.result !== void 0) saveCourseResults(db, id, parseJson(row.result));
		}
	}
	if (!hasCapture) {
		for (const row of captures) db.prepare("INSERT INTO classroom_captures(course_id,capture_key,binding,stage_id,base,learner_key) VALUES(?,?,?,?,?,?)").run(row.course_id, row.capture_key, row.binding, row.stage_id, row.base, row.learner_key);
		for (const row of heads) db.prepare("INSERT INTO classroom_heads(course_id,position,attempt,seq) VALUES(?,?,?,?)").run(row.course_id, row.position, row.attempt, row.seq);
		for (const row of items) db.prepare(`INSERT INTO classroom_items(question_id,course_id,position,scene,slot,snapshot_hash,stage_revision,scene_revision,points,comment_prompt,has_answer,has_options,multiple_keys,extensions)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(row.question_id, row.course_id, row.position, row.scene, row.slot, row.snapshot_hash, row.stage_revision ?? null, row.scene_revision ?? null, row.points ?? null, row.comment_prompt ?? null, row.has_answer ?? null, row.has_options, row.multiple_keys, row.extensions ?? null);
		for (const row of options) db.prepare("INSERT INTO question_options(question_id,position,value,label,extensions) VALUES(?,?,?,?,?)").run(row.question_id, row.position, row.value, row.label, row.extensions ?? null);
		for (const row of keys) db.prepare("INSERT INTO question_keys(question_id,part_id,position,value) VALUES(?,NULL,?,?)").run(row.question_id, row.position, row.value);
		for (const row of responses) db.prepare("INSERT INTO classroom_responses(answer_id,course_id,response_id,position,multiple,supplied_grade,source_attempt,submission) VALUES(?,?,?,?,?,?,?,?)").run(row.answer_id, row.course_id, row.response_id, row.position, row.multiple, row.supplied_grade, row.source_attempt ?? null, row.submission ?? null);
	}
}
function defaultWorkspace(db) {
	const location = db.location();
	if (!location || location === ":memory:") throw new Error("A workspace is required to restore course material files.");
	return dirname(location);
}
/** Create the relational course tables and migrate legacy single-table or v5 course rows in place. */
function ensureCourses(db, workspace) {
	migrateTables(db, () => {
		ensureAudioTables(db);
		if (!tableExists$1(db, "interactive_courses")) {
			db.exec(tables$2);
			return;
		}
		const columns = db.prepare("PRAGMA table_info(interactive_courses)").all().map((row) => String(row.name));
		if (columns.includes("admission")) {
			migrateLegacyCourses(db, workspace ?? defaultWorkspace(db), columns);
			return;
		}
		migrateLegacyQuestionTables(db);
	});
}
/** Relational course storage used by the record store's legacy interactive methods. */
var CourseStore = class {
	db;
	workspace;
	constructor(db, workspace) {
		this.db = db;
		this.workspace = workspace;
		ensureCourses(db, workspace);
	}
	admit(id, admission, source, lesson, images = []) {
		migrateTables(this.db, () => insertCourseRow(this.db, this.workspace, {
			id,
			admission,
			source,
			lesson,
			images
		}));
	}
	interactive(id) {
		const row = this.db.prepare("SELECT * FROM interactive_courses WHERE course_id=?").get(id);
		if (!row) return;
		const sourceFile = text$4(row.source_file_id);
		let source = "";
		if (sourceFile !== null) {
			const file = this.db.prepare("SELECT relative_path FROM files WHERE file_id=?").get(sourceFile);
			if (!file) throw new Error("Missing course source file.");
			source = materialBytes(this.workspace, String(file.relative_path)).toString("utf8");
		}
		const resultsSeen = Number(row.results_seen ?? 0);
		return {
			id: String(row.course_id),
			admission: admissionFromRow(this.db, row),
			source,
			lesson: lessonFromRow(this.db, row),
			job: jobFromRow(this.db, id),
			images: courseImages(this.db, this.workspace, id),
			results_seen: resultsSeen,
			result: resultsSeen ? JSON.stringify(courseResults(this.db, id)) : null
		};
	}
	cards(owner) {
		return this.db.prepare("SELECT * FROM interactive_courses WHERE learner_id=? AND term_id=? ORDER BY rowid DESC LIMIT 80").all(owner.learnerId, owner.termId).map((row) => ({
			admission: admissionFromRow(this.db, row),
			lesson: lessonFromRow(this.db, row)
		}));
	}
	/** All cached classroom evidence for the active learner; card limits do not discard history. */
	evidence(owner) {
		return this.db.prepare("SELECT * FROM interactive_courses WHERE results_seen=1 AND learner_id=? AND term_id=? ORDER BY rowid").all(owner.learnerId, owner.termId).map((row) => ({
			admission: admissionFromRow(this.db, row),
			answers: courseResults(this.db, String(row.course_id))
		}));
	}
	save(id, column, value, observations) {
		if (column === "result") return saveCourseResults(this.db, id, value, observations);
		migrateTables(this.db, () => saveLesson(this.db, id, value));
	}
	/** Drop cached upload image payloads once a course has reached ready state. */
	clearImages(id) {
		this.db.prepare("UPDATE course_pages SET image_file_id=NULL WHERE course_id=?").run(id);
	}
	/** Read or save bounded provider job metadata for the admitted course. */
	job(id, payload) {
		if (!this.db.prepare("SELECT 1 FROM interactive_courses WHERE course_id=?").get(id)) throw new Error("Unknown course generation job.");
		if (payload !== void 0) {
			migrateTables(this.db, () => saveJobRow(this.db, id, payload));
			return payload;
		}
		const saved = jobFromRow(this.db, id);
		return saved === null ? void 0 : JSON.parse(saved);
	}
	/** Claim the original question capture once for its course. */
	questionCapture(key, payload) {
		return courseCapture(this.db, key, payload);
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
//#region lib/types/student/mistakes/diagnosis.js
/** Concept catalog projection, batch attribution validation, and weak-concept aggregation for mistakes. */
const missSchema = z.object({
	mistakeId: z.string(),
	revision: z.number().int().positive(),
	reason: z.enum([
		"noCatalog",
		"noCandidate",
		"extension",
		"omitted",
		"invalidConcept",
		"insufficient"
	]),
	skill: z.string().optional()
}).strict();
const diagnosisInputSchema = z.object({
	id: z.string().min(1).max(160),
	revision: z.number().int().positive(),
	subject: z.enum([
		"chinese",
		"math",
		"english"
	]),
	number: z.string().max(120),
	stem: z.string().max(1200),
	actualWrongAnswer: z.string().max(400).optional()
}).strict();
const storedMistakeDiagnosisJobSchema = z.object({
	snapshot: z.object({
		id: z.string().min(1),
		status: z.enum([
			"running",
			"stopping",
			"completed",
			"stopped",
			"interrupted",
			"failed"
		]),
		misses: z.array(missSchema).max(25).optional(),
		items: z.array(z.object({
			mistakeId: z.string(),
			revision: z.number().int().positive(),
			links: z.array(mistakeLinkSchema),
			errorTags: z.array(errorTagSchema),
			diagnosis: z.string()
		}).strict()),
		completedChunks: z.number().int().nonnegative(),
		totalChunks: z.number().int().nonnegative(),
		failedChunks: z.number().int().nonnegative(),
		error: z.string().optional()
	}).strict(),
	mistakeIds: z.array(z.string().min(1).max(160)).max(25),
	chunks: z.array(z.object({
		subject: z.enum([
			"chinese",
			"math",
			"english"
		]),
		group: z.array(diagnosisInputSchema).min(1).max(3)
	}).strict()).max(25),
	nextChunk: z.number().int().nonnegative()
}).strict().superRefine((job, ctx) => {
	if (job.nextChunk > job.chunks.length || job.snapshot.totalChunks !== job.chunks.length || job.snapshot.completedChunks > job.snapshot.totalChunks) ctx.addIssue({
		code: "custom",
		message: "Invalid diagnosis progress"
	});
});
const DIAGNOSIS_PREFIX = "知识点诊断：";
const SUBJECT_ERROR_TAGS = {
	math: MATH_ERROR_TAGS,
	chinese: CHINESE_ERROR_TAGS,
	english: ENGLISH_ERROR_TAGS
};
/** Build a compact, verified list of current textbook concepts for one subject. */
function buildSubjectConceptCatalog(books, subject) {
	const eligible = books.filter((book) => book.book.enabled !== false && book.indexState === "current" && book.index && book.book.subject === subject);
	if (!eligible.length) return [];
	const linkByConceptKey = /* @__PURE__ */ new Map();
	for (const link of knowledgeLinks(eligible)) if (link.conceptId && link.lessonId) {
		const key = `${link.bookId}\0${link.conceptId}`;
		if (!linkByConceptKey.has(key)) linkByConceptKey.set(key, link);
	}
	const entries = [];
	for (const book of eligible) {
		const lessonById = new Map(book.index.lessons.map((lesson) => [lesson.id, lesson]));
		for (const concept of book.index.concepts) {
			const link = linkByConceptKey.get(`${book.book.id}\0${concept.id}`);
			if (!link?.lessonId) continue;
			entries.push({
				bookId: book.book.id,
				bookTitle: book.book.title,
				conceptId: concept.id,
				name: concept.name,
				lessonId: link.lessonId,
				lessonTitle: lessonById.get(link.lessonId)?.title ?? "",
				definition: concept.definition.slice(0, 80),
				link
			});
		}
	}
	return entries;
}
/** Resolve untrusted model-proposed concept IDs strictly against the verified subject concept catalog. */
function resolveConceptLinks(catalog, proposedIds, existingLinks = []) {
	if (!proposedIds.length && !existingLinks.length) return [];
	const byExact = /* @__PURE__ */ new Map(), byConceptId = /* @__PURE__ */ new Map();
	for (const entry of catalog) {
		byExact.set(`${entry.bookId}:${entry.conceptId}`, entry);
		if (!byConceptId.has(entry.conceptId)) byConceptId.set(entry.conceptId, entry);
	}
	const merged = [], seen = /* @__PURE__ */ new Set();
	const push = (link) => {
		const k = mistakeLinkKey(link);
		if (!seen.has(k) && merged.length < 20) {
			seen.add(k);
			merged.push(link);
			return true;
		}
		return false;
	};
	for (const link of existingLinks) push(link);
	let added = 0;
	for (const rawId of proposedIds) {
		if (added >= 3) break;
		const id = rawId.trim(), entry = id ? byExact.get(id) ?? (catalog.filter((c) => c.conceptId === id).length === 1 ? byConceptId.get(id) : void 0) : void 0;
		if (entry && push(entry.link)) added += 1;
	}
	return merged;
}
/** Merge a concise model diagnosis into a mistake's note field without duplicating or truncating user notes. */
function mergeDiagnosisNote(existingNote, diagnosis) {
	const clean = diagnosis.trim().replace(/\s+/gu, " ").slice(0, 360);
	if (!clean) return existingNote;
	const base = existingNote.trim();
	if (base.includes(clean)) return existingNote;
	const line = clean.startsWith(DIAGNOSIS_PREFIX) ? clean : `${DIAGNOSIS_PREFIX}${clean}`;
	return (base ? `${base}\n${line}` : line).slice(0, 8e3);
}
/** Allowed error tags for one subject. */
function subjectErrorTags(subject) {
	return SUBJECT_ERROR_TAGS[subject] ?? [];
}
/** Read a complete trailing JSON object from a structured model reply, ignoring any short prose prefix. */
function trailingJsonObject(text) {
	const source = text.trim().replace(/\n?```\s*$/u, "").trimEnd();
	for (let start = source.indexOf("{"); start >= 0; start = source.indexOf("{", start + 1)) {
		let depth = 0, quoted = false, escaped = false;
		for (let index = start; index < source.length; index++) {
			const char = source[index];
			if (quoted) {
				if (escaped) escaped = false;
				else if (char === "\\") escaped = true;
				else if (char === "\"") quoted = false;
				continue;
			}
			if (char === "\"") quoted = true;
			else if (char === "{") depth++;
			else if (char === "}" && --depth === 0) {
				if (source.slice(index + 1).trim()) break;
				try {
					return JSON.parse(source.slice(start, index + 1));
				} catch {
					break;
				}
			}
		}
	}
}
const batchDiagnosisResponseSchema = z.object({ items: z.array(z.object({
	mistakeId: z.string().min(1).max(160),
	conceptIds: z.array(z.string().max(160)).max(3).default([]),
	errorTags: z.array(z.string().max(40)).max(5).default([]),
	diagnosis: z.string().max(400).default("")
}).strict()).max(40) }).strict();
/** Validate batch attribution output from a model against the exact requested mistakes and live concept catalog. */
function parseBatchDiagnosis(value, requested, catalog, misses) {
	const parsed = batchDiagnosisResponseSchema.parse(value), reqById = new Map(requested.map((item) => [item.id, item]));
	const seen = /* @__PURE__ */ new Set(), result = [];
	for (const item of parsed.items) {
		const target = reqById.get(item.mistakeId);
		if (!target || seen.has(item.mistakeId)) continue;
		seen.add(item.mistakeId);
		const allowedTags = new Set(subjectErrorTags(target.subject));
		const tags = target.hasWrongAnswer === false ? [] : [...new Set(item.errorTags.filter((tag) => allowedTags.has(tag)))];
		const links = resolveConceptLinks(target.candidates ?? catalog, item.conceptIds);
		if (!links.length) misses?.push({
			mistakeId: target.id,
			revision: target.revision,
			reason: item.conceptIds.length ? "invalidConcept" : "insufficient"
		});
		const diagnosis = target.hasWrongAnswer === false ? "" : item.diagnosis.trim().replace(/\s+/gu, " ").slice(0, 360);
		if (links.length || tags.length || diagnosis) result.push({
			mistakeId: target.id,
			revision: target.revision,
			links,
			errorTags: tags,
			diagnosis
		});
	}
	for (const target of requested) if (!seen.has(target.id)) misses?.push({
		mistakeId: target.id,
		revision: target.revision,
		reason: "omitted"
	});
	return result;
}
//#endregion
//#region lib/types/student/mistakes/diagnosis-store.js
const tables$1 = `
CREATE TABLE IF NOT EXISTS mistake_diagnosis_jobs(
  owner TEXT PRIMARY KEY, id TEXT NOT NULL, status TEXT NOT NULL, error TEXT,
  completed_chunks INTEGER NOT NULL, total_chunks INTEGER NOT NULL, failed_chunks INTEGER NOT NULL,
  next_chunk INTEGER NOT NULL CHECK(next_chunk BETWEEN 0 AND total_chunks),
  has_misses INTEGER NOT NULL CHECK(has_misses IN (0,1)), updated_at INTEGER NOT NULL CHECK(updated_at>=0)
) STRICT;
CREATE TABLE IF NOT EXISTS diagnosis_targets(
  owner TEXT NOT NULL REFERENCES mistake_diagnosis_jobs ON DELETE CASCADE,
  mistake_id TEXT NOT NULL, position INTEGER NOT NULL, chunk INTEGER, slot INTEGER, revision INTEGER,
  subject TEXT, number TEXT, stem TEXT, first_response TEXT,
  result_position INTEGER, diagnosis TEXT, miss_position INTEGER, reason TEXT, skill TEXT,
  PRIMARY KEY(owner,mistake_id), UNIQUE(owner,position), UNIQUE(owner,chunk,slot),
  UNIQUE(owner,result_position), UNIQUE(owner,miss_position),
  CHECK((chunk IS NULL)=(slot IS NULL) AND (chunk IS NULL)=(revision IS NULL)),
  CHECK((result_position IS NULL)=(diagnosis IS NULL) AND (miss_position IS NULL)=(reason IS NULL))
) STRICT;
CREATE TABLE IF NOT EXISTS diagnosis_links(
  owner TEXT NOT NULL, mistake_id TEXT NOT NULL, position INTEGER NOT NULL,
  book_id TEXT NOT NULL, page_id TEXT NOT NULL, lesson_id TEXT, concept_id TEXT,
  index_sha256 TEXT, content_sha256 TEXT NOT NULL, label TEXT NOT NULL,
  PRIMARY KEY(owner,mistake_id,position),
  FOREIGN KEY(owner,mistake_id) REFERENCES diagnosis_targets ON DELETE CASCADE
) STRICT;
CREATE TABLE IF NOT EXISTS diagnosis_tags(
  owner TEXT NOT NULL, mistake_id TEXT NOT NULL, position INTEGER NOT NULL, tag TEXT NOT NULL,
  PRIMARY KEY(owner,mistake_id,position),
  FOREIGN KEY(owner,mistake_id) REFERENCES diagnosis_targets ON DELETE CASCADE
) STRICT;`;
function ensureDiagnosis(db, currentOwner) {
	if (!db.prepare("SELECT 1 FROM pragma_table_info('mistake_diagnosis_jobs') WHERE name='payload'").get()) {
		db.exec(tables$1);
		return;
	}
	const previous = db.prepare("SELECT payload, updated_at FROM mistake_diagnosis_jobs WHERE singleton=1").get();
	db.exec("DROP TABLE mistake_diagnosis_jobs;" + tables$1);
	if (!previous) return;
	const job = storedMistakeDiagnosisJobSchema.parse(JSON.parse(String(previous.payload)));
	const lookup = db.prepare("SELECT owner FROM mistake_current WHERE key=?");
	const owners = new Set(job.mistakeIds.flatMap((id) => {
		const row = lookup.get("question/" + id);
		return row ? [String(row.owner)] : [];
	}));
	if (owners.size > 1) throw new Error("A saved diagnosis spans multiple learning profiles.");
	saveDiagnosis(db, [...owners][0] ?? currentOwner, job, Number(previous.updated_at));
}
function saveDiagnosis(db, owner, value, updatedAt = Date.now()) {
	if (Buffer.byteLength(JSON.stringify(value)) > 8388608) throw new Error("Student diagnosis job exceeds the storage limit.");
	const { snapshot, mistakeIds, chunks, nextChunk } = storedMistakeDiagnosisJobSchema.parse(value);
	migrateTables(db, () => {
		db.prepare("DELETE FROM mistake_diagnosis_jobs WHERE owner=?").run(owner);
		db.prepare("INSERT INTO mistake_diagnosis_jobs VALUES(?,?,?,?,?,?,?,?,?,?)").run(owner, snapshot.id, snapshot.status, snapshot.error ?? null, snapshot.completedChunks, snapshot.totalChunks, snapshot.failedChunks, nextChunk, Number(snapshot.misses !== void 0), updatedAt);
		const target = db.prepare("INSERT INTO diagnosis_targets(owner,mistake_id,position) VALUES(?,?,?)");
		mistakeIds.forEach((id, i) => target.run(owner, id, i));
		const input = db.prepare(`UPDATE diagnosis_targets SET chunk=?,slot=?,revision=?,subject=?,number=?,stem=?,first_response=?
      WHERE owner=? AND mistake_id=? AND revision IS NULL`);
		chunks.forEach(({ subject, group }, chunk) => group.forEach((item, slot) => {
			if (subject !== item.subject || input.run(chunk, slot, item.revision, subject, item.number, item.stem, item.actualWrongAnswer ?? null, owner, item.id).changes !== 1) throw new Error("Invalid diagnosis input");
		}));
		const result = db.prepare(`UPDATE diagnosis_targets SET result_position=?,diagnosis=?
      WHERE owner=? AND mistake_id=? AND revision=? AND result_position IS NULL`);
		const link = db.prepare("INSERT INTO diagnosis_links VALUES(?,?,?,?,?,?,?,?,?,?)");
		const tag = db.prepare("INSERT INTO diagnosis_tags VALUES(?,?,?,?)");
		snapshot.items.forEach((item, i) => {
			if (result.run(i, item.diagnosis, owner, item.mistakeId, item.revision).changes !== 1) throw new Error("Invalid diagnosis result");
			item.links.forEach((l, pos) => link.run(owner, item.mistakeId, pos, l.bookId, l.pageId, l.lessonId ?? null, l.conceptId ?? null, l.indexSha256 ?? null, l.contentSha256, l.label));
			item.errorTags.forEach((t, pos) => tag.run(owner, item.mistakeId, pos, t));
		});
		const miss = db.prepare(`UPDATE diagnosis_targets SET miss_position=?,reason=?,skill=?
      WHERE owner=? AND mistake_id=? AND revision=? AND miss_position IS NULL`);
		snapshot.misses?.forEach((item, i) => {
			if (miss.run(i, item.reason, item.skill ?? null, owner, item.mistakeId, item.revision).changes !== 1) throw new Error("Invalid diagnosis miss");
		});
	});
}
function readDiagnosis(db, owner) {
	const job = db.prepare("SELECT * FROM mistake_diagnosis_jobs WHERE owner=?").get(owner);
	if (!job) return void 0;
	const targets = db.prepare("SELECT * FROM diagnosis_targets WHERE owner=? ORDER BY position").all(owner);
	const links = db.prepare("SELECT * FROM diagnosis_links WHERE owner=? AND mistake_id=? ORDER BY position");
	const tags = db.prepare("SELECT tag FROM diagnosis_tags WHERE owner=? AND mistake_id=? ORDER BY position");
	const chunks = Array.from({ length: Number(job.total_chunks) }, (_, i) => {
		const group = targets.filter((t) => t.chunk === i).sort((a, b) => Number(a.slot) - Number(b.slot)).map((t) => ({
			id: t.mistake_id,
			revision: t.revision,
			subject: t.subject,
			number: t.number,
			stem: t.stem,
			...t.first_response === null ? {} : { actualWrongAnswer: t.first_response }
		}));
		return {
			subject: group[0]?.subject,
			group
		};
	});
	const items = targets.filter((t) => t.result_position !== null).sort((a, b) => Number(a.result_position) - Number(b.result_position)).map((t) => ({
		mistakeId: t.mistake_id,
		revision: t.revision,
		diagnosis: t.diagnosis,
		errorTags: tags.all(owner, String(t.mistake_id)).map((r) => r.tag),
		links: links.all(owner, String(t.mistake_id)).map((l) => ({
			bookId: l.book_id,
			pageId: l.page_id,
			contentSha256: l.content_sha256,
			label: l.label,
			...l.lesson_id === null ? {} : { lessonId: l.lesson_id },
			...l.concept_id === null ? {} : { conceptId: l.concept_id },
			...l.index_sha256 === null ? {} : { indexSha256: l.index_sha256 }
		}))
	}));
	const misses = targets.filter((t) => t.miss_position !== null).sort((a, b) => Number(a.miss_position) - Number(b.miss_position)).map((t) => ({
		mistakeId: t.mistake_id,
		revision: t.revision,
		reason: t.reason,
		...t.skill === null ? {} : { skill: t.skill }
	}));
	return storedMistakeDiagnosisJobSchema.parse({
		mistakeIds: targets.map((t) => t.mistake_id),
		chunks,
		nextChunk: job.next_chunk,
		snapshot: {
			id: job.id,
			status: job.status,
			items,
			...job.has_misses ? { misses } : {},
			completedChunks: job.completed_chunks,
			totalChunks: job.total_chunks,
			failedChunks: job.failed_chunks,
			...job.error === null ? {} : { error: job.error }
		}
	});
}
//#endregion
//#region lib/types/student/mistakes/projections.js
/** Read-only sync metadata belongs to the answer, outside the editable mistake form. */
function mistakeRecord(db, key) {
	const row = db.prepare(`SELECT q.id, q.review_status, a.id AS answer_id, t.source, m.status FROM mistakes m
    JOIN answers a ON a.id=m.answer_id JOIN attempts t ON t.id=a.attempt_id JOIN questions q ON q.id=a.question_id
    WHERE m.key=?`).get(key);
	if (!row) throw new Error("错题缺少关联作答");
	const points = db.prepare(`SELECT k.id,k.subject_id AS subject,k.name FROM question_knowledge_points p
    JOIN knowledge_points k ON k.id=p.knowledge_point_id WHERE p.question_id=? ORDER BY p.position`).all(row.id);
	return {
		questionId: String(row.id),
		answerId: String(row.answer_id),
		source: String(row.source),
		status: String(row.status),
		reviewStatus: String(row.review_status),
		points: points.map((p) => knowledgePointSchema.parse(p))
	};
}
/** A single revision may be visible through multiple answers. Keep each sync cursor unique and the retry receipt intact. */
function publishQuestionChange(db, entityId, change, except) {
	if (!db.prepare("SELECT 1 FROM sqlite_schema WHERE name='mistake_clock'").get()) return;
	const rows = db.prepare(`SELECT c.key,c.revision,m.confirmed FROM answers a JOIN mistakes m ON m.answer_id=a.id
    JOIN mistake_current c ON c.key=m.key WHERE ${change === "progress" ? "a.id" : "a.question_id"}=? AND c.deleted=0 AND c.key<>? ORDER BY c.key`).all(entityId, except ?? "");
	for (const row of rows) {
		const revision = db.prepare("UPDATE mistake_clock SET value=value+1 WHERE id=1 RETURNING value").get().value;
		const key = String(row.key);
		if (row.confirmed && change !== "content") {
			db.prepare("UPDATE mistake_link_revisions SET current_revision=? WHERE key=? AND current_revision=?").run(revision, key, row.revision);
			db.prepare("INSERT INTO mistake_link_revisions VALUES(?,?,?)").run(key, revision, row.revision);
		} else db.prepare("DELETE FROM mistake_link_revisions WHERE key=?").run(key);
		db.prepare("UPDATE mistake_current SET revision=? WHERE key=?").run(revision, key);
	}
}
//#endregion
//#region lib/types/student/mistakes/answer.js
/** A notebook entry points to one actual answer. Recognition and manual intake have no paper. */
function intakeQuestion(db, owner, value, questionId) {
	const batch = db.prepare("SELECT subject FROM mistake_batches WHERE id=?").get(value.batchId);
	if (!batch) throw new Error("找不到原始录入批次");
	db.prepare(`INSERT INTO questions(id,owner,subject_id,type,stem,reference_answer,created_at)
    VALUES(?,?,?,'manual',?,?,?)`).run(questionId, owner, batch.subject, value.stem, value.reference, Date.now());
}
/** Exact source keys only. A missing paper or workbook answer aborts the entire write. */
function sourceAnswer(db, q) {
	const w = q.workbookSource, e = q.examSource, s = q.schoolSource;
	if (w) return db.prepare(`SELECT answer_id FROM workbook_answer_sources
    WHERE workbook_id=? AND page_id=? AND question_index=? AND round=?`).get(w.workbookId, w.pageId, w.index, w.round)?.answer_id;
	if (e) return db.prepare(`SELECT a.id FROM answers a JOIN attempts t ON t.id=a.attempt_id
    WHERE t.id=? AND t.paper_id=? AND (t.paper_id=? OR EXISTS(SELECT 1 FROM paper_version_aliases v WHERE v.paper_id=t.paper_id AND v.version_id=?)) AND a.slot=? AND t.attempt_code IS NOT NULL`).get(e.attemptId, e.paperId, e.versionId, e.versionId, e.questionId)?.id;
	if (s) return db.prepare(`SELECT a.id FROM answers a JOIN attempts t ON t.id=a.attempt_id
    WHERE t.paper_id=? AND a.slot=? AND t.source='school' AND t.attempt_code IS NULL`).get(s.paperId, s.questionId)?.id;
}
function intakeAnswer(db, owner, q, existing) {
	const questionId = existing?.question_id ?? (db.prepare("SELECT 1 FROM sqlite_temp_schema WHERE name='legacy_mistake_questions'").get() ? db.prepare("SELECT question_id FROM legacy_mistake_questions WHERE id=?").get(q.id)?.question_id : void 0);
	const id = String(questionId ?? randomUUID());
	const answerId = String(existing?.answer_id ?? randomUUID()), activityId = String(existing?.attempt_id ?? randomUUID());
	if (!questionId) intakeQuestion(db, owner, q, id);
	if (existing) {
		if (db.prepare(`UPDATE questions SET stem=?,reference_answer=?,revision=revision+1 WHERE id=? AND (stem<>? OR reference_answer IS NOT ?)`).run(q.stem, q.reference, id, q.stem, q.reference).changes) {
			clearQuestionSuggestions(db, id);
			publishQuestionChange(db, id, "content", "question/" + q.id);
		}
	}
	const batch = db.prepare("SELECT date FROM mistake_batches WHERE id=?").get(q.batchId);
	const date = /^\d{4}-\d\d-\d\d$/u.test(String(batch.date)) ? Date.parse(batch.date + "T12:00:00") : NaN;
	const at = Number.isFinite(date) ? date : null;
	const { learnerId, termId } = ownerParts(owner);
	db.prepare(`INSERT INTO attempts(id,owner,learner_id,term_id,source,started_at,submitted_at,status,actual_date)
    VALUES(?,?,?,?,'standalone',?,?,?,?) ON CONFLICT(id) DO UPDATE SET status=excluded.status,submitted_at=excluded.submitted_at`).run(activityId, owner, learnerId, termId, at ?? Date.now(), q.confirmed ? at : null, q.confirmed ? "confirmed" : "pending", batch.date || null);
	const evidence = q.responseEvidence;
	const response = evidence ? evidence.firstResponse : q.answer || null;
	db.prepare(`INSERT INTO answers(id,attempt_id,question_id,slot,response,display_response,judgment,grading,answered_at,first_status,first_response,
    corrected_response,marking,confirmed,number) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET response=excluded.response,display_response=excluded.display_response,judgment=excluded.judgment,
    grading=excluded.grading,first_status=excluded.first_status,first_response=excluded.first_response,corrected_response=excluded.corrected_response,
    marking=excluded.marking,confirmed=excluded.confirmed,number=excluded.number`).run(answerId, activityId, id, id, response, q.answer !== response ? q.answer : null, q.judgment, q.grading, at, evidence?.firstResponseStatus ?? null, evidence?.firstResponse ?? null, evidence?.correctedResponse ?? null, evidence?.marking ?? null, Number(q.confirmed), q.number);
	return answerId;
}
/** Retain only human corrections that differ from the transcription, without mutating the original result. */
function amendments(db, value, answer, manual) {
	const stem = value.stem === answer.stem ? null : value.stem;
	const reference = value.reference === (answer.reference_answer ?? "") ? null : value.reference;
	const updated = stem !== null || reference !== null ? db.prepare(`INSERT INTO question_amendments VALUES(?,?,?) ON CONFLICT(question_id) DO UPDATE SET
        stem=excluded.stem,reference_answer=excluded.reference_answer
        WHERE stem IS NOT excluded.stem OR reference_answer IS NOT excluded.reference_answer`).run(answer.question_id, stem, reference) : db.prepare("DELETE FROM question_amendments WHERE question_id=?").run(answer.question_id);
	if (manual && updated.changes) {
		const questionId = String(answer.question_id);
		db.prepare("UPDATE questions SET revision=revision+1 WHERE id=?").run(questionId);
		clearQuestionSuggestions(db, questionId);
		publishQuestionChange(db, questionId, "content", "question/" + value.id);
	}
	const display = value.answer === (answer.display_response ?? answer.response ?? "") ? null : value.answer;
	const number = value.number === answer.number ? null : value.number;
	const e = value.responseEvidence;
	const evidenceChanged = (e?.firstResponseStatus ?? null) !== answer.first_status || (e?.firstResponse ?? null) !== answer.first_response || (e?.correctedResponse ?? null) !== answer.corrected_response || (e?.marking ?? null) !== answer.marking;
	if (display === null && number === null && !evidenceChanged) {
		db.prepare("DELETE FROM answer_amendments WHERE answer_id=?").run(answer.id);
		return;
	}
	db.prepare(`INSERT INTO answer_amendments VALUES(?,?,?,?,?,?,?) ON CONFLICT(answer_id) DO UPDATE SET number=excluded.number,
    display_response=excluded.display_response,first_status=excluded.first_status,first_response=excluded.first_response,
    corrected_response=excluded.corrected_response,marking=excluded.marking`).run(answer.id, number, display, e?.firstResponseStatus ?? null, e?.firstResponse ?? null, e?.correctedResponse ?? null, e?.marking ?? null);
}
function resolveAnswer(db, owner, q, mode, explicit) {
	const existing = db.prepare(`SELECT m.answer_id,a.question_id,a.attempt_id,t.source FROM mistakes m JOIN answers a ON a.id=m.answer_id
    JOIN attempts t ON t.id=a.attempt_id WHERE m.id=?`).get(q.id);
	const sourced = q.workbookSource || q.examSource || q.schoolSource;
	let id = explicit ?? (sourced ? sourceAnswer(db, q) : existing?.answer_id);
	if (!sourced && !explicit && (!existing || existing.source === "standalone")) id = intakeAnswer(db, owner, q, existing);
	if (!id || existing && existing.answer_id !== id) throw new Error("错题必须保留原始作答");
	const answer = db.prepare(`SELECT a.*,q.stem,q.reference_answer,q.owner,q.subject_id,t.source FROM answers a JOIN questions q ON q.id=a.question_id
    JOIN attempts t ON t.id=a.attempt_id WHERE a.id=?`).get(id);
	if (!answer || owner !== answer.owner) throw new Error("找不到这份学习档案的作答");
	if (q.confirmed && ![
		"partial",
		"wrong",
		"blank"
	].includes(String(answer.judgment))) throw new Error("请先核对错误作答");
	if (sourced && mode !== "source") amendments(db, q, answer, mode === "manual");
	return {
		id: String(id),
		questionId: String(answer.question_id),
		owner: String(answer.owner)
	};
}
function readCitations(db, id) {
	return db.prepare("SELECT * FROM question_citations WHERE question_id=? ORDER BY pos").all(id).map((l) => ({
		bookId: l.bookId,
		pageId: l.pageId,
		contentSha256: l.contentSha256,
		label: l.label,
		...l.lessonId !== null && { lessonId: l.lessonId },
		...l.conceptId !== null && { conceptId: l.conceptId },
		...l.indexSha256 !== null && { indexSha256: l.indexSha256 }
	}));
}
/** Check the entire source, including the reviewed content. A legacy label alone grants no link. */
function reviewedTargets(db, owner, id, links) {
	const result = /* @__PURE__ */ new Map();
	if (!links.some((l) => l.conceptId)) return [];
	const match = db.prepare(`SELECT k.id FROM textbook_knowledge_points m JOIN textbook_concept_sources s USING(book_id,concept_id)
    JOIN knowledge_points k ON k.id=m.knowledge_point_id JOIN questions q ON q.owner=k.owner AND q.subject_id=k.subject_id
    JOIN textbooks b USING(book_id) JOIN textbook_review_pages p USING(book_id,page_id)
    WHERE q.id=? AND m.owner=? AND m.book_id=? AND s.chapter_id=? AND m.concept_id=? AND s.page_id=? AND p.content_hash=? AND b.directory_hash=?`);
	for (const l of links) {
		if (!l.conceptId || !l.lessonId || !l.indexSha256) continue;
		const row = match.get(id, owner, l.bookId, l.bookId + ":" + l.lessonId, l.conceptId, l.pageId, l.contentSha256, l.indexSha256);
		if (!row) continue;
		const knowledgePointId = String(row.id);
		result.set(knowledgePointId, {
			knowledgePointId,
			lessonId: l.lessonId,
			conceptId: l.conceptId
		});
	}
	return [...result.values()];
}
function saveCitations(db, owner, questionId, value, mode) {
	const manual = mode === "manual";
	const previous = readCitations(db, questionId);
	if (mode === "source" && value.examSource) {
		if (previous.length || !value.links.length) return;
		const accepted = new Set(db.prepare("SELECT knowledge_point_id FROM question_knowledge_points WHERE question_id=?").all(questionId).map((r) => r.knowledge_point_id));
		if (!accepted.size || reviewedTargets(db, owner, questionId, value.links).some((p) => !accepted.has(p.knowledgePointId))) return;
	}
	const now = value.links;
	const changed = JSON.stringify(previous) !== JSON.stringify(now.map((l) => ({
		bookId: l.bookId,
		pageId: l.pageId,
		contentSha256: l.contentSha256,
		label: l.label,
		lessonId: l.lessonId,
		conceptId: l.conceptId,
		indexSha256: l.indexSha256
	})));
	if (changed) {
		db.prepare("DELETE FROM question_citations WHERE question_id=?").run(questionId);
		const add = db.prepare("INSERT INTO question_citations VALUES(?,?,?,?,?,?,?,?,?)");
		now.forEach((l, i) => add.run(questionId, i, l.bookId, l.pageId, l.lessonId ?? null, l.conceptId ?? null, l.indexSha256 ?? null, l.contentSha256, l.label));
	}
	if (manual && changed) publishQuestionChange(db, questionId, "links", "question/" + value.id);
	if (!value.confirmed || !changed && !manual) return;
	if (db.prepare("SELECT 1 FROM questions WHERE id=? AND review_status<>'pending'").get(questionId) && (!manual || !changed)) return;
	const points = reviewedTargets(db, owner, questionId, now);
	if (points.length) replaceQuestionPoints(db, questionId, points, Date.now());
	else if (manual && previous.some((l) => l.conceptId) && !now.some((l) => l.conceptId)) replaceQuestionPoints(db, questionId, [], null);
}
//#endregion
//#region lib/types/student/mistakes/tables.js
/** The sync clock and intake batches are independent of the retained learning records. */
const mistakeTables = `CREATE TABLE mistake_current(
    key TEXT PRIMARY KEY, owner TEXT NOT NULL, revision INTEGER NOT NULL, operation_id TEXT NOT NULL,
    operation_hash TEXT NOT NULL, deleted INTEGER NOT NULL CHECK(deleted IN (0,1))
  ) STRICT;
  CREATE INDEX idx_mistake_current_revision ON mistake_current(revision);
  CREATE TABLE mistake_link_revisions(
    key TEXT NOT NULL REFERENCES mistake_current(key), current_revision INTEGER NOT NULL, previous INTEGER NOT NULL,
    PRIMARY KEY(key,previous)
  ) STRICT;
  CREATE TABLE mistake_batches(
    key TEXT PRIMARY KEY REFERENCES mistake_current(key), id TEXT UNIQUE NOT NULL, title TEXT NOT NULL,
    subject TEXT NOT NULL, date TEXT NOT NULL, closed INTEGER NOT NULL, school_paper INTEGER
  ) STRICT;
  CREATE TABLE mistake_photos(
    batch TEXT NOT NULL REFERENCES mistake_batches(id) ON DELETE CASCADE, pos INTEGER NOT NULL,
    id TEXT NOT NULL, sha256 TEXT NOT NULL, mediaType TEXT NOT NULL, width INTEGER NOT NULL, height INTEGER NOT NULL,
    state TEXT NOT NULL, error TEXT NOT NULL, requestId TEXT NOT NULL, sessionId TEXT, startedAt REAL, provider TEXT, model TEXT,
    PRIMARY KEY(batch,pos)
  ) STRICT;
  CREATE TABLE mistakes(
    id TEXT PRIMARY KEY, answer_id TEXT NOT NULL UNIQUE REFERENCES answers,
    key TEXT NOT NULL UNIQUE REFERENCES mistake_current(key), batch_id TEXT NOT NULL REFERENCES mistake_batches(id),
    error_reason TEXT NOT NULL DEFAULT '', note TEXT NOT NULL, confirmed INTEGER NOT NULL CHECK(confirmed IN (0,1)),
    confirmed_by TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('pending','active','corrected','consolidated','revoked')),
    created_at INTEGER NOT NULL
  ) STRICT;
  CREATE INDEX mistakes_by_batch ON mistakes(batch_id);
  CREATE TABLE mistake_tags(
    id TEXT REFERENCES mistakes ON DELETE CASCADE, pos INTEGER, tag TEXT NOT NULL, PRIMARY KEY(id,pos)
  ) STRICT;
  CREATE TABLE mistake_regions(
    id TEXT REFERENCES mistakes ON DELETE CASCADE, pos INTEGER, pageId TEXT NOT NULL,
    x REAL NOT NULL, y REAL NOT NULL, width REAL NOT NULL, height REAL NOT NULL, PRIMARY KEY(id,pos)
  ) STRICT;
  CREATE TABLE answer_photo_regions(
    answer_id TEXT REFERENCES answers ON DELETE CASCADE, pos INTEGER, photo TEXT NOT NULL, PRIMARY KEY(answer_id,pos)
  ) STRICT;
  CREATE TABLE question_citations(
    question_id TEXT REFERENCES questions ON DELETE CASCADE, pos INTEGER, bookId TEXT NOT NULL, pageId TEXT NOT NULL,
    lessonId TEXT, conceptId TEXT, indexSha256 TEXT, contentSha256 TEXT NOT NULL, label TEXT NOT NULL, PRIMARY KEY(question_id,pos)
  ) STRICT;
  CREATE TABLE question_parts(
    question_id TEXT REFERENCES questions ON DELETE CASCADE, pos INTEGER, prompt TEXT NOT NULL, reference TEXT NOT NULL,
    PRIMARY KEY(question_id,pos)
  ) STRICT;
  CREATE TABLE answer_parts(
    answer_id TEXT REFERENCES answers ON DELETE CASCADE, pos INTEGER, answer TEXT NOT NULL, judgment TEXT NOT NULL,
    first_status TEXT, first_response TEXT, corrected_response TEXT, marking TEXT, PRIMARY KEY(answer_id,pos)
  ) STRICT;
  CREATE TABLE question_amendments(
    question_id TEXT PRIMARY KEY REFERENCES questions ON DELETE CASCADE, stem TEXT, reference_answer TEXT,
    CHECK(stem IS NOT NULL OR reference_answer IS NOT NULL)
  ) STRICT;
  CREATE TABLE answer_amendments(
    answer_id TEXT PRIMARY KEY REFERENCES answers ON DELETE CASCADE, number TEXT, display_response TEXT,
    first_status TEXT, first_response TEXT, corrected_response TEXT, marking TEXT
  ) STRICT;
  CREATE TABLE answer_grade_history(
    answer_id TEXT REFERENCES answers ON DELETE CASCADE, revision INTEGER, judgment TEXT NOT NULL, score REAL,
    grading TEXT, feedback TEXT, changed_at INTEGER NOT NULL, PRIMARY KEY(answer_id,revision)
  ) STRICT;
  CREATE TRIGGER keep_previous_grade BEFORE UPDATE OF judgment,score,grading,feedback ON answers
  WHEN OLD.confirmed=1 AND (NEW.judgment IS NOT OLD.judgment OR NEW.score IS NOT OLD.score OR NEW.grading IS NOT OLD.grading OR NEW.feedback IS NOT OLD.feedback)
  BEGIN INSERT INTO answer_grade_history SELECT OLD.id, coalesce(max(revision),0)+1, OLD.judgment,OLD.score,OLD.grading,OLD.feedback,CAST(unixepoch('subsec')*1000 AS INTEGER)
    FROM answer_grade_history WHERE answer_id=OLD.id; END;`;
//#endregion
//#region lib/types/student/mistakes/rows.js
function response$1(row) {
	if (!row.first_status) return {};
	return { responseEvidence: {
		firstResponseStatus: row.first_status,
		firstResponse: row.first_response,
		correctedResponse: row.corrected_response,
		...row.marking && { marking: row.marking }
	} };
}
/** Project synchronized notebook entries from canonical questions and answers. */
var MistakeRows = class {
	db;
	owner;
	constructor(db, owner) {
		this.db = db;
		this.owner = owner;
		if (!db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='mistakes'").get()) db.exec(mistakeTables);
	}
	seedStandalone(value, questionId = randomUUID()) {
		intakeQuestion(this.db, this.owner(), value, questionId);
	}
	remove(key, revoke) {
		const db = this.db;
		if (key.startsWith("batch/")) {
			if (db.prepare("SELECT 1 FROM mistakes m JOIN mistake_batches b ON b.id=m.batch_id WHERE b.key=?").get(key)) return;
			db.prepare("DELETE FROM mistake_batches WHERE key=?").run(key);
			return;
		}
		const row = db.prepare(`SELECT m.confirmed,a.attempt_id,a.question_id,t.source FROM mistakes m JOIN answers a ON a.id=m.answer_id
      JOIN attempts t ON t.id=a.attempt_id WHERE m.key=?`).get(key);
		if (!row) return;
		if (revoke && row.confirmed) {
			db.prepare("UPDATE mistakes SET status='revoked' WHERE key=?").run(key);
			return;
		}
		db.prepare("DELETE FROM mistakes WHERE key=?").run(key);
		if (!row.confirmed && row.source === "standalone") {
			db.prepare("DELETE FROM attempts WHERE id=?").run(row.attempt_id);
			db.prepare("DELETE FROM questions WHERE id=? AND NOT EXISTS (SELECT 1 FROM answers WHERE question_id=questions.id)").run(row.question_id);
		}
	}
	save(key, value, mode = "migration", answerId) {
		const db = this.db;
		if (!value) return this.remove(key, mode === "source");
		if (key !== ("pages" in value ? "batch/" : "question/") + value.id) throw new Error("题目编号与内容不一致");
		const { id } = value;
		if ("pages" in value) {
			db.prepare(`INSERT INTO mistake_batches VALUES(?,?,?,?,?,?,?) ON CONFLICT(key) DO UPDATE SET
        title=excluded.title, subject=excluded.subject, date=excluded.date, closed=excluded.closed, school_paper=excluded.school_paper`).run(key, id, value.title, value.subject, value.date, Number(value.closed), value.schoolPaper ? 1 : null);
			db.prepare("DELETE FROM mistake_photos WHERE batch=?").run(id);
			const insert = db.prepare("INSERT INTO mistake_photos VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)");
			value.pages.forEach((p, i) => insert.run(id, i, p.id, p.sha256, p.mediaType, p.width, p.height, p.state, p.error, p.requestId, p.sessionId ?? null, p.startedAt ?? null, p.model?.provider ?? null, p.model?.model ?? null));
			return;
		}
		const q = value;
		const answer = resolveAnswer(db, this.owner(), q, mode, answerId);
		if (q.workbookSource && q.confirmed && (mode === "migration" || mode === "manual")) db.prepare(`UPDATE answers SET judgment=?,grading=? WHERE id=? AND confirmed=1
        AND judgment IN ('partial','wrong') AND judgment<>?`).run(q.judgment, q.grading, answer.id, q.judgment);
		db.prepare(`INSERT INTO mistakes(id,answer_id,key,batch_id,error_reason,note,confirmed,confirmed_by,status,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(id) DO UPDATE SET error_reason=excluded.error_reason,note=excluded.note,confirmed=excluded.confirmed,confirmed_by=excluded.confirmed_by,
      status=CASE WHEN status IN ('pending','revoked') THEN excluded.status ELSE status END`).run(id, answer.id, key, q.batchId, q.errorReason ?? "", q.note, Number(q.confirmed), q.grading, q.confirmed ? "active" : "pending", Date.now());
		for (const table of ["mistake_tags", "mistake_regions"]) db.prepare(`DELETE FROM ${table} WHERE id=?`).run(id);
		q.errorTags?.forEach((tag, i) => db.prepare("INSERT INTO mistake_tags VALUES(?,?,?)").run(id, i, tag));
		q.regions.forEach((r, i) => db.prepare("INSERT INTO mistake_regions VALUES(?,?,?,?,?,?,?)").run(id, i, r.pageId, r.x, r.y, r.width, r.height));
		db.prepare("DELETE FROM answer_photo_regions WHERE answer_id=?").run(answer.id);
		q.examSource?.photos.forEach((photo, i) => db.prepare("INSERT INTO answer_photo_regions VALUES(?,?,?)").run(answer.id, i, photo));
		if (q.parts || db.prepare("SELECT 1 FROM answer_parts WHERE answer_id=?").get(answer.id)) {
			db.prepare("DELETE FROM answer_parts WHERE answer_id=?").run(answer.id);
			db.prepare("DELETE FROM question_parts WHERE question_id=? AND NOT EXISTS (SELECT 1 FROM answers a JOIN answer_parts p ON p.answer_id=a.id WHERE a.question_id=?)").run(answer.questionId, answer.questionId);
			q.parts?.forEach((p, i) => {
				const r = p.responseEvidence;
				db.prepare("INSERT INTO question_parts VALUES(?,?,?,?) ON CONFLICT DO NOTHING").run(answer.questionId, i, p.prompt, p.reference);
				db.prepare("INSERT INTO answer_parts VALUES(?,?,?,?,?,?,?,?)").run(answer.id, i, p.answer, p.judgment, r?.firstResponseStatus ?? null, r?.firstResponse ?? null, r?.correctedResponse ?? null, r?.marking ?? null);
			});
		}
		saveCitations(db, answer.owner, answer.questionId, q, mode);
	}
	read(key) {
		const db = this.db;
		if (key.startsWith("batch/")) {
			const row = db.prepare("SELECT * FROM mistake_batches WHERE key=?").get(key);
			const pages = db.prepare("SELECT * FROM mistake_photos WHERE batch=? ORDER BY pos").all(row.id).map((p) => ({
				id: p.id,
				sha256: p.sha256,
				mediaType: p.mediaType,
				width: p.width,
				height: p.height,
				state: p.state,
				error: p.error,
				requestId: p.requestId,
				...p.sessionId !== null && { sessionId: p.sessionId },
				...p.startedAt !== null && { startedAt: p.startedAt },
				...p.provider !== null && { model: {
					provider: p.provider,
					model: p.model
				} }
			}));
			return captureSchema.parse({
				id: row.id,
				title: row.title,
				subject: row.subject,
				date: row.date,
				closed: !!row.closed,
				...row.school_paper && { schoolPaper: true },
				pages
			});
		}
		const row = db.prepare(`SELECT m.id,m.answer_id,m.batch_id,m.note,m.error_reason,m.confirmed,m.confirmed_by,
      a.question_id,a.slot,a.judgment,a.first_status,a.first_response,a.corrected_response,a.marking,
      coalesce(e.number,a.number) number,coalesce(e.display_response,a.display_response,a.response,'') answer,
      coalesce(c.stem,q.stem) stem,coalesce(c.reference_answer,q.reference_answer,'') reference,q.review_status,
      t.source,t.id attempt_id,t.paper_id,t.attempt_code
      FROM mistakes m JOIN answers a ON a.id=m.answer_id JOIN questions q ON q.id=a.question_id JOIN attempts t ON t.id=a.attempt_id
      LEFT JOIN question_amendments c ON c.question_id=q.id LEFT JOIN answer_amendments e ON e.answer_id=a.id WHERE m.key=?`).get(key);
		if (!row) throw new Error("错题缺少关联作答");
		const id = String(row.id), answerId = String(row.answer_id), questionId = String(row.question_id);
		const parts = db.prepare(`SELECT p.*,q.prompt,q.reference FROM answer_parts p JOIN question_parts q ON q.question_id=? AND q.pos=p.pos
      WHERE p.answer_id=? ORDER BY p.pos`).all(questionId, answerId).map((p) => ({
			prompt: p.prompt,
			answer: p.answer,
			reference: p.reference,
			judgment: p.judgment,
			...response$1(p)
		}));
		const regions = db.prepare("SELECT pageId,x,y,width,height FROM mistake_regions WHERE id=? ORDER BY pos").all(id);
		const evidence = db.prepare("SELECT * FROM answer_amendments WHERE answer_id=?").get(answerId) ?? row;
		const tags = db.prepare("SELECT tag FROM mistake_tags WHERE id=? ORDER BY pos").all(id).map((r) => r.tag);
		return mistakeSchema.parse({
			id,
			batchId: row.batch_id,
			number: row.number,
			stem: row.stem,
			answer: row.answer,
			reference: row.reference,
			note: row.note,
			...row.error_reason && { errorReason: row.error_reason },
			judgment: row.judgment === "partial" ? "partial" : row.judgment === "unknown" ? "unknown" : "wrong",
			grading: row.confirmed_by,
			confirmed: !!row.confirmed,
			links: readCitations(db, questionId),
			regions,
			errorTags: tags,
			...parts.length && { parts },
			...response$1(evidence),
			...row.source === "school" && !row.attempt_code && { schoolSource: {
				paperId: row.paper_id,
				questionId: row.slot,
				pageId: regions[0]?.pageId
			} },
			...row.source === "workbook" && { workbookSource: this.workbook(answerId, questionId, row.review_status === "no-match") },
			...row.attempt_code && { examSource: {
				paperId: row.paper_id,
				versionId: row.paper_id,
				attemptId: row.attempt_id,
				questionId: row.slot,
				photos: db.prepare("SELECT photo FROM answer_photo_regions WHERE answer_id=? ORDER BY pos").all(answerId).map((r) => r.photo)
			} }
		});
	}
	workbook(answerId, questionId, noMatch) {
		const ref = this.db.prepare(`SELECT workbook_id AS workbookId,page_id AS pageId,coalesce(source_id,page_id) AS sourceId,
      round,question_index AS 'index' FROM workbook_answer_sources WHERE answer_id=?`).get(answerId);
		if (!ref) throw new Error("练习作答缺少出处");
		const points = this.db.prepare(`SELECT k.id,k.name,k.subject_id AS subject FROM question_knowledge_points q
      JOIN knowledge_points k ON k.id=q.knowledge_point_id WHERE q.question_id=? ORDER BY q.position`).all(questionId);
		return {
			...ref,
			...points.length ? { points } : noMatch ? { noMatch: true } : {}
		};
	}
};
//#endregion
//#region lib/types/student/mistakes/store.js
/** SQLite owns one current value per entity; deletion retains only a synchronization marker. */
const hash$5 = (bytes) => createHash("sha256").update(bytes).digest("hex");
/** Source paths depend only on host-generated IDs, never filenames or labels. */
const workbookPhotoPath = (id) => ".study/workbook-sources/" + textbookId.parse(id) + "/original";
/** Used only by the owning StudentRecordStore connection. */
var MistakeStore = class {
	db;
	workspace;
	owner;
	previews = /* @__PURE__ */ new Map();
	data;
	constructor(db, workspace, owner = () => workspace) {
		this.db = db;
		this.workspace = workspace;
		this.owner = owner;
		this.data = new MistakeRows(db, owner);
		db.exec("CREATE TABLE IF NOT EXISTS mistake_clock (id INTEGER PRIMARY KEY CHECK(id=1), value INTEGER NOT NULL) STRICT; INSERT OR IGNORE INTO mistake_clock VALUES(1,0)");
	}
	decode(row, sync = true) {
		const key = String(row.key);
		const value = row.deleted ? null : this.data.read(key);
		return {
			key,
			revision: Number(row.revision),
			operationId: String(row.operation_id),
			value,
			...sync && value && "stem" in value && { record: mistakeRecord(this.db, key) }
		};
	}
	row(key) {
		const row = this.db.prepare("SELECT * FROM mistake_current WHERE key=? AND owner=?").get(key, this.owner());
		return row ? this.decode(row) : void 0;
	}
	/** Retrieve confirmation metadata when an error is reinstated after regrading. */
	retained(id) {
		const row = this.db.prepare("SELECT m.key FROM mistakes m JOIN mistake_current c USING(key) WHERE m.id=? AND c.owner=?").get(id, this.owner());
		return row && mistakeSchema.parse(this.data.read(String(row.key)));
	}
	batch(id) {
		const row = this.row("batch/" + textbookId.parse(id));
		if (!row?.value) missing();
		return captureSchema.parse(row.value);
	}
	questions(batchId) {
		const rows = this.db.prepare("SELECT * FROM mistake_current WHERE key LIKE 'question/%' AND deleted=0 AND owner=?").all(this.owner());
		const out = [];
		for (const row of rows) {
			const value = this.decode(row, false).value;
			if (value && "stem" in value && (!batchId || value.batchId === batchId)) out.push(value);
		}
		return out;
	}
	/** Read current questions and revisions together for profile counts and practice eligibility. */
	questionsWithRevision() {
		const history = Map.groupBy(this.db.prepare("SELECT * FROM mistake_link_revisions ORDER BY previous").all(), (row) => row.key);
		return this.db.prepare(`SELECT c.*,a.question_id,a.answered_at FROM mistake_current c JOIN mistakes m USING(key)
      JOIN answers a ON a.id=m.answer_id WHERE c.deleted=0 AND c.owner=? ORDER BY c.rowid`).all(this.owner()).flatMap((row) => {
			const decoded = this.decode(row, false);
			const questionId = String(row.question_id), answeredAt = row.answered_at == null ? null : Number(row.answered_at);
			const prior = history.get(decoded.key);
			return decoded.value && "stem" in decoded.value ? [{
				question: decoded.value,
				revision: decoded.revision,
				questionId,
				answeredAt,
				...prior?.[0]?.current_revision === decoded.revision ? { equivalentRevisions: prior.map((r) => Number(r.previous)) } : {}
			}] : [];
		});
	}
	trackLinks(key, old, revision, value) {
		if (!key.startsWith("question/") || !old || old.deleted) return;
		const prior = this.db.prepare("SELECT previous FROM mistake_link_revisions WHERE key=? AND current_revision=? ORDER BY previous").all(key, Number(old.revision));
		this.db.prepare("DELETE FROM mistake_link_revisions WHERE key=?").run(key);
		if (!value || !("stem" in value) || !value.confirmed) return;
		const before = mistakeSchema.parse(this.data.read(key));
		if (before.workbookSource && !isDeepStrictEqual({
			...before.workbookSource,
			points: void 0,
			noMatch: void 0
		}, {
			...value.workbookSource,
			points: void 0,
			noMatch: void 0
		})) return;
		if (!isDeepStrictEqual({
			...before,
			workbookSource: void 0,
			links: []
		}, {
			...value,
			workbookSource: void 0,
			links: []
		})) return;
		const insert = this.db.prepare("INSERT INTO mistake_link_revisions VALUES(?,?,?)");
		for (const previous of [...prior.map((row) => Number(row.previous)), Number(old.revision)]) insert.run(key, revision, previous);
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
		const rows = this.db.prepare("SELECT * FROM mistake_current WHERE key LIKE 'batch/%' AND deleted=0 AND owner=?").all(this.owner());
		const out = [];
		for (const row of rows) {
			const value = this.decode(row, false).value;
			if (value && "pages" in value) out.push(value);
		}
		return out;
	}
	changes(after) {
		const all = this.db.prepare("SELECT * FROM mistake_current WHERE owner=? AND revision>? ORDER BY revision LIMIT 201").all(this.owner(), after), rows = all.slice(0, 200).map((row) => this.decode(row));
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
			if (old && old.owner !== this.owner()) throw new TextbookError("conflict", "这条记录属于其他学习档案");
			if (old?.operation_id === operationId) {
				if (old.operation_hash !== fingerprint) throw new TextbookError("conflict", "相同请求不能修改内容");
				this.db.exec("COMMIT");
				return this.decode(old);
			}
			if ((Number(old?.revision) || 0) !== revision || old?.deleted) throw new TextbookError("conflict", "资料已有更新，请同步后核对再保存");
			const value = change();
			this.db.exec("UPDATE mistake_clock SET value=value+1 WHERE id=1");
			const next = Number(this.db.prepare("SELECT value FROM mistake_clock WHERE id=1").get().value);
			this.trackLinks(key, old, next, value);
			this.db.prepare("INSERT INTO mistake_current VALUES(?,?,?,?,?,?) ON CONFLICT(key) DO UPDATE SET revision=excluded.revision,operation_id=excluded.operation_id,operation_hash=excluded.operation_hash,deleted=excluded.deleted").run(key, this.owner(), next, operationId, fingerprint, Number(value === null));
			this.data.save(key, value, "manual");
			this.db.exec("COMMIT");
			return this.row(key);
		} catch (error) {
			this.db.exec("ROLLBACK");
			throw error;
		}
	}
	/** The two sync rows and one historical answer are a single replayable write. */
	record(command) {
		return runImmediateTransaction(this.db, () => {
			const { subject, date, stem, reference, judgment, note, errorReason, operationId } = command;
			const request = JSON.stringify([this.owner(), operationId]);
			const id = hash$5("record/" + request).slice(0, 40), batchId = hash$5("intake/" + request).slice(0, 40);
			const key = "question/" + id;
			if (this.row("batch/" + batchId)) {
				const previous = this.db.prepare("SELECT operation_id,operation_hash FROM mistake_current WHERE key=? AND owner=?").get("batch/" + batchId, this.owner());
				if (previous?.operation_id !== operationId || previous.operation_hash !== hash$5(JSON.stringify(command))) throw new TextbookError("conflict", "请为新的错题使用新的录入编号");
				const existing = this.row(key);
				if (!existing) missing();
				return existing;
			}
			const answer = command.answer?.trim() ? command.answer : null;
			const q = mistakeSchema.parse({
				id,
				batchId,
				stem,
				reference,
				judgment,
				note,
				errorReason,
				number: "",
				answer: answer ?? "",
				confirmed: true,
				grading: "parent",
				links: [],
				responseEvidence: {
					firstResponse: answer,
					firstResponseStatus: answer === null ? "not-recorded" : "visible",
					correctedResponse: command.correction?.trim() || null
				}
			});
			const batch = captureSchema.parse({
				id: batchId,
				subject,
				date,
				title: "独立录入",
				pages: [],
				closed: true
			});
			this.writeSourceInTransaction("batch/" + batchId, operationId, command, batch);
			return this.writeSourceInTransaction(key, operationId, command, q);
		});
	}
	/** Write a source-owned mistake projection inside the caller's existing SQLite transaction. */
	writeSourceInTransaction(key, operationId, input, value, answerId) {
		const fingerprint = hash$5(JSON.stringify(input));
		const old = this.db.prepare("SELECT * FROM mistake_current WHERE key=?").get(key);
		if (old && old.owner !== this.owner()) throw new TextbookError("conflict", "这条记录属于其他学习档案");
		if (old?.operation_id === operationId) {
			if (old.operation_hash !== fingerprint) throw new TextbookError("conflict", "相同来源请求不能更改内容");
			return this.decode(old);
		}
		this.db.exec("UPDATE mistake_clock SET value=value+1 WHERE id=1");
		const revision = Number(this.db.prepare("SELECT value FROM mistake_clock WHERE id=1").get().value);
		this.trackLinks(key, old, revision, value);
		this.db.prepare("INSERT INTO mistake_current VALUES(?,?,?,?,?,?) ON CONFLICT(key) DO UPDATE SET revision=excluded.revision,operation_id=excluded.operation_id,operation_hash=excluded.operation_hash,deleted=excluded.deleted").run(key, this.owner(), revision, operationId, fingerprint, Number(value === null));
		this.data.save(key, value, "source", answerId);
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
				this.db.prepare("INSERT INTO mistake_current VALUES(?,?,?,?,?,?)").run("question/" + q.id, this.owner(), revision, requestId, hash$5(JSON.stringify(q)), 0);
				this.data.save("question/" + q.id, q);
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
			const hasStructuredSource = confirmedQuestions.length > 0;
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
						const hasStructured = retained.length > 0;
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
		this.db.prepare("UPDATE mistake_current SET revision=(SELECT value FROM mistake_clock WHERE id=1),deleted=? WHERE key=?").run(Number(value === null), key);
		this.data.save(key, value);
	}
	recover() {
		const byBatch = /* @__PURE__ */ new Map();
		for (const q of this.questions()) {
			const list = byBatch.get(q.batchId);
			if (list) list.push(q);
			else byBatch.set(q.batchId, [q]);
		}
		for (const row of this.db.prepare("SELECT key FROM mistake_current WHERE key LIKE 'batch/%' AND owner=?").all(this.owner())) {
			const batchId = String(row.key).slice(6);
			this.cleanup(batchId, byBatch.get(batchId) ?? []);
		}
	}
};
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
/** Catalog snapshot used within the publication transaction. */
function publishedBook(book, next, printed) {
	return {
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
	};
}
/** Build one translation table per publication. Never match by an ordinal ID alone. */
function catalogLinkMigration(book, previous, next, printed, publication = false) {
	const choices = knowledgeLinks([publishedBook(book, next, printed)]);
	const names = new Map(next.concepts.map((c) => [c.id, conceptName(book.subject, c.name)]));
	return (link) => {
		if (link.bookId !== book.id || link.indexSha256 !== previous.review.candidateSha256 || !link.lessonId) return link;
		const old = previous.pages.find((p) => p.id === link.pageId), page = next.pages.find((p) => p.id === link.pageId);
		if (!old || !page || old.contentSha256 !== link.contentSha256) return link;
		if (!previous.lessons.some((l) => l.id === link.lessonId && l.pageIds.includes(link.pageId))) return link;
		if (next.lessons.filter((l) => l.pageIds.includes(link.pageId)).length !== 1) return link;
		const matches = choices.filter((c) => c.pageId === link.pageId && c.lessonId);
		const sameLesson = matches.find((c) => !c.conceptId && c.lessonId === link.lessonId);
		const unchanged = page.contentSha256 === link.contentSha256;
		if (!link.conceptId) return (publication ? sameLesson : void 0) ?? (unchanged ? matches.find((c) => !c.conceptId) : void 0) ?? link;
		const prior = previous.concepts.find((c) => c.id === link.conceptId && c.sources.some((s) => s.lessonId === link.lessonId && s.pageId === link.pageId));
		if (!prior) return link;
		const same = next.concepts.find((c) => c.id === prior.id);
		if (publication && sameLesson && same && (names.get(same.id) === conceptName(book.subject, prior.name) || same.definition === prior.definition && same.example === prior.example && same.foundation === prior.foundation)) {
			const exact = matches.find((c) => c.lessonId === link.lessonId && c.conceptId === same.id);
			if (exact) return exact;
		}
		if (!unchanged) return link;
		const targets = matches.filter((c) => c.conceptId && names.get(c.conceptId) === conceptName(book.subject, prior.name));
		if (targets.length > 1) {
			const exact = targets.filter((c) => next.concepts.some((n) => n.id === c.conceptId && n.name === prior.name && n.definition === prior.definition));
			if (exact.length === 1) return exact[0];
		}
		return targets.length === 1 ? targets[0] : link;
	};
}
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
		ensureAudioTables(db);
	}
	/** List metadata without reading or transferring recordings. */
	list(bookId) {
		const book = textbookId.parse(bookId);
		return this.db.prepare(`SELECT ${audioColumns} FROM textbook_audio a JOIN files f ON f.file_id=a.file_id
      WHERE a.book_id=? AND a.retired_at IS NULL ORDER BY a.rowid`).all(book).map((row) => lessonAudioFromRow(this.db, row));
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
		let linked = false;
		try {
			try {
				await link(temporary, join(this.workspace, path));
				linked = true;
			} catch (error) {
				if (!(error instanceof Error && "code" in error && error.code === "EEXIST")) throw error;
			}
		} finally {
			await unlink(temporary).catch(() => void 0);
		}
		try {
			const createdAt = Date.now();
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
				createdAt
			});
			await this.bytesAsync(recording);
			runImmediateTransaction(this.db, () => {
				const fileId = registerFileMetadata(this.db, {
					path,
					sha256: digest,
					byteLength: bytes.length,
					mediaType,
					createdAt
				});
				if (this.db.prepare("SELECT 1 FROM textbook_audio WHERE audio_id=?").get(id)) this.db.prepare("UPDATE textbook_audio SET lesson_id=?,file_id=?,title=?,description=?,filename=?,duration_seconds=?,retired_at=NULL WHERE audio_id=?").run(`${input.bookId}:${lesson.id}`, fileId, input.title, input.description, input.filename, duration, id);
				else {
					this.db.prepare("INSERT INTO textbook_audio(audio_id,lesson_id,file_id,title,description,filename,duration_seconds,created_at) VALUES(?,?,?,?,?,?,?,?)").run(id, `${input.bookId}:${lesson.id}`, fileId, input.title, input.description, input.filename, duration, createdAt);
					lesson.pageIds.forEach((pageId, position) => this.db.prepare("INSERT INTO audio_pages VALUES(?,?,?)").run(id, position, pageId));
				}
			});
		} catch (error) {
			if (linked) await unlink(join(this.workspace, path)).catch(() => void 0);
			throw error;
		}
		return this.list(input.bookId).find((item) => item.id === id);
	}
	/** Retire a library association; admitted courses keep their original source reference. */
	remove(bookId, id) {
		this.db.prepare("UPDATE textbook_audio SET retired_at=? WHERE book_id=? AND audio_id=? AND retired_at IS NULL").run(Date.now(), textbookId.parse(bookId), textbookId.parse(id));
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
		const revision = latestTranscriptRevision(this.db, audioId);
		if (revision === void 0) return;
		const value = readTranscriptRows(this.db, audioId, revision);
		if (!value) return;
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
	receiptValue(raw) {
		const parsed = JSON.parse(raw);
		if (parsed && typeof parsed === "object" && Array.isArray(parsed.segments)) return transcriptSchema.parse(parsed);
		const reference = parsed;
		if (typeof reference?.audioId !== "string" || typeof reference.revision !== "number" || !Number.isInteger(reference.revision)) throw new Error("转写回执已损坏");
		const value = readTranscriptRows(this.db, reference.audioId, reference.revision);
		if (!value) throw new Error("转写回执引用的修订已丢失");
		return value;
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
		return this.receiptValue(String(row.result));
	}
	/** Write a new transcript revision and its retry receipt together. */
	saveTranscript(command, duration, generated) {
		const id = hash$4(canonical([
			"transcript",
			command.audioId,
			command.requestId
		]));
		const digest = hash$4(canonical(command));
		let saved;
		migrateTables(this.db, () => {
			const prior = this.db.prepare("SELECT hash, result FROM learning_receipts WHERE id=?").get(id);
			if (prior && prior.hash !== digest) throw new Error("同一次操作的内容已改变，请刷新后重试");
			const value = prior ? this.receiptValue(String(prior.result)) : this.writeTranscript(command, duration, generated);
			if (!prior) this.db.prepare("INSERT INTO learning_receipts VALUES(?,?,?)").run(id, digest, JSON.stringify({
				audioId: value.audioId,
				revision: value.revision
			}));
			saved = value;
		});
		return saved;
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
		saveTranscriptRows(this.db, transcript);
		return transcript;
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
const id$2 = z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/u);
const hash$3 = z.string().regex(/^[a-f0-9]{64}$/u);
const text$3 = z.string().trim().min(1).max(4e3);
const hasDuplicates = (items) => new Set(items).size !== items.length;
const conceptSchema = z.object({
	bookId: textbookId,
	indexSha256: hash$3,
	lessonId: textbookId,
	conceptId: textbookId,
	conceptTitle: text$3,
	pageId: textbookId.optional(),
	contentSha256: hash$3.optional()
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
	sha256: hash$3.optional(),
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
	sha256: hash$3,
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
	id: id$2,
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
	id: id$2,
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
	questionIndex: z.number().int().min(0).max(99).optional(),
	workbookId: textbookId,
	pageId: textbookId,
	photoId: textbookId.optional(),
	knowledgePointIds: z.array(z.string().uuid()).min(1).max(20).refine((ids) => !hasDuplicates(ids)).optional(),
	pageNumber: z.number().int().min(1).max(9999),
	printedPage: z.string().trim().max(40).optional(),
	mode: examWorkbookModeSchema
}).strict();
/** Validated exam question schema with cross-field invariants. */
const examQuestionSchema = z.object({
	bankQuestionId: z.string().min(1).max(256).optional(),
	id: id$2,
	kind: examQuestionKindSchema,
	prompt: text$3,
	options: z.array(text$3).max(12).default([]),
	maxPoints: z.number().positive().max(1e3),
	acceptedAnswers: z.array(text$3).max(20),
	hint: z.string().trim().max(2e3).default(""),
	normalizeSpaces: z.boolean().default(true),
	caseSensitive: z.boolean().default(false),
	answerRules: answerRulesSchema.optional(),
	audio: examQuestionAudioSchema.optional(),
	audioPrompt: examAudioPromptSchema.optional(),
	chineseSheet: chineseSheetMetaSchema.optional(),
	englishSheet: englishSheetMetaSchema.optional(),
	passageId: id$2.optional(),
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
	rubric: text$3,
	concepts: z.array(conceptSchema).max(20).default([])
}).strict().superRefine((q, ctx) => {
	if (!q.acceptedAnswers.length && !(q.kind === "short-answer" && (q.bankQuestionId || q.workbookRef || q.mistakeRef?.mode === "redo"))) ctx.addIssue({
		code: "custom",
		message: "请先填写参考答案"
	});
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
	paperId: id$2,
	title: z.string().trim().min(1).max(200),
	subject: z.enum([
		"chinese",
		"math",
		"english",
		"other"
	]),
	bookId: textbookId.or(z.literal("")),
	firstMode: attemptModeSchema.default("online"),
	scopeTitle: text$3,
	rules: examRulesSchema,
	passages: z.array(examPassageSchema).max(20).optional(),
	questions: z.array(examQuestionSchema).min(1).max(100),
	pageRanges: z.array(examPageRangeSchema).min(1).max(100).optional(),
	totalPoints: z.number().positive().max(1e4)
}).strict().superRefine((v, ctx) => {
	if (!v.bookId && v.questions.some((q) => !q.bankQuestionId || q.audio || q.workbookRef || q.concepts.length || q.textbookAsset || q.audioPrompt?.kind === "recording")) ctx.addIssue({
		code: "custom",
		message: "请核对题目教材来源"
	});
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
	questionId: id$2,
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
	questionId: id$2,
	response: z.string().max(8e3),
	responseEvidence: responseEvidenceSchema.optional(),
	status: answerStatusSchema,
	score: z.number().min(0).max(1e3).nullable(),
	reason: z.string().trim().max(2e3)
}).strict();
/** Retained source photo metadata schema for one page of a paper attempt. */
const examPhotoSchema = z.object({
	id: id$2,
	attemptId: id$2,
	pageNumber: z.number().int().positive().max(100),
	sha256: hash$3,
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
		versionId: id$2,
		attemptId: id$2.optional()
	}).strict(),
	z.object({
		action: z.literal("get-attempt"),
		attemptId: id$2
	}).strict(),
	z.object({
		action: z.literal("save-draft"),
		requestId: id$2,
		version: examVersionSchema,
		versionId: id$2.optional(),
		revision: z.number().int().nonnegative().optional()
	}).strict().refine((c) => c.versionId === void 0 === (c.revision === void 0), "Draft revision identity must be complete"),
	z.object({
		action: z.literal("seal"),
		requestId: id$2,
		paperId: id$2,
		versionId: id$2,
		revision: z.number().int().nonnegative()
	}).strict(),
	z.object({
		action: z.literal("new-version"),
		requestId: id$2,
		paperId: id$2,
		versionId: id$2
	}).strict(),
	z.object({
		action: z.literal("start"),
		requestId: id$2,
		paperId: id$2,
		versionId: id$2,
		mode: attemptModeSchema
	}).strict(),
	z.object({
		action: z.literal("answer"),
		requestId: id$2,
		attemptId: id$2,
		answer: answerInputSchema
	}).strict(),
	z.object({
		action: z.literal("hint"),
		requestId: id$2,
		attemptId: id$2,
		questionId: id$2
	}).strict(),
	z.object({
		action: z.literal("submit"),
		requestId: id$2,
		attemptId: id$2
	}).strict(),
	z.object({
		action: z.literal("review"),
		requestId: id$2,
		attemptId: id$2,
		revision: z.number().int().positive(),
		actualDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/u).refine((value) => !Number.isNaN(Date.parse(value + "T00:00:00Z"))).nullable().optional(),
		durationMinutes: z.number().int().min(0).max(600).nullable().optional(),
		answers: z.array(reviewedAnswerSchema).min(1).max(100)
	}).strict(),
	z.object({
		action: z.literal("confirm"),
		requestId: id$2,
		attemptId: id$2,
		revision: z.number().int().positive()
	}).strict(),
	z.object({
		action: z.literal("correct"),
		requestId: id$2,
		attemptId: id$2,
		question: reviewedAnswerSchema,
		revision: z.number().int().positive()
	}).strict(),
	z.object({
		action: z.literal("recognize"),
		requestId: id$2,
		attemptId: id$2
	}).strict(),
	z.object({
		action: z.literal("select-photo"),
		requestId: id$2,
		attemptId: id$2,
		pageNumber: z.number().int().positive().max(100),
		photoId: id$2,
		revision: z.number().int().positive()
	}).strict()
]);
/** Model-backed exam generation request schema. */
const examGenerationSchema = z.object({
	requestId: id$2,
	paperId: id$2,
	title: text$3,
	subject: z.enum([
		"chinese",
		"math",
		"english",
		"other"
	]),
	bookId: textbookId,
	firstMode: attemptModeSchema,
	scopeTitle: text$3,
	indexSha256: hash$3,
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
	requestId: id$2,
	paperId: id$2,
	title: z.string().trim().min(1).max(200),
	bookId: textbookId,
	lessonId: textbookId,
	indexSha256: hash$3,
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
	requestId: id$2,
	paperId: id$2,
	title: z.string().trim().min(1).max(200),
	bookId: textbookId,
	lessonId: textbookId,
	indexSha256: hash$3,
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
	requestId: id$2,
	paperId: id$2,
	title: z.string().trim().min(1).max(200),
	mode: z.enum(["redo", "variant"]),
	firstMode: attemptModeSchema.default("paper"),
	rules: examRulesSchema,
	mistakeIds: z.array(textbookId).min(1).max(20),
	pointsPerQuestion: z.number().positive().max(100).default(10)
}).strict().refine((input) => !hasDuplicates(input.mistakeIds), "所选错题不能重复");
/** Deterministic request to bridge workbook practice pages into the structured Exams paper engine. */
const workbookPaperRequestSchema = z.object({
	requestId: id$2,
	paperId: id$2,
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
//#region lib/types/student/exams/paper-versions.js
const singles = {
	answerRules: "paper_answer_rules",
	audio: "paper_audio",
	audioPrompt: "paper_audio_prompts",
	chineseSheet: "paper_chinese_sheets",
	englishSheet: "paper_english_sheets",
	textbookAsset: "paper_assets",
	mistakeRef: "paper_mistake_refs"
};
function insert(db, table, data) {
	const columns = Object.keys(data).map((name) => `"${name.replaceAll("\"", "\"\"")}"`);
	const values = Object.values(data).map((value) => typeof value === "boolean" ? Number(value) : value ?? null);
	return db.prepare(`INSERT INTO ${table}(${columns.join(",")}) VALUES(${columns.map(() => "?").join(",")})`).run(...values);
}
function details$1(db, item, q) {
	for (const key of Object.keys(singles)) {
		const value = q[key];
		if (value) insert(db, singles[key], {
			item,
			...value
		});
	}
	if (q.workbookRef) {
		const { knowledgePointIds, ...ref } = q.workbookRef;
		insert(db, "paper_workbook_refs", {
			item,
			...ref
		});
		knowledgePointIds?.forEach((value, position) => insert(db, "paper_workbook_points", {
			item,
			position,
			value
		}));
	}
	q.concepts.forEach((concept, position) => insert(db, "paper_concepts", {
		item,
		position,
		...concept
	}));
	q.rubricSteps?.forEach((step, position) => insert(db, "paper_rubric_steps", {
		item,
		position,
		...step
	}));
	q.options.forEach((value, position) => insert(db, "paper_options", {
		item,
		position,
		value
	}));
	const accepted = (answers, part) => answers.forEach((value, position) => insert(db, "paper_accepted_answers", {
		item,
		part,
		position,
		value
	}));
	accepted(q.acceptedAnswers, -1);
	q.subItems?.forEach(({ id, prompt, acceptedAnswers }, position) => {
		insert(db, "paper_subitems", {
			item,
			position,
			id,
			prompt
		});
		accepted(acceptedAnswers, position);
	});
	const d = q.mathDiagram;
	if (!d) return;
	insert(db, "paper_diagrams", {
		item,
		...Object.fromEntries(Object.entries(d).filter(([, value]) => typeof value !== "object"))
	});
	switch (d.kind) {
		case "number-line":
			d.marks.forEach((value, position) => insert(db, "paper_marks", {
				item,
				position,
				value
			}));
			d.hops.forEach((hop, position) => insert(db, "paper_hops", {
				item,
				position,
				...hop
			}));
			break;
		case "grid-shape":
			d.cells.forEach(([r, c], position) => insert(db, "paper_cells", {
				item,
				position,
				r,
				c
			}));
			break;
		case "labeled-shape":
			insert(db, "paper_shape_labels", {
				item,
				...d.labels
			});
			break;
		case "bar-chart":
			d.items.forEach((entry, position) => insert(db, "paper_bars", {
				item,
				position,
				...entry
			}));
			break;
		case "bar-model": d.rows.forEach(({ label, segments }, bar) => {
			insert(db, "paper_bars", {
				item,
				position: bar,
				label
			});
			segments.forEach((segment, position) => insert(db, "paper_segments", {
				item,
				bar,
				position,
				...segment
			}));
		});
	}
}
function clearDetails(db, item) {
	for (const table of [
		"paper_workbook_points",
		"paper_options",
		"paper_accepted_answers",
		"paper_subitems",
		"paper_rubric_steps",
		"paper_concepts",
		"paper_answer_rules",
		"paper_audio",
		"paper_audio_prompts",
		"paper_chinese_sheets",
		"paper_english_sheets",
		"paper_assets",
		"paper_workbook_refs",
		"paper_mistake_refs",
		"paper_segments",
		"paper_bars",
		"paper_marks",
		"paper_hops",
		"paper_cells",
		"paper_shape_labels",
		"paper_diagrams"
	]) if (hasTable(db, table)) db.prepare(`DELETE FROM ${table} WHERE item=?`).run(item);
}
function hasTable(db, name) {
	return !!db.prepare("SELECT 1 FROM sqlite_schema WHERE name=? UNION ALL SELECT 1 FROM sqlite_temp_schema WHERE name=?").get(name, name);
}
function originalQuestion(db, owner, subject, q) {
	if (q.bankQuestionId) {
		if (!db.prepare("SELECT stem FROM questions WHERE id=? AND owner=? AND subject_id=?").get(q.bankQuestionId, owner, subject)) throw new Error("题目不属于当前学期或学科");
		if (q.mistakeRef?.mode !== "variant") return q.bankQuestionId;
	}
	if (q.mistakeRef?.mode === "variant") return;
	const ref = q.workbookRef;
	if (ref?.questionIndex != null && hasTable(db, "workbook_question_sources")) {
		const source = db.prepare(`SELECT q.id FROM workbook_question_sources s JOIN questions q ON q.id=s.question_id
      WHERE q.owner=? AND s.workbook_id=? AND s.page_id=? AND s.question_index=?`).get(owner, ref.workbookId, ref.pageId, ref.questionIndex);
		if (source) return String(source.id);
	}
	if (q.mistakeRef?.mode === "redo") {
		const source = hasTable(db, "legacy_mistake_questions") ? db.prepare(`SELECT q.id FROM legacy_mistake_questions m JOIN questions q ON q.id=m.question_id WHERE m.id=? AND q.owner=?`).get(q.mistakeRef.mistakeId, owner) : db.prepare(`SELECT q.id FROM mistakes m JOIN answers a ON a.id=m.answer_id JOIN questions q ON q.id=a.question_id
          WHERE m.id=? AND q.owner=?`).get(q.mistakeRef.mistakeId, owner);
		if (source) return String(source.id);
	}
}
function bankQuestion(db, owner, subject, q, now, prior) {
	const original = originalQuestion(db, owner, subject, q);
	if (original) return original;
	const reference = q.acceptedAnswers[0] ?? null;
	if (prior && prior.subject_id === subject && !prior.explicit_bank && !q.workbookRef && !q.mistakeRef && !prior.external) {
		db.prepare(`UPDATE questions SET type=?,stem=?,reference_answer=?,rubric=?,hint=?,normalize_spaces=?,case_sensitive=?,
      revision=revision+1,updated_at=? WHERE id=? AND owner=?`).run(q.kind, q.prompt, reference, q.rubric, q.hint, Number(q.normalizeSpaces), Number(q.caseSensitive), now, prior.question_id, owner);
		return String(prior.question_id);
	}
	const id = randomUUID();
	insert(db, "questions", {
		id,
		owner,
		subject_id: subject,
		type: q.kind,
		stem: q.prompt,
		reference_answer: reference,
		explanation: null,
		rubric: q.rubric,
		hint: q.hint,
		normalize_spaces: Number(q.normalizeSpaces),
		case_sensitive: Number(q.caseSensitive),
		created_at: now,
		updated_at: now
	});
	if (q.concepts.length && hasTable(db, "textbook_knowledge_points")) {
		const targets = /* @__PURE__ */ new Map();
		for (const { lessonId, conceptId, bookId } of q.concepts) {
			const row = db.prepare("SELECT knowledge_point_id FROM textbook_knowledge_points WHERE owner=? AND book_id=? AND concept_id=?").get(owner, bookId, conceptId);
			if (row) targets.set(String(row.knowledge_point_id), {
				knowledgePointId: String(row.knowledge_point_id),
				lessonId,
				conceptId
			});
		}
		if (targets.size) replaceQuestionPoints(db, id, [...targets.values()], now);
	}
	return id;
}
function writeVersion(db, v, meta) {
	const { id: version_id, owner, revision, createdAt } = meta;
	if (version_id !== v.paperId) {
		db.prepare("INSERT INTO paper_version_aliases(version_id,paper_id) VALUES(?,?) ON CONFLICT DO NOTHING").run(version_id, v.paperId);
		if (db.prepare("SELECT paper_id FROM paper_version_aliases WHERE version_id=?").get(version_id)?.paper_id !== v.paperId) throw new Error("旧试卷标识冲突");
	}
	for (const [sql, value] of [["UPDATE papers SET title=?,subject_id=?,book_id=?,total_score=?,duration_minutes=?,row_revision=?,updated_at=?,first_mode=?,scope_title=?,kind=?,feedback=?,time_limit=?,hints_allowed=? WHERE id=?", [
		v.title,
		v.subject,
		v.bookId,
		v.totalPoints,
		v.rules.timeLimitMinutes,
		revision,
		Date.now(),
		v.firstMode,
		v.scopeTitle,
		v.rules.kind,
		v.rules.feedback,
		v.rules.timeLimitMinutes,
		Number(v.rules.hintsAllowed),
		v.paperId
	]]]) db.prepare(sql).run(...value);
	db.prepare("DELETE FROM paper_ranges WHERE paper_id=?").run(v.paperId);
	db.prepare("DELETE FROM paper_passages WHERE paper_id=?").run(v.paperId);
	const prior = new Map(db.prepare(`SELECT p.*,q.subject_id,(w.item IS NOT NULL OR m.item IS NOT NULL) AS external
    FROM paper_questions p JOIN questions q ON q.id=p.question_id LEFT JOIN paper_workbook_refs w ON w.item=p.id
    LEFT JOIN paper_mistake_refs m ON m.item=p.id WHERE p.paper_id=? AND p.page_id IS NULL`).all(v.paperId).map((r) => [String(r.slot), r]));
	if (!db.prepare("PRAGMA foreign_keys").get()?.foreign_keys) for (const slot of prior.values()) clearDetails(db, Number(slot.id));
	db.prepare("DELETE FROM paper_questions WHERE paper_id=? AND page_id IS NULL").run(v.paperId);
	const source = db.prepare("SELECT source FROM papers WHERE id=?").get(v.paperId)?.source;
	v.passages?.forEach((passage, position) => insert(db, "paper_passages", {
		paper_id: v.paperId,
		position,
		...passage
	}));
	v.pageRanges?.forEach((range) => insert(db, "paper_ranges", {
		paper_id: v.paperId,
		...range
	}));
	v.questions.forEach((q, position) => {
		const question_id = bankQuestion(db, owner, v.subject, q, createdAt, meta.id === v.paperId ? prior.get(q.id) : void 0);
		const existing = db.prepare("SELECT revision FROM questions WHERE id=?").get(question_id);
		const schoolSlot = source === "school" ? db.prepare("SELECT id FROM paper_questions WHERE paper_id=? AND slot=? AND page_id IS NOT NULL").get(v.paperId, q.id) : void 0;
		const itemId = schoolSlot ? Number(schoolSlot.id) : Number(insert(db, "paper_questions", {
			paper_id: v.paperId,
			slot: q.id,
			question_id,
			position,
			number: String(position + 1),
			points: q.maxPoints,
			passage_id: q.passageId,
			explicit_bank: !!q.bankQuestionId
		}).lastInsertRowid);
		if (schoolSlot) {
			clearDetails(db, itemId);
			db.prepare("UPDATE paper_questions SET question_id=?,number=?,points=?,question_revision=? WHERE id=?").run(question_id, String(position + 1), q.maxPoints, Number(existing?.revision ?? 1), itemId);
		} else if (existing) db.prepare("UPDATE paper_questions SET question_revision=? WHERE id=?").run(Number(existing.revision), itemId);
		details$1(db, itemId, q);
	});
}
function load(db, paperId, table, order = "") {
	const groups = /* @__PURE__ */ new Map();
	for (const row of db.prepare(`SELECT d.* FROM paper_questions p JOIN ${table} d ON d.item=p.id
    WHERE p.paper_id=? ${order ? "ORDER BY d.item," + order : ""}`).all(paperId)) {
		const { item, position: _position, ...fields } = row;
		const group = groups.get(Number(item)) ?? [];
		const entry = Object.fromEntries(Object.entries(fields).filter(([, value]) => value != null).map(([key, value]) => [key, table === "paper_answer_rules" || [
			"showText",
			"unknown",
			"showNumbers"
		].includes(key) ? !!value : value]));
		group.push(entry);
		groups.set(Number(item), group);
	}
	return (id) => groups.get(id) ?? [];
}
function readVersion(db, row, attemptId) {
	const version = String(row.paper_id ?? row.id);
	const single = (name) => load(db, version, name);
	const many = (name) => load(db, version, name, "d.position");
	const optional = Object.entries(singles).map(([key, table]) => ({
		key,
		read: single(table)
	}));
	const refs = single("paper_workbook_refs"), points = many("paper_workbook_points");
	const concepts = many("paper_concepts"), steps = many("paper_rubric_steps"), options = many("paper_options");
	const accepted = load(db, version, "paper_accepted_answers", "d.part,d.position"), parts = many("paper_subitems");
	const diagrams = single("paper_diagrams"), labels = single("paper_shape_labels"), marks = many("paper_marks");
	const hops = many("paper_hops"), cells = many("paper_cells"), bars = many("paper_bars");
	const segments = load(db, version, "paper_segments", "d.bar,d.position");
	function diagram(item) {
		const base = diagrams(item)[0];
		switch (base?.kind) {
			case "number-line": return {
				...base,
				marks: marks(item).map((r) => r.value),
				hops: hops(item)
			};
			case "grid-shape": return {
				...base,
				cells: cells(item).map((r) => [r.r, r.c])
			};
			case "labeled-shape": return {
				...base,
				labels: labels(item)[0]
			};
			case "bar-chart": return {
				...base,
				items: bars(item)
			};
			case "bar-model": return {
				...base,
				rows: bars(item).map((r, i) => ({
					...r,
					segments: segments(item).flatMap(({ bar, ...s }) => bar === i ? [s] : [])
				}))
			};
			default: return base;
		}
	}
	const slotFilter = db.prepare("SELECT 1 FROM paper_questions WHERE paper_id=? AND page_id IS NULL LIMIT 1").get(version) ? "p.page_id IS NULL" : "p.page_id IS NOT NULL";
	const questions = (attemptId ? db.prepare(`SELECT p.*,a.question_id AS answered_id,a.slot AS answer_slot,a.position AS answer_position,a.max_points AS answer_points,
        q.type AS current_type,q.stem AS current_stem,q.reference_answer AS current_reference,q.rubric AS current_rubric,q.hint AS current_hint,
        q.normalize_spaces AS current_normalize_spaces,q.case_sensitive AS current_case_sensitive,q.revision AS current_revision
      FROM answers a JOIN questions q ON q.id=a.question_id
      LEFT JOIN paper_questions p ON p.paper_id=? AND p.slot=a.slot AND p.question_id=a.question_id
      WHERE a.attempt_id=? ORDER BY a.position,a.id`).all(version, attemptId) : db.prepare(`SELECT p.*,q.type AS current_type,q.stem AS current_stem,q.reference_answer AS current_reference,q.rubric AS current_rubric,q.hint AS current_hint,q.normalize_spaces AS current_normalize_spaces,q.case_sensitive AS current_case_sensitive,q.revision AS current_revision
      FROM paper_questions p JOIN questions q ON q.id=p.question_id WHERE p.paper_id=? AND ${slotFilter} ORDER BY p.position`).all(version)).map((q) => {
		const id = Number(q.id), ref = refs(id)[0];
		const answers = (part) => accepted(id).filter((r) => r.part === part).map((r) => r.value);
		const acceptedAnswers = q.explicit_bank && q.current_reference != null && q.current_reference !== answers(-1)[0] ? [String(q.current_reference)] : answers(-1);
		if (!acceptedAnswers.length && q.current_reference != null) acceptedAnswers.push(String(q.current_reference));
		const prompt = String(q.current_stem ?? ""), reference = String(q.current_reference ?? "");
		const kind = attemptId && !q.id || !acceptedAnswers.length && q.explicit_bank ? "short-answer" : [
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
		].includes(String(q.current_type)) ? q.current_type : inferExamQuestionKind(String(row.subject ?? row.subject_id), prompt, reference);
		return {
			id: q.answer_slot ?? q.slot,
			kind,
			prompt,
			maxPoints: q.answer_points ?? q.points,
			rubric: q.current_rubric || "请按题意核对",
			hint: q.current_hint ?? "",
			normalizeSpaces: !!q.normalize_spaces || !!q.current_normalize_spaces,
			caseSensitive: !!q.case_sensitive || !!q.current_case_sensitive,
			concepts: concepts(id),
			options: options(id).map((r) => r.value),
			acceptedAnswers,
			...attemptId && !q.id && { bankQuestionId: q.answered_id },
			...q.question_id && (q.explicit_bank || String(q.current_type) === "school") && { bankQuestionId: q.question_id },
			...q.passage_id != null && { passageId: q.passage_id },
			...Object.fromEntries(optional.flatMap(({ key, read }) => read(id).map((value) => [key, value]))),
			...ref && { workbookRef: {
				...ref,
				...points(id).length && { knowledgePointIds: points(id).map((r) => r.value) }
			} },
			...diagrams(id).length && { mathDiagram: diagram(id) },
			...steps(id).length && { rubricSteps: steps(id) },
			...parts(id).length && { subItems: parts(id).map((part, i) => ({
				...part,
				acceptedAnswers: answers(i)
			})) }
		};
	});
	const pageRanges = db.prepare("SELECT start,end FROM paper_ranges WHERE paper_id=? ORDER BY start").all(version);
	const totalPoints = attemptId ? questions.reduce((sum, question) => sum + Number(question.maxPoints), 0) : row.total_score ?? row.total_points ?? questions.reduce((sum, question) => sum + Number(question.maxPoints), 0);
	return examVersionSchema.parse({
		paperId: row.paper_id ?? row.id,
		title: row.title,
		subject: row.subject ?? row.subject_id,
		bookId: row.book_id ?? "",
		firstMode: row.first_mode ?? "online",
		scopeTitle: row.scope_title || row.title,
		totalPoints,
		rules: {
			kind: row.kind ?? "quiz",
			feedback: row.feedback ?? "per-question",
			timeLimitMinutes: row.time_limit ?? row.duration_minutes ?? null,
			hintsAllowed: !!row.hints_allowed
		},
		...db.prepare("SELECT 1 FROM paper_passages WHERE paper_id=?").get(version) && { passages: db.prepare("SELECT id,title,content,sourceLessonId FROM paper_passages WHERE paper_id=? ORDER BY position").all(version).map(({ sourceLessonId, ...p }) => sourceLessonId == null ? p : {
			...p,
			sourceLessonId
		}) },
		...!attemptId && pageRanges.length && { pageRanges },
		questions
	});
}
//#endregion
//#region lib/types/student/exams/paper-tables.js
/** The slot is the question ID on the wire. A bank question can occur in many versions. */
const paperTables = `
CREATE TABLE IF NOT EXISTS paper_version_aliases(
  version_id TEXT PRIMARY KEY, paper_id TEXT NOT NULL REFERENCES papers ON DELETE CASCADE
) STRICT;
CREATE TABLE IF NOT EXISTS paper_questions(
  id INTEGER PRIMARY KEY, paper_id TEXT NOT NULL REFERENCES papers, page_id TEXT,
  slot TEXT NOT NULL, question_id TEXT NOT NULL REFERENCES questions, position INTEGER NOT NULL,
  number TEXT NOT NULL, points REAL, passage_id TEXT,
  explicit_bank INTEGER NOT NULL DEFAULT 0, question_revision INTEGER NOT NULL DEFAULT 1,
  UNIQUE(paper_id,slot), UNIQUE(paper_id,position)
) STRICT;
CREATE UNIQUE INDEX IF NOT EXISTS paper_school_slots ON paper_questions(paper_id,slot) WHERE page_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS paper_bank_question ON paper_questions(question_id);
CREATE TABLE IF NOT EXISTS paper_ranges(
  paper_id TEXT NOT NULL REFERENCES papers ON DELETE CASCADE,
  start INTEGER NOT NULL, end INTEGER NOT NULL, PRIMARY KEY(paper_id,start)
) STRICT;
CREATE TABLE IF NOT EXISTS paper_passages(
  paper_id TEXT NOT NULL REFERENCES papers ON DELETE CASCADE, position INTEGER NOT NULL,
  id TEXT NOT NULL, title TEXT NOT NULL, content TEXT NOT NULL, sourceLessonId TEXT,
  PRIMARY KEY(paper_id,id), UNIQUE(paper_id,position)
) STRICT;
CREATE TABLE IF NOT EXISTS paper_options(
  item INTEGER NOT NULL REFERENCES paper_questions ON DELETE CASCADE, position INTEGER NOT NULL,
  value TEXT NOT NULL, PRIMARY KEY(item,position)
) STRICT;
CREATE TABLE IF NOT EXISTS paper_accepted_answers(
  item INTEGER NOT NULL REFERENCES paper_questions ON DELETE CASCADE, part INTEGER NOT NULL,
  position INTEGER NOT NULL, value TEXT NOT NULL, PRIMARY KEY(item,part,position)
) STRICT;
CREATE TABLE IF NOT EXISTS paper_subitems(
  item INTEGER NOT NULL REFERENCES paper_questions ON DELETE CASCADE, position INTEGER NOT NULL,
  id TEXT NOT NULL, prompt TEXT NOT NULL, PRIMARY KEY(item,position)
) STRICT;
CREATE TABLE IF NOT EXISTS paper_rubric_steps(
  item INTEGER NOT NULL REFERENCES paper_questions ON DELETE CASCADE, position INTEGER NOT NULL,
  label TEXT NOT NULL, points REAL NOT NULL, PRIMARY KEY(item,position)
) STRICT;
CREATE TABLE IF NOT EXISTS paper_concepts(
  item INTEGER NOT NULL REFERENCES paper_questions ON DELETE CASCADE, position INTEGER NOT NULL,
  bookId TEXT NOT NULL, indexSha256 TEXT NOT NULL, lessonId TEXT NOT NULL, conceptId TEXT NOT NULL,
  conceptTitle TEXT NOT NULL, pageId TEXT, contentSha256 TEXT, PRIMARY KEY(item,position)
) STRICT;
CREATE TABLE IF NOT EXISTS paper_answer_rules(
  item INTEGER PRIMARY KEY REFERENCES paper_questions ON DELETE CASCADE, caseSensitive INTEGER NOT NULL,
  ignoreSpaces INTEGER NOT NULL, ignorePunctuation INTEGER NOT NULL, ignoreHyphen INTEGER NOT NULL,
  contractionInsensitive INTEGER NOT NULL, normalizeMathOperators INTEGER, normalizeTrailingZeros INTEGER,
  normalizeRemainder INTEGER, equivalentFractionDecimal INTEGER, normalizeUnitAlias INTEGER
) STRICT;
CREATE TABLE IF NOT EXISTS paper_audio(
  item INTEGER PRIMARY KEY REFERENCES paper_questions ON DELETE CASCADE, bookId TEXT NOT NULL,
  audioId TEXT NOT NULL, sha256 TEXT NOT NULL, title TEXT NOT NULL, segmentStart REAL, segmentEnd REAL
) STRICT;
CREATE TABLE IF NOT EXISTS paper_audio_prompts(
  item INTEGER PRIMARY KEY REFERENCES paper_questions ON DELETE CASCADE, kind TEXT NOT NULL,
  audioId TEXT, sha256 TEXT, startSeconds REAL, endSeconds REAL, text TEXT, showText INTEGER NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS paper_chinese_sheets(
  item INTEGER PRIMARY KEY REFERENCES paper_questions ON DELETE CASCADE, style TEXT NOT NULL,
  pinyin TEXT, cue TEXT, gridCount INTEGER, wordbookEntryId TEXT
) STRICT;
CREATE TABLE IF NOT EXISTS paper_english_sheets(
  item INTEGER PRIMARY KEY REFERENCES paper_questions ON DELETE CASCADE, style TEXT NOT NULL,
  mode TEXT NOT NULL, cue TEXT, lineCount INTEGER, wordbookEntryId TEXT
) STRICT;
CREATE TABLE IF NOT EXISTS paper_assets(
  item INTEGER PRIMARY KEY REFERENCES paper_questions ON DELETE CASCADE, bookId TEXT NOT NULL,
  pageId TEXT NOT NULL, assetPath TEXT NOT NULL, caption TEXT
) STRICT;
CREATE TABLE IF NOT EXISTS paper_workbook_refs(
  item INTEGER PRIMARY KEY REFERENCES paper_questions ON DELETE CASCADE, questionIndex INTEGER,
  workbookId TEXT NOT NULL, pageId TEXT NOT NULL, photoId TEXT, pageNumber INTEGER NOT NULL,
  printedPage TEXT, mode TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS paper_workbook_points(
  item INTEGER NOT NULL REFERENCES paper_workbook_refs ON DELETE CASCADE, position INTEGER NOT NULL,
  value TEXT NOT NULL, PRIMARY KEY(item,position)
) STRICT;
CREATE TABLE IF NOT EXISTS paper_mistake_refs(
  item INTEGER PRIMARY KEY REFERENCES paper_questions ON DELETE CASCADE, mistakeId TEXT NOT NULL,
  revision INTEGER NOT NULL, mode TEXT NOT NULL CHECK(mode IN ('redo','variant'))
) STRICT;
CREATE TABLE IF NOT EXISTS paper_diagrams(
  item INTEGER PRIMARY KEY REFERENCES paper_questions ON DELETE CASCADE, kind TEXT NOT NULL,
  caption TEXT, hour INTEGER, minute INTEGER, showNumbers INTEGER, min REAL, max REAL, step REAL,
  rows INTEGER, cols INTEGER, unitLabel TEXT, shape TEXT, totalLabel TEXT, title TEXT, yLabel TEXT
) STRICT;
CREATE TABLE IF NOT EXISTS paper_shape_labels(
  item INTEGER PRIMARY KEY REFERENCES paper_diagrams ON DELETE CASCADE,
  top TEXT, right TEXT, bottom TEXT, left TEXT, height TEXT
) STRICT;
CREATE TABLE IF NOT EXISTS paper_marks(
  item INTEGER NOT NULL REFERENCES paper_diagrams ON DELETE CASCADE, position INTEGER NOT NULL,
  value REAL NOT NULL, PRIMARY KEY(item,position)
) STRICT;
CREATE TABLE IF NOT EXISTS paper_hops(
  item INTEGER NOT NULL REFERENCES paper_diagrams ON DELETE CASCADE, position INTEGER NOT NULL,
  "from" REAL NOT NULL, "to" REAL NOT NULL, label TEXT, PRIMARY KEY(item,position)
) STRICT;
CREATE TABLE IF NOT EXISTS paper_cells(
  item INTEGER NOT NULL REFERENCES paper_diagrams ON DELETE CASCADE, position INTEGER NOT NULL,
  r INTEGER NOT NULL, c INTEGER NOT NULL, PRIMARY KEY(item,position)
) STRICT;
CREATE TABLE IF NOT EXISTS paper_bars(
  item INTEGER NOT NULL REFERENCES paper_diagrams ON DELETE CASCADE, position INTEGER NOT NULL,
  label TEXT NOT NULL, value REAL, PRIMARY KEY(item,position)
) STRICT;
CREATE TABLE IF NOT EXISTS paper_segments(
  item INTEGER NOT NULL, bar INTEGER NOT NULL, position INTEGER NOT NULL, value REAL NOT NULL,
  text TEXT NOT NULL, unknown INTEGER NOT NULL, PRIMARY KEY(item,bar,position),
  FOREIGN KEY(item,bar) REFERENCES paper_bars(item,position) ON DELETE CASCADE
) STRICT;`;
//#endregion
//#region lib/types/student/exams/paper-answers.js
const activityTables = `
CREATE TABLE IF NOT EXISTS paper_photos(
  photo_id TEXT PRIMARY KEY, attempt_id TEXT NOT NULL REFERENCES attempts, page_number INTEGER NOT NULL,
  sha256 TEXT NOT NULL, media_type TEXT NOT NULL, relative_path TEXT NOT NULL UNIQUE,
  selected INTEGER NOT NULL CHECK(selected IN (0,1)), created_at INTEGER NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS paper_photo_page ON paper_photos(attempt_id,page_number,created_at);
CREATE TABLE IF NOT EXISTS paper_hints(
  request_id TEXT PRIMARY KEY, attempt_id TEXT NOT NULL REFERENCES attempts, question_id TEXT NOT NULL, created_at INTEGER NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS paper_hint_slot ON paper_hints(attempt_id,question_id);
CREATE TABLE IF NOT EXISTS paper_operations(
  request_id TEXT PRIMARY KEY, input_hash TEXT NOT NULL, created_at INTEGER NOT NULL,
  attempt_id TEXT REFERENCES attempts, version_id TEXT, hint_slot TEXT,
  CHECK((attempt_id IS NULL)<>(version_id IS NULL))
) STRICT;
CREATE TABLE IF NOT EXISTS paper_generations(
  request_id TEXT PRIMARY KEY, input_hash TEXT NOT NULL, state TEXT NOT NULL CHECK(state IN ('running','complete','failed')),
  version_id TEXT, created_at INTEGER NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS paper_transcriptions(
  request_id TEXT PRIMARY KEY, attempt_id TEXT NOT NULL REFERENCES attempts, photo_hash TEXT NOT NULL,
  state TEXT NOT NULL CHECK(state IN ('running','complete','unknown','superseded')), created_at INTEGER NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS paper_transcription_state ON paper_transcriptions(attempt_id,state,photo_hash);
CREATE TABLE IF NOT EXISTS paper_transcription_photos(
  request_id TEXT NOT NULL REFERENCES paper_transcriptions, position INTEGER NOT NULL,
  photo_id TEXT NOT NULL REFERENCES paper_photos, PRIMARY KEY(request_id,position)
) STRICT;
CREATE TABLE IF NOT EXISTS paper_results(
  attempt_id TEXT PRIMARY KEY REFERENCES attempts, confirmed_at INTEGER NOT NULL, reviewer TEXT NOT NULL,
  total_points REAL
) STRICT;
CREATE TABLE IF NOT EXISTS paper_answer_order(
  answer_id TEXT PRIMARY KEY REFERENCES answers ON DELETE CASCADE, input_position INTEGER, review_position INTEGER
) STRICT;
CREATE TABLE IF NOT EXISTS paper_grade_history(
  id INTEGER PRIMARY KEY, answer_id TEXT NOT NULL REFERENCES answers,
  request_id TEXT NOT NULL, correction_id TEXT, phase TEXT NOT NULL CHECK(phase IN ('transcribed','before','after','confirmed','reviewed')),
  position INTEGER NOT NULL, at INTEGER NOT NULL, reviewer TEXT, response TEXT NOT NULL,
  status TEXT NOT NULL, score REAL, reason TEXT NOT NULL, first_status TEXT, first_response TEXT, corrected_response TEXT, marking TEXT,
  UNIQUE(answer_id,request_id,phase)
) STRICT;`;
function photoHash(photos) {
	return createHash("sha256").update(JSON.stringify(photos.map((p) => [
		p.id,
		p.sha256,
		p.pageNumber
	]))).digest("hex");
}
function reservePhotos(db, request, attempt, photos, state, at) {
	db.prepare("INSERT INTO paper_transcriptions VALUES(?,?,?,?,?)").run(request, attempt, photoHash(photos), state, at);
	photos.forEach((photo, i) => db.prepare("INSERT INTO paper_transcription_photos VALUES(?,?,?)").run(request, i, photo.id));
}
function evidenceColumns(e) {
	return [
		e?.firstResponseStatus ?? null,
		e?.firstResponse ?? null,
		e?.correctedResponse ?? null,
		e?.marking ?? null
	];
}
function evidenceFields(row) {
	return row.first_status == null ? {} : { responseEvidence: {
		firstResponseStatus: row.first_status,
		firstResponse: row.first_response,
		correctedResponse: row.corrected_response,
		...row.marking != null && { marking: row.marking }
	} };
}
function rawResponse(response, evidence) {
	return evidence ? evidence.firstResponse : response || null;
}
function ensureAnswer(db, attempt, slot) {
	const row = db.prepare("SELECT id FROM answers WHERE attempt_id=? AND slot=?").get(attempt, slot);
	if (!row) throw new Error("题目不属于本次试卷");
	return String(row.id);
}
function onlineInput(db, attempt, answer) {
	const id = ensureAnswer(db, attempt, answer.questionId);
	db.prepare("UPDATE answers SET response=?,answered_at=? WHERE id=?").run(answer.response, answer.updatedAt, id);
	db.prepare(`INSERT INTO paper_answer_order(answer_id,input_position)
    SELECT ?,COUNT(*) FROM paper_answer_order o JOIN answers a ON a.id=o.answer_id WHERE a.attempt_id=? AND o.input_position IS NOT NULL
    ON CONFLICT(answer_id) DO UPDATE SET input_position=COALESCE(input_position,excluded.input_position)`).run(id, attempt);
}
function readInputs(db, attempt) {
	return db.prepare(`SELECT slot,response,answered_at FROM answers a JOIN paper_answer_order o ON o.answer_id=a.id
    WHERE a.attempt_id=? AND o.input_position IS NOT NULL ORDER BY input_position`).all(attempt).map((r) => ({
		questionId: String(r.slot),
		response: String(r.response ?? ""),
		updatedAt: Number(r.answered_at),
		hintCount: 0
	}));
}
function readReview(db, attempt) {
	return db.prepare(`SELECT a.* FROM answers a JOIN paper_answer_order o ON o.answer_id=a.id
    WHERE a.attempt_id=? AND o.review_position IS NOT NULL ORDER BY review_position`).all(attempt).map((r) => reviewedAnswerSchema.parse({
		questionId: r.slot,
		response: r.display_response ?? "",
		status: r.judgment === "wrong" ? "incorrect" : r.judgment,
		score: r.score,
		reason: r.feedback,
		...evidenceFields(r)
	}));
}
function writeReview(db, attempt, rows, method) {
	const update = db.prepare(`UPDATE answers SET display_response=?,judgment=?,score=?,feedback=?,grading=?,
    first_status=?,first_response=?,corrected_response=?,marking=?,
    response=CASE WHEN answered_at IS NULL AND confirmed=0 THEN ? ELSE response END WHERE id=?`);
	rows.forEach((r, i) => {
		const id = ensureAnswer(db, attempt, r.questionId);
		update.run(r.response, r.status === "incorrect" ? "wrong" : r.status, r.score, r.reason, method, ...evidenceColumns(r.responseEvidence), rawResponse(r.response, r.responseEvidence), id);
		db.prepare(`INSERT INTO paper_answer_order(answer_id,review_position) VALUES(?,?)
      ON CONFLICT(answer_id) DO UPDATE SET review_position=excluded.review_position`).run(id, i);
	});
}
function archiveGrades(db, attempt, request, phase, rows, at, reviewer, correction) {
	const insert = db.prepare(`INSERT INTO paper_grade_history(answer_id,request_id,correction_id,phase,position,at,reviewer,response,status,score,reason,first_status,first_response,corrected_response,marking)
    VALUES((SELECT id FROM answers WHERE attempt_id=? AND slot=?),?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
	rows.forEach((r, i) => insert.run(attempt, r.questionId, request, correction ?? null, phase, i, at, reviewer ?? null, r.response, r.status, r.score, r.reason, ...evidenceColumns(r.responseEvidence)));
}
function recordResult(db, attempt, score, at, reviewer) {
	const total = db.prepare("SELECT COALESCE(SUM(max_points),0) AS total FROM answers WHERE attempt_id=?").get(attempt);
	db.prepare(`INSERT INTO paper_results(attempt_id,confirmed_at,reviewer,total_points) VALUES(?,?,?,?)
    ON CONFLICT(attempt_id) DO UPDATE SET confirmed_at=excluded.confirmed_at,reviewer=excluded.reviewer,total_points=excluded.total_points`).run(attempt, at, reviewer, Number(total?.total ?? 0));
	db.prepare("UPDATE attempts SET status='confirmed',total_score=? WHERE id=?").run(score, attempt);
	db.prepare("UPDATE answers SET confirmed=1,grading='parent' WHERE attempt_id=?").run(attempt);
}
function readResult$1(db, attempt) {
	const r = db.prepare(`SELECT a.total_score,COALESCE(r.total_points,p.total_score) AS total_points,r.confirmed_at,r.reviewer FROM paper_results r
    JOIN attempts a ON a.id=r.attempt_id JOIN papers p ON p.id=a.paper_id WHERE r.attempt_id=?`).get(attempt);
	if (r) return {
		score: Number(r.total_score),
		totalPoints: Number(r.total_points),
		confirmedAt: Number(r.confirmed_at),
		reviewerSessionId: String(r.reviewer)
	};
}
//#endregion
//#region lib/types/student/exams/school-schema.js
/** Unscored school papers preserve separate page transcriptions and parent decisions. */
const text$2 = z.string().max(8e3);
/** One question on an already completed paper. */
const schoolQuestionSchema = z.object({
	id: textbookId,
	number: z.string().max(40),
	stem: text$2,
	answer: text$2,
	reference: text$2.default(""),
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
const revision$1 = z.number().int().nonnegative();
const pageIds = z.array(textbookId).min(1).max(40).refine((ids) => new Set(ids).size === ids.length);
/** Reserve the full page order before accepting the first upload. */
const schoolCommandSchema = z.discriminatedUnion("action", [
	z.object({ action: z.literal("list") }).strict(),
	z.object({
		action: z.literal("practice"),
		id: textbookId
	}).strict(),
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
		revision: revision$1,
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
		revision: revision$1
	}).strict(),
	z.object({
		action: z.literal("review"),
		...page,
		revision: revision$1,
		operationId: textbookId,
		questions: z.array(schoolQuestionSchema).max(150)
	}).strict()
]);
z.custom((value) => !!value && typeof value === "object");
//#endregion
//#region lib/types/student/exams/school-rows.js
const tables = `
DROP INDEX IF EXISTS school_single_attempt;
CREATE UNIQUE INDEX IF NOT EXISTS school_import_attempt ON attempts(paper_id) WHERE source='school' AND attempt_code IS NULL;
CREATE TABLE IF NOT EXISTS school_pages(
  paper TEXT NOT NULL REFERENCES papers, page TEXT NOT NULL, position INTEGER NOT NULL,
  PRIMARY KEY(paper,page), UNIQUE(paper,position)
) STRICT;
CREATE TABLE IF NOT EXISTS school_page_revisions(
  id INTEGER PRIMARY KEY, paper TEXT NOT NULL, page TEXT NOT NULL, revision INTEGER NOT NULL,
  operation TEXT NOT NULL, reviewed INTEGER NOT NULL CHECK(reviewed IN (0,1)), at INTEGER NOT NULL,
  reviewer TEXT NOT NULL, digest TEXT NOT NULL, UNIQUE(paper,page,revision), UNIQUE(paper,page,operation),
  FOREIGN KEY(paper,page) REFERENCES school_pages(paper,page)
) STRICT;
CREATE TABLE IF NOT EXISTS school_transcripts(
  id INTEGER PRIMARY KEY, revision_id INTEGER NOT NULL REFERENCES school_page_revisions,
  slot TEXT NOT NULL, position INTEGER NOT NULL, number TEXT NOT NULL, stem TEXT NOT NULL, reference_answer TEXT,
  response TEXT NOT NULL, judgment TEXT NOT NULL, first_status TEXT, first_response TEXT, corrected_response TEXT, marking TEXT,
  UNIQUE(revision_id,slot), UNIQUE(revision_id,position)
) STRICT;
CREATE TABLE IF NOT EXISTS school_parts(
  transcript INTEGER NOT NULL REFERENCES school_transcripts, position INTEGER NOT NULL,
  prompt TEXT NOT NULL, response TEXT NOT NULL, reference_answer TEXT, judgment TEXT NOT NULL,
  first_status TEXT, first_response TEXT, corrected_response TEXT, marking TEXT, PRIMARY KEY(transcript,position)
) STRICT;
CREATE TABLE IF NOT EXISTS school_regions(
  transcript INTEGER NOT NULL REFERENCES school_transcripts, position INTEGER NOT NULL,
  pageId TEXT NOT NULL, x REAL NOT NULL, y REAL NOT NULL, width REAL NOT NULL, height REAL NOT NULL,
  PRIMARY KEY(transcript,position)
) STRICT;
CREATE TABLE IF NOT EXISTS school_revoked_notes(
  mistake TEXT PRIMARY KEY, paper TEXT NOT NULL REFERENCES papers, reference TEXT NOT NULL, note TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS school_revoked_tags(
  mistake TEXT NOT NULL REFERENCES school_revoked_notes ON DELETE CASCADE, position INTEGER NOT NULL,
  tag TEXT NOT NULL, PRIMARY KEY(mistake,position)
) STRICT;
CREATE TABLE IF NOT EXISTS school_revoked_links(
  mistake TEXT NOT NULL REFERENCES school_revoked_notes ON DELETE CASCADE, position INTEGER NOT NULL,
  bookId TEXT NOT NULL, pageId TEXT NOT NULL, lessonId TEXT, conceptId TEXT, indexSha256 TEXT,
  contentSha256 TEXT NOT NULL, label TEXT NOT NULL, PRIMARY KEY(mistake,position)
) STRICT;`;
const annotations = z.object(mistakeSchema.shape).pick({
	reference: true,
	note: true,
	links: true,
	errorTags: true
});
/** A v4 revocation could leave annotations without a retained mistake. Consume them on reactivation. */
function revokedAnnotations(db, paper, id) {
	const note = db.prepare("SELECT reference,note FROM school_revoked_notes WHERE paper=? AND mistake=?").get(paper, id);
	if (!note) return;
	const errorTags = db.prepare("SELECT tag FROM school_revoked_tags WHERE mistake=? ORDER BY position").all(id).map((r) => r.tag);
	const links = db.prepare(`SELECT bookId,pageId,lessonId,conceptId,indexSha256,contentSha256,label
    FROM school_revoked_links WHERE mistake=? ORDER BY position`).all(id).map((r) => Object.fromEntries(Object.entries(r).filter(([, v]) => v != null)));
	return annotations.parse({
		...note,
		errorTags,
		links
	});
}
function schoolDigest(questions) {
	return createHash("sha256").update(JSON.stringify(schoolQuestionSchema.array().parse(questions))).digest("hex");
}
function insertSchool(db, owner, batch, pages, receipt, now) {
	const { learnerId, termId } = ownerParts(owner);
	db.prepare(`INSERT INTO papers(id,owner,subject_id,title,source,exam_date,created_at,updated_at,receipt)
    VALUES(?,?,?,?,'school',?,?,?,?)`).run(batch.id, owner, batch.subject, batch.title, batch.date, now, now, receipt);
	db.prepare(`INSERT INTO attempts(id,owner,learner_id,term_id,source,paper_id,started_at,mode,status,actual_date)
    VALUES(?,?,?,?,'school',?,?,'paper','review',?)`).run(randomUUID(), owner, learnerId, termId, batch.id, now, batch.date);
	pages.forEach((page, i) => db.prepare("INSERT INTO school_pages VALUES(?,?,?)").run(batch.id, page, i));
}
function readTranscript(db, revision) {
	return db.prepare("SELECT * FROM school_transcripts WHERE revision_id=? ORDER BY position").all(revision).map((q) => {
		const parts = db.prepare("SELECT * FROM school_parts WHERE transcript=? ORDER BY position").all(Number(q.id)).map((p) => ({
			prompt: p.prompt,
			answer: p.response,
			reference: p.reference_answer ?? "",
			judgment: p.judgment,
			...evidenceFields(p)
		}));
		const regions = db.prepare("SELECT pageId,x,y,width,height FROM school_regions WHERE transcript=? ORDER BY position").all(Number(q.id));
		return schoolQuestionSchema.parse({
			id: q.slot,
			number: q.number,
			stem: q.stem,
			reference: q.reference_answer ?? "",
			answer: q.response,
			judgment: q.judgment,
			...evidenceFields(q),
			...parts.length && { parts },
			regions
		});
	});
}
function recordPage(db, input, current = true) {
	const { paper, page, revision, operation, reviewed, at, reviewer, questions } = input;
	const rev = db.prepare(`INSERT INTO school_page_revisions(paper,page,revision,operation,reviewed,at,reviewer,digest)
    VALUES(?,?,?,?,?,?,?,?)`).run(paper, page, revision, operation, Number(reviewed), at, reviewer, schoolDigest(questions)).lastInsertRowid;
	questions.forEach((q, i) => {
		const entry = db.prepare(`INSERT INTO school_transcripts(revision_id,slot,position,number,stem,reference_answer,response,judgment,first_status,first_response,corrected_response,marking)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`).run(rev, q.id, i, q.number, q.stem, q.reference || null, q.answer, q.judgment, ...evidenceColumns(q.responseEvidence)).lastInsertRowid;
		q.regions.forEach((r, n) => db.prepare("INSERT INTO school_regions VALUES(?,?,?,?,?,?,?)").run(entry, n, r.pageId, r.x, r.y, r.width, r.height));
		q.parts?.forEach((p, n) => db.prepare("INSERT INTO school_parts VALUES(?,?,?,?,?,?,?,?,?,?)").run(entry, n, p.prompt, p.answer, p.reference || null, p.judgment, ...evidenceColumns(p.responseEvidence)));
	});
	if (current) projectPage(db, input);
	return Number(rev);
}
function projectPage(db, { paper, page, reviewed, at, questions }) {
	const attempt = db.prepare(`SELECT a.id,a.owner,p.subject_id,s.position FROM attempts a JOIN papers p ON p.id=a.paper_id
    JOIN school_pages s ON s.paper=p.id WHERE a.paper_id=? AND s.page=? AND a.source='school' AND a.attempt_code IS NULL`).get(paper, page);
	const attemptId = String(attempt.id);
	const prior = db.prepare("SELECT * FROM paper_questions WHERE paper_id=? AND page_id=?").all(paper, page);
	const existing = new Map(prior.map((r) => [String(r.slot), r]));
	for (const r of prior) {
		if (questions.some((q) => q.id === r.slot)) continue;
		db.prepare("DELETE FROM answers WHERE attempt_id=? AND slot=? AND confirmed=0").run(attemptId, String(r.slot));
		db.prepare("DELETE FROM paper_questions WHERE id=?").run(Number(r.id));
		db.prepare(`DELETE FROM questions WHERE id=? AND review_status='pending' AND NOT EXISTS(SELECT 1 FROM answers WHERE question_id=questions.id)
      AND NOT EXISTS(SELECT 1 FROM paper_questions WHERE question_id=questions.id)`).run(String(r.question_id));
	}
	questions.forEach((q, i) => {
		const old = existing.get(q.id), id = old ? String(old.question_id) : randomUUID();
		const position = Number(attempt.position) * 150 + i;
		if (!old) {
			db.prepare(`INSERT INTO questions(id,owner,subject_id,type,stem,reference_answer,created_at) VALUES(?,?,?,'school',?,?,?)`).run(id, String(attempt.owner), String(attempt.subject_id), q.stem, q.reference || null, at);
			db.prepare(`INSERT INTO paper_questions(paper_id,page_id,slot,question_id,position,number,points)
        VALUES(?,?,?,?,?,?,?)`).run(paper, page, q.id, id, position, q.number, 1);
		} else {
			if (old.stem !== q.stem || (old.reference_answer ?? "") !== q.reference) {
				db.prepare(`UPDATE questions SET stem=?,reference_answer=CASE WHEN ? THEN ? ELSE reference_answer END,revision=revision+1 WHERE id=?`).run(q.stem, Number((old.reference_answer ?? "") !== q.reference), q.reference || null, id);
				if (db.prepare("SELECT 1 FROM sqlite_schema WHERE name='question_amendments'").get()) {
					if ((old.reference_answer ?? "") !== q.reference) db.prepare("DELETE FROM question_amendments WHERE question_id=?").run(id);
					publishQuestionChange(db, id, "content");
				}
			}
			db.prepare("UPDATE paper_questions SET position=?,number=? WHERE id=?").run(position, q.number, Number(old.id));
		}
		db.prepare(`INSERT INTO answers(id,attempt_id,question_id,slot,position,number,response,display_response,judgment,grading,answered_at,confirmed,first_status,first_response,corrected_response,marking)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(attempt_id,slot) DO UPDATE SET
      position=excluded.position,number=excluded.number,response=CASE WHEN answers.confirmed THEN answers.response ELSE excluded.response END,display_response=excluded.display_response,
      judgment=excluded.judgment,grading=excluded.grading,confirmed=excluded.confirmed,first_status=excluded.first_status,
      first_response=excluded.first_response,corrected_response=excluded.corrected_response,marking=excluded.marking`).run(randomUUID(), attemptId, id, q.id, position, q.number, rawResponse(q.answer, q.responseEvidence), q.answer, q.judgment, reviewed ? "parent" : "transcribed", at, Number(reviewed && q.judgment !== "unknown"), ...evidenceColumns(q.responseEvidence));
	});
	const incomplete = db.prepare(`SELECT 1 FROM school_pages p WHERE p.paper=? AND NOT COALESCE((SELECT reviewed FROM school_page_revisions r
    WHERE r.paper=p.paper AND r.page=p.page ORDER BY revision DESC LIMIT 1),0) LIMIT 1`).get(paper);
	db.prepare("UPDATE papers SET updated_at=MAX(updated_at,?),row_revision=row_revision+1 WHERE id=?").run(at, paper);
	db.prepare("UPDATE attempts SET status=?,submitted_at=COALESCE(submitted_at,?),row_revision=row_revision+1 WHERE id=?").run(incomplete ? "review" : "confirmed", at, attemptId);
}
function ensureSchoolStorage(db, batch) {
	migrateTables(db, () => {
		db.exec(paperTables + tables);
		if (!hasTable(db, "school_papers")) return;
		for (const r of db.prepare("SELECT * FROM school_papers ORDER BY rowid").all()) {
			const paper = String(r.id), pages = z.array(z.string()).parse(JSON.parse(String(r.manifest)));
			const history = db.prepare(`SELECT *,MAX(revision) OVER(PARTITION BY page) AS latest FROM school_reviews
        WHERE paper=? ORDER BY at,revision`).all(paper);
			insertSchool(db, String(r.owner), batch(paper), pages, String(r.receipt), Number(history[0]?.at ?? 0));
			for (const h of history) {
				const questions = schoolQuestionSchema.array().parse(JSON.parse(String(h.body)));
				if (schoolDigest(readTranscript(db, recordPage(db, {
					paper,
					page: String(h.page),
					revision: Number(h.revision),
					operation: String(h.operation),
					reviewed: !!h.reviewed,
					at: Number(h.at),
					reviewer: String(h.reviewer),
					questions
				}, h.latest === h.revision))) !== schoolDigest(questions)) throw new Error("学校试卷迁移校验失败");
			}
		}
		if (hasTable(db, "school_mistake_metadata")) for (const r of db.prepare("SELECT * FROM school_mistake_metadata").all()) {
			const id = String(r.question), value = annotations.parse(JSON.parse(String(r.body)));
			db.prepare("INSERT INTO school_revoked_notes VALUES(?,?,?,?)").run(id, String(r.paper), value.reference, value.note);
			value.errorTags.forEach((tag, i) => db.prepare("INSERT INTO school_revoked_tags VALUES(?,?,?)").run(id, i, tag));
			value.links.forEach((l, i) => db.prepare("INSERT INTO school_revoked_links VALUES(?,?,?,?,?,?,?,?,?)").run(id, i, l.bookId, l.pageId, l.lessonId ?? null, l.conceptId ?? null, l.indexSha256 ?? null, l.contentSha256, l.label));
		}
		db.exec("DROP TABLE school_reviews; DROP TABLE IF EXISTS school_mistake_metadata; DROP TABLE school_papers");
	});
}
//#endregion
//#region lib/types/student/exams/school-store.js
/** School papers own all uploaded pages, including those with no mistakes. */
const hash$2 = (input) => createHash("sha256").update(JSON.stringify(input)).digest("hex");
const stale$1 = () => /* @__PURE__ */ new Error("试卷已变化，请刷新后核对");
/** The latest revision is current. Older transcriptions and regrades remain available for audit. */
var SchoolPaperStore = class {
	db;
	photos;
	constructor(db, photos) {
		this.db = db;
		this.photos = photos;
		ensureSchoolStorage(db, (id) => photos.batch(id));
	}
	list(owner) {
		return this.db.prepare("SELECT id FROM papers WHERE source='school' AND owner=? ORDER BY rowid DESC").all(owner).map((row) => this.paper(owner, String(row.id)));
	}
	paper(owner, id) {
		if (!this.db.prepare("SELECT id FROM papers WHERE source='school' AND id=? AND owner=?").get(id, owner)) throw new Error("找不到这份学校试卷");
		const pageIds = this.db.prepare("SELECT page FROM school_pages WHERE paper=? ORDER BY position").all(id).map((p) => String(p.page));
		const batch = this.photos.batch(id);
		const reviewed = [], pending = [];
		for (const entry of this.db.prepare(`SELECT page, reviewed, MAX(revision),id FROM school_page_revisions WHERE paper=? GROUP BY page ORDER BY page`).all(id)) (entry.reviewed && !this.db.prepare("SELECT 1 FROM school_transcripts WHERE revision_id=? AND judgment='unknown'").get(Number(entry.id)) ? reviewed : pending).push(String(entry.page));
		return {
			batch,
			pageIds,
			reviewed,
			pending
		};
	}
	/** Prepare practice material only after every page is reviewed. School marks and totals stay untouched. */
	practice(owner, id) {
		return runImmediateTransaction(this.db, () => {
			const { batch, reviewed, pageIds } = this.paper(owner, id);
			if (reviewed.length !== pageIds.length) throw new Error("请先核对学校试卷的所有页面");
			const items = this.db.prepare(`SELECT p.slot,p.question_id,q.stem,q.reference_answer FROM paper_questions p JOIN questions q ON q.id=p.question_id
        WHERE p.paper_id=? AND p.page_id IS NOT NULL ORDER BY p.position`).all(id);
			const version = examVersionSchema.parse({
				paperId: id,
				title: batch.title,
				subject: batch.subject,
				bookId: "",
				scopeTitle: batch.title,
				firstMode: "online",
				rules: {
					kind: "quiz",
					feedback: "after-submit",
					timeLimitMinutes: null,
					hintsAllowed: false
				},
				totalPoints: items.length,
				questions: items.map((q) => ({
					id: q.slot,
					bankQuestionId: q.question_id,
					prompt: q.stem,
					kind: q.reference_answer ? "fill" : "short-answer",
					maxPoints: 1,
					rubric: "请按题意核对，练习每题一分",
					acceptedAnswers: q.reference_answer ? [q.reference_answer] : []
				}))
			});
			const previous = this.db.prepare("SELECT * FROM papers WHERE id=?").get(id);
			if (previous && isDeepStrictEqual(readVersion(this.db, previous), version)) return String(id);
			const versionId = String(id), now = Date.now();
			writeVersion(this.db, version, {
				id: versionId,
				owner,
				number: 1,
				revision: Number(previous?.row_revision ?? 0) + 1,
				status: "draft",
				createdAt: Number(previous?.created_at ?? now)
			});
			return versionId;
		});
	}
	create(owner, command) {
		return runImmediateTransaction(this.db, () => {
			const { id, pageIds } = command;
			const old = this.db.prepare("SELECT receipt FROM papers WHERE id=?").get(id);
			if (old) {
				if (old.receipt !== hash$2(command)) throw stale$1();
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
			insertSchool(this.db, owner, source, pageIds, hash$2(command), Date.now());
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
		const rows = this.db.prepare("SELECT * FROM school_page_revisions WHERE paper=? AND page=? ORDER BY revision DESC LIMIT 21").all(id, pageId);
		const latest = rows[0];
		return {
			pageId,
			revision: Number(latest?.revision ?? 0),
			reviewed: !!latest?.reviewed,
			questions: latest ? readTranscript(this.db, Number(latest.id)) : [],
			history: rows.slice(1).map((row) => ({
				at: Number(row.at),
				judgments: this.db.prepare("SELECT judgment FROM school_transcripts WHERE revision_id=? ORDER BY position").all(Number(row.id)).map((q) => q.judgment)
			}))
		};
	}
	save(owner, reviewer, command, reviewed = true, maxReplyBytes = Number.POSITIVE_INFINITY) {
		return runImmediateTransaction(this.db, () => {
			const { id, pageId, revision, operationId, questions } = command;
			const current = this.page(owner, id, pageId);
			const prior = this.db.prepare("SELECT revision,digest,reviewed FROM school_page_revisions WHERE paper=? AND page=? AND operation=?").get(id, pageId, operationId);
			if (prior) {
				if (prior.digest !== schoolDigest(questions) || prior.revision !== revision + 1 || !!prior.reviewed !== reviewed) throw stale$1();
				return current;
			}
			if (current.revision !== revision || !reviewed && current.reviewed) throw stale$1();
			const { batch } = this.paper(owner, id);
			if (reviewed && !questions.length) throw new Error("请添加本页题目并逐题标记，空白题也需要保留记录");
			if (new Set(questions.map((q) => q.id)).size !== questions.length || questions.some((q) => !q.stem.trim() || q.regions[0]?.pageId !== pageId || q.regions.some((r) => !batch.pages.some((p) => p.id === r.pageId)))) throw new Error("请核对题干、题目编号及原图区域");
			if (reviewed && current.questions.some((q) => !questions.some((next) => next.id === q.id))) throw new Error("请保留本页识别出的每道题");
			if (reviewed && questions.some((q) => q.judgment === "unknown")) throw new Error("请逐题完成本页判定");
			if (questions.some((q) => this.db.prepare("SELECT 1 FROM paper_questions WHERE paper_id=? AND page_id<>? AND slot=?").get(id, pageId, q.id))) throw new Error("同一试卷的题目 ID 不能跨页重复");
			recordPage(this.db, {
				paper: id,
				page: pageId,
				revision: revision + 1,
				operation: operationId,
				reviewed,
				at: Date.now(),
				reviewer,
				questions
			});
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
		const id = hash$2([
			"school",
			paperId,
			pageId,
			questionId
		]).slice(0, 40), key = "question/" + id;
		const previous = this.photos.row(key)?.value;
		if (previous && (!("stem" in previous) || previous.schoolSource?.paperId !== paperId)) throw stale$1();
		const preserved = previous ?? this.photos.retained?.(id) ?? revokedAnnotations(this.db, paperId, id);
		const reference = preserved && question.reference === priorReference ? preserved.reference : question.reference;
		const explicitBlank = judgment === "blank" && question.responseEvidence?.marking === "wrong";
		if (judgment !== "wrong" && judgment !== "partial" && !explicitBlank) {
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
			judgment: explicitBlank ? "wrong" : judgment,
			confirmed: true,
			grading: "parent",
			links: preserved?.links ?? [],
			note: preserved?.note ?? "",
			errorTags: preserved?.errorTags ?? []
		});
		if (JSON.stringify(previous) !== JSON.stringify(value)) this.photos.writeSourceInTransaction(key, operation, question, value);
		this.db.prepare("DELETE FROM school_revoked_notes WHERE mistake=?").run(id);
	}
};
//#endregion
//#region lib/types/student/workbooks/materials.js
/** Resolve current photos at read time. Missing originals cannot hide a question or its transcript. */
function materialReader(db, owner) {
	const query = db.prepare(`SELECT s.id, p.id photo_id, s.num, x.position FROM (
      SELECT page_id,-1 position FROM workbook_scan_slots WHERE question_id=?
      UNION ALL SELECT page_id,position FROM workbook_question_materials WHERE question_id=?
    ) x JOIN workbook_scans s ON s.id=x.page_id LEFT JOIN workbook_photos p ON p.page_id=s.id AND p.is_source=1
    WHERE s.owner=? ORDER BY x.position`);
	return (id) => query.all(id, id, owner).map((row) => ({
		pageId: String(row.id),
		number: Number(row.num),
		photoId: row.photo_id === null ? null : String(row.photo_id),
		primary: row.position === -1
	}));
}
//#endregion
//#region lib/types/student/exams/paper-migration.js
/** One-time conversion of legacy exam stores. Never publish mistakes from migration. */
const resultSchema = z.object({
	score: z.number(),
	totalPoints: z.number(),
	confirmedAt: z.number().int(),
	reviewerSessionId: z.string()
});
const receipt = z.union([
	z.object({ id: z.string() }),
	z.object({ versionId: z.string() }),
	z.object({
		attemptId: z.string(),
		questionId: z.string()
	})
]);
const generation = z.object({
	versionId: z.string().optional(),
	failed: z.boolean().optional()
});
const legacy = [
	"exam_operations",
	"exam_generations",
	"exam_transcriptions",
	"exam_hints",
	"exam_corrections",
	"exam_photos",
	"exam_attempts",
	"exam_versions",
	"exam_papers"
];
const sqlValue = (value) => value == null || typeof value === "string" || typeof value === "number" || typeof value === "bigint" || value instanceof Uint8Array ? value : String(value);
function ensureExamStorage(db, code) {
	migrateTables(db, () => {
		addColumns(db, "questions", [
			"rubric TEXT",
			"hint TEXT",
			"normalize_spaces INTEGER",
			"case_sensitive INTEGER",
			"updated_at INTEGER"
		]);
		addColumns(db, "answers", ["max_points REAL", "seen_revision INTEGER"]);
		addColumns(db, "papers", [
			"first_mode TEXT",
			"scope_title TEXT",
			"kind TEXT",
			"feedback TEXT",
			"time_limit INTEGER",
			"hints_allowed INTEGER"
		]);
		addColumns(db, "paper_results", ["total_points REAL"]);
		migrateV5PaperSchema(db, code);
		if (tableColumns$1(db, "attempts").has("version_id")) db.exec(`DROP INDEX IF EXISTS attempts_version; DROP INDEX IF EXISTS school_import_attempt;
        ALTER TABLE attempts DROP COLUMN version_id;
        CREATE UNIQUE INDEX school_import_attempt ON attempts(paper_id) WHERE source='school' AND attempt_code IS NULL`);
		if (tableColumns$1(db, "papers").has("latest_version_id")) db.exec("ALTER TABLE papers DROP COLUMN latest_version_id");
		db.exec(paperTables + activityTables);
		if (hasTable(db, "exam_papers")) convert(db, code);
		db.exec("UPDATE paper_transcriptions SET state='unknown' WHERE state='running'");
	});
}
function addColumns(db, table, fields) {
	const existing = tableColumns$1(db, table);
	if (!existing.size) return;
	for (const field of fields) if (!existing.has(field.split(" ")[0])) db.exec(`ALTER TABLE ${table} ADD COLUMN ${field}`);
}
function tableColumns$1(db, table) {
	return new Set(db.prepare(`PRAGMA table_info(${table})`).all().map((row) => String(row.name)));
}
function migrateV5PaperSchema(db, code) {
	if (!hasTable(db, "paper_versions") || !hasTable(db, "paper_questions")) return;
	if (!tableColumns$1(db, "paper_questions").has("version_id")) return;
	const versions = db.prepare("SELECT * FROM paper_versions ORDER BY paper_id,version_number,rowid").all();
	const papers = db.prepare("SELECT * FROM papers").all();
	const paperById = new Map(papers.map((row) => [String(row.id), row]));
	const versionById = new Map(versions.map((row) => [String(row.version_id), row]));
	const currentVersion = /* @__PURE__ */ new Map();
	for (const paper of papers) {
		const paperId = String(paper.id);
		const latest = paper.latest_version_id && versionById.has(String(paper.latest_version_id)) ? String(paper.latest_version_id) : versions.filter((row) => String(row.paper_id) === paperId).at(-1)?.version_id;
		if (latest) currentVersion.set(paperId, String(latest));
	}
	db.exec(`CREATE TABLE IF NOT EXISTS paper_version_aliases(
    version_id TEXT PRIMARY KEY, paper_id TEXT NOT NULL REFERENCES papers ON DELETE CASCADE
  ) STRICT`);
	const alias = db.prepare("INSERT INTO paper_version_aliases(version_id,paper_id) VALUES(?,?) ON CONFLICT(version_id) DO UPDATE SET paper_id=excluded.paper_id");
	const paperUpdate = db.prepare(`UPDATE papers SET latest_version_id=?,title=?,subject_id=?,book_id=?,total_score=?,duration_minutes=?,
    first_mode=?,scope_title=?,kind=?,feedback=?,time_limit=?,hints_allowed=?,row_revision=?,updated_at=? WHERE id=?`);
	for (const version of versions) {
		const paperId = String(version.paper_id);
		alias.run(String(version.version_id), paperId);
		if (currentVersion.get(paperId) !== String(version.version_id)) continue;
		paperUpdate.run(...[
			paperId,
			version.title,
			version.subject,
			version.book_id,
			version.total_points,
			version.time_limit,
			version.first_mode,
			version.scope_title,
			version.kind,
			version.feedback,
			version.time_limit,
			version.hints_allowed,
			version.row_revision,
			version.created_at,
			paperId
		].map(sqlValue));
	}
	const oldQuestions = db.prepare("SELECT * FROM paper_questions ORDER BY rowid").all();
	const questionColumns = tableColumns$1(db, "questions");
	const insertQuestion = db.prepare(`INSERT OR IGNORE INTO questions(
    id,owner,subject_id,type,stem,reference_answer,rubric,hint,normalize_spaces,case_sensitive,created_at,updated_at,revision
  ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`);
	const sourceRows = [...oldQuestions].sort((a, b) => Number(currentVersion.get(String(b.paper_id)) === String(b.version_id)) - Number(currentVersion.get(String(a.paper_id)) === String(a.version_id)));
	for (const row of sourceRows) {
		const paper = paperById.get(String(row.paper_id));
		if (!paper || !questionColumns.has("rubric")) continue;
		const createdAt = Number(paper.created_at ?? Date.now());
		insertQuestion.run(...[
			String(row.question_id),
			String(paper.owner),
			String(row.subject ?? paper.subject_id),
			String(row.type ?? "short-answer"),
			String(row.stem ?? ""),
			row.reference_answer ?? null,
			row.rubric ?? null,
			row.hint ?? null,
			row.normalize_spaces == null ? null : Number(row.normalize_spaces),
			row.case_sensitive == null ? null : Number(row.case_sensitive),
			createdAt,
			createdAt,
			1
		].map(sqlValue));
	}
	const attempts = hasTable(db, "attempts") ? db.prepare("SELECT id,version_id FROM attempts WHERE version_id IS NOT NULL").all() : [];
	if (attempts.length) {
		const legacyCode = db.prepare("UPDATE attempts SET attempt_code=? WHERE id=? AND attempt_code IS NULL");
		for (const attempt of attempts) legacyCode.run(code(), String(attempt.id));
	}
	const answersReady = hasTable(db, "answers");
	const answerInsert = answersReady ? db.prepare(`INSERT OR IGNORE INTO answers(id,attempt_id,question_id,slot,position,number,judgment,max_points,seen_revision)
    VALUES(lower(hex(randomblob(16))),?,?,?,?,?,'pending',?,(SELECT revision FROM questions WHERE id=?))`) : void 0;
	const answerUpdate = answersReady ? db.prepare(`UPDATE answers SET question_id=?,position=?,number=?,max_points=?,seen_revision=(SELECT revision FROM questions WHERE id=?)
    WHERE attempt_id=? AND slot=?`) : void 0;
	for (const attempt of attempts) {
		const versionId = String(attempt.version_id);
		if (!versionById.get(versionId) || !answerInsert || !answerUpdate) continue;
		const rows = oldQuestions.filter((row) => String(row.version_id) === versionId);
		for (const row of rows) {
			const questionId = String(row.question_id), slot = String(row.slot);
			answerInsert.run(...[
				String(attempt.id),
				questionId,
				slot,
				Number(row.position),
				String(row.number ?? ""),
				row.points ?? null,
				questionId
			].map(sqlValue));
			answerUpdate.run(...[
				questionId,
				Number(row.position),
				String(row.number ?? ""),
				row.points ?? null,
				questionId,
				String(attempt.id),
				slot
			].map(sqlValue));
		}
	}
	const selected = oldQuestions.filter((row) => row.page_id != null || paperById.get(String(row.paper_id))?.source !== "school" && currentVersion.get(String(row.paper_id)) === String(row.version_id));
	const retained = new Set(selected.map((row) => row.id));
	for (const row of oldQuestions) if (!retained.has(row.id)) clearDetails(db, Number(row.id));
	if (hasTable(db, "paper_results")) db.exec(`UPDATE paper_results SET total_points=(
    SELECT v.total_points FROM attempts a JOIN paper_versions v ON v.version_id=a.version_id
    WHERE a.id=paper_results.attempt_id) WHERE total_points IS NULL`);
	const receipts = ["paper_operations", "paper_generations"].filter((table) => hasTable(db, table));
	for (const table of receipts) db.exec(`ALTER TABLE ${table} RENAME TO old_${table}`);
	db.exec(activityTables);
	for (const table of receipts) db.exec(`INSERT INTO ${table} SELECT * FROM old_${table}; DROP TABLE old_${table}`);
	db.exec(`CREATE TABLE paper_questions_new(
    id INTEGER PRIMARY KEY, paper_id TEXT NOT NULL REFERENCES papers, page_id TEXT,
    slot TEXT NOT NULL, question_id TEXT NOT NULL REFERENCES questions, position INTEGER NOT NULL,
    number TEXT NOT NULL, points REAL, passage_id TEXT, explicit_bank INTEGER NOT NULL DEFAULT 0,
    question_revision INTEGER NOT NULL DEFAULT 1, UNIQUE(paper_id,slot), UNIQUE(paper_id,position)
  ) STRICT`);
	const insertSlot = db.prepare(`INSERT INTO paper_questions_new(id,paper_id,page_id,slot,question_id,position,number,points,passage_id,explicit_bank,question_revision)
    VALUES(?,?,?,?,?,?,?,?,?,?,?)`);
	for (const row of selected) {
		const questionId = String(row.question_id);
		insertSlot.run(...[
			Number(row.id ?? row.rowid),
			String(row.paper_id),
			row.page_id ?? null,
			String(row.slot),
			questionId,
			Number(row.position),
			String(row.number ?? ""),
			row.points ?? null,
			row.passage_id ?? null,
			Number(row.explicit_bank ?? 0),
			Number(row.question_revision ?? 1)
		].map(sqlValue));
	}
	db.exec("DROP TABLE paper_questions; ALTER TABLE paper_questions_new RENAME TO paper_questions");
	rebuildVersionDetails(db, "paper_ranges", currentVersion, versionById, `paper_id TEXT NOT NULL REFERENCES papers ON DELETE CASCADE, start INTEGER NOT NULL, end INTEGER NOT NULL, PRIMARY KEY(paper_id,start)`, (row) => [
		String(versionById.get(String(row.version_id))?.paper_id ?? ""),
		Number(row.start),
		Number(row.end)
	]);
	rebuildVersionDetails(db, "paper_passages", currentVersion, versionById, `paper_id TEXT NOT NULL REFERENCES papers ON DELETE CASCADE, position INTEGER NOT NULL, id TEXT NOT NULL, title TEXT NOT NULL, content TEXT NOT NULL, sourceLessonId TEXT, PRIMARY KEY(paper_id,id), UNIQUE(paper_id,position)`, (row) => [
		String(versionById.get(String(row.version_id))?.paper_id ?? ""),
		Number(row.position),
		String(row.id),
		String(row.title),
		String(row.content),
		row.sourceLessonId ?? null
	]);
	db.exec("DROP TABLE paper_versions");
}
function rebuildVersionDetails(db, table, currentVersion, versionById, schema, values) {
	if (!hasTable(db, table)) return;
	const rows = db.prepare(`SELECT * FROM ${table}`).all();
	db.exec(`CREATE TABLE ${table}_new(${schema}) STRICT`);
	const placeholders = values(rows[0] ?? {}).map(() => "?").join(",");
	if (placeholders) {
		const insert = db.prepare(`INSERT INTO ${table}_new VALUES(${placeholders})`);
		for (const row of rows) {
			const paperId = String(versionById.get(String(row.version_id))?.paper_id ?? row.paper_id ?? "");
			if (currentVersion.get(paperId) && currentVersion.get(paperId) !== String(row.version_id)) continue;
			const mapped = values(row);
			if (mapped[0]) insert.run(...mapped.map(sqlValue));
		}
	}
	db.exec(`DROP TABLE ${table}; ALTER TABLE ${table}_new RENAME TO ${table}`);
}
function convert(db, code) {
	const rows = (name) => hasTable(db, name) ? db.prepare(`SELECT * FROM ${name} ORDER BY rowid`).all() : [];
	db.exec(`INSERT INTO papers(id,owner,title,subject_id,book_id,row_revision,created_at,updated_at,source)
    SELECT paper_id,owner,title,subject,book_id,row_revision,created_at,updated_at,'generated' FROM exam_papers`);
	const slots = /* @__PURE__ */ new Map();
	const bodies = /* @__PURE__ */ new Map();
	for (const r of db.prepare(`SELECT v.*,p.owner FROM exam_versions v JOIN exam_papers p ON p.paper_id=v.paper_id ORDER BY v.paper_id,(v.version_id=p.latest_version_id),v.version_number`).all()) {
		const body = examVersionSchema.parse(JSON.parse(String(r.body)));
		if (body.paperId !== r.paper_id) throw new Error("试卷版本与来源不匹配");
		const id = String(r.version_id);
		bodies.set(id, body);
		writeVersion(db, body, {
			id,
			owner: String(r.owner),
			number: 1,
			revision: Number(r.row_revision),
			createdAt: Number(r.created_at),
			status: "draft"
		});
		slots.set(id, db.prepare("SELECT slot,question_id,position,number,points FROM paper_questions WHERE paper_id=?").all(body.paperId));
	}
	for (const a of rows("exam_attempts")) {
		const id = String(a.attempt_id);
		if (!bodies.get(String(a.version_id))) throw new Error("试卷版本缺失");
		db.prepare(`INSERT INTO attempts(id,source,owner,learner_id,term_id,source_session_id,paper_id,mode,status,started_at,submitted_at,actual_date,duration_minutes,row_revision,request_id,attempt_code,confirm_request_id,confirm_hash)
      VALUES(?,'generated',?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(id, String(a.owner), String(a.learner_id), String(a.term_id), a.source_session_id ?? null, String(a.paper_id), String(a.mode), String(a.state), Number(a.started_at), a.submitted_at ?? null, a.actual_date ?? null, a.duration_minutes ?? null, Number(a.row_revision), a.request_id ?? null, a.attempt_code ?? code(), a.confirm_request_id ?? null, a.confirm_hash ?? null);
		const reserve = db.prepare(`INSERT INTO answers(id,attempt_id,question_id,slot,position,number,judgment,max_points)
      VALUES(lower(hex(randomblob(16))),?,?,?,?,?,'pending',?)`);
		for (const slot of slots.get(String(a.version_id)) ?? []) reserve.run(id, slot.question_id, slot.slot, slot.position, slot.number, slot.points);
		const inputs = answerInputSchema.array().parse(JSON.parse(String(a.answers_json ?? "[]")));
		const review = reviewedAnswerSchema.array().parse(JSON.parse(String(a.review_json ?? "[]")));
		for (const input of inputs) onlineInput(db, id, input);
		writeReview(db, id, review, "review");
		const result = a.result_json ? resultSchema.parse(JSON.parse(String(a.result_json))) : void 0;
		if (result) recordResult(db, id, result.score, result.confirmedAt, result.reviewerSessionId);
		if (!isDeepStrictEqual(readInputs(db, id), inputs.map((i) => ({
			...i,
			hintCount: 0
		}))) || !isDeepStrictEqual(readReview(db, id), review) || !isDeepStrictEqual(readResult$1(db, id), result)) throw new Error("试卷作答迁移校验失败");
	}
	if (hasTable(db, "exam_photos")) db.exec("INSERT INTO paper_photos SELECT photo_id,attempt_id,page_number,sha256,media_type,relative_path,selected,created_at FROM exam_photos");
	if (hasTable(db, "exam_hints")) db.exec("INSERT INTO paper_hints SELECT request_id,attempt_id,question_id,created_at FROM exam_hints");
	for (const row of rows("exam_transcriptions")) {
		const photos = examPhotoSchema.array().parse(JSON.parse(String(row.photos_json ?? "[]")));
		const answers = reviewedAnswerSchema.array().parse(JSON.parse(String(row.answers_json ?? "[]")));
		const state = !row.state || row.state === "unknown" ? answers.length ? "complete" : "unknown" : String(row.state);
		reservePhotos(db, String(row.request_id), String(row.attempt_id), photos, state, Number(row.created_at));
		archiveGrades(db, String(row.attempt_id), String(row.request_id), "transcribed", answers, Number(row.created_at));
	}
	for (const row of rows("exam_corrections")) for (const phase of ["before", "after"]) {
		const grade = reviewedAnswerSchema.parse(JSON.parse(String(phase === "before" ? row.previous_json : row.current_json)));
		if (grade.questionId !== row.question_id) throw new Error("改判题目不匹配");
		archiveGrades(db, String(row.attempt_id), String(row.request_id), phase, [grade], Number(row.created_at), String(row.reviewer_session_id), String(row.correction_id));
	}
	for (const row of rows("exam_generations")) {
		const saved = generation.parse(JSON.parse(String(row.result_json)));
		db.prepare("INSERT INTO paper_generations VALUES(?,?,?,?,?)").run(String(row.request_id), String(row.input_hash), saved.failed ? "failed" : row.state ?? "complete", saved.versionId ?? null, Number(row.created_at));
	}
	for (const row of rows("exam_operations")) {
		const raw = JSON.parse(String(row.result_json));
		const saved = receipt.parse(raw);
		db.prepare("INSERT INTO paper_operations VALUES(?,?,?,?,?,?)").run(String(row.request_id), String(row.input_hash), Number(row.created_at), "id" in saved ? saved.id : "attemptId" in saved ? saved.attemptId : null, "versionId" in saved ? saved.versionId : null, "questionId" in saved ? saved.questionId : null);
		if ("id" in saved && raw.result && raw.result.confirmedAt && raw.review && db.prepare("SELECT 1 FROM attempts WHERE id=? AND confirm_request_id=?").get(saved.id, String(row.request_id))) {
			const result = resultSchema.parse(raw.result);
			archiveGrades(db, saved.id, String(row.request_id), "confirmed", reviewedAnswerSchema.array().parse(raw.review), result.confirmedAt, result.reviewerSessionId);
		}
	}
	for (const name of legacy) db.exec(`DROP TABLE IF EXISTS ${name}`);
	db.exec("DROP TABLE IF EXISTS paper_versions");
}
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
	if (!matches && (question.mistakeRef?.mode === "redo" || question.workbookRef || question.bankQuestionId)) return {
		questionId: question.id,
		response,
		status: "pending",
		score: null,
		reason: "作答和原题参考答案的文字不一致，请核对解题过程和结果。"
	};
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
		ensureExamStorage(db, () => this.attemptCode());
		this.recoverPhotoWrites();
	}
	transaction(fn) {
		return this.db.isTransaction ? fn() : runImmediateTransaction(this.db, fn);
	}
	run(owner, requestId, input, fn) {
		const digest = hash$1(json$2({
			owner,
			input
		}));
		return this.transaction(() => {
			const old = this.db.prepare("SELECT * FROM paper_operations WHERE request_id=?").get(requestId);
			if (old) {
				if (old.input_hash !== digest) throw new ExamError("conflict", "同一请求编号不能用于不同内容");
				if (old.version_id) return this.getVersion(String(old.version_id), owner);
				const attemptId = String(old.attempt_id), questionId = String(old.hint_slot);
				if (!old.hint_slot) return this.getAttempt(attemptId, owner);
				const row = this.attemptRow(attemptId, owner);
				return {
					attemptId,
					questionId,
					hint: this.attemptVersion(row).questions.find((q) => q.id === questionId).hint,
					hintCount: this.questionHintCount(attemptId, questionId)
				};
			}
			const result = fn();
			this.db.prepare("INSERT INTO paper_operations VALUES(?,?,?,?,?,?)").run(requestId, digest, Date.now(), "id" in result ? result.id : "attemptId" in result ? result.attemptId : null, "version" in result ? result.versionId : null, "questionId" in result ? result.questionId : null);
			return result;
		});
	}
	version(id, cache) {
		const cached = cache?.get(id);
		if (cached) return cached;
		const alias = this.db.prepare("SELECT paper_id FROM paper_version_aliases WHERE version_id=?").get(id);
		const paperId = String(alias?.paper_id ?? id);
		const row = this.db.prepare("SELECT p.*,p.subject_id AS subject,p.total_score AS total_points,p.duration_minutes AS time_limit,p.row_revision AS version_revision,p.id AS version_id FROM papers p WHERE p.id=?").get(paperId);
		if (!row) throw new ExamError("missing", "试卷版本不存在");
		const parsed = {
			...row,
			body: readVersion(this.db, row)
		};
		cache?.set(id, parsed);
		return parsed;
	}
	attemptVersion(row) {
		const paper = this.db.prepare("SELECT * FROM papers WHERE id=? AND owner=?").get(String(row.paper_id), String(row.owner));
		if (!paper) throw new ExamError("missing", "试卷不存在");
		return readVersion(this.db, paper, String(row.attempt_id));
	}
	attemptRow(id, owner) {
		const row = this.db.prepare("SELECT *,id AS attempt_id,status AS state FROM attempts WHERE attempt_code IS NOT NULL AND (id=?)").get(id);
		if (!row || owner !== void 0 && row.owner !== owner) throw new ExamError("missing", "本次作答不存在");
		return row;
	}
	questionHintCount(attemptId, questionId) {
		return Number(this.db.prepare("SELECT COUNT(*) AS n FROM paper_hints WHERE attempt_id=? AND question_id=?").get(attemptId, questionId).n);
	}
	toAttempt(row, versionCache) {
		const attemptId = String(row.attempt_id), version = this.version(String(row.paper_id), versionCache), body = this.attemptVersion(row);
		const result = readResult$1(this.db, attemptId);
		const hintCounts = /* @__PURE__ */ new Map();
		for (const hintRow of this.db.prepare("SELECT question_id,COUNT(*) AS n FROM paper_hints WHERE attempt_id=? GROUP BY question_id").all(attemptId)) hintCounts.set(String(hintRow.question_id), Number(hintRow.n));
		const parsedAnswers = readInputs(this.db, attemptId);
		return {
			id: attemptId,
			paperId: String(row.paper_id),
			versionId: String(row.paper_id),
			code: String(row.attempt_code),
			expectedPageCount: this.pageCount(body),
			versionNumber: 1,
			title: body.title,
			subject: body.subject,
			scopeTitle: body.scopeTitle,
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
			...row.mode === "online" && row.state === "in-progress" && version.body.rules.feedback === "per-question" && !this.requiresReview(attemptId) ? { feedback: parsedAnswers.map((answer) => scoreExamAnswer(body.questions.find((q) => q.id === answer.questionId), answer.response)) } : {},
			review: readReview(this.db, attemptId),
			photos: this.photos(attemptId),
			...result ? { result } : {},
			rowRevision: Number(row.row_revision)
		};
	}
	list(owner) {
		const versionCache = /* @__PURE__ */ new Map();
		return {
			papers: this.db.prepare("SELECT *,id AS paper_id,subject_id AS subject FROM papers WHERE source='generated' AND owner=? ORDER BY updated_at DESC").all(owner).map((row) => {
				const v = this.version(String(row.paper_id), versionCache);
				const last = this.db.prepare("SELECT id AS attempt_id,status AS state FROM attempts WHERE paper_id=? ORDER BY started_at DESC LIMIT 1").get(String(row.paper_id));
				return {
					id: String(row.paper_id),
					title: String(row.title),
					subject: row.subject,
					bookId: String(row.book_id),
					versionId: String(row.paper_id),
					versionNumber: 1,
					sealed: false,
					state: last ? String(last.state) : v ? "draft" : "confirmed",
					questionCount: v?.body.questions.length ?? 0,
					totalPoints: v?.body.totalPoints ?? 0,
					...last ? { latestAttemptId: String(last.attempt_id) } : {},
					createdAt: Number(row.created_at)
				};
			}),
			attempts: this.db.prepare("SELECT *,id AS attempt_id,status AS state FROM attempts WHERE attempt_code IS NOT NULL AND owner=? ORDER BY started_at DESC LIMIT 100").all(owner).map((row) => this.toAttempt(row, versionCache))
		};
	}
	/** List unconfirmed exam attempts with their owning session IDs for authorized home and parent summaries. */
	pendingSummaries(owner) {
		return this.db.prepare(`SELECT a.id AS attempt_id,a.attempt_code,a.mode,a.status AS state,a.source_session_id,a.started_at,p.title,p.subject_id AS subject
      FROM attempts a JOIN papers p ON p.id=a.paper_id
      WHERE a.owner=? AND a.attempt_code IS NOT NULL AND a.status <> 'confirmed' ORDER BY a.started_at DESC,a.id`).all(owner).map((row) => ({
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
		const row = this.db.prepare("SELECT *,id AS attempt_id,status AS state FROM attempts WHERE attempt_code IS NOT NULL AND (id=? OR attempt_code=?)").get(locator, locator.toUpperCase());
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
	getVersion(id, owner, attemptId) {
		const row = this.version(id);
		if (owner !== void 0 && row.owner !== owner) throw new ExamError("missing", "试卷版本不存在");
		const paperId = String(row.paper_id ?? row.id);
		const attempt = attemptId ? this.attemptRow(attemptId, owner) : void 0;
		if (attempt && attempt.paper_id !== paperId) throw new ExamError("missing", "作答不属于这张试卷");
		const materials = /* @__PURE__ */ new Map();
		if (hasTable(this.db, "workbook_question_materials")) {
			const read = materialReader(this.db, String(row.owner));
			const slots = attemptId ? this.db.prepare("SELECT slot,question_id FROM answers WHERE attempt_id=?").all(attemptId) : this.db.prepare("SELECT slot,question_id FROM paper_questions WHERE paper_id=?").all(paperId);
			for (const q of slots) {
				const resolved = read(String(q.question_id));
				if (resolved.length) materials.set(String(q.slot), resolved);
			}
		}
		return {
			...materials.size && { materials: Object.fromEntries(materials) },
			...row.source === "school" ? { source: "school" } : {},
			paperId,
			version: attempt ? this.attemptVersion(attempt) : row.body,
			versionId: paperId,
			versionNumber: 1,
			sealed: false,
			revision: Number(row.row_revision)
		};
	}
	confirmed(owner) {
		const versionCache = /* @__PURE__ */ new Map();
		return this.db.prepare("SELECT *,id AS attempt_id,status AS state FROM attempts WHERE attempt_code IS NOT NULL AND owner=? AND status='confirmed' ORDER BY started_at DESC").all(owner).map((row) => ({
			attempt: this.toAttempt(row, versionCache),
			sourceSessionId: String(row.source_session_id),
			version: this.attemptVersion(row)
		}));
	}
	command(owner, learnerId, termId, sourceSessionId, reviewer, input) {
		const c = examCommandSchema.parse(input);
		switch (c.action) {
			case "list": return this.list(owner);
			case "get-attempt": return this.getAttempt(c.attemptId, owner);
			case "get-version": return this.getVersion(c.versionId, owner, c.attemptId);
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
			const current = this.db.prepare("SELECT * FROM papers WHERE id=?").get(version.paperId);
			if (versionId !== void 0) {
				if (!current || String(current.id) !== versionId && !this.db.prepare("SELECT 1 FROM paper_version_aliases WHERE version_id=? AND paper_id=?").get(versionId, version.paperId) || Number(current.row_revision) !== revision || current.owner !== owner) throw new ExamError("conflict", "试卷已变化，请刷新后核对");
			} else if (current && current.owner !== owner) throw new ExamError("conflict", "试卷不存在或无权访问");
			return this.persistDraft(owner, version);
		});
	}
	persistDraft(owner, version) {
		const now = Date.now();
		const paper = this.db.prepare("SELECT * FROM papers WHERE id=?").get(version.paperId);
		if (!paper) this.db.prepare("INSERT INTO papers(source,id,owner,title,subject_id,book_id,created_at,updated_at) VALUES('generated',?,?,?,?,?,?,?)").run(version.paperId, owner, version.title, version.subject, version.bookId, now, now);
		else if (paper.owner !== owner || paper.source !== "generated") throw new ExamError("missing", "试卷不存在");
		const currentPaper = this.db.prepare("SELECT * FROM papers WHERE id=?").get(version.paperId) ?? {
			row_revision: 0,
			created_at: now
		};
		const versionId = version.paperId, revision = Number(currentPaper.row_revision ?? 0) + 1;
		writeVersion(this.db, version, {
			id: versionId,
			owner,
			number: 1,
			revision,
			status: "draft",
			createdAt: Number(currentPaper.created_at ?? now)
		});
		return {
			paperId: version.paperId,
			versionId,
			versionNumber: 1,
			sealed: false,
			version,
			revision
		};
	}
	/** Return the set of question IDs for which the learner requested at least one hint in this attempt. */
	hintedQuestionIds(attemptId) {
		return new Set(this.db.prepare("SELECT DISTINCT question_id FROM paper_hints WHERE attempt_id=?").all(attemptId).map((row) => String(row.question_id)));
	}
	beginGeneration(requestId, inputHash) {
		const saved = this.db.prepare("SELECT input_hash,state,version_id FROM paper_generations WHERE request_id=?").get(requestId);
		if (!saved) return void 0;
		if (saved.input_hash !== inputHash) throw new ExamError("conflict", "同一生成编号不能用于不同试卷要求");
		if (saved.state !== "complete") throw new ExamError("conflict", saved.state === "failed" ? "上次出题请求已失败且结果未知。请刷新试卷列表，确认没有草稿后发起新的出题请求。" : "上次出题请求的结果未知。请刷新试卷列表，确认没有草稿后再明确重试。");
		return this.getVersion(String(saved.version_id));
	}
	reserveGeneration(requestId, inputHash) {
		return this.transaction(() => {
			const prior = this.beginGeneration(requestId, inputHash);
			if (prior) return prior;
			this.db.prepare("INSERT INTO paper_generations(request_id,input_hash,state,version_id,created_at) VALUES(?,?,'running',NULL,?)").run(requestId, inputHash, Date.now());
		});
	}
	commitGeneratedDraft(owner, requestId, inputHash, input) {
		return this.transaction(() => {
			const reservation = this.db.prepare("SELECT state,input_hash,version_id FROM paper_generations WHERE request_id=?").get(requestId);
			if (!reservation || reservation.input_hash !== inputHash) throw new ExamError("conflict", "出题请求没有有效预留");
			if (reservation.state === "complete") return this.getVersion(String(reservation.version_id), owner);
			if (reservation.state !== "running") throw new ExamError("conflict", "出题请求已失效，请发起新的出题请求");
			const result = this.persistDraft(owner, examVersionSchema.parse(input));
			this.db.prepare("UPDATE paper_generations SET state='complete',version_id=?,created_at=? WHERE request_id=? AND state='running'").run(result.versionId, Date.now(), requestId);
			return result;
		});
	}
	/** Mark a failed or canceled generation reservation so callers can distinguish aborted work from live runs. */
	failGeneration(requestId) {
		const now = Date.now();
		this.db.prepare("UPDATE paper_generations SET state='failed',created_at=? WHERE request_id=? AND state='running'").run(now, requestId);
	}
	beginTranscription(owner, requestId, attemptId, revision, allowRetry = false) {
		return this.transaction(() => {
			const row = this.attemptRow(attemptId, owner), version = this.attemptVersion(row);
			const photos = this.toAttempt(row).photos.filter((photo) => photo.state === "selected"), fingerprint = photoHash(photos);
			this.assertPages(version, photos);
			const prior = this.db.prepare("SELECT attempt_id,photo_hash,state FROM paper_transcriptions WHERE request_id=?").get(requestId);
			if (prior) {
				if (prior.attempt_id !== attemptId || prior.photo_hash !== fingerprint) throw new ExamError("conflict", "相同转写编号不能用于不同照片");
				if (prior.state === "complete") return {
					cached: this.getAttempt(attemptId, owner),
					version,
					photos
				};
				throw new ExamError("conflict", "上次答案转写的结果未知。请对照原图手动核验，或明确发起新的转写。");
			}
			if (this.db.prepare("SELECT 1 FROM paper_transcriptions WHERE attempt_id=? AND photo_hash=? AND state='complete' LIMIT 1").get(attemptId, fingerprint)) return {
				cached: this.getAttempt(attemptId, owner),
				version,
				photos
			};
			if (this.db.prepare("SELECT request_id FROM paper_transcriptions WHERE attempt_id=? AND photo_hash=? AND state='running' LIMIT 1").get(attemptId, fingerprint)) throw new ExamError("conflict", "相同照片已有正在进行的转写请求，请等待结果或对照原图手动核验。");
			const unknown = this.db.prepare("SELECT request_id FROM paper_transcriptions WHERE attempt_id=? AND photo_hash=? AND state='unknown'").all(attemptId, fingerprint);
			if (unknown.length && !allowRetry) throw new ExamError("conflict", "上次答案转写的结果未知。刷新确认没有已保存结果后，使用“重新发起”明确重试。");
			if (unknown.length) this.db.prepare("UPDATE paper_transcriptions SET state='superseded',created_at=? WHERE attempt_id=? AND photo_hash=? AND state='unknown'").run(Date.now(), attemptId, fingerprint);
			if (Number(row.row_revision) !== revision || !["awaiting-pages", "review"].includes(String(row.state))) throw new ExamError("conflict", "照片或核验内容已变化，请刷新后核对");
			reservePhotos(this.db, requestId, attemptId, photos, "running", Date.now());
			return {
				version,
				photos
			};
		});
	}
	/** Keep a failed model result reserved until the parent explicitly starts a new request. */
	failTranscription(requestId, attemptId) {
		this.db.prepare("UPDATE paper_transcriptions SET state='unknown',created_at=? WHERE request_id=? AND attempt_id=? AND state='running'").run(Date.now(), requestId, attemptId);
	}
	seal(owner, requestId, paperId, versionId, revision) {
		return this.run(owner, requestId, {
			action: "seal",
			paperId,
			versionId,
			revision
		}, () => {
			const row = this.version(versionId);
			if (row.owner !== owner || String(row.paper_id ?? row.id) !== paperId || Number(row.row_revision) !== revision) throw new ExamError("conflict", "试卷已变化，请刷新后核对");
			requireSheetReferences(row.body);
			const now = Date.now();
			this.db.prepare("UPDATE papers SET updated_at=?,row_revision=row_revision+1 WHERE id=? AND row_revision=?").run(now, paperId, revision);
			return {
				...this.getVersion(versionId, owner),
				sealed: false
			};
		});
	}
	newVersion(owner, requestId, paperId, versionId) {
		return this.run(owner, requestId, {
			action: "new-version",
			paperId,
			versionId
		}, () => {
			const current = this.getVersion(versionId, owner);
			if (current.source === "school" || current.paperId !== paperId) throw new ExamError("missing", "试卷不存在");
			return current;
		});
	}
	start(owner, learnerId, termId, sourceSessionId, requestId, paperId, versionId, mode) {
		return this.run(owner, requestId, {
			action: "start",
			paperId,
			versionId,
			mode
		}, () => {
			const paper = this.db.prepare("SELECT owner,source FROM papers WHERE id=?").get(paperId), version = this.version(versionId);
			if (!paper || paper.owner !== owner || String(version.paper_id ?? version.body.paperId) !== paperId) throw new ExamError("conflict", "试卷不存在或无权访问");
			const attemptId = randomUUID();
			this.db.prepare("INSERT INTO attempts(source,id,attempt_code,request_id,owner,learner_id,term_id,source_session_id,paper_id,mode,status,started_at) VALUES(?,?,?,?,?,?,?,?,?,?,'in-progress',?)").run(String(paper.source), attemptId, this.attemptCode(), requestId, owner, learnerId, termId, sourceSessionId, paperId, mode, Date.now());
			this.db.prepare(`INSERT INTO answers(id,attempt_id,question_id,slot,position,number,judgment,max_points,seen_revision)
        SELECT lower(hex(randomblob(16))),?,p.question_id,p.slot,p.position,p.number,'pending',p.points,q.revision
        FROM paper_questions p JOIN questions q ON q.id=p.question_id WHERE p.paper_id=?`).run(attemptId, paperId);
			return this.getAttempt(attemptId);
		});
	}
	answer(owner, requestId, attemptId, input) {
		return this.run(owner, requestId, {
			action: "answer",
			attemptId,
			answer: input
		}, () => {
			const row = this.attemptRow(attemptId, owner), version = this.attemptVersion(row);
			if (row.mode !== "online" || row.state !== "in-progress") throw new ExamError("conflict", "本次作答已提交或不是线上作答");
			if (version.rules.timeLimitMinutes && Date.now() > Number(row.started_at) + version.rules.timeLimitMinutes * 6e4) throw new ExamError("conflict", "作答时间已结束，请交卷");
			if (!version.questions.some((q) => q.id === input.questionId)) throw new ExamError("missing", "题目不属于本次试卷");
			onlineInput(this.db, attemptId, {
				...input,
				updatedAt: Date.now()
			});
			this.db.prepare("UPDATE attempts SET row_revision=row_revision+1 WHERE id=?").run(attemptId);
			return this.getAttempt(attemptId);
		});
	}
	hint(owner, requestId, attemptId, questionId) {
		return this.run(owner, requestId, {
			action: "hint",
			attemptId,
			questionId
		}, () => {
			const row = this.attemptRow(attemptId, owner), version = this.attemptVersion(row);
			const question = version.questions.find((q) => q.id === questionId);
			if (!question || row.mode !== "online" || row.state !== "in-progress" || !version.rules.hintsAllowed) throw new ExamError("invalid", "当前作答不能使用提示");
			if (!this.hintedQuestionIds(attemptId).has(questionId)) {
				this.db.prepare("INSERT INTO paper_hints VALUES(?,?,?,?)").run(requestId, attemptId, questionId, Date.now());
				this.db.prepare("UPDATE attempts SET row_revision=row_revision+1 WHERE id=?").run(attemptId);
			}
			return {
				attemptId,
				questionId,
				hintCount: this.questionHintCount(attemptId, questionId),
				hint: question.hint
			};
		});
	}
	requiresReview(attemptId) {
		return !!this.db.prepare(`SELECT 1 FROM answers a JOIN questions q ON q.id=a.question_id
        JOIN attempts t ON t.id=a.attempt_id
        LEFT JOIN paper_questions p ON p.paper_id=t.paper_id AND p.slot=a.slot AND p.question_id=a.question_id
        WHERE a.attempt_id=? AND (a.seen_revision IS NULL OR a.seen_revision<>q.revision OR p.id IS NULL OR p.points IS NOT a.max_points) LIMIT 1`).get(attemptId);
	}
	submit(owner, requestId, attemptId) {
		return this.run(owner, requestId, {
			action: "submit",
			attemptId
		}, () => {
			const row = this.attemptRow(attemptId, owner);
			if (row.mode !== "online" || row.state !== "in-progress") throw new ExamError("conflict", "本次作答已提交");
			const version = this.attemptVersion(row);
			this.db.prepare("UPDATE attempts SET status='submitted',submitted_at=?,row_revision=row_revision+1 WHERE id=?").run(Date.now(), attemptId);
			const answers = new Map(readInputs(this.db, attemptId).map((item) => [item.questionId, item]));
			const review = this.requiresReview(attemptId) ? version.questions.map((question) => ({
				questionId: question.id,
				response: answers.get(question.id)?.response ?? "",
				status: "pending",
				score: null,
				reason: "题目已修改，请人工核对后判分"
			})) : version.questions.map((question) => scoreExamAnswer(question, answers.get(question.id)?.response ?? ""));
			writeReview(this.db, attemptId, review, "automatic");
			this.db.prepare("UPDATE attempts SET status='review',row_revision=row_revision+1 WHERE id=?").run(attemptId);
			return this.getAttempt(attemptId);
		});
	}
	prepareReview(owner, requestId, attemptId) {
		return this.run(owner, requestId, {
			action: "recognize",
			attemptId
		}, () => {
			const row = this.attemptRow(attemptId, owner), version = this.attemptVersion(row);
			if (row.mode !== "paper" || row.state !== "awaiting-pages") throw new ExamError("conflict", "纸面作答页面尚未收齐");
			this.assertPages(version, this.photos(attemptId), "试卷有缺页，请补拍后再识别");
			const review = version.questions.map((q) => ({
				questionId: q.id,
				response: "",
				status: "pending",
				score: null,
				reason: "等待对照原图核验"
			}));
			writeReview(this.db, attemptId, review, "pending");
			this.db.prepare("UPDATE attempts SET status='review',submitted_at=?,row_revision=row_revision+1 WHERE id=?").run(Date.now(), attemptId);
			return this.getAttempt(attemptId);
		});
	}
	/** Commit one transcription only while the selected photos and answer revision still match. */
	saveTranscription(owner, requestId, attemptId, revision, answers) {
		return this.transaction(() => {
			const row = this.attemptRow(attemptId, owner);
			if (row.mode !== "paper" || !["awaiting-pages", "review"].includes(String(row.state)) || Number(row.row_revision) !== revision) throw new ExamError("conflict", "照片或核验内容已变化，请刷新后核对");
			const version = this.attemptVersion(row), photos = this.photos(attemptId).filter((p) => p.state === "selected");
			this.assertPages(version, photos);
			this.assertReview(version, answers, false);
			const current = this.db.prepare("SELECT photo_hash,state FROM paper_transcriptions WHERE request_id=?").get(requestId);
			if (!current || current.photo_hash !== photoHash(photos)) throw new ExamError("conflict", "转写照片已变化，请刷新后核验");
			if (current.state === "complete") return this.getAttempt(attemptId, owner);
			if (current.state !== "running") throw new ExamError("conflict", "这次转写请求已结束，请发起新的明确请求");
			const now = Date.now();
			writeReview(this.db, attemptId, answers, "transcribed");
			archiveGrades(this.db, attemptId, requestId, "transcribed", answers, now);
			this.db.prepare("UPDATE paper_transcriptions SET state='complete',created_at=? WHERE request_id=? AND state='running'").run(now, requestId);
			this.db.prepare("UPDATE attempts SET status='review',submitted_at=COALESCE(submitted_at,?),row_revision=row_revision+1 WHERE id=?").run(now, attemptId);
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
			const row = this.attemptRow(attemptId, owner), version = this.attemptVersion(row);
			if (row.state !== "review" || Number(row.row_revision) !== revision) throw new ExamError("conflict", "作答已变化，请刷新后核验");
			this.assertReview(version, input, false);
			writeReview(this.db, attemptId, input, "parent");
			archiveGrades(this.db, attemptId, requestId, "reviewed", input, Date.now());
			this.db.prepare("UPDATE attempts SET actual_date=?,duration_minutes=?,row_revision=row_revision+1 WHERE id=?").run(actualDate ?? null, duration ?? null, attemptId);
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
			if (this.db.prepare("SELECT input_hash FROM paper_operations WHERE request_id=?").get(requestId)) throw new ExamError("conflict", "同一请求编号不能用于不同内容");
			if (row.state !== "review" || Number(row.row_revision) !== revision) throw new ExamError("conflict", "作答已变化，请刷新后核验");
			const version = this.attemptVersion(row), review = readReview(this.db, attemptId);
			this.assertReview(version, review);
			if (row.mode === "paper") {
				const photos = this.photos(attemptId);
				this.assertPages(version, photos);
				for (const photo of photos.filter((item) => item.state === "selected")) this.photo(attemptId, photo.id);
			}
			const now = Date.now(), score = review.reduce((sum, item) => sum + (item.score ?? 0), 0);
			recordResult(this.db, attemptId, score, now, reviewer);
			archiveGrades(this.db, attemptId, requestId, "confirmed", review, now, reviewer);
			this.db.prepare("UPDATE attempts SET confirm_request_id=?,confirm_hash=?,row_revision=row_revision+1 WHERE id=?").run(requestId, digest, attemptId);
			this.writeMistakeAssociations(attemptId, version, review, now);
			const confirmed = this.getAttempt(attemptId);
			this.db.prepare("INSERT INTO paper_operations VALUES(?,?,?,?,NULL,NULL)").run(requestId, digest, now, attemptId);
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
			const version = this.attemptVersion(row), q = version.questions.find((item) => item.id === input.questionId);
			if (!q || input.score === null || input.score > q.maxPoints || unresolved(input)) throw new ExamError("invalid", "更正结果不完整或分数超出本题分值");
			const answers = readReview(this.db, attemptId), index = answers.findIndex((item) => item.questionId === input.questionId);
			if (index < 0) throw new ExamError("missing", "题目结果不存在");
			const previous = answers[index], now = Date.now();
			answers[index] = input;
			this.assertReview(version, answers);
			const score = answers.reduce((sum, item) => sum + (item.score ?? 0), 0);
			const correction = randomUUID();
			archiveGrades(this.db, attemptId, requestId, "before", [previous], now, reviewer, correction);
			archiveGrades(this.db, attemptId, requestId, "after", [input], now, reviewer, correction);
			writeReview(this.db, attemptId, answers, "parent");
			recordResult(this.db, attemptId, score, now, reviewer);
			this.db.prepare("UPDATE attempts SET row_revision=row_revision+1 WHERE id=?").run(attemptId);
			this.writeMistakeAssociations(attemptId, version, answers, now, input.questionId);
			return this.getAttempt(attemptId);
		});
	}
	async uploadPhoto(attemptId, pageNumber, photoId, bytes) {
		textbookId.parse(attemptId);
		textbookId.parse(photoId);
		if (!Number.isInteger(pageNumber)) throw new ExamError("invalid", "请提供有效页码");
		if (!bytes.length || bytes.length > 20971520) throw new ExamError("invalid", "请选择 20 MB 以内的照片");
		const attempt = this.attemptRow(attemptId), version = this.attemptVersion(attempt);
		if (pageNumber < 1 || pageNumber > this.pageCount(version)) throw new ExamError("invalid", "页码不属于本次试卷");
		const digest = hash$1(bytes), old = this.db.prepare("SELECT * FROM paper_photos WHERE photo_id=?").get(photoId);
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
				const selected = !this.db.prepare("SELECT 1 FROM paper_photos WHERE attempt_id=? AND page_number=? AND selected=1").get(attemptId, pageNumber);
				this.db.prepare("INSERT INTO paper_photos(photo_id,attempt_id,page_number,sha256,media_type,relative_path,selected,created_at) VALUES(?,?,?,?,?,?,?,?)").run(photoId, attemptId, pageNumber, digest, "image/" + info.format, ".study/exam-sources/" + attemptId + "/pages/" + photoId, Number(selected), Date.now());
				this.db.prepare("UPDATE attempts SET status=CASE WHEN status='in-progress' THEN 'awaiting-pages' ELSE status END,row_revision=row_revision+1 WHERE id=?").run(attemptId);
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
			if (!this.db.prepare("SELECT 1 FROM paper_photos WHERE attempt_id=? AND page_number=? AND photo_id=?").get(attemptId, page, photoId)) throw new ExamError("missing", "照片候选不存在");
			if (row.state === "review") {
				const version = this.attemptVersion(row), range = examPageRanges(version)[page - 1];
				const affected = new Set((range ? version.questions.slice(range.start, range.end) : []).map((q) => q.id));
				const review = readReview(this.db, attemptId).map((a) => affected.has(a.questionId) ? {
					...a,
					status: "pending",
					score: null,
					reason: "照片已更换，请重新核验"
				} : a);
				writeReview(this.db, attemptId, review, "pending");
			}
			this.db.prepare("UPDATE paper_photos SET selected=0 WHERE attempt_id=? AND page_number=?").run(attemptId, page);
			this.db.prepare("UPDATE paper_photos SET selected=1 WHERE photo_id=?").run(photoId);
			this.db.prepare("UPDATE attempts SET row_revision=row_revision+1 WHERE id=?").run(attemptId);
			return this.getAttempt(attemptId);
		});
	}
	photoLookup(attemptId, photoId) {
		const row = this.db.prepare("SELECT relative_path,sha256,media_type FROM paper_photos WHERE attempt_id=? AND photo_id=?").get(attemptId, photoId);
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
		return this.db.prepare("SELECT * FROM paper_photos WHERE attempt_id=? ORDER BY page_number,created_at,photo_id").all(attemptId).map((row) => examPhotoSchema.parse({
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
		for (const answer of answers.filter((item) => ["incorrect", "partial"].includes(item.status) || item.status === "blank" && item.responseEvidence?.marking === "wrong")) {
			const question = version.questions.find((item) => item.id === answer.questionId), qIndex = version.questions.indexOf(question);
			const mistakeId = hash$1(attemptId + "/" + question.id).slice(0, 40), key = "question/" + mistakeId;
			active.add(mistakeId);
			if (onlyQuestionId && question.id !== onlyQuestionId) continue;
			const existing = this.mistakes.row(key)?.value ?? this.mistakes.retained?.(mistakeId);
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
				reference: existing?.reference ?? question.acceptedAnswers.join(" / "),
				note: existing?.note ?? (answer.status === "blank" ? "确认未作答 · " : "") + answer.reason,
				...existing?.errorTags?.length ? { errorTags: existing.errorTags } : defaultChineseTags.length ? { errorTags: defaultChineseTags } : {},
				judgment: answer.status === "partial" ? "partial" : "wrong",
				grading: "parent",
				confirmed: true,
				regions: existing?.regions ?? [],
				examSource: {
					paperId: version.paperId,
					versionId: String(attempt.paper_id),
					attemptId,
					questionId: question.id,
					photos: selectedPhotos.filter((p) => p.pageNumber === examQuestionPage(version, qIndex)).map((p) => p.id)
				},
				links: mergedLinks
			});
			this.mistakes.writeSourceInTransaction(key, "exam-result-" + attemptId + "-" + hash$1(json$2([attempt.row_revision, mistake])).slice(0, 16), mistake, mistake);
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
	attemptCode() {
		const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
		let code = "";
		do
			code = Array.from(randomBytes(8), (byte) => alphabet[byte % 32]).join("");
		while (this.db.prepare("SELECT 1 FROM attempts WHERE attempt_code=?").get(code));
		return code;
	}
	recoverPhotoWrites() {
		const keep = new Set(this.db.prepare("SELECT relative_path FROM paper_photos").all().map((row) => String(row.relative_path)));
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
//#region lib/types/student/workbooks/section-tables.js
/** Available before the shared activity schema is used, including in a fresh workspace. */
function ensureSections(db) {
	db.exec(`CREATE TABLE IF NOT EXISTS workbook_sections(
    id TEXT PRIMARY KEY, workbook_id TEXT NOT NULL REFERENCES workbooks(id),
    title TEXT NOT NULL, position INTEGER NOT NULL CHECK(position>=0),
    scope TEXT NOT NULL CHECK(scope IN ('lessons','unit','whole','pending')),
    unit_id INTEGER REFERENCES units(unit_id),
    CHECK((scope='unit' AND unit_id IS NOT NULL) OR scope='lessons' OR (scope IN ('whole','pending') AND unit_id IS NULL)),
    UNIQUE(workbook_id,position)
  ) STRICT;`);
}
/** A question has one transcription slot and may refer to other scans for context. */
function ensureQuestionMaterials(db) {
	db.exec(`CREATE TABLE IF NOT EXISTS workbook_question_materials(
    question_id TEXT NOT NULL REFERENCES workbook_scan_slots(question_id) ON DELETE CASCADE,
    page_id TEXT NOT NULL REFERENCES workbook_scans(id), position INTEGER NOT NULL CHECK(position>=0),
    PRIMARY KEY(question_id,page_id), UNIQUE(question_id,position)
  ) STRICT;
  CREATE INDEX IF NOT EXISTS workbook_material_usage ON workbook_question_materials(page_id);`);
	for (const event of ["INSERT", "UPDATE"]) db.exec(`
    CREATE TRIGGER IF NOT EXISTS workbook_material_${event} BEFORE ${event} ON workbook_question_materials
    WHEN NOT EXISTS(SELECT 1 FROM workbook_question_sources x JOIN workbook_scans p ON p.workbook=x.workbook_id
      JOIN questions q ON q.id=x.question_id AND q.owner=p.owner
      WHERE x.question_id=NEW.question_id AND p.id=NEW.page_id AND p.id<>x.page_id)
    BEGIN SELECT RAISE(ABORT,'补充资料必须来自同一本练习册的其他页'); END;`);
}
/** A scan is an intake receipt. It has no foreign key to a section or activity. */
function createWorkbookTables(db) {
	ensureSections(db);
	db.exec(`
  CREATE TABLE workbooks(
    id TEXT PRIMARY KEY, owner TEXT NOT NULL, textbook_id TEXT NOT NULL REFERENCES textbooks(book_id),
    title TEXT NOT NULL, archived INTEGER NOT NULL CHECK(archived IN (0,1)), UNIQUE(id,owner)
  ) STRICT;
  CREATE INDEX workbooks_owner ON workbooks(owner);
  CREATE TABLE workbook_section_lessons(
    section_id TEXT NOT NULL REFERENCES workbook_sections ON DELETE CASCADE,
    lesson_id TEXT NOT NULL REFERENCES lessons(chapter_id), position INTEGER NOT NULL CHECK(position>=0),
    PRIMARY KEY(section_id,lesson_id), UNIQUE(section_id,position)
  ) STRICT;
  CREATE INDEX workbook_lesson_sections ON workbook_section_lessons(lesson_id);
  CREATE TABLE workbook_questions(
    section_id TEXT NOT NULL REFERENCES workbook_sections, question_id TEXT NOT NULL REFERENCES questions,
    number TEXT NOT NULL, position INTEGER NOT NULL CHECK(position>=0),
    manual INTEGER NOT NULL CHECK(manual IN (0,1)), skill_hint TEXT,
    round INTEGER NOT NULL CHECK(round>=0), phase TEXT NOT NULL CHECK(phase IN ('edit','ready','draft','review','complete')),
    PRIMARY KEY(section_id,question_id), UNIQUE(section_id,position)
  ) STRICT;
  CREATE INDEX workbook_question_sections ON workbook_questions(question_id);
  CREATE TABLE workbook_scans(
    id TEXT PRIMARY KEY, workbook TEXT NOT NULL, owner TEXT NOT NULL,
    num INTEGER NOT NULL CHECK(num>0), rev INTEGER NOT NULL CHECK(rev>0),
    title TEXT NOT NULL, state TEXT NOT NULL CHECK(state IN ('photo','edit','ready','draft','review','complete')),
    index_hash TEXT NOT NULL, date TEXT NOT NULL, submitted REAL,
    archived INTEGER NOT NULL CHECK(archived IN (0,1)),
    UNIQUE(workbook,num), UNIQUE(id,owner), FOREIGN KEY(workbook,owner) REFERENCES workbooks(id,owner)
  ) STRICT;
  CREATE INDEX workbook_scans_owner ON workbook_scans(owner,num);
  CREATE TABLE workbook_scan_placements(
    page_id TEXT PRIMARY KEY REFERENCES workbook_scans ON DELETE CASCADE,
    section_id TEXT NOT NULL REFERENCES workbook_sections
  ) STRICT;
  CREATE INDEX workbook_scan_sections ON workbook_scan_placements(section_id);
  CREATE TABLE workbook_photos(
    page_id TEXT NOT NULL REFERENCES workbook_scans ON DELETE CASCADE,
    pos INTEGER NOT NULL, id TEXT NOT NULL, sha256 TEXT NOT NULL, media_type TEXT NOT NULL,
    width INTEGER NOT NULL, height INTEGER NOT NULL, state TEXT NOT NULL, error TEXT NOT NULL,
    request_id TEXT NOT NULL, session_id TEXT, started_at REAL, provider TEXT, model TEXT,
    is_source INTEGER NOT NULL, is_key INTEGER NOT NULL,
    PRIMARY KEY(page_id,pos), UNIQUE(page_id,id)
  ) STRICT;
  CREATE UNIQUE INDEX workbook_photo_source ON workbook_photos(page_id) WHERE is_source=1;
  CREATE UNIQUE INDEX workbook_photo_key ON workbook_photos(page_id) WHERE is_key=1;
  CREATE TABLE workbook_scan_lessons(
    page_id TEXT NOT NULL REFERENCES workbook_scans ON DELETE CASCADE,
    pos INTEGER NOT NULL, lesson_id TEXT NOT NULL, PRIMARY KEY(page_id,pos), UNIQUE(page_id,lesson_id)
  ) STRICT;
  CREATE TABLE workbook_scan_slots(
    page_id TEXT NOT NULL REFERENCES workbook_scans, question_index INTEGER NOT NULL CHECK(question_index BETWEEN 0 AND 99),
    question_id TEXT NOT NULL UNIQUE REFERENCES questions, PRIMARY KEY(page_id,question_index)
  ) STRICT;
  CREATE TABLE workbook_response_details(
    answer_id TEXT PRIMARY KEY REFERENCES answers ON DELETE CASCADE,
    round INTEGER NOT NULL CHECK(round>=0), source_id TEXT NOT NULL, sequence INTEGER,
    teacher TEXT NOT NULL CHECK(teacher IN ('none','correct','wrong','unclear')),
    original_prompt TEXT, original_reference TEXT, original_hint TEXT,
    active INTEGER NOT NULL CHECK(active IN (0,1))
  ) STRICT;
  CREATE TABLE workbook_response_links(
    answer_id TEXT NOT NULL REFERENCES workbook_response_details ON DELETE CASCADE, pos INTEGER NOT NULL,
    book_id TEXT NOT NULL, textbook_page_id TEXT NOT NULL, lesson_id TEXT, concept_id TEXT,
    index_sha256 TEXT, content_sha256 TEXT NOT NULL, label TEXT NOT NULL,
    PRIMARY KEY(answer_id,pos)
  ) STRICT;
  CREATE VIEW workbook_question_sources AS
    SELECT s.workbook workbook_id,x.page_id,x.question_index,x.question_id
    FROM workbook_scan_slots x JOIN workbook_scans s ON s.id=x.page_id;
  CREATE VIEW workbook_answer_sources AS
    SELECT x.workbook_id,x.page_id,x.question_index,d.round,d.source_id,d.answer_id
    FROM workbook_question_sources x JOIN answers a USING(question_id)
    JOIN workbook_response_details d ON d.answer_id=a.id AND d.active=1
    JOIN attempts t ON t.id=a.attempt_id AND t.source='workbook';
  `);
	for (const event of ["INSERT", "UPDATE"]) db.exec(`
    CREATE TRIGGER workbook_lesson_${event} BEFORE ${event} ON workbook_section_lessons
    WHEN NOT EXISTS(SELECT 1 FROM workbook_sections s JOIN workbooks w ON w.id=s.workbook_id
      JOIN lessons l ON l.book_id=w.textbook_id WHERE s.id=NEW.section_id AND s.scope='lessons'
      AND l.chapter_id=NEW.lesson_id AND (s.unit_id IS NULL OR s.unit_id=l.unit_id))
    BEGIN SELECT RAISE(ABORT,'课文不属于该教材或单元'); END;
    CREATE TRIGGER workbook_unit_${event} BEFORE ${event} ON workbook_sections
    WHEN NEW.unit_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM workbooks w JOIN units u ON u.book_id=w.textbook_id
      WHERE w.id=NEW.workbook_id AND u.unit_id=NEW.unit_id)
    BEGIN SELECT RAISE(ABORT,'单元不属于该教材'); END;
    CREATE TRIGGER workbook_question_${event} BEFORE ${event} ON workbook_questions
    WHEN NOT EXISTS(SELECT 1 FROM workbook_sections s JOIN workbooks w ON w.id=s.workbook_id
      JOIN textbooks b ON b.book_id=w.textbook_id JOIN questions q ON q.owner=w.owner AND q.subject_id=b.subject_id
      WHERE s.id=NEW.section_id AND q.id=NEW.question_id)
    BEGIN SELECT RAISE(ABORT,'题目不属于该练习册的档案或学科'); END;
  `);
	ensureQuestionMaterials(db);
}
//#endregion
//#region lib/types/student/workbooks/legacy-scans.js
function readResponse(row) {
	return {
		number: row.number,
		prompt: row.prompt,
		reference: row.reference,
		response: row.response,
		teacher: row.teacher,
		status: row.status,
		...row.skill_hint === null ? {} : { skillHint: row.skill_hint },
		...row.first_status === null ? {} : { responseEvidence: {
			firstResponseStatus: row.first_status,
			firstResponse: row.first_response,
			correctedResponse: row.corrected_response,
			...row.marking === null ? {} : { marking: row.marking }
		} }
	};
}
function legacyScans(db) {
	const filter = "1", order = "p.rowid", params = [];
	const pages = db.prepare(`SELECT * FROM workbook_pages p WHERE ${filter} ORDER BY ${order}`).all(...params);
	if (!pages.length) return [];
	const children = (table, by = "c.page_id") => {
		const query = table === "workbook_question_knowledge_points" ? "SELECT c.*, k.name FROM workbook_question_knowledge_points c LEFT JOIN knowledge_points k ON k.id=c.knowledge_point_id AND k.owner=c.owner" : `SELECT c.* FROM ${table} c`;
		const groups = /* @__PURE__ */ new Map();
		const rows = db.prepare(`${query} JOIN workbook_pages p ON p.id=c.page_id WHERE ${filter} ORDER BY ${by},c.pos`).iterate(...params);
		for (const row of rows) {
			const id = String(row.page_id);
			if (!groups.has(id)) groups.set(id, []);
			groups.get(id).push(row);
		}
		return (id) => groups.get(id) ?? [];
	};
	const photos = children("workbook_photos"), lessons = children("workbook_page_lessons"), questions = children("workbook_questions");
	const points = children("workbook_question_knowledge_points", "c.page_id,c.question_index");
	const attempts = children("workbook_attempts"), links = children("workbook_attempt_links", "c.page_id,c.attempt_pos");
	return pages.map((page) => {
		const id = String(page.id);
		const targets = Map.groupBy(points(id), (row) => row.question_index);
		const sources = Map.groupBy(links(id), (row) => row.attempt_pos);
		const key = photos(id).find((photo) => photo.is_key);
		return pageSchema.parse({
			id,
			workbookId: page.workbook,
			number: page.num,
			revision: page.rev,
			title: page.title,
			state: page.state,
			indexHash: page.index_hash,
			round: page.round,
			date: page.date,
			submitted: page.submitted,
			archived: !!page.archived,
			sourceId: photos(id).find((photo) => photo.is_source)?.id ?? id,
			...key ? { answerKey: key.id } : {},
			photos: photos(id).map((p) => ({
				id: p.id,
				sha256: p.sha256,
				mediaType: p.media_type,
				width: p.width,
				height: p.height,
				state: p.state,
				error: p.error,
				requestId: p.request_id,
				...p.session_id === null ? {} : { sessionId: p.session_id },
				...p.started_at === null ? {} : { startedAt: p.started_at },
				...p.provider === null ? {} : { model: {
					provider: p.provider,
					model: p.model
				} }
			})),
			lessons: lessons(id).map((row) => row.lesson_id),
			questions: questions(id).map(readResponse),
			attributions: questions(id).map(({ pos: index, reviewed_at: reviewedAt }) => {
				if (reviewedAt === null) return {
					index,
					status: "pending"
				};
				const selected = targets.get(index);
				if (!selected) return {
					index,
					status: "no-match",
					reviewedAt
				};
				return {
					index,
					status: "linked",
					reviewedAt,
					targets: selected.map((t) => ({
						knowledgePointId: t.knowledge_point_id,
						name: t.name,
						...t.lesson_id === null ? {} : { lessonId: t.lesson_id },
						...t.concept_id === null ? {} : { conceptId: t.concept_id }
					}))
				};
			}),
			results: attempts(id).map((r) => ({
				index: r.question_index,
				round: r.round,
				at: r.at,
				sessionId: r.session_id,
				sourceId: r.source_id ?? id,
				online: !!r.online,
				question: readResponse(r),
				links: (sources.get(r.pos) ?? []).map((l) => ({
					bookId: l.book_id,
					pageId: l.textbook_page_id,
					label: l.label,
					contentSha256: l.content_sha256,
					...l.lesson_id === null ? {} : { lessonId: l.lesson_id },
					...l.concept_id === null ? {} : { conceptId: l.concept_id },
					...l.index_sha256 === null ? {} : { indexSha256: l.index_sha256 }
				}))
			}))
		});
	});
}
//#endregion
//#region lib/types/student/workbooks/sections.js
function readScope(row, lessons) {
	switch (row.scope) {
		case "lessons": return {
			kind: "lessons",
			lessons
		};
		case "unit": return {
			kind: "unit",
			unitId: Number(row.unit_id)
		};
		case "whole": return {
			kind: "whole",
			title: String(row.title)
		};
		default: return { kind: "pending" };
	}
}
/** Scope identity is the verified set of chapter IDs, not a scan title or page number. */
function resolveSection(db, book, page, index) {
	let scope = assignedScope(page, index);
	let title = "待核对", unit = null;
	const chapters = [];
	if (scope.kind === "lessons") {
		const ids = new Set(scope.lessons);
		if (ids.size !== scope.lessons.length) throw new Error("请勿重复选择课文");
		const lookup = db.prepare("SELECT * FROM lessons WHERE book_id=? AND chapter_id=? AND retired_at IS NULL");
		for (const id of ids) {
			const chapter = lookup.get(book.bookId, book.bookId + ":" + id);
			if (chapter) chapters.push(chapter);
		}
		if (chapters.length !== ids.size) {
			if (page.assignments?.[index]) throw new Error("课文不属于当前教材");
			chapters.length = 0;
			scope = { kind: "pending" };
		} else {
			chapters.sort((a, b) => Number(a.position) - Number(b.position) || String(a.chapter_id).localeCompare(String(b.chapter_id)));
			title = chapters.map((l) => l.title).join(" · ");
			if (chapters.every((l) => l.unit_id === chapters[0].unit_id) && chapters[0].unit_id != null) unit = Number(chapters[0].unit_id);
		}
	} else if (scope.kind === "unit") {
		const row = db.prepare("SELECT title FROM units WHERE book_id=? AND unit_id=?").get(book.bookId, scope.unitId);
		if (!row) throw new Error("单元不属于当前教材");
		unit = scope.unitId;
		title = `${row.title} · 综合练习`;
	} else if (scope.kind === "whole") title = scope.title;
	const candidates = db.prepare(`SELECT id FROM workbook_sections WHERE workbook_id=? AND scope=? AND unit_id IS ?
    AND (scope!='whole' OR title=?)`).all(book.id, scope.kind, unit, title);
	const keys = new Set(chapters.map((c) => c.chapter_id));
	const lookup = db.prepare("SELECT lesson_id FROM workbook_section_lessons WHERE section_id=?");
	for (const row of candidates) {
		const prior = lookup.all(row.id);
		if (prior.length !== keys.size || !prior.every((l) => keys.has(l.lesson_id))) continue;
		db.prepare("UPDATE workbook_sections SET title=? WHERE id=? AND title!=?").run(title, row.id, title);
		return String(row.id);
	}
	const id = randomUUID();
	db.prepare(`INSERT INTO workbook_sections(id,workbook_id,title,position,scope,unit_id)
    SELECT ?,?,?,COALESCE(MAX(position)+1,0),?,? FROM workbook_sections WHERE workbook_id=?`).run(id, book.id, title, scope.kind, unit, book.id);
	const add = db.prepare("INSERT INTO workbook_section_lessons VALUES(?,?,?)");
	chapters.forEach((chapter, i) => add.run(id, chapter.chapter_id, i));
	return id;
}
function listSections(db, owner) {
	const rows = db.prepare(`WITH placed AS (
    SELECT q.section_id,x.page_id,x.question_index,q.position,q.phase,q.round FROM workbook_questions q
      JOIN workbook_question_sources x ON x.question_id=q.question_id
    UNION ALL SELECT section_id,page_id,NULL,NULL,NULL,NULL FROM workbook_scan_placements
    ) SELECT s.*,w.textbook_id,x.page_id,x.phase,a.judgment,a.display_response
    FROM workbook_sections s JOIN workbooks w ON w.id=s.workbook_id JOIN placed x ON x.section_id=s.id
    JOIN workbook_scans p ON p.id=x.page_id AND p.workbook=w.id AND p.archived=0
    LEFT JOIN workbook_answer_sources r ON r.page_id=x.page_id AND r.question_index=x.question_index AND r.round=x.round
    LEFT JOIN answers a ON a.id=r.answer_id WHERE w.owner=? ORDER BY w.rowid,s.scope='pending',s.position,x.position`).all(owner);
	return [...Map.groupBy(rows, (r) => r.id).values()].map((group) => {
		const row = group[0], id = String(row.id);
		const lessons = db.prepare("SELECT lesson_id FROM workbook_section_lessons WHERE section_id=? ORDER BY position").all(id).map((l) => String(l.lesson_id).slice(String(row.textbook_id).length + 1));
		return {
			id,
			workbookId: String(row.workbook_id),
			title: String(row.title),
			scope: readScope(row, lessons),
			lessons,
			pageIds: [...new Set(group.map((r) => String(r.page_id)))],
			total: group.filter((r) => r.phase !== null).length,
			done: group.filter((r) => r.phase === "complete").length,
			wrong: group.filter((r) => r.phase === "complete" && (r.judgment === "wrong" || r.judgment === "partial")).length,
			written: group.filter((r) => String(r.display_response ?? "").trim()).length,
			review: group.filter((r) => r.phase === "review").length,
			editing: group.filter((r) => r.phase === "edit").length
		};
	});
}
//#endregion
//#region lib/types/student/workbooks/answers.js
function beginActivity(db, owner, section, session, mode, status, at, date) {
	const { learnerId, termId } = ownerParts(owner), id = randomUUID();
	db.prepare(`INSERT INTO attempts(id,owner,learner_id,term_id,source,workbook_section_id,started_at,
    submitted_at,status,source_session_id,mode,actual_date) VALUES(?,?,?,?,'workbook',?,?,?,?,?,?,?)`).run(id, owner, learnerId, termId, section, at ?? Date.now(), status === "draft" ? null : at, status, session, mode, date || null);
	return id;
}
function storeResponse(db, attempt, id, questionId, position, q, round, source, sequence, at) {
	const evidence = q.responseEvidence, confirmed = sequence !== null;
	const response = evidence ? evidence.firstResponse : q.status === "unclear" ? null : q.response;
	const judgment = q.status === "unclear" ? "unreadable" : q.status;
	db.prepare(`INSERT INTO answers(id,attempt_id,question_id,slot,position,response,display_response,judgment,grading,answered_at,
    first_status,first_response,corrected_response,marking,confirmed,number) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET attempt_id=excluded.attempt_id,response=excluded.response,display_response=excluded.display_response,
    judgment=excluded.judgment,grading=excluded.grading,answered_at=excluded.answered_at,first_status=excluded.first_status,
    first_response=excluded.first_response,corrected_response=excluded.corrected_response,marking=excluded.marking,
    confirmed=excluded.confirmed,number=excluded.number WHERE answers.confirmed=0`).run(id, attempt, questionId, questionId, position, response, q.response, judgment, confirmed ? q.teacher === q.status ? "teacher" : "parent" : null, at, evidence?.firstResponseStatus ?? null, evidence?.firstResponse ?? null, evidence?.correctedResponse ?? null, evidence?.marking ?? null, Number(confirmed), q.number);
	db.prepare(`INSERT INTO workbook_response_details VALUES(?,?,?,?,?,?,?,?,1)
    ON CONFLICT(answer_id) DO UPDATE SET source_id=excluded.source_id,sequence=excluded.sequence,teacher=excluded.teacher,
    original_prompt=excluded.original_prompt,original_reference=excluded.original_reference,original_hint=excluded.original_hint`).run(id, round, source, sequence, q.teacher, confirmed ? q.prompt : null, confirmed ? q.reference : null, confirmed ? q.skillHint ?? null : null);
}
function storeLinks(db, id, result) {
	db.prepare("DELETE FROM workbook_response_links WHERE answer_id=?").run(id);
	const add = db.prepare("INSERT INTO workbook_response_links VALUES(?,?,?,?,?,?,?,?,?)");
	result.links.forEach((l, i) => add.run(id, i, l.bookId, l.pageId, l.lessonId ?? null, l.conceptId ?? null, l.indexSha256 ?? null, l.contentSha256, l.label));
}
function response(row, a) {
	return {
		number: row.number,
		prompt: row.prompt,
		reference: row.reference ?? "",
		response: a?.display_response ?? "",
		teacher: a?.teacher ?? "none",
		status: a?.judgment === "unreadable" ? "unclear" : a?.judgment ?? "blank",
		...row.skill_hint == null ? {} : { skillHint: row.skill_hint },
		...a?.first_status == null ? {} : { responseEvidence: {
			firstResponseStatus: a.first_status,
			firstResponse: a.first_response,
			correctedResponse: a.corrected_response,
			...a.marking === null ? {} : { marking: a.marking }
		} }
	};
}
function readResult(a, links) {
	return {
		index: a.question_index,
		round: a.round,
		at: a.answered_at,
		sessionId: a.source_session_id,
		sourceId: a.source_id,
		online: a.mode === "online",
		question: response({
			number: a.number,
			prompt: a.original_prompt,
			reference: a.original_reference,
			skill_hint: a.original_hint
		}, a),
		links: links.map((l) => ({
			bookId: l.book_id,
			pageId: l.textbook_page_id,
			label: l.label,
			contentSha256: l.content_sha256,
			...l.lesson_id === null ? {} : { lessonId: l.lesson_id },
			...l.concept_id === null ? {} : { conceptId: l.concept_id },
			...l.index_sha256 === null ? {} : { indexSha256: l.index_sha256 }
		}))
	};
}
//#endregion
//#region lib/types/student/workbooks/rows.js
function workbookTransaction(db, action) {
	db.exec("SAVEPOINT workbook_rows");
	try {
		const value = action();
		db.exec("RELEASE workbook_rows");
		return value;
	} catch (error) {
		db.exec("ROLLBACK TO workbook_rows; RELEASE workbook_rows");
		throw error;
	}
}
const bookQuery = `SELECT w.*,t.subject_id subject FROM workbooks w JOIN textbooks t ON t.book_id=w.textbook_id`;
function readBook(row) {
	return workbookSchema.parse({
		id: row.id,
		title: row.title,
		subject: row.subject,
		bookId: row.textbook_id ?? row.book_id,
		archived: !!row.archived
	});
}
/** Transactional scan projection over shared questions, sections and activity records. */
var WorkbookRows = class {
	db;
	constructor(db, migrate) {
		this.db = db;
		const columns = db.prepare("PRAGMA table_info(workbooks)").all().map((r) => r.name);
		if (columns.includes("textbook_id")) {
			ensureQuestionMaterials(db);
			return;
		}
		workbookTransaction(db, () => {
			if (!columns.length) {
				createWorkbookTables(db);
				return;
			}
			const books = new Map(db.prepare("SELECT * FROM workbooks ORDER BY rowid").all().map((r) => {
				const book = r.body ? workbookSchema.parse(JSON.parse(String(r.body))) : readBook(r);
				if (book.id !== r.id) throw new Error("练习册编号不一致");
				return [book.id, {
					owner: String(r.owner),
					book
				}];
			}));
			const scans = columns.includes("body") ? db.prepare("SELECT * FROM workbook_pages ORDER BY rowid").all().map((r) => {
				const collection = books.get(String(r.workbook));
				if (!collection) throw new Error("练习页缺少所属练习册");
				const page = pageSchema.parse(migrate(collection.owner, collection.book, JSON.parse(String(r.body))));
				if (page.id !== r.id || page.workbookId !== r.workbook || page.number !== r.num || page.revision < Number(r.rev)) throw new Error("练习页编号或版本不一致");
				return page;
			}) : legacyScans(db);
			db.exec("PRAGMA defer_foreign_keys=ON; ALTER TABLE workbook_pages RENAME TO workbook_scans;");
			if (!columns.includes("body")) db.exec(`DROP TABLE workbook_attempt_links; DROP TABLE workbook_attempts;
        DROP TABLE workbook_question_knowledge_points; DROP TABLE workbook_questions;
        DROP TABLE workbook_photos; DROP TABLE workbook_page_lessons;`);
			db.exec("DROP TABLE workbook_scans; DROP TABLE workbooks;");
			createWorkbookTables(db);
			for (const { owner, book } of books.values()) this.insert(owner, book);
			for (const page of scans.sort((a, b) => a.number - b.number)) if (!this.save(page)) throw new Error("练习页缺少所属练习册");
		});
	}
	book(owner, id) {
		const row = this.db.prepare(`${bookQuery} WHERE w.owner=? AND w.id=?`).get(owner, id);
		return row && readBook(row);
	}
	books(owner) {
		return this.db.prepare(`${bookQuery} WHERE w.owner=? ORDER BY w.rowid`).all(owner).map(readBook);
	}
	insert(owner, book) {
		if (this.db.prepare("SELECT subject_id FROM textbooks WHERE book_id=?").get(book.bookId)?.subject_id !== book.subject) throw new Error("教材或学科不匹配");
		this.db.prepare("INSERT INTO workbooks VALUES(?,?,?,?,?) ON CONFLICT(id) DO NOTHING").run(book.id, owner, book.bookId, book.title, Number(book.archived));
	}
	save(page, revision = 0, activity) {
		return workbookTransaction(this.db, () => {
			const db = this.db;
			const record = [
				page.number,
				page.revision,
				page.title,
				page.state,
				page.indexHash,
				page.date,
				page.submitted,
				Number(page.archived)
			];
			const row = revision ? db.prepare(`UPDATE workbook_scans SET num=?,rev=?,title=?,state=?,index_hash=?,date=?,submitted=?,archived=?
        WHERE id=? AND workbook=? AND rev=? RETURNING owner`).get(...record, page.id, page.workbookId, revision) : db.prepare("INSERT INTO workbook_scans SELECT ?,id,owner,?,?,?,?,?,?,?,? FROM workbooks WHERE id=? RETURNING owner").get(page.id, ...record, page.workbookId);
			if (!row) return false;
			const owner = String(row.owner), book = this.book(owner, page.workbookId);
			db.prepare("DELETE FROM workbook_photos WHERE page_id=?").run(page.id);
			db.prepare("DELETE FROM workbook_scan_lessons WHERE page_id=?").run(page.id);
			const photo = db.prepare("INSERT INTO workbook_photos VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)");
			page.photos.forEach((p, pos) => photo.run(page.id, pos, p.id, p.sha256, p.mediaType, p.width, p.height, p.state, p.error, p.requestId, p.sessionId ?? null, p.startedAt ?? null, p.model?.provider ?? null, p.model?.model ?? null, Number(page.sourceId === p.id), Number(page.answerKey === p.id)));
			const lesson = db.prepare("INSERT INTO workbook_scan_lessons VALUES(?,?,?)");
			page.lessons.forEach((id, i) => lesson.run(page.id, i, id));
			if (page.questions.length) db.prepare("DELETE FROM workbook_scan_placements WHERE page_id=?").run(page.id);
			else db.prepare(`INSERT INTO workbook_scan_placements VALUES(?,?) ON CONFLICT(page_id) DO UPDATE SET section_id=excluded.section_id`).run(page.id, resolveSection(db, book, page, 0));
			const prior = this.slots(page.id);
			if (prior.length > page.questions.length || page.results.some((r) => !page.questions[r.index])) throw new Error("请保留原题位和作答记录");
			const done = settled(page), groups = /* @__PURE__ */ new Map(), moved = /* @__PURE__ */ new Set(), drafts = /* @__PURE__ */ new Set();
			const attempt = (section, round, session, online, at, status) => {
				const key = JSON.stringify([
					section,
					round,
					session,
					online,
					at,
					status
				]);
				if (!groups.has(key)) groups.set(key, beginActivity(db, owner, section, session, online ? "online" : "scan", status, at, page.date));
				return groups.get(key);
			};
			page.questions.forEach((q, i) => {
				const old = prior[i], id = old ? String(old.question_id) : randomUUID(), round = questionRound(page, i);
				if (activity && !activity.indices.has(i)) return;
				const section = resolveSection(db, book, page, i);
				if (!old) {
					db.prepare(`INSERT INTO questions(id,owner,subject_id,type,stem,reference_answer,created_at) VALUES(?,?,?,'workbook',?,?,?)`).run(id, owner, book.subject, q.prompt, q.reference, Date.now());
					db.prepare("INSERT INTO workbook_scan_slots VALUES(?,?,?)").run(page.id, i, id);
				} else if (old.prompt !== q.prompt || old.reference !== q.reference) {
					clearQuestionSuggestions(db, id);
					db.prepare("UPDATE questions SET stem=?,reference_answer=?,revision=revision+1 WHERE id=? AND owner=?").run(q.prompt, q.reference, id, owner);
				}
				const review = page.attributions[i];
				if (review.status !== "pending" || old?.reviewed_at != null) replaceQuestionPoints(db, id, review.status === "linked" ? review.targets : [], review.status === "pending" ? null : review.reviewedAt);
				let phase = done.has(i) ? "complete" : page.state === "photo" ? "edit" : page.state === "complete" ? "ready" : page.state;
				if (activity?.operation === "grade" && !done.has(i)) phase = "ready";
				if (activity?.operation === "submit" && !q.response.trim()) phase = "ready";
				if (activity?.operation === "retake") phase = "ready";
				const position = old?.section_id === section ? Number(old.position) : Number(db.prepare("SELECT COALESCE(MAX(position)+1,0) n FROM workbook_questions WHERE section_id=?").get(section).n);
				if (old && old.section_id !== section) db.prepare("DELETE FROM workbook_questions WHERE section_id=? AND question_id=?").run(old.section_id, id);
				db.prepare(`INSERT INTO workbook_questions VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(section_id,question_id) DO UPDATE SET
          number=excluded.number,manual=excluded.manual,skill_hint=excluded.skill_hint,round=excluded.round,phase=excluded.phase`).run(section, id, q.number, position, Number(!!page.assignments?.[i]), q.skillHint ?? null, round, phase);
				const existing = db.prepare(`SELECT d.*,a.attempt_id,a.confirmed,t.status,t.mode,a.display_response,a.judgment,a.first_status,a.first_response,a.corrected_response,a.marking FROM workbook_response_details d
          JOIN answers a ON a.id=d.answer_id JOIN attempts t ON t.id=a.attempt_id WHERE a.question_id=? AND d.active=1 AND t.source='workbook' AND t.owner=?`).all(id, owner);
				if (old && old.section_id !== section) for (const r of existing) moved.add(String(r.attempt_id));
				const current = existing.find((r) => r.round === round);
				if (current && !current.confirmed && current.status !== "graded") drafts.add(String(current.attempt_id));
				const pristineBlank = !q.response.trim() && q.status === "blank" && q.teacher === "none" && !q.responseEvidence;
				if (!activity && pristineBlank && phase !== "draft" && phase !== "review" && (!current || current.status === "graded" && !current.confirmed)) {
					if (current) {
						db.prepare("DELETE FROM answers WHERE id=? AND confirmed=0").run(current.answer_id);
						db.prepare(`DELETE FROM attempts WHERE id=? AND status='graded'
              AND NOT EXISTS(SELECT 1 FROM answers WHERE attempt_id=?)`).run(current.attempt_id, current.attempt_id);
					}
					return;
				}
				page.results.forEach((r, sequence) => {
					if (r.index !== i) return;
					const saved = existing.find((v) => v.round === r.round);
					const answerId = String(saved?.answer_id ?? randomUUID());
					if (!saved?.confirmed) {
						const activityId = activity?.id ?? (saved?.status === "submitted" ? String(saved.attempt_id) : attempt(section, r.round, r.sessionId, r.online, r.at, "graded"));
						storeResponse(db, activityId, answerId, id, position, r.question, r.round, r.sourceId, sequence, r.at);
						db.prepare(`UPDATE attempts SET status='graded',source_session_id=?,submitted_at=?,mode=? WHERE id=?`).run(r.sessionId, r.at, r.online ? "online" : "scan", activityId);
					}
					storeLinks(db, answerId, r);
				});
				if (done.has(i)) return;
				if (!activity && current && old && current.display_response === q.response && current.teacher === q.teacher && current.judgment === (q.status === "unclear" ? "unreadable" : q.status) && current.first_status === (q.responseEvidence?.firstResponseStatus ?? null) && current.first_response === (q.responseEvidence?.firstResponse ?? null) && current.corrected_response === (q.responseEvidence?.correctedResponse ?? null) && current.marking === (q.responseEvidence?.marking ?? null) && old.number === q.number && old.phase === phase) return;
				const online = page.submitted !== null || phase === "draft";
				const status = phase === "review" ? "submitted" : phase === "draft" ? "draft" : page.results.length ? "graded" : "edit";
				const related = page.results.find((r) => r.round === round && !prior[r.index]);
				const target = activity?.id ?? (current && (current.status !== "graded" || phase === "ready") ? String(current.attempt_id) : related && phase === "ready" ? attempt(section, round, related.sessionId, related.online, related.at, "graded") : attempt(section, round, null, online, page.submitted, status));
				if (current && current.attempt_id !== target && current.status === "graded") db.prepare("UPDATE workbook_response_details SET active=0 WHERE answer_id=?").run(current.answer_id);
				const answerId = current && (current.attempt_id === target || current.status !== "graded") ? String(current.answer_id) : randomUUID();
				storeResponse(db, target, answerId, id, position, q, round, page.sourceId, null, page.submitted);
				if (!activity) db.prepare("UPDATE attempts SET status=?,submitted_at=?,mode=? WHERE id=? AND status!='graded'").run(status, page.submitted, online ? "online" : "scan", target);
			});
			for (const id of drafts) db.prepare(`DELETE FROM attempts WHERE id=? AND owner=? AND source='workbook'
        AND status IN ('draft','edit','submitted') AND NOT EXISTS (SELECT 1 FROM answers WHERE attempt_id=?)`).run(id, owner, id);
			for (const id of moved) {
				const destinations = db.prepare(`SELECT DISTINCT q.section_id FROM answers a JOIN workbook_questions q USING(question_id)
          JOIN workbook_sections s ON s.id=q.section_id WHERE a.attempt_id=? AND s.workbook_id=?`).all(id, book.id);
				if (destinations.length === 1) db.prepare(`UPDATE attempts SET workbook_section_id=? WHERE id=? AND owner=? AND source='workbook'`).run(destinations[0].section_id, id, owner);
			}
			return true;
		});
	}
	slots(pageId) {
		return this.db.prepare(`SELECT x.question_index,w.*,q.stem prompt,q.reference_answer reference,q.reviewed_at,s.scope,s.unit_id,s.title
      FROM workbook_scan_slots x JOIN workbook_questions w USING(question_id) JOIN questions q ON q.id=w.question_id
      JOIN workbook_sections s ON s.id=w.section_id JOIN workbook_scans p ON p.id=x.page_id AND p.workbook=s.workbook_id
      WHERE x.page_id=? ORDER BY x.question_index`).all(pageId);
	}
	sectionItems(owner, workbookId, sectionId) {
		const items = this.db.prepare(`SELECT w.*,x.page_id,x.question_index FROM workbook_questions w JOIN workbook_sections s ON s.id=w.section_id
      JOIN workbook_question_sources x ON x.question_id=w.question_id AND x.workbook_id=s.workbook_id
      JOIN workbook_scans p ON p.id=x.page_id WHERE s.id=? AND s.workbook_id=? AND p.owner=? AND p.archived=0 ORDER BY w.position`).all(sectionId, workbookId, owner);
		const materials = materialReader(this.db, owner);
		const pages = /* @__PURE__ */ new Map();
		return items.map((r) => {
			const pageId = String(r.page_id), index = Number(r.question_index);
			if (!pages.has(pageId)) pages.set(pageId, this.page(owner, pageId));
			const page = pages.get(pageId);
			return {
				questionId: String(r.question_id),
				materials: materials(String(r.question_id)),
				pageId,
				index,
				revision: page.revision,
				round: Number(r.round),
				question: page.questions[index],
				phase: r.phase
			};
		});
	}
	page(owner, id) {
		const row = this.db.prepare("SELECT * FROM workbook_scans WHERE owner=? AND id=?").get(owner, id);
		return row && this.project(row);
	}
	pages(owner, workbookId) {
		return workbookTransaction(this.db, () => this.db.prepare(`SELECT * FROM workbook_scans WHERE (? IS NULL OR owner=?)
      AND (? IS NULL OR workbook=?) ORDER BY ${workbookId ? "rowid" : "num"}`).all(owner ?? null, owner ?? null, workbookId ?? null, workbookId ?? null).map((row) => this.project(row)));
	}
	project(p) {
		const db = this.db, id = String(p.id), slots = this.slots(id);
		const photos = db.prepare("SELECT * FROM workbook_photos WHERE page_id=? ORDER BY pos").all(id), key = photos.find((r) => r.is_key);
		const lessons = db.prepare("SELECT lesson_id FROM workbook_scan_lessons WHERE page_id=? ORDER BY pos").all(id).map((r) => String(r.lesson_id));
		const extra = Map.groupBy(db.prepare(`SELECT x.question_index,m.page_id FROM workbook_scan_slots x
      JOIN workbook_question_materials m USING(question_id) WHERE x.page_id=? ORDER BY m.position`).all(id), (r) => r.question_index);
		const targets = Map.groupBy(db.prepare(`SELECT x.question_index,k.name,l.* FROM workbook_scan_slots x JOIN question_knowledge_points l USING(question_id)
      JOIN knowledge_points k ON k.id=l.knowledge_point_id WHERE x.page_id=? ORDER BY l.position`).all(id), (r) => r.question_index);
		const rows = db.prepare(`SELECT x.question_index,a.*,d.*,t.mode,t.source_session_id FROM workbook_scan_slots x JOIN answers a USING(question_id)
      JOIN workbook_response_details d ON d.answer_id=a.id JOIN attempts t ON t.id=a.attempt_id
      WHERE x.page_id=? AND t.owner=? AND t.source='workbook' AND d.active=1 ORDER BY d.sequence`).all(id, p.owner);
		const links = Map.groupBy(db.prepare(`SELECT l.* FROM workbook_scan_slots x JOIN answers a USING(question_id)
      JOIN workbook_response_links l ON l.answer_id=a.id WHERE x.page_id=? ORDER BY l.pos`).all(id), (r) => r.answer_id);
		const scopes = Map.groupBy(db.prepare(`SELECT x.question_index,substr(l.lesson_id,length(w.textbook_id)+2) lesson FROM workbook_scan_slots x
      JOIN workbook_questions q USING(question_id) JOIN workbook_section_lessons l USING(section_id)
      JOIN workbooks w ON w.id=? WHERE x.page_id=? ORDER BY l.position`).all(p.workbook, id), (r) => r.question_index);
		const questionLessons = slots.map((_, i) => (scopes.get(i) ?? []).map((r) => String(r.lesson)));
		const assignments = slots.map((r, i) => r.manual ? readScope(r, questionLessons[i]) : null);
		const rounds = slots.map((r) => Number(r.round)), round = Math.max(0, ...rounds);
		return pageSchema.parse({
			id,
			workbookId: p.workbook,
			number: p.num,
			revision: p.rev,
			title: p.title,
			state: p.state,
			indexHash: p.index_hash,
			round,
			date: p.date,
			submitted: p.submitted,
			archived: !!p.archived,
			lessons,
			...extra.size ? { materialPageIds: slots.map((_, i) => (extra.get(i) ?? []).map((r) => String(r.page_id))) } : {},
			...rounds.some((n) => n !== round) ? { questionRounds: rounds } : {},
			...assignments.some(Boolean) ? { assignments } : {},
			...lessons.length > 1 || questionLessons.some((ids) => ids.join() !== lessons.join()) ? { questionLessons } : {},
			sourceId: photos.find((r) => r.is_source)?.id ?? id,
			...key ? { answerKey: key.id } : {},
			photos: photos.map((r) => ({
				id: r.id,
				sha256: r.sha256,
				mediaType: r.media_type,
				width: r.width,
				height: r.height,
				state: r.state,
				error: r.error,
				requestId: r.request_id,
				...r.session_id === null ? {} : { sessionId: r.session_id },
				...r.started_at === null ? {} : { startedAt: r.started_at },
				...r.provider === null ? {} : { model: {
					provider: r.provider,
					model: r.model
				} }
			})),
			questions: slots.map((q, i) => response(q, rows.find((a) => a.question_index === i && a.round === q.round))),
			attributions: slots.map((q, index) => {
				const reviewedAt = q.reviewed_at, selected = targets.get(index);
				if (reviewedAt === null) return {
					index,
					status: "pending"
				};
				if (!selected) return {
					index,
					status: "no-match",
					reviewedAt
				};
				return {
					index,
					status: "linked",
					reviewedAt,
					targets: selected.map((t) => ({
						knowledgePointId: t.knowledge_point_id,
						name: t.name,
						...t.lesson_id === null ? {} : { lessonId: t.lesson_id },
						...t.concept_id === null ? {} : { conceptId: t.concept_id }
					}))
				};
			}),
			results: rows.filter((a) => a.confirmed).map((a) => readResult(a, links.get(a.id) ?? []))
		});
	}
};
//#endregion
//#region lib/types/student/workbooks/intake-rows.js
const schema$2 = `
  CREATE TABLE workbook_assets(
    id TEXT PRIMARY KEY, workbook TEXT NOT NULL REFERENCES workbooks(id), request TEXT,
    pageId TEXT NOT NULL REFERENCES workbook_scans(id), photoId TEXT NOT NULL, batchId TEXT NOT NULL, captureSeq INTEGER NOT NULL,
    uploadedAt REAL, deviceRequestId TEXT, recaptureId TEXT, sha256 TEXT NOT NULL, role TEXT NOT NULL, derivedFrom TEXT, crop TEXT,
    UNIQUE(workbook,request)
  ) STRICT;
  CREATE INDEX workbook_assets_workbook ON workbook_assets(workbook);
  CREATE TABLE workbook_recaptures(
    id TEXT PRIMARY KEY, workbook TEXT NOT NULL, owner TEXT NOT NULL, pageId TEXT REFERENCES workbook_scans(id),
    kind TEXT NOT NULL, role TEXT NOT NULL, section TEXT NOT NULL, printedPage TEXT NOT NULL, number INTEGER NOT NULL,
    reason TEXT NOT NULL, detail TEXT NOT NULL, createdAt REAL NOT NULL, resolvedAt REAL,
    FOREIGN KEY(workbook,owner) REFERENCES workbooks(id,owner)
  ) STRICT;
  CREATE INDEX workbook_recaptures_owner_workbook ON workbook_recaptures(owner,workbook);
  CREATE TABLE workbook_jobs(
    id TEXT PRIMARY KEY, workbook TEXT NOT NULL, owner TEXT NOT NULL, sessionId TEXT NOT NULL,
    kind TEXT NOT NULL, state TEXT NOT NULL, provider TEXT NOT NULL, model TEXT NOT NULL, indexHash TEXT NOT NULL,
    retryUncertain INTEGER NOT NULL, createdAt REAL NOT NULL, message TEXT NOT NULL,
    FOREIGN KEY(workbook,owner) REFERENCES workbooks(id,owner)
  ) STRICT;
  CREATE INDEX workbook_jobs_owner ON workbook_jobs(owner);
  CREATE TABLE workbook_job_items(
    job TEXT NOT NULL REFERENCES workbook_jobs(id) ON DELETE CASCADE, pos INTEGER NOT NULL,
    pageId TEXT NOT NULL REFERENCES workbook_scans(id), revision INTEGER NOT NULL, phase TEXT NOT NULL, message TEXT NOT NULL,
    PRIMARY KEY(job,pos)
  ) STRICT;
  CREATE TABLE workbook_intake(
    page TEXT PRIMARY KEY REFERENCES workbook_scans(id), rev INTEGER NOT NULL,
    sourceId TEXT NOT NULL, sha256 TEXT, pageRevision INTEGER NOT NULL, indexHash TEXT NOT NULL, approval TEXT NOT NULL,
    transcriptionHash TEXT NOT NULL, repairs INTEGER NOT NULL, message TEXT NOT NULL
  ) STRICT;
  CREATE TABLE workbook_preflight(
    page TEXT PRIMARY KEY REFERENCES workbook_intake(page) ON DELETE CASCADE,
    sha256 TEXT NOT NULL, width INTEGER NOT NULL, height INTEGER NOT NULL, signature TEXT NOT NULL,
    mean REAL NOT NULL, deviation REAL NOT NULL, edge REAL NOT NULL, similarTo TEXT, duplicateOf TEXT
  ) STRICT;
  CREATE TABLE workbook_organization(
    page TEXT PRIMARY KEY REFERENCES workbook_intake(page) ON DELETE CASCADE,
    role TEXT NOT NULL, section TEXT NOT NULL, printedPage TEXT NOT NULL, title TEXT NOT NULL, duplicateOf TEXT,
    handwriting TEXT NOT NULL, marks TEXT NOT NULL, evidence TEXT NOT NULL
  ) STRICT;
  CREATE TABLE workbook_answer_ranges(
    page TEXT NOT NULL REFERENCES workbook_organization(page) ON DELETE CASCADE, pos INTEGER NOT NULL,
    section TEXT NOT NULL, first_page INTEGER NOT NULL, last_page INTEGER NOT NULL, PRIMARY KEY(page,pos)
  ) STRICT;
  CREATE TABLE workbook_intake_lessons(
    page TEXT NOT NULL REFERENCES workbook_organization(page) ON DELETE CASCADE, pos INTEGER NOT NULL,
    lesson_id TEXT NOT NULL, PRIMARY KEY(page,pos)
  ) STRICT;
  CREATE TABLE workbook_intake_issues(
    page TEXT NOT NULL REFERENCES workbook_intake(page) ON DELETE CASCADE, pos INTEGER NOT NULL,
    origin TEXT NOT NULL CHECK(origin IN ('warning','issue','accepted')), issue TEXT NOT NULL, PRIMARY KEY(page,origin,pos)
  ) STRICT;
  CREATE TABLE workbook_reviews(
    page TEXT NOT NULL REFERENCES workbook_intake(page) ON DELETE CASCADE,
    stage TEXT NOT NULL CHECK(stage IN ('organization','transcription')), requestId TEXT NOT NULL, PRIMARY KEY(page,stage)
  ) STRICT;
  CREATE TABLE workbook_review_scores(
    page TEXT NOT NULL, stage TEXT NOT NULL, category TEXT NOT NULL, score REAL NOT NULL CHECK(score BETWEEN 0 AND 1),
    PRIMARY KEY(page,stage,category), FOREIGN KEY(page,stage) REFERENCES workbook_reviews(page,stage) ON DELETE CASCADE
  ) STRICT;
  CREATE TABLE workbook_review_checks(
    page TEXT NOT NULL, stage TEXT NOT NULL, pos INTEGER NOT NULL, criterion TEXT NOT NULL, verdict TEXT NOT NULL,
    originalEvidence TEXT NOT NULL, transcriptionEvidence TEXT NOT NULL, reason TEXT NOT NULL,
    PRIMARY KEY(page,stage,pos), FOREIGN KEY(page,stage) REFERENCES workbook_reviews(page,stage) ON DELETE CASCADE
  ) STRICT;
  CREATE TABLE IF NOT EXISTS workbook_splits(source_page TEXT PRIMARY KEY REFERENCES workbook_scans(id),source_revision INTEGER NOT NULL,left_page TEXT NOT NULL REFERENCES workbook_scans(id),right_page TEXT NOT NULL REFERENCES workbook_scans(id),axis TEXT NOT NULL CHECK(axis IN ('horizontal','vertical'))) STRICT;`;
/** Upload history, scheduling and review receipts are independent of graded attempts. */
var IntakeRows = class {
	db;
	constructor(db) {
		this.db = db;
		const current = () => db.prepare("SELECT 1 FROM pragma_table_info('workbook_intake') WHERE name='pageRevision'").get();
		if (current()) return;
		migrateTables(db, () => {
			if (current()) return;
			const previous = (table) => {
				if (!db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name=?").get(table)) return [];
				const rows = db.prepare(`SELECT * FROM ${table} ORDER BY rowid`).all();
				db.exec(`DROP TABLE ${table}`);
				return rows;
			};
			const assets = previous("workbook_assets"), recaptures = previous("workbook_recaptures");
			const jobs = previous("workbook_jobs"), intake = previous("workbook_intake");
			db.exec(schema$2);
			for (const row of assets) this.asset(assetSchema.parse(JSON.parse(String(row.body))), row.request === null ? null : String(row.request));
			for (const row of recaptures) this.recapture(String(row.owner), workbookRecaptureSchema.parse(JSON.parse(String(row.body))));
			for (const row of jobs) {
				const job = workbookJobSchema.parse(JSON.parse(String(row.body)));
				if (job.owner !== row.owner || job.workbookId !== row.workbook || job.id !== row.id) throw new Error("练习处理任务归属不一致");
				this.job(job);
			}
			for (const row of intake) {
				const record = intakeSchema.parse(JSON.parse(String(row.body)));
				if (row.page !== record.pageId || row.rev !== record.revision) throw new Error("练习整理记录版本不一致");
				this.put(record, 0);
			}
		});
	}
	asset(a, request) {
		this.db.prepare("INSERT INTO workbook_assets VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT DO NOTHING").run(a.id, a.workbookId, request, a.pageId, a.photoId, a.batchId, a.captureSeq, a.uploadedAt, a.deviceRequestId, a.recaptureId ?? null, a.sha256, a.role, a.derivedFrom ?? null, a.crop ?? null);
	}
	requested(workbookId, request) {
		const row = this.db.prepare("SELECT * FROM workbook_assets WHERE workbook=? AND request=?").get(workbookId, request);
		if (!row) return;
		const { workbook, request: _request, ...fields } = row;
		return assetSchema.parse({
			workbookId: workbook,
			...Object.fromEntries(Object.entries(fields).filter(([key, value]) => value !== null || key === "uploadedAt" || key === "deviceRequestId"))
		});
	}
	recapture(owner, r) {
		this.db.prepare("INSERT INTO workbook_recaptures VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)").run(r.id, r.workbookId, owner, r.pageId, r.kind, r.role, r.section, r.printedPage, r.number, r.reason, r.detail, r.createdAt, r.resolvedAt);
	}
	recaptures(owner, workbookId) {
		return (workbookId ? this.db.prepare("SELECT * FROM workbook_recaptures WHERE owner=? AND resolvedAt IS NULL AND workbook=? ORDER BY rowid").all(owner, workbookId) : this.db.prepare("SELECT * FROM workbook_recaptures WHERE owner=? AND resolvedAt IS NULL ORDER BY rowid").all(owner)).map(({ owner: _owner, workbook, ...row }) => workbookRecaptureSchema.parse({
			...row,
			workbookId: workbook
		}));
	}
	job(j) {
		workbookTransaction(this.db, () => {
			this.db.prepare(`INSERT INTO workbook_jobs VALUES(?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET
        sessionId=excluded.sessionId, kind=excluded.kind, state=excluded.state, provider=excluded.provider, model=excluded.model,
        indexHash=excluded.indexHash, retryUncertain=excluded.retryUncertain, createdAt=excluded.createdAt, message=excluded.message`).run(j.id, j.workbookId, j.owner, j.sessionId, j.kind, j.state, j.model.provider, j.model.model, j.indexHash, Number(j.retryUncertain), j.createdAt, j.message);
			this.db.prepare("DELETE FROM workbook_job_items WHERE job=?").run(j.id);
			const insert = this.db.prepare("INSERT INTO workbook_job_items VALUES(?,?,?,?,?,?)");
			j.items.forEach((item, i) => insert.run(j.id, i, item.pageId, item.revision, item.phase, item.message));
		});
	}
	jobs(owner) {
		return workbookTransaction(this.db, () => {
			const items = this.db.prepare("SELECT pageId,revision,phase,message FROM workbook_job_items WHERE job=? ORDER BY pos");
			return this.db.prepare("SELECT * FROM workbook_jobs WHERE owner=? ORDER BY rowid DESC").all(owner).map(({ workbook, provider, model, retryUncertain, ...j }) => workbookJobSchema.parse({
				...j,
				workbookId: workbook,
				model: {
					provider,
					model
				},
				retryUncertain: !!retryUncertain,
				items: items.all(String(j.id))
			}));
		});
	}
	put(record, revision) {
		const db = this.db, page = record.pageId, p = record.preflight, o = record.organization;
		workbookTransaction(db, () => {
			if (revision && !db.prepare("DELETE FROM workbook_intake WHERE page=? AND rev=?").run(page, revision).changes) throw new Error("整理记录已变化，请刷新后重试");
			if (revision && !db.prepare("PRAGMA foreign_keys").get()?.foreign_keys) for (const table of [
				"review_scores",
				"review_checks",
				"reviews",
				"intake_issues",
				"intake_lessons",
				"answer_ranges",
				"organization",
				"preflight"
			]) db.prepare(`DELETE FROM workbook_${table} WHERE page=?`).run(page);
			db.prepare("INSERT INTO workbook_intake VALUES(?,?,?,?,?,?,?,?,?,?)").run(page, record.revision, record.sourceId, record.sha256, record.pageRevision, record.indexHash, record.approval, record.transcriptionHash, record.repairs, record.message);
			if (p) db.prepare("INSERT INTO workbook_preflight VALUES(?,?,?,?,?,?,?,?,?,?)").run(page, p.sha256, p.width, p.height, p.signature, p.mean, p.deviation, p.edge, p.similarTo, p.duplicateOf);
			if (o) {
				db.prepare("INSERT INTO workbook_organization VALUES(?,?,?,?,?,?,?,?,?)").run(page, o.role, o.section, o.printedPage, o.title, o.duplicateOf, o.handwriting, o.marks, o.evidence);
				const range = db.prepare("INSERT INTO workbook_answer_ranges VALUES(?,?,?,?,?)");
				o.answerFor.forEach((r, i) => range.run(page, i, r.section, r.from, r.to));
				const lesson = db.prepare("INSERT INTO workbook_intake_lessons VALUES(?,?,?)");
				o.lessons.forEach((id, i) => lesson.run(page, i, id));
			}
			const issue = db.prepare("INSERT INTO workbook_intake_issues VALUES(?,?,?,?)");
			p?.warnings.forEach((v, i) => issue.run(page, i, "warning", v));
			o?.issues.forEach((v, i) => issue.run(page, i, "issue", v));
			record.acceptedIssues.forEach((v, i) => issue.run(page, i, "accepted", v));
			for (const stage of ["organization", "transcription"]) {
				const review = stage === "organization" ? record.organizationReview : record.transcriptionReview;
				if (!review) continue;
				db.prepare("INSERT INTO workbook_reviews VALUES(?,?,?)").run(page, stage, review.requestId);
				const score = db.prepare("INSERT INTO workbook_review_scores VALUES(?,?,?,?)");
				for (const [name, value] of Object.entries(review.scores)) score.run(page, stage, name, value);
				const check = db.prepare("INSERT INTO workbook_review_checks VALUES(?,?,?,?,?,?,?,?)");
				review.adjudication.forEach((v, i) => check.run(page, stage, i, v.check, v.verdict, v.originalEvidence, v.transcriptionEvidence, v.reason));
			}
		});
	}
	read(scope, id) {
		const db = this.db;
		return workbookTransaction(db, () => {
			const rows = (table, sort = "") => {
				const sql = scope === "page" ? `SELECT * FROM ${table} WHERE page=?` : `SELECT * FROM ${table} WHERE page IN (SELECT id FROM workbook_scans WHERE workbook=?)`;
				return db.prepare(sql + sort).all(id);
			};
			const records = rows("workbook_intake");
			if (!records.length) return [];
			const preflight = Map.groupBy(rows("workbook_preflight"), (r) => r.page), organization = Map.groupBy(rows("workbook_organization"), (r) => r.page);
			const list = (table) => Map.groupBy(rows(table, " ORDER BY page,pos"), (r) => r.page);
			const issues = list("workbook_intake_issues"), lessons = list("workbook_intake_lessons"), ranges = list("workbook_answer_ranges");
			const reviews = Map.groupBy(rows("workbook_reviews"), (r) => r.page), scores = Map.groupBy(rows("workbook_review_scores"), (r) => r.page), checks = list("workbook_review_checks");
			return records.map(({ page, rev, ...record }) => {
				const { page: _p, ...p } = preflight.get(page)?.[0] ?? {}, { page: _o, ...o } = organization.get(page)?.[0] ?? {};
				const flags = (origin) => issues.get(page)?.filter((i) => i.origin === origin).map((i) => i.issue) ?? [];
				const review = (stage) => {
					const row = reviews.get(page)?.find((r) => r.stage === stage);
					return row ? {
						requestId: row.requestId,
						scores: Object.fromEntries(scores.get(page)?.filter((s) => s.stage === stage).map((s) => [s.category, s.score]) ?? []),
						adjudication: checks.get(page)?.filter((c) => c.stage === stage).map(({ page: _page, stage: _stage, pos: _pos, criterion, ...c }) => ({
							check: criterion,
							...c
						})) ?? []
					} : null;
				};
				return intakeSchema.parse({
					...record,
					pageId: page,
					revision: rev,
					acceptedIssues: flags("accepted"),
					preflight: _p ? {
						...p,
						warnings: flags("warning")
					} : null,
					organization: _o ? {
						...o,
						issues: flags("issue"),
						lessons: lessons.get(page)?.map((l) => l.lesson_id) ?? [],
						answerFor: ranges.get(page)?.map((r) => ({
							section: r.section,
							from: r.first_page,
							to: r.last_page
						})) ?? []
					} : null,
					organizationReview: review("organization"),
					transcriptionReview: review("transcription")
				});
			});
		});
	}
};
//#endregion
//#region lib/types/student/workbooks/intake-store.js
/** Intake metadata uses page-local revisions and the existing workspace transaction queue. */
var WorkbookIntakeStore = class {
	db;
	rows;
	records;
	migrated = /* @__PURE__ */ new Set();
	constructor(db, rows) {
		this.db = db;
		this.rows = rows;
		this.records = new IntakeRows(db);
	}
	authorize(owner, workbookId) {
		if (!this.db.prepare("SELECT id FROM workbooks WHERE id=? AND owner=?").get(workbookId, owner)) throw new Error("找不到这本练习册");
	}
	/** Resolve a workbook only through its learner-and-term owner. */
	workbook(owner, workbookId) {
		const row = this.rows.book(owner, workbookId);
		if (!row) throw new Error("找不到这本练习册");
		return row;
	}
	/** Backfill stable capture identities without inventing legacy timestamps or altering page bodies. */
	migrate(owner, workbookId, preloadedPages) {
		this.authorize(owner, workbookId);
		const pages = preloadedPages ?? this.rows.pages(owner, workbookId);
		const cacheKey = `${owner}\0${workbookId}`;
		if (this.migrated.has(cacheKey)) return pages;
		const existingAssets = new Set(this.db.prepare("SELECT id FROM workbook_assets WHERE workbook=?").all(workbookId).map((row) => String(row.id)));
		const existingIntakes = new Set(this.db.prepare("SELECT i.page FROM workbook_intake i JOIN workbook_scans p ON p.id=i.page WHERE p.workbook=?").all(workbookId).map((row) => String(row.page)));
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
			for (const asset of missingAssets) this.records.asset(asset, null);
			for (const page of missingIntakes) if (!this.raw(page.id)) this.put(page, this.fresh(page), 0);
		});
		this.migrated.add(cacheKey);
		return pages;
	}
	/** One request identity cannot be reused for a different upload. */
	requested(owner, workbookId, request) {
		this.authorize(owner, workbookId);
		return this.records.requested(workbookId, request);
	}
	/** Open phone-facing requests are durable until a matching upload is accepted. */
	recaptures(owner, workbookId) {
		if (workbookId) this.authorize(owner, workbookId);
		return this.records.recaptures(owner, workbookId);
	}
	recapture(owner, workbookId, id) {
		const value = this.recaptures(owner, workbookId).find((item) => item.id === id);
		if (!value) throw new Error("找不到补拍任务");
		return value;
	}
	/** Resolve a task only after the exact workbook upload has been retained. */
	resolveRecapture(owner, workbookId, id) {
		this.authorize(owner, workbookId);
		if (!this.db.prepare("UPDATE workbook_recaptures SET resolvedAt=COALESCE(resolvedAt,?) WHERE id=? AND owner=? AND workbook=?").run(Date.now(), id, owner, workbookId).changes) throw new Error("找不到补拍任务");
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
		this.records.asset(asset, null);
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
			this.records.recapture(owner, task);
			open.push(task);
			created.push(task);
		};
		if (reason === "gap") {
			const range = detail.match(/(?:^|:)\s*(\d+)(?:\s*-\s*(\d+))?/u);
			if (!range) throw new Error("缺页任务缺少可识别的页码范围");
			const from = Number(range[1]), to = Number(range[2] ?? range[1]);
			if (to < from || to - from > 100) throw new Error("缺页范围过大，请分段发起补拍");
			const section = detail.split(":", 1)[0]?.trim() || selected[0] && this.get(selected[0]).organization?.section || "main";
			let slot = Math.max(Number(this.db.prepare("SELECT COALESCE(MAX(num),0) AS n FROM workbook_scans WHERE workbook=?").get(workbookId)?.n ?? 0), ...open.map((task) => task.number));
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
		this.records.asset(asset, input.requestId ?? null);
		if (!this.raw(page.id)) this.put(page, this.fresh(page), 0);
	}
	/** Order pages by capture sequence within a batch and upload time across batches. */
	captureOrder(page) {
		const row = this.db.prepare("SELECT rowid, batchId, captureSeq, uploadedAt FROM workbook_assets WHERE workbook=? AND pageId=? AND photoId=? ORDER BY rowid DESC LIMIT 1").get(page.workbookId, page.id, page.sourceId);
		return row ? {
			batchId: String(row.batchId),
			captureSeq: Number(row.captureSeq),
			uploadedAt: row.uploadedAt === null ? null : Number(row.uploadedAt),
			ordinal: Number(row.rowid)
		} : {
			batchId: "",
			captureSeq: page.number,
			uploadedAt: null,
			ordinal: 0
		};
	}
	raw(pageId) {
		return this.records.read("page", pageId)[0];
	}
	fresh(page) {
		return {
			pageId: page.id,
			sourceId: page.sourceId,
			sha256: page.photos.find((photo) => photo.id === page.sourceId)?.sha256 ?? null,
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
		if (!source && page.questions.length) return prior;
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
		this.records.put(next, revision);
		return next;
	}
	/** List only tasks scoped to this learner and term. */
	jobs(owner) {
		return this.records.jobs(owner);
	}
	/** Persist scheduling intent before starting any paid work. */
	saveJob(job) {
		this.authorize(job.owner, job.workbookId);
		const value = workbookJobSchema.parse(job);
		const prior = this.db.prepare("SELECT owner,workbook FROM workbook_jobs WHERE id=?").get(job.id);
		if (prior && (prior.owner !== job.owner || prior.workbook !== job.workbookId)) throw new Error("处理任务编号已被使用");
		this.records.job(value);
		return value;
	}
	/** Bulk-load current intake projections for a list of pages without N+1 queries. */
	getAll(pages) {
		const out = /* @__PURE__ */ new Map();
		if (!pages.length) return out;
		const rawByPage = /* @__PURE__ */ new Map();
		for (const workbookId of new Set(pages.map((page) => page.workbookId))) for (const row of this.records.read("workbook", workbookId)) rawByPage.set(row.pageId, row);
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
		const assetStmt = this.db.prepare("SELECT rowid, pageId, photoId, batchId, captureSeq, uploadedAt FROM workbook_assets WHERE workbook=? ORDER BY rowid ASC");
		for (const workbookId of new Set(pages.map((page) => page.workbookId))) for (const row of assetStmt.all(workbookId)) {
			const asset = {
				...row,
				batchId: String(row.batchId),
				captureSeq: Number(row.captureSeq),
				uploadedAt: row.uploadedAt === null ? null : Number(row.uploadedAt),
				pageId: row.pageId,
				photoId: row.photoId
			};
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
//#region lib/types/student/knowledge/skills.js
/** Check exercise lines separately so a later task cannot hide an earlier skill. */
function pageSkills(subject, text) {
	const skills = /* @__PURE__ */ new Map();
	for (const line of text.split(/\r?\n/u)) {
		const task = line.replace(/^\s*(?:#{1,6}|[-*]|\d+[.、])\s*/u, "");
		const hint = skillHint(subject, task);
		if (hint) skills.set(hint.name, hint);
		if (subject === "math") for (const sum of task.matchAll(/(?<!\d)\d{2}\s*[+＋]\s*\d{2}(?!\d)\s*[=＝]/gu)) {
			const arithmetic = skillHint(subject, sum[0]);
			if (arithmetic) skills.set(arithmetic.name, arithmetic);
		}
	}
	return [...skills.values()];
}
function skillHint(subject, stem, reference = "") {
	const task = stem.trim().slice(-240);
	if (subject === "math") {
		const sum = /^\s*(\d{2})\s*[+＋]\s*(\d{2})\s*[=＝?？\s]*$/u.exec(stem);
		if (sum) return Number(sum[1]) % 10 + Number(sum[2]) % 10 >= 10 ? {
			name: "两位数进位加法",
			matches: /(?<!不)进位加法|加法满十进一/u,
			fallback: /^加减法竖式$/u
		} : {
			name: "两位数不进位加法",
			matches: /不进位.*加法|加法.*不进位/u,
			fallback: /^加减法竖式$/u
		};
		if (/真话|假话|说谎/u.test(task)) return {
			name: "真假推理",
			matches: /真假推理|真假判断|逻辑推理/u,
			extension: true
		};
	}
	if (subject !== "chinese") return;
	if (/加上?标点|填[上写]?标点|标点符号/u.test(task)) return {
		name: "标点符号",
		matches: /标点|问号|感叹号/u
	};
	if (/被字句|(?:句式|改写|改成)[\s\S]*被/u.test(task)) return {
		name: "被字句转换",
		matches: /被字句|主动句与被动句/u
	};
	if (/ABB\s*式/iu.test(task) || /照样子|仿写|词语/u.test(task) && /([\p{Script=Han}])(?!\1)([\p{Script=Han}])\2/u.test(task + " " + reference)) return {
		name: "ABB 式词语",
		matches: /ABB/iu
	};
	if (/古诗[\s\S]*(创作|作者)|诗名[\s\S]*作者/u.test(task)) return {
		name: "古诗与作者",
		matches: /古诗.*作者|诗人.*作品|作者.*诗/u
	};
	if (/大江|大河|江河/u.test(task) && /写一写|列举/u.test(task)) return {
		name: "江河名称",
		matches: /江河名称|河流名称/u,
		extension: true
	};
	if (/看图写词/u.test(task)) return {
		name: "看图写词",
		matches: /看图写词/u,
		fallback: /识字与写字/u
	};
	if (/会.*说些?什么|想象.*说/u.test(task)) return {
		name: "想象人物语言",
		matches: /想象.*语言|补写.*对话|情境.*说话/u
	};
	if (/根据课文内容填空|读短文填空/u.test(task)) return {
		name: "提取文本信息",
		matches: /提取.*信息|提取.*细节|课文内容填空/u
	};
}
//#endregion
//#region lib/types/student/workbooks/workbook-skills.js
/** Restrict suggestions to the section. Explicit reviews may refer to other lessons. */
function workbookChoices(book, lessons) {
	const seen = /* @__PURE__ */ new Set();
	return knowledgeLinks([book]).flatMap((link) => {
		if (!link.lessonId || !link.conceptId || lessons && !lessons.includes(link.lessonId)) return [];
		const key = JSON.stringify([link.lessonId, link.conceptId]);
		const concept = book.index?.concepts.find((c) => c.id === link.conceptId);
		if (!concept || seen.has(key)) return [];
		seen.add(key);
		return [{
			link,
			name: concept.name,
			conceptId: link.conceptId,
			lessonId: link.lessonId
		}];
	});
}
/** Predictions are review drafts, never a source of mastery. */
function proposeAttributions(book, page) {
	const all = workbookChoices(book), subject = book.book.subject;
	const suggestions = page.questions.map((q, index) => {
		const scope = assignedScope(page, index);
		const lessons = scope.kind === "lessons" ? scope.lessons : [];
		const choices = all.filter((choice) => lessons.includes(choice.lessonId));
		const hint = skillHint(subject, q.prompt, q.reference);
		const name = hint?.name ?? q.skillHint;
		const matches = choices.filter((c) => hint ? hint.matches.test(c.name) : name ? conceptName(subject, c.name) === conceptName(subject, name) : c.name.length >= 3 && q.prompt.includes(c.name));
		const candidates = matches.length || !hint?.fallback ? matches : choices.filter((c) => hint.fallback.test(c.name));
		if (candidates.length === 1 && candidates[0].name.length <= 300) {
			const { name, lessonId, conceptId } = candidates[0];
			return {
				index,
				status: "linked",
				targets: [{
					name,
					lessonId,
					conceptId
				}]
			};
		}
		return name ? {
			index,
			status: "linked",
			targets: [{
				name: conceptName(subject, name),
				...lessons.length === 1 ? { lessonId: lessons[0] } : {}
			}]
		} : {
			index,
			status: "pending"
		};
	});
	if (page.indexHash !== book.index?.review.candidateSha256) return suggestions;
	return page.attributions.map((item, index) => {
		if (item.status === "pending") return suggestions[index];
		if (item.status === "no-match") return {
			index,
			status: "no-match"
		};
		return {
			index,
			status: "linked",
			targets: item.targets
		};
	});
}
function bindingLinks(book, page, lessons) {
	const choices = workbookChoices(book), result = /* @__PURE__ */ new Map();
	for (const decision of page.attributions) {
		const { index } = decision;
		if (decision.status !== "linked") {
			const scope = assignedScope(page, index);
			result.set(index, scope.kind === "lessons" ? lessons.filter((link) => link.lessonId && scope.lessons.includes(link.lessonId)) : []);
			continue;
		}
		const links = decision.targets.flatMap((target) => {
			if (target.lessonId && !book.index?.lessons.some((l) => l.id === target.lessonId && !l.supplemental)) throw new Error("请核对练习题号和课文范围");
			if (!target.conceptId) return target.lessonId ? lessons.filter((l) => l.lessonId === target.lessonId) : [];
			const match = choices.find((c) => c.conceptId === target.conceptId && c.lessonId === target.lessonId);
			if (!match || match.link.indexSha256 !== page.indexHash) throw new Error("请重新核对教材知识点");
			return [match.link];
		});
		result.set(index, [...new Map(links.map((l) => [l.conceptId ?? l.lessonId, l])).values()]);
	}
	return result;
}
/** Snapshot all confirmed identities, including those without a textbook source. */
function workbookExamSource(book, page, index, mode, printedPage) {
	const decision = page.attributions[index];
	const targets = book.index && page.indexHash === book.index.review.candidateSha256 && decision?.status === "linked" ? decision.targets : [];
	const choices = targets.length ? workbookChoices(book) : [];
	return {
		concepts: targets.flatMap((target) => {
			const match = choices.find((c) => c.lessonId === target.lessonId && c.conceptId === target.conceptId);
			if (!match) return [];
			const { bookId, pageId, contentSha256 } = match.link;
			return [{
				bookId,
				pageId,
				contentSha256,
				indexSha256: page.indexHash,
				lessonId: match.lessonId,
				conceptId: match.conceptId,
				conceptTitle: match.name
			}];
		}),
		workbookRef: {
			workbookId: page.workbookId,
			pageId: page.id,
			pageNumber: page.number,
			questionIndex: index,
			mode,
			...page.photos.some((photo) => photo.id === page.sourceId) ? { photoId: page.sourceId } : {},
			...printedPage ? { printedPage } : {},
			...targets.length ? { knowledgePointIds: targets.map((t) => t.knowledgePointId) } : {}
		}
	};
}
//#endregion
//#region lib/types/student/workbooks/associations.js
const key = (page, r) => JSON.stringify([
	page.workbookId,
	page.id,
	r.round,
	r.index
]);
function workbookSource(page, r, subject) {
	const decision = page.attributions[r.index];
	return {
		workbookId: page.workbookId,
		pageId: page.id,
		sourceId: r.sourceId,
		round: r.round,
		index: r.index,
		...decision?.status === "no-match" ? { noMatch: true } : {},
		...decision?.status === "linked" ? { points: decision.targets.map((t) => ({
			id: t.knowledgePointId,
			subject,
			name: t.name
		})) } : {}
	};
}
/** Translate the entire scope or leave the page stale. A legacy chapter digest commits to its page set. */
function translatePage(page, book, publication, shared) {
	const next = book.index, previous = publication?.before;
	const mentioned = referencedLessons(page);
	if (!mentioned.length || !page.indexHash || previous && previous.review.candidateSha256 !== page.indexHash) return;
	const lessons = /* @__PURE__ */ new Map();
	for (const id of mentioned) {
		const old = previous?.lessons.find((l) => l.id === id);
		const current = next.lessons.find((l) => !l.supplemental && l.id === id);
		if (publication?.stable && old && current && old.pageIds.some((pid) => current.pageIds.includes(pid))) {
			lessons.set(id, id);
			continue;
		}
		const anchors = shared?.get(JSON.stringify([page.indexHash, id])) ?? page.results.flatMap((r) => r.links.filter((l) => l.lessonId === id));
		if (previous && (!old || old.pageIds.some((pid) => {
			const a = previous.pages.find((p) => p.id === pid), b = next.pages.find((p) => p.id === pid);
			return !a || !b || a.contentSha256 !== b.contentSha256;
		}))) return;
		if (anchors.some((l) => l.bookId !== book.book.id || l.indexSha256 !== page.indexHash || !next.pages.some((p) => p.id === l.pageId && p.contentSha256 === l.contentSha256))) return;
		const matches = next.lessons.filter((l) => !l.supplemental && (old ? old.pageIds.every((pid) => l.pageIds.includes(pid)) : anchors.length ? anchors.every((a) => l.pageIds.includes(a.pageId)) : id === `chapter-${createHash("sha256").update(JSON.stringify([...l.pageIds].sort())).digest("hex").slice(0, 32)}`));
		if (matches.length !== 1) return;
		lessons.set(id, matches[0].id);
	}
	if (new Set(lessons.values()).size !== mentioned.length) return;
	const translate = (ids) => ids.map((id) => lessons.get(id));
	const target = {
		...page,
		lessons: translate(page.lessons),
		indexHash: next.review.candidateSha256
	};
	if (page.assignments) target.assignments = page.assignments.map((scope) => scope?.kind === "lessons" ? {
		...scope,
		lessons: translate(scope.lessons)
	} : scope);
	if (page.questionLessons) target.questionLessons = page.questionLessons.map(translate);
	if (page.attributions.length) {
		target.attributions = [];
		const choices = publication ? workbookChoices(publication.prior) : [];
		for (const decision of page.attributions) {
			if (decision.status !== "linked") {
				target.attributions.push(decision);
				continue;
			}
			const targets = [];
			for (const b of decision.targets) {
				const lessonId = b.lessonId && lessons.get(b.lessonId);
				if (!b.conceptId) {
					if (b.lessonId && !lessonId && !next.lessons.some((l) => l.id === b.lessonId)) return;
					targets.push({
						...b,
						...lessonId ? { lessonId } : {}
					});
					continue;
				}
				const prior = choices.find((c) => c.lessonId === b.lessonId && c.conceptId === b.conceptId);
				const link = prior && publication?.migrate(prior.link);
				if (!link?.conceptId || !link.lessonId || link.indexSha256 !== target.indexHash || lessonId && link.lessonId !== lessonId) return;
				targets.push({
					...b,
					lessonId: link.lessonId,
					conceptId: link.conceptId
				});
			}
			target.attributions.push({
				...decision,
				targets
			});
		}
	}
	return target;
}
function projectResults(book, page, links) {
	const byIndex = bindingLinks(book, page, links);
	return {
		...page,
		results: page.results.map((r) => ({
			...r,
			links: byIndex.get(r.index) ?? links
		}))
	};
}
/** The source is fixed by the unique answer. A reconciliation only refreshes its reviewed links. */
function syncWorkbookMistakes(store, pairs, subject) {
	const rows = new Map(pairs.flatMap(({ before, after }) => after.results.flatMap((r, i) => r.question.status === "wrong" || r.question.status === "partial" ? [[key(after, r), {
		page: after,
		r,
		changed: before !== after,
		reviewChanged: JSON.stringify(before.attributions[r.index]) !== JSON.stringify(after.attributions[r.index]),
		old: before.results[i]?.links ?? []
	}]] : [])));
	if (!rows.size) return;
	for (const { question: q, revision } of store.questionsWithRevision()) {
		const s = q.workbookSource;
		if (!s || !q.confirmed) continue;
		const row = rows.get(JSON.stringify([
			s.workbookId,
			s.pageId,
			s.round,
			s.index
		]));
		if (!row) continue;
		const { page, r, old, changed, reviewChanged } = row;
		const source = workbookSource(page, r, subject);
		if (!changed && JSON.stringify(q.workbookSource) === JSON.stringify(source)) continue;
		const prior = new Set(old.map(mistakeLinkKey));
		const kept = q.links.filter((l) => !prior.has(mistakeLinkKey(l)));
		const additions = kept.some((l) => l.conceptId) ? r.links.filter((l) => l.conceptId) : r.links;
		const links = [...new Map([...kept, ...additions].map((l) => [mistakeLinkKey(l), l])).values()];
		if (links.length > 20) throw new Error("错题关联超过 20 项，请核对后重试");
		const value = mistakeSchema.parse({
			...q,
			workbookSource: source,
			links
		});
		if (!reviewChanged && JSON.stringify(value) === JSON.stringify(q)) continue;
		store.writeSourceInTransaction("question/" + q.id, "workbook-" + randomUUID(), {
			revision,
			value
		}, value);
	}
}
//#endregion
//#region lib/types/student/workbooks/store.js
/** Workbook writes use the same SQLite connection and mistake clock as the knowledge library. */
const hash = (v) => createHash("sha256").update(v).digest("hex");
const stale = () => /* @__PURE__ */ new Error("练习页已更新，请刷新后重试");
const changed = () => /* @__PURE__ */ new Error("教材目录已变化，请重新核对课本关联");
function retainedAttributions(page, questions) {
	return questions.map((question, index) => {
		const previous = page.attributions[index];
		return previous && page.questions[index]?.prompt === question.prompt ? previous : {
			index,
			status: "pending"
		};
	});
}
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
	if (!book.index || page.indexHash !== book.index.review.candidateSha256 || new Set(page.lessons).size !== page.lessons.length) throw changed();
	return referencedLessons(page).map((id) => {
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
	const { id, workbookId, number, title, revision, state, indexHash } = p;
	const lessons = placedLessons(p);
	const counts = (lesson) => {
		const questions = p.questions.filter((_, i) => !lesson || inWorkbookLesson(p, i, lesson));
		const graded = p.results.filter((r) => r.round === questionRound(p, r.index) && (!lesson || inWorkbookLesson(p, r.index, lesson)));
		return {
			total: questions.length,
			done: graded.length,
			wrong: graded.filter((r) => r.question.status === "wrong" || r.question.status === "partial").length,
			written: questions.filter((q) => q.response.trim()).length,
			marked: questions.some((q) => q.teacher !== "none")
		};
	};
	return {
		id,
		workbookId,
		number,
		title,
		revision,
		state,
		lessons,
		indexHash,
		...counts(),
		...p.questionLessons ? { byLesson: Object.fromEntries(lessons.map((l) => [l, counts(l)])) } : {}
	};
}
/** One store per workspace. Owner keys include both learner and term. */
var WorkbookStore = class {
	db;
	mistakes;
	points;
	rows;
	intake;
	constructor(db, mistakes, points, rows) {
		this.db = db;
		this.mistakes = mistakes;
		this.points = points;
		this.rows = rows;
		this.intake = new WorkbookIntakeStore(db, rows);
	}
	/** Upgrade attempts before attaching dependent mistake records. */
	static openRows(db, points) {
		return new WorkbookRows(db, (owner, book, raw) => {
			const current = pageSchema.safeParse(raw);
			if (current.success) return current.data;
			const { bindings, attributions, ...page } = legacyPageSchema.parse(raw);
			const old = new Map(bindings?.map((b) => [b.index, b]));
			if (old.size !== (bindings?.length ?? 0) || [...old.keys()].some((i) => i >= page.questions.length) || attributions && (bindings || attributions.length !== page.questions.length || attributions.some((a, i) => a.index !== i))) throw new Error("旧练习题号与知识点记录不一致");
			return pageSchema.parse({
				...page,
				attributions: page.questions.map((_, index) => {
					const review = attributions?.[index];
					if (review && review.status !== "linked") return review;
					const target = review?.target ?? old.get(index);
					if (!target) return {
						index,
						status: "pending"
					};
					const conceptId = "conceptId" in target ? target.conceptId : void 0;
					const id = "knowledgePointId" in target && target.knowledgePointId || "skillId" in target && target.skillId;
					const point = id ? points.get(owner, id) : points.getOrCreate(owner, book.subject, target.name);
					if (!point || point.subject !== book.subject) throw new Error("无法验证旧知识点归属");
					return {
						index,
						status: "linked",
						reviewedAt: review?.reviewedAt ?? 0,
						targets: [{
							knowledgePointId: point.id,
							name: point.name,
							lessonId: target.lessonId,
							conceptId
						}]
					};
				})
			});
		});
	}
	book(owner, id) {
		const book = this.rows.book(owner, id);
		if (!book) throw new Error("找不到这本练习册");
		return book;
	}
	/** Read-only snapshot of owned workbooks and pages. */
	snapshot(owner) {
		return {
			books: this.rows.books(owner),
			pages: this.rows.pages(owner)
		};
	}
	/** Resolve a source position to its stable question before combining review sources. */
	questionIds(owner) {
		const rows = this.db.prepare(`SELECT x.* FROM workbook_scan_slots x JOIN workbook_scans s ON s.id=x.page_id
      WHERE s.owner=? AND s.archived=0`).all(owner);
		return new Map(rows.map((row) => [String(row.page_id) + "/" + row.question_index, String(row.question_id)]));
	}
	/** Resolve a page only through its owning collection. */
	page(owner, id) {
		const page = this.rows.page(owner, id);
		if (!page) throw new Error("找不到这张练习页");
		return page;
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
		const snapshot = this.snapshot(owner), subjects = new Map(snapshot.books.map((book) => [book.id, book.subject]));
		return snapshot.pages.flatMap((p) => p.results.map((r) => {
			const decision = p.attributions[r.index];
			const ref = decision?.status === "linked" && decision.targets.length === 1 && r.links.length === 1 ? r.links[0] : void 0;
			const subject = subjects.get(p.workbookId);
			const knowledgePoints = decision?.status === "linked" && subject ? decision.targets.map((t) => ({
				id: t.knowledgePointId,
				name: t.name,
				subject
			})) : [];
			return {
				id: "workbook/" + p.id + "/" + r.round + "/" + r.index,
				sessionId: SessionId(r.sessionId),
				at: r.at,
				source: "workbook",
				title: knowledgePoints.map((t) => t.name).join(" · ") || ref?.label || p.title,
				question: r.question.prompt,
				answer: r.question.response,
				feedback: r.question.reference,
				hint: "unknown",
				assessed: true,
				outcome: r.question.status === "correct" ? "correct" : "incorrect",
				recording: false,
				...ref?.conceptId ? { conceptId: ref.conceptId } : {},
				...knowledgePoints.length ? { knowledgePoints } : {},
				...ref?.lessonId && ref.indexSha256 ? { selection: {
					kind: "passage",
					bookId: ref.bookId,
					lessonId: ref.lessonId,
					indexSha256: ref.indexSha256,
					...ref.conceptId ? { practice: { conceptId: ref.conceptId } } : {}
				} } : {}
			};
		}));
	}
	save(page, revision, activity) {
		const next = pageSchema.parse({
			...page,
			revision: revision + 1
		});
		const row = this.db.prepare("SELECT id FROM workbook_scans WHERE workbook=? AND num=?").get(next.workbookId, next.number);
		if (row && row.id !== next.id) throw new Error("页码已存在，请在原页补拍或更换页码");
		if (!this.rows.save(next, revision, activity)) throw stale();
		const owner = this.db.prepare("SELECT owner FROM workbooks WHERE id=?").get(next.workbookId).owner;
		return { page: this.page(String(owner), next.id) };
	}
	editablePage(owner, id, revision) {
		const page = this.page(owner, id);
		if (page.revision !== revision || this.book(owner, page.workbookId).archived) throw stale();
		return page;
	}
	saveLinks(before, target, book) {
		const revised = projectResults(book, target, pageLinks(book, target));
		if (JSON.stringify(revised) === JSON.stringify(before)) return before;
		const after = this.save(revised, before.revision).page;
		const intake = this.intake.get(before);
		if (intake.organization && intake.indexHash === before.indexHash && JSON.stringify(intake.organization.lessons) === JSON.stringify(before.lessons)) this.intake.put(after, {
			...intake,
			indexHash: after.indexHash,
			organization: {
				...intake.organization,
				lessons: after.lessons
			},
			...intake.pageRevision !== before.revision ? { transcriptionReview: null } : {}
		}, intake.revision);
		return after;
	}
	/** Runs inside the same publication transaction as the textbook and mistake index. */
	migrateCatalog(book, prior, migrate, stable = false) {
		const pairs = this.db.prepare("SELECT id, owner FROM workbooks WHERE textbook_id=?").all(book.book.id).flatMap((row) => {
			if (book.book.subject !== "other") this.points.registerTextbookIndex(String(row.owner), book.book.subject, book.index);
			return this.rows.pages(String(row.owner), String(row.id));
		}).flatMap((before) => {
			if (before.indexHash !== prior.index.review.candidateSha256) return [];
			const target = translatePage(before, book, {
				before: prior.index,
				prior,
				migrate,
				stable
			});
			return target ? [{
				before,
				after: this.saveLinks(before, target, book)
			}] : [];
		});
		if (book.book.subject !== "other") syncWorkbookMistakes(this.mistakes, pairs, book.book.subject);
	}
	reconcile(w, book) {
		const all = this.rows.pages(void 0, w.id);
		const shared = /* @__PURE__ */ new Map();
		for (const page of all) for (const r of page.results) for (const link of r.links) {
			const key = JSON.stringify([page.indexHash, link.lessonId]);
			if (!shared.has(key)) shared.set(key, []);
			const anchors = shared.get(key);
			if (!anchors.some((l) => l.pageId === link.pageId && l.contentSha256 === link.contentSha256 && l.indexSha256 === link.indexSha256 && l.bookId === link.bookId)) anchors.push(link);
		}
		let pages = 0, unresolved = 0;
		const pairs = all.flatMap((before) => {
			if (before.workbookId !== w.id || before.archived || !before.indexHash) return [];
			if (before.indexHash === book.index.review.candidateSha256) return [{
				before,
				after: before
			}];
			const target = translatePage(before, book, void 0, shared);
			if (!target) {
				unresolved++;
				return [];
			}
			const after = this.saveLinks(before, target, book);
			pages++;
			return [{
				before,
				after
			}];
		});
		syncWorkbookMistakes(this.mistakes, pairs, w.subject);
		return { reconciled: {
			sources: 0,
			pages,
			unresolved
		} };
	}
	/** Recheck one unreviewed transcription without replacing its source-bound image. */
	repair(owner, id, revision, patch) {
		const page = this.editablePage(owner, id, revision);
		if (page.state !== "edit" || page.results.length) throw stale();
		if (page.questions.length && (page.questions.length !== patch.questions.length || page.questions.some((q, i) => q.number !== patch.questions[i].number))) throw new Error("自动修正不能改变题目数量或顺序");
		page.attributions = retainedAttributions(page, patch.questions);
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
			attributions: retainedAttributions(page, patch.questions),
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
				sections: listSections(this.db, owner),
				units: this.db.prepare(`SELECT DISTINCT u.book_id,u.unit_id,u.title,u.position FROM units u JOIN workbooks w ON w.textbook_id=u.book_id
          WHERE w.owner=? ORDER BY u.position`).all(owner).map((r) => ({
					bookId: String(r.book_id),
					unitId: Number(r.unit_id),
					title: String(r.title)
				})),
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
			this.rows.insert(owner, value);
			if (JSON.stringify(this.book(owner, c.id)) !== JSON.stringify(value)) throw stale();
			return {};
		}
		const p = "pageId" in c ? this.page(owner, c.pageId) : void 0;
		const w = this.book(owner, "workbookId" in c ? c.workbookId : p.workbookId);
		if (c.action === "archive") {
			this.db.prepare("UPDATE workbooks SET archived=? WHERE id=? AND owner=?").run(Number(c.archived), w.id, owner);
			return {};
		}
		if (c.action === "recapture-create") return { recaptures: this.intake.createRecaptures(owner, w.id, c.kind, c.pageIds, c.detail, this.rows.pages(owner).filter((page) => page.workbookId === w.id)) };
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
			const max = Number(this.db.prepare("SELECT COALESCE(MAX(num),0) AS n FROM workbook_scans WHERE workbook=?").get(page.workbookId)?.n ?? 0);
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
					attributions: [],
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
				if (record.preflight && record.sha256) {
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
				if (!record.sha256 || complete(record.preflight) || !page.photos.some((photo) => photo.id === page.sourceId)) continue;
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
		if (c.action === "materials") return workbookTransaction(this.db, () => {
			const slot = this.db.prepare("SELECT question_id FROM workbook_scan_slots WHERE page_id=? AND question_index=?").get(c.pageId, c.index);
			if (!slot || p.archived || !this.db.prepare("UPDATE workbook_scans SET rev=rev+1 WHERE id=? AND rev=? AND owner=?").run(c.pageId, c.revision, owner).changes) throw stale();
			if (new Set(c.pageIds).size !== c.pageIds.length) throw new Error("请移除重复的补充资料");
			this.db.prepare("DELETE FROM workbook_question_materials WHERE question_id=?").run(slot.question_id);
			const insert = this.db.prepare("INSERT INTO workbook_question_materials(question_id,page_id,position) VALUES(?,?,?)");
			c.pageIds.forEach((pageId, position) => insert.run(slot.question_id, pageId, position));
			return { page: this.page(owner, c.pageId) };
		});
		if (c.action === "section" || c.action === "section-work") {
			const items = this.rows.sectionItems(owner, w.id, c.sectionId);
			if (!items.length) throw stale();
			if (c.action === "section") return { sectionItems: items };
			return workbookTransaction(this.db, () => {
				if (items.length !== c.items.length || items.some((item, i) => item.questionId !== c.items[i].questionId || item.revision !== c.items[i].revision)) throw stale();
				const operation = c.operation, retake = operation === "retake", grading = operation === "grade";
				if (items.some((item) => item.phase === "edit") || retake !== items.every((item) => item.phase === "complete") || grading !== items.some((item) => item.phase === "review")) throw stale();
				const active = items.filter((item) => retake || (grading ? item.phase === "review" : item.phase !== "complete"));
				const inputs = new Map(c.items.map((item) => [item.questionId, item]));
				if (operation === "submit" && !active.some((item) => inputs.get(item.questionId).response.trim())) throw new Error("请先填写答案");
				const at = Date.now(), status = grading ? "graded" : operation === "submit" ? "submitted" : "draft";
				const previous = this.db.prepare(`SELECT DISTINCT a.id,a.status,a.submitted_at FROM attempts a JOIN answers r ON r.attempt_id=a.id
          JOIN workbook_response_details d ON d.answer_id=r.id AND d.active=1 JOIN workbook_questions q ON q.question_id=r.question_id AND q.round=d.round
          WHERE a.owner=? AND a.source='workbook' AND a.workbook_section_id=? AND q.section_id=? AND a.status IN ('draft','submitted')`).all(owner, c.sectionId, c.sectionId);
				const reuse = !retake && previous.length === 1 ? previous[0] : void 0;
				const submitted = grading ? Number(reuse?.submitted_at ?? at) : operation === "submit" ? at : null;
				const activityId = reuse ? String(reuse.id) : beginActivity(this.db, owner, c.sectionId, session, "online", status, at, "");
				this.db.prepare("UPDATE attempts SET status=?,submitted_at=?,source_session_id=? WHERE id=?").run(status, submitted, session, activityId);
				const batches = [];
				for (const [pageId, group] of Map.groupBy(active, (item) => item.pageId)) {
					const page = this.editablePage(owner, pageId, group[0].revision);
					const links = pageLinks(book, page), byIndex = bindingLinks(book, page, links);
					const wrong = [];
					page.questionRounds = page.questions.map((_, i) => questionRound(page, i));
					for (const item of group) {
						const input = inputs.get(item.questionId), q = page.questions[item.index];
						if (grading) {
							if (input.response !== q.response || !input.judgment || !q.response.trim()) throw new Error("请核对每道已作答的题目");
							q.status = input.judgment;
							const result = {
								index: item.index,
								round: item.round,
								question: q,
								sessionId: session,
								sourceId: page.sourceId,
								online: true,
								at: submitted,
								links: byIndex.get(item.index) ?? links
							};
							page.results.push(result);
							if (q.status === "wrong" || q.status === "partial") wrong.push(result);
						} else {
							if (retake) page.questionRounds[item.index] = item.round + 1;
							delete q.responseEvidence;
							q.teacher = "none";
							q.response = retake ? "" : input.response;
							q.status = q.response.trim() ? "pending" : "blank";
						}
					}
					page.state = settled(page).size === page.questions.length ? "complete" : operation === "submit" ? "review" : operation === "draft" ? "draft" : "ready";
					page.submitted = operation === "submit" ? at : null;
					const saved = this.save(page, page.revision, {
						id: activityId,
						operation,
						session,
						indices: new Set(group.map((item) => item.index))
					}).page;
					if (wrong.length) batches.push({
						page: saved,
						wrong
					});
				}
				for (const { page, wrong } of batches) this.writeMistakes(w, page, wrong);
				return { sectionItems: this.rows.sectionItems(owner, w.id, c.sectionId) };
			});
		}
		if (c.action === "reconcile") {
			if (c.indexHash !== book.index.review.candidateSha256) throw changed();
			return runImmediateTransaction(this.db, () => this.reconcile(w, book));
		}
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
			const existing = this.db.prepare("SELECT id FROM workbook_scans WHERE workbook=? AND num=?").get(w.id, c.number);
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
				attributions: [],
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
		if (c.action === "assign") {
			if (p.archived || c.assignments.length !== p.questions.length || c.indexHash !== book.index.review.candidateSha256) throw stale();
			return workbookTransaction(this.db, () => {
				const target = {
					...p,
					assignments: c.assignments,
					indexHash: c.indexHash
				};
				const after = this.save(projectResults(book, target, pageLinks(book, target)), p.revision).page;
				syncWorkbookMistakes(this.mistakes, [{
					before: p,
					after
				}], w.subject);
				return { page: after };
			});
		}
		if (c.action === "review-skills") {
			if (p.archived || !p.questions.length || p.state === "photo" || p.state === "draft") throw stale();
			if (c.attributions.length !== p.questions.length || c.attributions.some((item, index) => item.index !== index)) throw new Error("请为每道题保留一个核对状态");
			return runImmediateTransaction(this.db, () => {
				if (book.index.review.candidateSha256 !== c.indexHash) throw changed();
				this.points.registerTextbookIndex(owner, w.subject, book.index);
				const reviewedAt = Date.now();
				const attributions = c.attributions.map((item) => {
					if (item.status === "pending") return item;
					const previous = p.attributions[item.index];
					if (item.status === "no-match") return previous?.status === "no-match" ? previous : {
						...item,
						reviewedAt
					};
					const targets = item.targets.map((t) => {
						const concept = t.conceptId && book.index.concepts.find((c) => c.id === t.conceptId && c.sources.some((s) => s.lessonId === t.lessonId));
						if (t.conceptId && (!concept || concept.name !== t.name && !t.knowledgePointId)) throw changed();
						const source = concept ? this.points.textbookPoint(owner, w.bookId, concept.id) ?? this.points.getOrCreate(owner, w.subject, concept.name).id : void 0;
						if (source && t.knowledgePointId && source !== t.knowledgePointId) throw changed();
						const id = source ?? t.knowledgePointId;
						const point = id ? this.points.get(owner, id) : this.points.getOrCreate(owner, w.subject, t.name);
						if (!point || point.subject !== w.subject || id && point.name !== t.name && !book.index.concepts.some((v) => v.id === t.conceptId && v.name === t.name)) throw changed();
						return {
							...t,
							knowledgePointId: point.id,
							name: point.name
						};
					});
					if (new Set(targets.map((t) => t.knowledgePointId)).size !== targets.length) throw new Error("请勿重复关联同一知识点");
					if (previous?.status === "linked" && JSON.stringify(previous.targets) === JSON.stringify(targets)) return previous;
					return {
						index: item.index,
						status: "linked",
						reviewedAt,
						targets
					};
				});
				const page = this.saveLinks(p, {
					...p,
					lessons: c.lessons,
					indexHash: c.indexHash,
					attributions
				}, book);
				syncWorkbookMistakes(this.mistakes, [{
					before: p,
					after: page
				}], w.subject);
				return { page };
			});
		}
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
			delete p.questionRounds;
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
			const scopeChanged = p.indexHash !== c.indexHash || JSON.stringify(p.lessons) !== JSON.stringify(c.lessons);
			if (p.results.length && scopeChanged) throw new Error("已有作答，请在逐题知识点核对中调整课文");
			p.attributions = retainedAttributions(p, c.questions);
			Object.assign(p, {
				lessons: c.lessons,
				indexHash: c.indexHash,
				number: c.number,
				questions: c.questions,
				title: c.title,
				date: c.date
			});
			const links = pageLinks(book, p);
			const byIndex = bindingLinks(book, p, links);
			if (!c.confirm) {
				if (p.state !== "review") p.state = "edit";
			} else {
				if (c.questions.some((q) => !q.prompt.trim() || q.status === "unclear" || q.status === "pending" || q.status === "blank" !== !q.response.trim())) throw new Error("请核对题干、作答和判定，空白题保留为未做");
				const fresh = c.questions.flatMap((question, index) => done.has(index) || question.status === "blank" ? [] : [{
					index,
					question,
					sessionId: session,
					links: byIndex.get(index) ?? links,
					sourceId: p.sourceId,
					round: questionRound(p, index),
					online: p.submitted !== null,
					at: p.submitted ?? (c.date ? Date.parse(c.date + "T12:00:00") : null)
				}]);
				p.results.push(...fresh);
				p.state = settled(p).size === p.questions.length ? "complete" : "ready";
				p.submitted = null;
				const wrong = fresh.filter((v) => v.question.status === "wrong" || v.question.status === "partial");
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
		const original = await this.image(p, p.sourceId).catch(() => void 0);
		const photo = original && await this.mistakes.retainPhoto(photoId, original.bytes, id).catch(() => void 0);
		return workbookTransaction(this.db, () => {
			const saved = this.save(p, p.revision);
			this.writeMistakes(w, p, wrong, id, photo);
			return saved;
		});
	}
	writeMistakes(w, p, wrong, id = randomUUID(), photo) {
		const batch = captureSchema.parse({
			id,
			title: w.title + " · 第 " + p.number + " 页",
			subject: w.subject,
			date: wrong[0].online ? "" : p.date,
			closed: true,
			pages: photo ? [{
				...photo,
				state: "ready"
			}] : []
		});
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
				workbookSource: workbookSource(p, row, w.subject),
				number: q.number,
				stem: q.prompt,
				answer: q.response,
				...q.responseEvidence ? { responseEvidence: q.responseEvidence } : {},
				reference: q.reference,
				note: batch.title,
				judgment: q.status,
				grading: q.teacher === "wrong" ? "teacher" : "parent",
				confirmed: true,
				regions: photo ? [{
					pageId: photo.id,
					x: 0,
					y: 0,
					width: 1,
					height: 1
				}] : [],
				links: row.links
			});
			this.mistakes.writeSourceInTransaction("question/" + m.id, "workbook-" + id, m, m);
		}
	}
};
//#endregion
//#region lib/types/student/records/textbook-tables.js
/** Canonical textbook and lesson constraints for both fresh stores and upgraded workspaces. */
const textbookTable = `CREATE TABLE textbooks (
  book_id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  subject_id TEXT NOT NULL REFERENCES subjects(id),
  grade INTEGER,
  semester TEXT,
  edition TEXT,
  expected_pages INTEGER CHECK (expected_pages > 0),
  directory_revision INTEGER NOT NULL DEFAULT 0 CHECK (directory_revision >= 0),
  directory_hash TEXT CHECK (directory_hash IS NULL OR (length(directory_hash) = 64 AND directory_hash NOT GLOB '*[^0-9a-f]*')),
  row_revision INTEGER NOT NULL DEFAULT 1 CHECK (row_revision > 0),
  archived_at INTEGER,
  created_at INTEGER NOT NULL CHECK (created_at >= 0),
  enabled INTEGER CHECK(enabled IN (0,1)),
  confirmed_at INTEGER,
  CHECK ((directory_revision = 0 AND directory_hash IS NULL) OR (directory_revision > 0 AND directory_hash IS NOT NULL))
) STRICT;`;
const lessonTables = `CREATE TABLE IF NOT EXISTS units (
  unit_id INTEGER PRIMARY KEY, book_id TEXT NOT NULL REFERENCES textbooks(book_id), title TEXT NOT NULL,
  position INTEGER NOT NULL, UNIQUE(book_id,title), UNIQUE(book_id,unit_id)
) STRICT;

CREATE TABLE lessons (
  chapter_id TEXT PRIMARY KEY,
  book_id TEXT NOT NULL REFERENCES textbooks,
  title TEXT NOT NULL,
  unit_id INTEGER NOT NULL,
  position INTEGER NOT NULL CHECK (position > 0),
  supplemental INTEGER NOT NULL DEFAULT 0 CHECK (supplemental IN (0, 1)),
  retired_at INTEGER,
  UNIQUE (book_id, chapter_id),
  FOREIGN KEY(book_id,unit_id) REFERENCES units(book_id,unit_id)
) STRICT;`;
//#endregion
//#region lib/types/student/records/upgrade.js
const unused = [
	"learning_delivery",
	"learning_activities",
	"learning_dismissals",
	"learning_assets",
	"assessments",
	"responses",
	"source_records",
	"source_sessions",
	"study_attempts",
	"question_sources",
	"course_questions",
	"course_chapters",
	"courses"
];
/** The pre-OpenMAIC schema was never populated by the interactive client. Refuse to discard nonempty records. */
function dropUnusedTables(db) {
	db.exec("DROP VIEW IF EXISTS study_results; DROP VIEW IF EXISTS attempt_question_results");
	const exists = db.prepare("SELECT 1 FROM sqlite_schema WHERE name=? AND type='table'");
	for (const name of unused) {
		if (!exists.get(name)) continue;
		if (db.prepare(`SELECT 1 FROM ${name} LIMIT 1`).get()) throw new Error(`Cannot discard legacy course data in ${name}`);
		db.exec(`DROP TABLE ${name}`);
	}
}
/** Caller rolls back every module if any decoder, integrity check or constraint fails. */
function beginWorkspace(db) {
	const version = () => Number(db.prepare("PRAGMA user_version").get().user_version);
	const before = version();
	if (![
		0,
		2,
		3,
		4,
		5,
		6
	].includes(before)) throw new Error("Student requires an empty database or version 2, 3, 4 or 5 for upgrade, or version 6. The existing database is unchanged.");
	db.exec("PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;");
	db.exec(before > 0 && before < 6 ? "PRAGMA foreign_keys=OFF" : "PRAGMA foreign_keys=ON");
	db.exec("BEGIN IMMEDIATE");
	const current = version();
	if (before !== current && current !== 6) throw new Error("Student records changed while opening the workspace. Please retry.");
	if (current === 0) {
		const source = fileURLToPath(new URL("./schema.sql", import.meta.url)), bundled = fileURLToPath(new URL("../schema.sql", import.meta.url));
		db.exec(readFileSync(existsSync(source) ? source : bundled, "utf8"));
		db.exec(textbookTable + lessonTables);
	}
	const upgrading = current > 0 && current < 5;
	const references = upgrading ? legacyReferences(db) : [];
	if (upgrading || current === 5) dropUnusedTables(db);
	if (upgrading) {
		db.exec(`ALTER TABLE books RENAME TO textbooks; ALTER TABLE textbooks RENAME COLUMN subject TO subject_id;
      ALTER TABLE chapters RENAME TO lessons`);
		if (db.prepare("SELECT 1 FROM sqlite_schema WHERE name='textbook_units'").get()) db.exec("ALTER TABLE textbook_units RENAME TO units");
		ensureDirectories(db);
		ensureTextbookMetadata(db);
		db.exec(`CREATE TEMP TABLE old_books AS SELECT * FROM textbooks; CREATE TEMP TABLE old_lessons AS SELECT * FROM lessons;
      DROP TABLE lessons; DROP TABLE textbooks; ${textbookTable} ${lessonTables}
      INSERT INTO textbooks(book_id,title,subject_id,edition,expected_pages,directory_revision,directory_hash,row_revision,archived_at,created_at,enabled,confirmed_at)
        SELECT book_id,title,subject_id,edition,expected_pages,directory_revision,directory_hash,row_revision,archived_at,created_at,enabled,confirmed_at FROM old_books;
      INSERT INTO lessons(chapter_id,book_id,title,unit_id,position,supplemental,retired_at)
        SELECT chapter_id,book_id,title,unit_id,position,supplemental,retired_at FROM old_lessons;
      DROP TABLE temp.old_books; DROP TABLE temp.old_lessons;`);
	}
	ensureLearningCore(db);
	return {
		upgrading,
		references,
		initialized: current !== 6
	};
}
function finishWorkspace(db, initialized) {
	if (initialized) {
		const broken = db.prepare("PRAGMA foreign_key_check").get();
		if (broken) throw new Error(`Invalid reference from ${broken.table} row ${broken.rowid} to ${broken.parent}`);
		if (db.prepare("PRAGMA integrity_check").get()?.integrity_check !== "ok") throw new Error("Student database integrity check failed.");
		db.exec("PRAGMA user_version=6");
	}
	db.exec("COMMIT; PRAGMA foreign_keys=ON");
}
//#endregion
//#region lib/types/student/mistakes/legacy.js
var PreviousMistakes = class {
	db;
	constructor(db) {
		this.db = db;
	}
	read(key) {
		const db = this.db;
		if (key.startsWith("batch/")) {
			const row = db.prepare("SELECT * FROM mistake_batches WHERE key=?").get(key);
			const pages = db.prepare("SELECT * FROM mistake_photos WHERE batch=? ORDER BY pos").all(row.id).map((p) => ({
				id: p.id,
				sha256: p.sha256,
				mediaType: p.mediaType,
				width: p.width,
				height: p.height,
				state: p.state,
				error: p.error,
				requestId: p.requestId,
				...p.sessionId !== null && { sessionId: p.sessionId },
				...p.startedAt !== null && { startedAt: p.startedAt },
				...p.provider !== null && { model: {
					provider: p.provider,
					model: p.model
				} }
			}));
			return captureSchema.parse({
				id: row.id,
				title: row.title,
				subject: row.subject,
				date: row.date,
				closed: !!row.closed,
				...row.school_paper && { schoolPaper: true },
				pages
			});
		}
		const row = db.prepare("SELECT * FROM mistake_questions WHERE key=?").get(key);
		const id = String(row.id);
		const responses = new Map(db.prepare("SELECT * FROM mistake_responses WHERE id=?").all(id).map((r) => [r.part, {
			firstResponseStatus: r.firstResponseStatus,
			firstResponse: r.firstResponse,
			correctedResponse: r.correctedResponse,
			...r.marking !== null && { marking: r.marking }
		}]));
		const parts = db.prepare("SELECT * FROM mistake_parts WHERE id=? ORDER BY pos").all(id).map((p) => ({
			prompt: p.prompt,
			answer: p.answer,
			reference: p.reference,
			judgment: p.judgment,
			...responses.has(p.pos) && { responseEvidence: responses.get(p.pos) }
		}));
		const school = db.prepare("SELECT paperId,questionId,pageId FROM mistake_school_sources WHERE id=?").get(id);
		const exam = db.prepare("SELECT paperId,versionId,attemptId,questionId FROM mistake_exam_sources WHERE id=?").get(id);
		const workbook = db.prepare("SELECT * FROM mistake_workbook_attempts WHERE id=?").get(id);
		const links = db.prepare("SELECT * FROM mistake_links WHERE id=? ORDER BY pos").all(id).map((l) => ({
			bookId: l.bookId,
			pageId: l.pageId,
			contentSha256: l.contentSha256,
			label: l.label,
			...l.lessonId !== null && { lessonId: l.lessonId },
			...l.conceptId !== null && { conceptId: l.conceptId },
			...l.indexSha256 !== null && { indexSha256: l.indexSha256 }
		}));
		return mistakeSchema.parse({
			id,
			batchId: row.batchId,
			number: row.number,
			stem: row.stem,
			answer: row.answer,
			reference: row.reference,
			note: row.note,
			judgment: row.judgment,
			grading: row.grading,
			confirmed: !!row.confirmed,
			links,
			...parts.length && { parts },
			...responses.has(-1) && { responseEvidence: responses.get(-1) },
			...school && { schoolSource: school },
			...workbook && { workbookSource: this.attempt(id) },
			...exam && { examSource: {
				...exam,
				photos: db.prepare("SELECT photo FROM mistake_exam_photos WHERE id=? ORDER BY pos").all(id).map((r) => r.photo)
			} },
			regions: db.prepare("SELECT pageId,x,y,width,height FROM mistake_regions WHERE id=? ORDER BY pos").all(id),
			errorTags: db.prepare("SELECT tag FROM mistake_tags WHERE id=? ORDER BY pos").all(id).map((r) => r.tag)
		});
	}
	attempt(id) {
		const source = this.db.prepare(`SELECT p.workbook AS workbookId, p.id AS pageId, coalesce(a.source_id,p.id) AS sourceId,
      a.round, a.question_index AS 'index', q.reviewed_at FROM mistake_workbook_attempts m
      JOIN workbook_attempts a USING(page_id,question_index,round) JOIN workbook_pages p ON p.id=a.page_id JOIN workbook_questions q ON q.page_id=a.page_id AND q.pos=a.question_index WHERE m.id=?`).get(id);
		const points = this.db.prepare(`SELECT k.id,k.name,k.subject FROM mistake_workbook_attempts m
      JOIN workbook_question_knowledge_points q USING(page_id,question_index) JOIN knowledge_points k ON k.id=q.knowledge_point_id
      WHERE m.id=? ORDER BY q.pos`).all(id);
		const { reviewed_at, ...ref } = source;
		return {
			...ref,
			...points.length ? { points } : reviewed_at !== null ? { noMatch: true } : {}
		};
	}
};
/** Restore a workbook link only for one unique, closed source batch and one incorrect occurrence.
* A photo can corroborate an edited transcription, but it is not part of the link identity. */
function restoreWorkbookLinks(rows, snapshot) {
	const captures = new Map(rows.flatMap(({ value }) => value && "pages" in value ? [[value.id, value]] : []));
	const books = new Map(snapshot.books.map((w) => [w.id, w]));
	const printed = (s) => s.normalize("NFKC").replace(/\s+/gu, "");
	const sources = snapshot.pages.flatMap((p) => {
		const book = books.get(p.workbookId);
		return p.results.filter((r) => r.question.status === "wrong").map((r) => ({
			p,
			r,
			book,
			title: `${book.title} · 第 ${p.number} 页`,
			source: workbookSource(p, r, book.subject)
		}));
	});
	const key = (s) => JSON.stringify([
		s.workbookId,
		s.pageId,
		s.index,
		s.round
	]);
	const matches = /* @__PURE__ */ new Map();
	for (const { value: q } of rows) {
		if (!q || !("stem" in q) || !q.confirmed || q.examSource || q.schoolSource) continue;
		const batch = captures.get(q.batchId);
		if (!batch?.closed || batch.schoolPaper) continue;
		const found = sources.filter(({ p, r, book, title, source }) => {
			if (q.workbookSource) return key(q.workbookSource) === key(source);
			if (batch.subject !== book.subject || title !== batch.title || printed(q.number) !== printed(r.question.number)) return false;
			return q.note.split("\n", 1)[0] === title && batch.pages.some((photo) => p.photos.some((src) => src.sha256 === photo.sha256)) || printed(q.stem) === printed(r.question.prompt) && printed(q.answer) === printed(r.question.response);
		});
		if (found.length !== 1) continue;
		const id = key(found[0].source);
		const prior = matches.get(id) ?? [];
		prior.push(q);
		matches.set(id, prior);
	}
	for (const { source } of sources) {
		const match = matches.get(key(source));
		if (match?.length === 1) match[0].workbookSource ??= source;
	}
}
/** Hold projections only in process memory until all source answers have been migrated. */
function stageMistakes(db) {
	const present = (table) => !!db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name=?").get(table);
	if (!present("mistake_current")) return;
	const previous = new PreviousMistakes(db);
	const entries = db.prepare("SELECT * FROM mistake_current ORDER BY rowid").all().map((row) => {
		const key = String(row.key);
		let value = null;
		if ("body" in row) {
			if (row.body !== null) {
				const raw = JSON.parse(String(row.body));
				if (raw.workbookSource) delete raw.workbookSource.skill;
				value = key.startsWith("batch/") ? captureSchema.parse(raw) : mistakeSchema.parse(raw);
			}
		} else if (!row.deleted) value = previous.read(key);
		if (value && key !== ("pages" in value ? "batch/" : "question/") + value.id) throw new Error("旧错题编号与内容不一致");
		return {
			key,
			revision: Number(row.revision),
			operation: String(row.operation_id),
			digest: String(row.operation_hash),
			value
		};
	});
	const revisions = present("mistake_link_revisions") ? db.prepare("SELECT * FROM mistake_link_revisions").all() : [];
	for (const table of [
		"link_revisions",
		"links",
		"regions",
		"tags",
		"responses",
		"parts",
		"exam_photos",
		"exam_sources",
		"school_sources",
		"workbook_attempts",
		"questions",
		"photos",
		"batches",
		"current"
	]) db.exec(`DROP TABLE IF EXISTS mistake_${table}`);
	db.exec("CREATE TEMP TABLE legacy_mistake_questions(id TEXT PRIMARY KEY,question_id TEXT NOT NULL)");
	return {
		prepare(data, owner, store) {
			restoreWorkbookLinks(entries, store.snapshot(owner));
			const insert = db.prepare("INSERT INTO mistake_current(key,owner,revision,operation_id,operation_hash,deleted) VALUES(?,?,?,?,?,?)");
			const question = db.prepare("INSERT INTO legacy_mistake_questions VALUES(?,?)");
			for (const { key, value, revision, operation, digest } of entries) {
				if (!value || "pages" in value) {
					insert.run(key, owner, revision, operation, digest, Number(!value));
					if (value) data.save(key, value);
					continue;
				}
				const s = value.workbookSource;
				if (s) {
					const row = db.prepare(`SELECT a.question_id FROM workbook_answer_sources w JOIN answers a ON a.id=w.answer_id
            WHERE w.workbook_id=? AND w.page_id=? AND w.question_index=? AND w.round=?`).get(s.workbookId, s.pageId, s.index, s.round);
					if (!row) throw new Error("旧错题缺少对应练习作答");
					question.run(value.id, row.question_id);
				} else if (!value.schoolSource && !value.examSource) {
					const id = randomUUID();
					question.run(value.id, id);
					data.seedStandalone(value, id);
				}
			}
		},
		translate(migrate) {
			for (const { value } of entries) if (value && "stem" in value) value.links = value.links.map(migrate);
		},
		finish(data, owner) {
			const insert = db.prepare("INSERT INTO mistake_current(key,owner,revision,operation_id,operation_hash,deleted) VALUES(?,?,?,?,?,0)");
			for (const { key, value, revision, operation, digest } of entries) {
				if (!value || !("stem" in value)) continue;
				insert.run(key, owner, revision, operation, digest);
				data.save(key, value);
			}
			const add = db.prepare("INSERT INTO mistake_link_revisions VALUES(?,?,?)");
			for (const row of revisions) {
				const history = "prior_json" in row ? JSON.parse(String(row.prior_json)) : [row.previous];
				for (const revision of history) add.run(row.key, row.current_revision, revision);
			}
			db.exec("DROP TABLE temp.legacy_mistake_questions");
		}
	};
}
//#endregion
//#region lib/types/student/records/evidence.js
const records = `SELECT a.*,t.owner,t.source,t.source_session_id,t.mode,t.attempt_code,t.paper_id,t.actual_date,t.submitted_at,
  coalesce(q.subject_id,p.subject_id) subject_id,coalesce(d.original_prompt,c.stem,q.stem,a.number) stem,
  coalesce(d.original_reference,c.reference_answer,q.reference_answer) reference,
  coalesce(p.title,s.title,b.title,q.stem) title, x.page_id,x.question_index,d.round,
  pc.request_id practice, cr.course_id,cr.response_id, om.id original,mc.revision original_revision, m.status consolidation
  FROM answers a JOIN attempts t ON t.id=a.attempt_id LEFT JOIN questions q ON q.id=a.question_id AND q.owner=t.owner
  LEFT JOIN question_amendments c ON c.question_id=q.id
  LEFT JOIN workbook_response_details d ON d.answer_id=a.id LEFT JOIN workbook_scan_slots x ON x.question_id=q.id
  LEFT JOIN workbook_sections s ON s.id=t.workbook_section_id
  LEFT JOIN papers p ON p.id=t.paper_id
  LEFT JOIN practice_context pc ON pc.attempt_id=t.id LEFT JOIN classroom_responses cr ON cr.answer_id=a.id
  LEFT JOIN review_activities ra ON ra.answer_id=a.id LEFT JOIN mistakes om ON om.answer_id=ra.original_answer_id AND om.status<>'revoked'
  LEFT JOIN mistake_current mc ON mc.key=om.key LEFT JOIN mistakes m ON m.answer_id=a.id AND m.status<>'revoked'
  LEFT JOIN mistake_batches b ON b.id=m.batch_id
  WHERE t.owner=? AND ((a.confirmed=1 AND a.judgment IN ('wrong','partial','correct'))
    OR (a.judgment='unknown' AND (pc.attempt_id IS NOT NULL OR cr.answer_id IS NOT NULL)))`;
function evidenceId(r) {
	if (r.course_id) return `course/${r.course_id}/${r.response_id}`;
	if (r.practice) return "practice/" + r.practice;
	if (r.source === "generated" || r.attempt_code) return `exam/${r.attempt_id}/${r.slot}`;
	if (r.source === "workbook" && r.page_id != null) return `workbook/${r.page_id}/${r.round}/${r.question_index}`;
	return "answer/" + r.id;
}
function pointsForQuestions(db, owner) {
	const points = /* @__PURE__ */ new Map();
	for (const row of db.prepare(`SELECT p.question_id,k.id,k.name,k.subject_id subject FROM question_knowledge_points p
    JOIN knowledge_points k ON k.id=p.knowledge_point_id WHERE k.owner=? ORDER BY p.question_id,p.position`).all(owner)) {
		const id = String(row.question_id), list = points.get(id) ?? [];
		list.push(knowledgePointSchema.parse({
			id: row.id,
			name: row.name,
			subject: row.subject
		}));
		points.set(id, list);
	}
	return points;
}
/** Navigation contexts preserve the existing selection and reward IDs, never the grade or attribution. */
function recordEvidence(db, owner, session, contexts) {
	const context = new Map(contexts.map((item) => [item.id, item])), points = pointsForQuestions(db, owner);
	const rows = [];
	for (const r of db.prepare(records).all(owner)) {
		const id = evidenceId(r), meta = context.get(id), questionId = String(r.question_id);
		const linked = points.get(questionId);
		const source = meta?.source ?? (r.source === "workbook" || r.source === "school" || r.source === "standalone" ? r.source : "practice");
		const row = {
			...meta,
			id,
			answerId: String(r.id),
			...r.question_id != null && { questionId },
			attemptId: String(r.attempt_id),
			subject: String(r.subject_id),
			activity: String(r.source),
			source,
			sessionId: r.source_session_id ? SessionId(String(r.source_session_id)) : session,
			...r.source_session_id ? {} : { workspaceRecord: true },
			at: meta ? meta.at : r.answered_at === null ? null : Number(r.answered_at),
			title: linked?.map((p) => p.name).join(" · ") || meta?.title || String(r.title),
			question: meta?.question ?? String(r.stem),
			answer: r.course_id ? meta?.answer ?? "" : String(r.response ?? ""),
			feedback: String(r.feedback ?? r.reference ?? ""),
			recording: !!meta?.recording,
			outcome: r.judgment === "correct" ? "correct" : r.judgment === "unknown" ? "unknown" : "incorrect",
			hint: meta?.hint ?? (r.mode === "bank" ? "independent" : "unknown"),
			assessed: !!r.confirmed,
			judgment: String(r.judgment),
			...r.score !== null && { grade: Number(r.score) },
			...r.corrected_response != null && { correction: String(r.corrected_response) },
			...r.consolidation && { consolidation: String(r.consolidation) },
			...linked && { knowledgePoints: linked }
		};
		if (r.original && !row.mistakeRef && r.mode === "bank") row.mistakeRef = {
			mistakeId: String(r.original),
			revision: Number(r.original_revision),
			mode: r.source === "variant" ? "variant" : "redo"
		};
		if (!linked) delete row.knowledgePoints;
		delete row.knowledgePointIds;
		rows.push(row);
	}
	return rows;
}
//#endregion
//#region lib/types/student/bank/schema.js
const id$1 = z.string().min(1).max(256);
const ids = z.array(id$1).min(1).max(100);
const revision = z.int().positive();
const text$1 = z.string().trim().max(8e3);
const review = z.enum([
	"pending",
	"linked",
	"no-match"
]);
const subject = knowledgePointSchema.shape.subject;
const decision = z.object({
	id: id$1,
	revision,
	status: review,
	pointIds: z.array(knowledgePointSchema.shape.id).max(20),
	newPoints: z.array(z.string().trim().min(1).max(300)).max(20).optional()
}).strict();
const filter = z.object({
	subject: subject.optional(),
	status: review.optional(),
	pointId: id$1.optional(),
	bookId: id$1.optional(),
	unitId: z.int().positive().optional(),
	lessonId: id$1.optional(),
	sectionId: id$1.optional(),
	workbookId: id$1.optional(),
	paperId: id$1.optional(),
	mistakeId: id$1.optional(),
	questionIds: ids.optional(),
	source: z.enum([
		"workbook",
		"generated",
		"school",
		"mistakes",
		"weak",
		"manual",
		"suggested",
		"unresolved"
	]).optional(),
	search: z.string().trim().max(200).optional(),
	offset: z.int().nonnegative().optional()
}).strict();
const save = {
	attemptId: id$1,
	revision,
	responses: z.array(z.object({
		answerId: id$1,
		response: z.string().max(8e3)
	}).strict()).max(100)
};
const grade = z.object({
	answerId: id$1,
	judgment: z.enum([
		"correct",
		"wrong",
		"partial",
		"blank",
		"unreadable",
		"pending"
	]),
	score: z.number().min(0).max(1).optional(),
	feedback: text$1.optional()
}).strict();
const form = {
	stem: text$1.min(1),
	reference: text$1,
	explanation: text$1,
	type: z.string().trim().min(1).max(80)
};
/** Public requests never accept an owner or a learner ID. */
const bankCommandSchema = z.discriminatedUnion("action", [
	z.object({
		action: z.literal("list"),
		filter
	}).strict(),
	z.object({
		action: z.literal("add"),
		subject,
		...form,
		pointIds: z.array(knowledgePointSchema.shape.id).max(20),
		variantOf: id$1.optional()
	}).strict(),
	z.object({
		action: z.literal("edit"),
		id: id$1,
		revision,
		...form
	}).strict(),
	z.object({
		action: z.literal("suggest"),
		questionIds: ids
	}).strict(),
	z.object({
		action: z.literal("review"),
		decisions: z.array(decision).min(1).max(100)
	}).strict(),
	z.object({
		action: z.literal("start"),
		questionIds: ids,
		requestId: id$1,
		source: z.enum([
			"targeted",
			"redo",
			"correction",
			"variant"
		]),
		mistakeIds: ids.optional()
	}).strict(),
	z.object({
		action: z.literal("open"),
		attemptId: id$1
	}).strict(),
	z.object({
		action: z.literal("save"),
		...save,
		pause: z.boolean()
	}).strict(),
	z.object({
		action: z.literal("submit"),
		...save
	}).strict(),
	z.object({
		action: z.literal("grade"),
		attemptId: id$1,
		revision,
		grades: z.array(grade).min(1).max(100)
	}).strict(),
	z.object({
		action: z.literal("paper"),
		questionIds: ids,
		requestId: id$1,
		bookId: id$1.optional(),
		title: z.string().trim().min(1).max(160),
		mode: z.enum(["paper", "online"])
	}).strict()
]);
const result = z.object({
	id: id$1,
	source: id$1,
	judgment: id$1,
	score: z.number().nullable(),
	response: z.string().nullable(),
	at: z.int().nullable(),
	mistakeId: id$1.nullable(),
	confirmed: z.boolean(),
	correctedResponse: z.string().nullable()
});
const bankQuestionSchema = z.object({
	id: id$1,
	revision,
	manual: z.boolean(),
	variant: z.boolean(),
	subject: z.enum([
		"math",
		"chinese",
		"english",
		"other"
	]),
	type: id$1,
	stem: z.string(),
	reference: z.string(),
	explanation: z.string(),
	status: review,
	points: z.array(knowledgePointSchema),
	candidates: z.array(z.object({
		id: id$1.nullable(),
		name: z.string(),
		reason: z.string()
	})),
	materials: z.array(workbookMaterialSchema),
	answers: z.array(result),
	sections: z.array(z.object({
		id: id$1,
		title: z.string(),
		workbook: z.string(),
		number: z.string()
	}))
});
const bankActivitySchema = z.object({
	id: id$1,
	revision,
	source: id$1,
	status: id$1,
	score: z.number().nullable(),
	startedAt: z.int(),
	items: z.array(z.object({
		answerId: id$1,
		questionId: id$1,
		materials: z.array(workbookMaterialSchema),
		stem: z.string(),
		response: z.string().nullable(),
		judgment: id$1,
		score: z.number().nullable(),
		reference: z.string().nullable(),
		explanation: z.string().nullable(),
		feedback: z.string().nullable(),
		mistakeId: id$1.nullable()
	}))
});
const listSchema = z.object({
	kind: z.literal("list"),
	total: z.int(),
	offset: z.int(),
	pending: z.int(),
	questions: z.array(bankQuestionSchema),
	points: z.array(knowledgePointSchema),
	open: z.array(z.object({
		id: id$1,
		source: id$1,
		status: id$1,
		startedAt: z.int(),
		count: z.int()
	})),
	books: z.array(z.object({
		id: id$1,
		title: z.string(),
		subject: id$1
	})),
	units: z.array(z.object({
		id: z.int(),
		bookId: id$1,
		title: z.string()
	})),
	lessons: z.array(z.object({
		id: id$1,
		bookId: id$1,
		unitId: z.int().nullable(),
		title: z.string()
	})),
	workbooks: z.array(z.object({
		id: id$1,
		bookId: id$1,
		title: z.string()
	})),
	sections: z.array(z.object({
		id: id$1,
		workbookId: id$1,
		title: z.string()
	}))
});
z.discriminatedUnion("kind", [
	listSchema,
	z.object({
		kind: z.literal("activity"),
		activity: bankActivitySchema
	}),
	z.object({
		kind: z.literal("saved"),
		questionIds: z.array(id$1)
	}),
	z.object({
		kind: z.literal("paper"),
		paperId: id$1,
		versionId: id$1
	})
]);
//#endregion
//#region lib/types/student/bank/read.js
const activityFilter = `t.mode='bank' AND t.source IN ('targeted','correction','redo','variant')`;
const ownedActivity = `FROM attempts t WHERE t.owner=? AND t.id=? AND ${activityFilter}`;
const mistake = `SELECT 1 FROM answers a JOIN mistakes m ON m.answer_id=a.id WHERE a.question_id=q.id
  AND a.confirmed=1 AND m.confirmed=1 AND m.status<>'revoked'`;
const sections = `SELECT 1 FROM workbook_questions w JOIN workbook_sections s ON s.id=w.section_id WHERE w.question_id=q.id`;
function criteria(owner, f) {
	const args = [owner], clauses = ["q.owner=?"];
	const add = (sql, ...params) => {
		clauses.push(sql);
		args.push(...params);
	};
	if (f.subject) add("q.subject_id=?", f.subject);
	if (f.status) add("q.review_status=?", f.status);
	if (f.search) add(`(instr(lower(coalesce(c.stem,q.stem)),lower(?)) OR EXISTS(SELECT 1 FROM question_knowledge_points qp
    JOIN knowledge_points k ON k.id=qp.knowledge_point_id WHERE qp.question_id=q.id AND
    (instr(lower(k.name),lower(?)) OR EXISTS(SELECT 1 FROM knowledge_aliases a WHERE a.knowledge_point_id=k.id AND instr(a.name_key,lower(?))))))`, f.search, f.search, f.search);
	if (f.pointId) add("EXISTS(SELECT 1 FROM question_knowledge_points WHERE question_id=q.id AND knowledge_point_id=?)", f.pointId);
	if (f.questionIds) add(`q.id IN (${f.questionIds.map(() => "?").join(",")})`, ...f.questionIds);
	if (f.sectionId) add(`EXISTS(${sections} AND s.id=?)`, f.sectionId);
	if (f.workbookId) add(`EXISTS(${sections} AND s.workbook_id=?)`, f.workbookId);
	if (f.paperId) add("EXISTS(SELECT 1 FROM paper_questions WHERE question_id=q.id AND paper_id=?)", f.paperId);
	if (f.mistakeId) add(`EXISTS(${mistake} AND m.id=?)`, f.mistakeId);
	if (f.bookId || f.unitId || f.lessonId) {
		const match = [], params = [];
		if (f.bookId) {
			match.push("book_id=?");
			params.push(f.bookId);
		}
		if (f.unitId) {
			match.push("unit_id=?");
			params.push(f.unitId);
		}
		if (f.lessonId) {
			match.push("chapter_id=?");
			params.push(f.lessonId);
		}
		add(`EXISTS(SELECT 1 FROM (
      SELECT l.book_id,l.unit_id,l.chapter_id FROM question_knowledge_points p JOIN lesson_knowledge_points lk USING(knowledge_point_id)
        JOIN lessons l ON l.chapter_id=lk.lesson_id WHERE p.question_id=q.id AND l.retired_at IS NULL
      UNION ALL SELECT b.textbook_id,coalesce(l.unit_id,s.unit_id),l.chapter_id FROM workbook_questions w
        JOIN workbook_sections s ON s.id=w.section_id JOIN workbooks b ON b.id=s.workbook_id
        LEFT JOIN workbook_section_lessons x ON x.section_id=s.id LEFT JOIN lessons l ON l.chapter_id=x.lesson_id
        WHERE w.question_id=q.id
    ) WHERE ${match.join(" AND ")})`, ...params);
	}
	switch (f.source) {
		case "workbook":
			add(`EXISTS(${sections})`);
			break;
		case "mistakes":
			add(`EXISTS(${mistake})`);
			break;
		case "school":
		case "generated":
			add(`EXISTS(SELECT 1 FROM paper_questions x JOIN papers p ON p.id=x.paper_id WHERE x.question_id=q.id AND p.source=?)`, f.source);
			break;
		case "weak":
			add(`(SELECT a.judgment FROM answers a JOIN attempts t ON t.id=a.attempt_id WHERE a.question_id=q.id AND a.confirmed=1
       AND a.judgment IN ('wrong','partial','correct') ORDER BY coalesce(a.answered_at,t.submitted_at,t.started_at) DESC,a.rowid DESC LIMIT 1) IN ('wrong','partial')`);
			break;
		case "manual":
			add(`(q.type='manual' OR q.manual=1)`);
			break;
		case "suggested":
		case "unresolved":
			add("q.review_status='pending'");
			add((f.source === "unresolved" ? "NOT " : "") + `(EXISTS(SELECT 1 FROM question_proposals WHERE question_id=q.id))`);
	}
	return {
		sql: " FROM questions q LEFT JOIN question_amendments c ON c.question_id=q.id WHERE " + clauses.join(" AND "),
		args
	};
}
/** Scope first and paginate questions before expanding their many-to-many relations. */
function readBank(db, owner, filter) {
	const { sql, args } = criteria(owner, filter);
	const offset = filter.offset ?? 0;
	const totals = db.prepare(`SELECT count(*) total,count(*) FILTER(WHERE review_status='pending') pending ${sql}`).get(...args);
	const items = db.prepare(`SELECT q.id,q.revision,q.manual,q.variant_of AS variant,q.subject_id subject,q.type,coalesce(c.stem,q.stem) stem,coalesce(c.reference_answer,q.reference_answer,'') reference,
    coalesce(q.explanation,'') explanation,q.review_status status ${sql} ORDER BY q.created_at DESC,q.rowid DESC LIMIT 20 OFFSET ?`).all(...args, offset);
	const linked = db.prepare(`SELECT k.id,k.subject_id subject,k.name FROM question_knowledge_points x JOIN knowledge_points k ON k.id=x.knowledge_point_id
    WHERE x.question_id=? ORDER BY x.position`);
	const suggested = db.prepare(`SELECT k.id,k.name,c.reason FROM question_proposals c JOIN knowledge_points k ON k.id=c.knowledge_point_id
    WHERE c.question_id=? UNION ALL SELECT NULL,name,reason FROM question_proposals WHERE question_id=? AND name IS NOT NULL`);
	const history = db.prepare(`SELECT a.id,t.source,a.judgment,a.score,a.response,a.answered_at AS 'at',a.confirmed,m.id AS mistakeId,
    a.corrected_response correctedResponse FROM answers a JOIN attempts t ON t.id=a.attempt_id
    LEFT JOIN mistakes m ON m.answer_id=a.id AND m.status<>'revoked' WHERE a.question_id=? AND t.owner=?
    ORDER BY coalesce(a.answered_at,t.submitted_at,t.started_at) DESC,a.rowid DESC`);
	const placements = db.prepare(`SELECT s.id,s.title,b.title workbook,w.number FROM workbook_questions w JOIN workbook_sections s ON s.id=w.section_id
    JOIN workbooks b ON b.id=s.workbook_id WHERE w.question_id=? AND b.owner=?`);
	const materials = materialReader(db, owner);
	const questions = items.map((q) => ({
		...q,
		materials: materials(String(q.id)),
		manual: !!q.manual,
		variant: !!q.variant,
		points: linked.all(q.id),
		candidates: suggested.all(q.id, q.id),
		sections: placements.all(q.id, owner),
		answers: history.all(q.id, owner).map((a) => ({
			...a,
			confirmed: !!a.confirmed
		}))
	}));
	return listSchema.parse({
		kind: "list",
		...totals,
		offset,
		questions,
		open: db.prepare(`SELECT t.id,t.source,t.status,t.started_at startedAt,count(*) count FROM attempts t JOIN answers a ON a.attempt_id=t.id
      WHERE t.owner=? AND ${activityFilter} GROUP BY t.id ORDER BY t.status='graded',t.started_at DESC LIMIT 50`).all(owner),
		points: db.prepare("SELECT id,name,subject_id subject FROM knowledge_points WHERE owner=? ORDER BY subject_id,name").all(owner),
		books: db.prepare("SELECT book_id id,title,subject_id subject FROM textbooks WHERE archived_at IS NULL ORDER BY title").all(),
		units: db.prepare("SELECT unit_id id,book_id bookId,title FROM units WHERE EXISTS(SELECT 1 FROM lessons l WHERE l.unit_id=units.unit_id AND l.retired_at IS NULL) ORDER BY book_id,position").all(),
		lessons: db.prepare("SELECT chapter_id id,book_id bookId,unit_id unitId,title FROM lessons WHERE retired_at IS NULL ORDER BY book_id,position").all(),
		workbooks: db.prepare("SELECT id,title,textbook_id bookId FROM workbooks WHERE owner=? AND archived=0 ORDER BY title").all(owner),
		sections: db.prepare(`SELECT s.id,s.title,s.workbook_id workbookId FROM workbook_sections s JOIN workbooks w ON w.id=s.workbook_id
      WHERE w.owner=? AND w.archived=0 AND EXISTS(SELECT 1 FROM workbook_questions q WHERE q.section_id=s.id) ORDER BY s.position`).all(owner)
	});
}
//#endregion
//#region lib/types/student/bank/remediation.js
/** Rebuild the status from real follow-up attempts. A regrade can undo that progress. */
function refreshProgress(db, originalAnswerId) {
	const latest = db.prepare(`SELECT t.source,a.judgment FROM review_activities r JOIN answers a ON a.id=r.answer_id
    JOIN attempts t ON t.id=a.attempt_id WHERE r.original_answer_id=? AND a.confirmed=1 AND a.judgment IN ('wrong','partial','correct')
    ORDER BY coalesce(a.answered_at,t.submitted_at,t.started_at) DESC,a.rowid DESC LIMIT 1`).get(originalAnswerId);
	const status = latest?.judgment === "correct" ? latest.source === "correction" ? "corrected" : "consolidated" : "active";
	if (db.prepare(`UPDATE mistakes SET status=? WHERE answer_id=? AND status NOT IN ('pending','revoked',?)`).run(status, originalAnswerId, status).changes) publishQuestionChange(db, originalAnswerId, "progress");
}
/** Notebook entries and their activity's grades commit together. Repeating a mistake creates a new fact. */
function publishPracticeAnswer(db, store, owner, answerId) {
	const row = db.prepare(`SELECT a.*,q.subject_id,q.stem,q.reference_answer,t.source,t.started_at,m.id mistake,m.status,
    r.original_answer_id FROM answers a JOIN questions q ON q.id=a.question_id JOIN attempts t ON t.id=a.attempt_id
    LEFT JOIN mistakes m ON m.answer_id=a.id LEFT JOIN review_activities r ON r.answer_id=a.id WHERE a.id=? AND t.owner=?`).get(answerId, owner);
	if (!row) throw new Error("找不到本次作答");
	if (row.original_answer_id) refreshProgress(db, String(row.original_answer_id));
	if (!row.confirmed || !["wrong", "partial"].includes(String(row.judgment))) {
		if (row.mistake && row.status !== "revoked") store.writeSourceInTransaction("question/" + row.mistake, randomUUID(), { answerId }, null);
		return;
	}
	const batchId = String(row.attempt_id), id = String(row.mistake ?? randomUUID());
	if (!store.row("batch/" + batchId)) {
		const date = new Date(Number(row.answered_at ?? row.started_at));
		const batch = captureSchema.parse({
			id: batchId,
			subject: row.subject_id,
			title: row.source === "redo" ? "错题重做" : row.source === "variant" ? "变式练习" : row.source === "correction" ? "订正" : "专项练习",
			date: [
				date.getFullYear(),
				String(date.getMonth() + 1).padStart(2, "0"),
				String(date.getDate()).padStart(2, "0")
			].join("-"),
			closed: true,
			pages: []
		});
		store.writeSourceInTransaction("batch/" + batchId, randomUUID(), batch, batch);
	}
	const previous = store.retained(id);
	const mistake = mistakeSchema.parse({
		id,
		batchId,
		number: row.number,
		stem: row.stem,
		reference: row.reference_answer ?? "",
		answer: row.display_response ?? row.response ?? "",
		note: previous?.note ?? "",
		errorTags: previous?.errorTags ?? [],
		errorReason: previous?.errorReason,
		judgment: row.judgment,
		grading: row.grading === "self" ? "self" : "parent",
		confirmed: true,
		regions: [],
		links: readCitations(db, String(row.question_id))
	});
	store.writeSourceInTransaction("question/" + id, randomUUID(), mistake, mistake, answerId);
	refreshProgress(db, answerId);
}
//#endregion
//#region lib/types/student/bank/activity.js
function viewActivity(db, owner, id) {
	const attempt = db.prepare(`SELECT t.id,t.source,t.status,t.total_score score,t.started_at startedAt,t.row_revision revision ${ownedActivity}`).get(owner, id);
	if (!attempt) throw new Error("找不到这次练习");
	const visible = Number(["review", "graded"].includes(String(attempt.status)));
	const items = db.prepare(`SELECT a.id answerId,a.question_id questionId,coalesce(c.stem,q.stem) stem,a.response,a.judgment,a.score,
    CASE WHEN ? THEN coalesce(c.reference_answer,q.reference_answer) END reference,
    CASE WHEN ? THEN q.explanation END explanation,a.feedback,m.id mistakeId
    FROM answers a JOIN questions q ON q.id=a.question_id LEFT JOIN mistakes m ON m.answer_id=a.id AND m.status<>'revoked'
    LEFT JOIN question_amendments c ON c.question_id=q.id
    WHERE a.attempt_id=? ORDER BY a.position`).all(visible, visible, id);
	const materials = materialReader(db, owner);
	return bankActivitySchema.parse({
		...attempt,
		items: items.map((q) => ({
			...q,
			materials: materials(String(q.questionId))
		}))
	});
}
/** A request ID identifies a retry of this particular launch, never the next practice round. */
function startActivity(db, owner, session, input) {
	const fingerprint = createHash("sha256").update(JSON.stringify(input)).digest("hex");
	const request = "practice-" + input.requestId;
	const existing = db.prepare(`SELECT id,owner,confirm_hash FROM attempts WHERE request_id=?`).get(request);
	if (existing) {
		if (existing.owner !== owner || existing.confirm_hash !== fingerprint) throw new Error("练习请求已变化，请重新开始");
		return viewActivity(db, owner, String(existing.id));
	}
	if (input.mistakeIds && input.mistakeIds.length !== input.questionIds.length) throw new Error("请核对每道题的错题来源");
	if (input.source === "correction" && !input.mistakeIds) throw new Error("订正需要关联原始错误作答");
	const id = randomUUID(), { learnerId, termId } = ownerParts(owner);
	db.prepare(`INSERT INTO attempts(id,owner,learner_id,term_id,source,started_at,status,source_session_id,request_id,mode,confirm_hash)
    VALUES(?,?,?,?,?,?,'active',?,?,'bank',?)`).run(id, owner, learnerId, termId, input.source, Date.now(), session, request, fingerprint);
	const insert = db.prepare(`INSERT INTO answers(id,attempt_id,question_id,slot,position,number,judgment) VALUES(?,?,?,?,?,?,'pending')`);
	const original = db.prepare(`SELECT a.id FROM mistakes m JOIN answers a ON a.id=m.answer_id JOIN attempts t ON t.id=a.attempt_id
    WHERE t.owner=? AND a.question_id=? AND m.confirmed=1 AND m.status<>'revoked' AND (? IS NULL OR m.id=?) ORDER BY m.created_at DESC,m.rowid DESC LIMIT 1`);
	let subject;
	for (const [i, question] of input.questionIds.entries()) {
		const q = db.prepare("SELECT subject_id,variant_of FROM questions WHERE id=? AND owner=?").get(question, owner);
		if (!q || subject && q.subject_id !== subject) throw new Error("请使用本学期同一学科的题目");
		subject = String(q.subject_id);
		const answer = randomUUID(), mistakeId = input.mistakeIds?.[i] ?? null;
		insert.run(answer, id, question, question, i, String(i + 1));
		if (input.source === "targeted") continue;
		const origin = original.get(owner, input.source === "variant" ? q.variant_of : question, mistakeId, mistakeId);
		if (!origin && (mistakeId || input.source !== "variant")) throw new Error("找不到这道题的原始错误作答");
		if (origin) db.prepare("INSERT INTO review_activities VALUES(?,?)").run(answer, origin.id);
	}
	return viewActivity(db, owner, id);
}
/** A regrade only changes assessment columns. The original response remains immutable. */
function changeActivity(db, mistakes, owner, input) {
	const id = input.attemptId, current = viewActivity(db, owner, id);
	if (current.revision !== input.revision) throw new Error("作答已更新，请重新打开练习");
	const items = new Map(current.items.map((item) => [item.answerId, item]));
	const now = Date.now();
	if (input.action === "grade") {
		if (!["review", "graded"].includes(current.status)) throw new Error("请先提交本次练习");
		for (const grade of input.grades) {
			const item = items.get(grade.answerId);
			if (!item || !items.delete(grade.answerId)) throw new Error("请核对评分题号");
			if (!!item.response?.trim() === (grade.judgment === "blank")) throw new Error("请保留未作答的题目为空白");
			const score = grade.judgment === "correct" ? 1 : grade.judgment === "wrong" || grade.judgment === "blank" ? 0 : grade.judgment === "partial" ? grade.score ?? .5 : null;
			if (grade.score !== void 0 && grade.score !== score || grade.judgment === "partial" && (score === 1 || score === 0)) throw new Error("请核对分数与批改结果");
			db.prepare(`UPDATE answers SET judgment=?,score=?,grading='parent',confirmed=?,feedback=? WHERE id=?`).run(grade.judgment, score, Number(score !== null), grade.feedback ?? null, item.answerId);
			publishPracticeAnswer(db, mistakes, owner, item.answerId);
		}
	} else {
		if (!["paused", "active"].includes(current.status)) throw new Error("已提交的作答不能再编辑");
		for (const response of input.responses) {
			if (!items.delete(response.answerId)) throw new Error("请核对作答题号");
			db.prepare("UPDATE answers SET response=?,answered_at=? WHERE id=?").run(response.response || null, response.response.trim() ? now : null, response.answerId);
		}
		if (input.action === "save") {
			db.prepare("UPDATE attempts SET row_revision=row_revision+1,status=? WHERE id=?").run(input.pause ? "paused" : "active", id);
			return viewActivity(db, owner, id);
		}
		for (const item of db.prepare(`SELECT a.id,a.response,coalesce(c.reference_answer,q.reference_answer) reference FROM answers a JOIN questions q ON q.id=a.question_id
      LEFT JOIN question_amendments c ON c.question_id=q.id WHERE attempt_id=?`).all(id)) {
			const response = String(item.response ?? "").trim(), expected = String(item.reference ?? "").trim();
			const match = response !== "" && expected !== "" && response.normalize("NFKC") === expected.normalize("NFKC");
			db.prepare(`UPDATE answers SET first_response=response,first_status=?,judgment=?,score=?,grading=?,confirmed=? WHERE id=?`).run(response ? "visible" : "not-recorded", match ? "correct" : response ? "pending" : "blank", match ? 1 : response ? null : 0, match ? "exact" : response ? null : "blank", Number(match || !response), item.id);
			publishPracticeAnswer(db, mistakes, owner, String(item.id));
		}
	}
	const total = db.prepare("SELECT min(confirmed) done,sum(score) score FROM answers WHERE attempt_id=?").get(id);
	db.prepare(`UPDATE attempts SET row_revision=row_revision+1,submitted_at=coalesce(submitted_at,?),duration_minutes=coalesce(duration_minutes,max(0,CAST((?-started_at)/60000 AS INTEGER))),
    status=?,total_score=? WHERE id=?`).run(now, now, total.done ? "graded" : "review", total.done ? total.score : null, id);
	return viewActivity(db, owner, id);
}
//#endregion
//#region lib/types/student/bank/attribution.js
/** A proposed name may have no matching ID. Only a reviewer can add it to the catalog. */
var QuestionReview = class {
	db;
	catalog;
	constructor(db, catalog) {
		this.db = db;
		this.catalog = catalog;
	}
	candidate(owner, subject, questionId, name, reason, concept) {
		const valid = knowledgePointSchema.shape.subject.safeParse(subject);
		if (!valid.success || !name.trim() || name.length > 300) return;
		const id = (concept && this.db.prepare(`SELECT knowledge_point_id FROM textbook_knowledge_points
      WHERE owner=? AND book_id=? AND concept_id=?`).get(owner, concept.bookId, concept.id))?.knowledge_point_id ?? this.catalog.find(owner, valid.data, name)?.id;
		if (id) this.db.prepare("INSERT OR IGNORE INTO question_proposals(question_id,knowledge_point_id,reason,created_at) VALUES(?,?,?,?)").run(questionId, id, reason, Date.now());
		else this.db.prepare("INSERT OR IGNORE INTO question_proposals(question_id,name,reason,created_at) VALUES(?,?,?,?)").run(questionId, name, reason, Date.now());
	}
	/** Apply the same recognition pass to every original question. Reviewed decisions always win. */
	importWorkbook(owner, workbooks, books) {
		const snapshot = workbooks.snapshot(owner);
		const catalogs = new Map(snapshot.books.map((w) => [w.id, books.get(w.bookId)]));
		const slots = this.db.prepare(`SELECT x.question_index,q.id,q.review_status,q.subject_id FROM workbook_scan_slots x
      JOIN questions q ON q.id=x.question_id WHERE x.page_id=? AND q.owner=? ORDER BY x.question_index`);
		for (const page of snapshot.pages) {
			const book = catalogs.get(page.workbookId);
			const predictions = book && page.questions.length ? proposeAttributions(book, page) : [];
			for (const row of slots.all(page.id, owner)) {
				if (row.review_status !== "pending") continue;
				const id = String(row.id), prediction = predictions[Number(row.question_index)];
				if (book && prediction?.status === "linked") for (const target of prediction.targets) this.candidate(owner, book.book.subject, id, target.name, target.conceptId ? "课文范围和题目内容相符" : "题目内容提示", target.conceptId ? {
					bookId: book.book.id,
					id: target.conceptId
				} : void 0);
				this.suggest(owner, id);
			}
		}
	}
	suggest(owner, id) {
		const db = this.db;
		const row = db.prepare(`SELECT coalesce(c.stem,q.stem) stem,coalesce(c.reference_answer,q.reference_answer) reference_answer,
      q.subject_id,q.review_status FROM questions q LEFT JOIN question_amendments c ON c.question_id=q.id
      WHERE q.id=? AND q.owner=?`).get(id, owner);
		if (!row) throw new Error("找不到题目");
		if (row.review_status !== "pending") return;
		const hint = skillHint(String(row.subject_id), String(row.stem), String(row.reference_answer ?? ""));
		if (hint && !db.prepare(`SELECT 1 FROM question_proposals WHERE question_id=? AND knowledge_point_id IS NOT NULL`).get(id)) this.candidate(owner, String(row.subject_id), id, hint.name, "题目内容提示");
		db.prepare(`INSERT OR IGNORE INTO question_proposals(question_id,knowledge_point_id,reason,created_at)
      SELECT ?, k.id,'题干出现知识点名称或同义词',? FROM knowledge_points k
      WHERE k.owner=? AND k.subject_id=? AND ((length(k.name_key)>=3 AND instr(lower(?),k.name_key)>0) OR
        EXISTS(SELECT 1 FROM knowledge_aliases a WHERE a.knowledge_point_id=k.id AND length(a.name_key)>=3 AND instr(lower(?),a.name_key)>0))
      ORDER BY length(k.name_key) DESC,k.id LIMIT 5`).run(id, Date.now(), owner, row.subject_id, row.stem, row.stem);
	}
	decide(owner, decision) {
		const db = this.db;
		const row = db.prepare("SELECT subject_id FROM questions WHERE id=? AND owner=? AND revision=?").get(decision.id, owner, decision.revision);
		if (!row) throw new Error("题目已更新，请刷新后核对");
		const targets = new Set(decision.pointIds);
		for (const name of decision.newPoints ?? []) {
			const subject = knowledgePointSchema.shape.subject.parse(row.subject_id);
			targets.add(this.catalog.getOrCreate(owner, subject, name).id);
		}
		if (targets.size > 0 !== (decision.status === "linked")) throw new Error("请确认知识点，或选择暂无对应知识点");
		const existing = db.prepare(`SELECT knowledge_point_id,lesson_id,concept_id FROM question_knowledge_points WHERE question_id=?`).all(decision.id);
		replaceQuestionPoints(db, decision.id, [...targets].map((knowledgePointId) => {
			const old = existing.find((r) => r.knowledge_point_id === knowledgePointId);
			return {
				knowledgePointId,
				...old?.lesson_id && { lessonId: String(old.lesson_id) },
				...old?.concept_id && { conceptId: String(old.concept_id) }
			};
		}), decision.status === "pending" ? null : Date.now());
		db.prepare(`DELETE FROM question_citations AS c WHERE question_id=? AND conceptId IS NOT NULL AND NOT EXISTS(
      SELECT 1 FROM question_knowledge_points q JOIN textbook_knowledge_points m USING(knowledge_point_id)
      WHERE q.question_id=c.question_id AND m.book_id=c.bookId AND m.concept_id=c.conceptId AND m.owner=?)`).run(decision.id, owner);
		db.prepare(`UPDATE workbook_scans SET rev=rev+1 WHERE id IN (SELECT page_id FROM workbook_scan_slots WHERE question_id=?)`).run(decision.id);
		publishQuestionChange(db, decision.id, "links");
	}
};
//#endregion
//#region lib/types/student/bank/paper.js
/** Reuse the current presentation and scoring rules, retaining the bank ID. Never turn a missing key into a wrong answer. */
function bankPaper(db, exams, owner, session, input) {
	const paperId = "bank-" + createHash("sha256").update(JSON.stringify([owner, input.requestId])).digest("hex");
	const passages = /* @__PURE__ */ new Map();
	const cache = /* @__PURE__ */ new Map();
	const get = db.prepare(`SELECT q.id,q.subject_id,q.explanation,coalesce(c.stem,q.stem) stem,coalesce(c.reference_answer,q.reference_answer) reference_answer FROM questions q LEFT JOIN question_amendments c ON c.question_id=q.id WHERE q.owner=? AND q.id=?`);
	const material = db.prepare(`SELECT p.slot,b.* FROM paper_questions p JOIN papers b ON b.id=p.paper_id
    WHERE p.question_id=? AND b.owner=? AND b.source='generated' AND p.explicit_bank=0
    ORDER BY b.updated_at DESC LIMIT 1`);
	let subject, bookId = input.bookId ?? "";
	const questions = input.questionIds.map((id, i) => {
		const row = get.get(owner, id);
		if (!row || subject && row.subject_id !== subject) throw new Error("请为试卷选择同一学科的题目");
		subject = String(row.subject_id);
		const source = material.get(id, owner), slot = "q" + (i + 1);
		if (source) {
			const versionId = String(source.id);
			if (!cache.has(versionId)) cache.set(versionId, readVersion(db, source));
			const version = cache.get(versionId), item = version.questions.find((q) => q.id === source.slot);
			if (item.prompt === row.stem && item.acceptedAnswers[0] === row.reference_answer) {
				if (item.audio || item.textbookAsset || item.chineseSheet || item.englishSheet || item.audioPrompt?.kind === "recording") {
					if (bookId && bookId !== version.bookId) throw new Error("请将使用教材附件的题目按教材分别组卷");
					bookId = version.bookId;
				}
				const passage = version.passages?.find((p) => p.id === item.passageId);
				const range = versionId + "/" + item.passageId;
				if (passage && !passages.has(range)) passages.set(range, {
					...passage,
					id: "passage" + (passages.size + 1)
				});
				const copy = {
					...item,
					id: slot,
					bankQuestionId: id,
					concepts: item.chineseSheet || item.englishSheet ? item.concepts : []
				};
				delete copy.workbookRef;
				delete copy.mistakeRef;
				if (passage) copy.passageId = passages.get(range).id;
				return copy;
			}
		}
		const reference = String(row.reference_answer ?? "").trim();
		return {
			id: slot,
			bankQuestionId: id,
			kind: reference ? "fill" : "short-answer",
			prompt: row.stem,
			maxPoints: 1,
			acceptedAnswers: reference ? [reference] : [],
			rubric: row.explanation || "请根据题意逐题核对"
		};
	});
	if (bookId && !db.prepare("SELECT 1 FROM textbooks WHERE book_id=? AND subject_id=?").get(bookId, subject)) throw new Error("教材与题目学科不符");
	const version = examVersionSchema.parse({
		paperId,
		title: input.title,
		subject,
		bookId,
		firstMode: input.mode,
		scopeTitle: input.title,
		rules: {
			kind: "quiz",
			feedback: "after-submit",
			timeLimitMinutes: null,
			hintsAllowed: false
		},
		questions,
		...passages.size && { passages: [...passages.values()] },
		totalPoints: questions.reduce((total, q) => total + q.maxPoints, 0)
	});
	const { learnerId, termId } = ownerParts(owner);
	const saved = exams.command(owner, learnerId, termId, session, session, {
		action: "save-draft",
		requestId: paperId,
		version
	});
	if (!("version" in saved)) throw new Error("未生成试卷草稿");
	return {
		kind: "paper",
		paperId,
		versionId: saved.versionId
	};
}
//#endregion
//#region lib/types/student/bank/store.js
/** An assignment updates the one shared question, including its workbook and notebook projections. */
var QuestionBank = class {
	db;
	mistakes;
	exams;
	review;
	constructor(db, catalog, mistakes, exams) {
		this.db = db;
		this.mistakes = mistakes;
		this.exams = exams;
		this.review = new QuestionReview(db, catalog);
	}
	command(owner, session, input) {
		const c = bankCommandSchema.parse(input), db = this.db;
		if ("questionIds" in c && new Set(c.questionIds).size !== c.questionIds.length) throw new Error("请勿重复选择同一道题");
		if (c.action === "list") return readBank(db, owner, c.filter);
		if (c.action === "open") return {
			kind: "activity",
			activity: viewActivity(db, owner, c.attemptId)
		};
		if (c.action === "paper") return bankPaper(db, this.exams, owner, session, c);
		return runImmediateTransaction(db, () => {
			if (c.action === "start") return {
				kind: "activity",
				activity: startActivity(db, owner, session, c)
			};
			if (c.action === "save" || c.action === "submit" || c.action === "grade") return {
				kind: "activity",
				activity: changeActivity(db, this.mistakes, owner, c)
			};
			if (c.action === "review") {
				if (new Set(c.decisions.map((d) => d.id)).size !== c.decisions.length) throw new Error("请勿重复核对同一道题");
				for (const d of c.decisions) this.review.decide(owner, d);
				return {
					kind: "saved",
					questionIds: c.decisions.map((d) => d.id)
				};
			}
			if (c.action === "suggest") {
				for (const id of c.questionIds) this.review.suggest(owner, id);
				return {
					kind: "saved",
					questionIds: c.questionIds
				};
			}
			if (c.action === "add") {
				const id = randomUUID();
				if (c.variantOf && !db.prepare("SELECT 1 FROM questions WHERE owner=? AND id=? AND subject_id=?").get(owner, c.variantOf, c.subject)) throw new Error("请核对变式题来源");
				db.prepare(`INSERT INTO questions(id,owner,subject_id,type,stem,reference_answer,explanation,created_at,variant_of,manual)
          VALUES(?,?,?,?,?,?,?,?,?,1)`).run(id, owner, c.subject, c.type, c.stem, c.reference || null, c.explanation || null, Date.now(), c.variantOf ?? null);
				if (c.pointIds.length) replaceQuestionPoints(db, id, c.pointIds.map((knowledgePointId) => ({ knowledgePointId })), Date.now());
				else {
					if (c.variantOf) db.prepare(`INSERT INTO question_proposals(question_id,knowledge_point_id,reason,created_at) SELECT ?,knowledge_point_id,'原题知识点，变式待核对',?
            FROM question_knowledge_points WHERE question_id=?`).run(id, Date.now(), c.variantOf);
					this.review.suggest(owner, id);
				}
				return {
					kind: "saved",
					questionIds: [id]
				};
			}
			if (!db.prepare(`UPDATE questions SET stem=?,reference_answer=?,explanation=?,type=?,revision=revision+1
        WHERE owner=? AND id=? AND revision=? AND manual=1`).run(c.stem, c.reference || null, c.explanation || null, c.type, owner, c.id, c.revision).changes) throw new Error("请刷新题库，或从原始资料中修改题干");
			clearQuestionSuggestions(db, c.id);
			publishQuestionChange(db, c.id, "content");
			this.review.suggest(owner, c.id);
			return {
				kind: "saved",
				questionIds: [c.id]
			};
		});
	}
};
//#endregion
//#region lib/types/student/knowledge/graph.js
function ensureKnowledgeGraph(db) {
	db.exec(`CREATE TABLE IF NOT EXISTS knowledge_point_relations (
    knowledge_point_id TEXT NOT NULL REFERENCES knowledge_points ON DELETE CASCADE,
    related_point_id TEXT NOT NULL REFERENCES knowledge_points ON DELETE CASCADE,
    relation_type TEXT NOT NULL CHECK(relation_type IN ('is_a','requires','related')),
    PRIMARY KEY(knowledge_point_id, related_point_id, relation_type),
    CHECK(knowledge_point_id<>related_point_id AND (relation_type<>'related' OR knowledge_point_id<related_point_id))
  ) STRICT;
  CREATE INDEX IF NOT EXISTS point_incoming ON knowledge_point_relations(related_point_id,relation_type);
  CREATE TABLE IF NOT EXISTS merged_knowledge_points (
    old_id TEXT PRIMARY KEY, owner TEXT NOT NULL, knowledge_point_id TEXT NOT NULL,
    CHECK(old_id<>knowledge_point_id),
    FOREIGN KEY(owner,knowledge_point_id) REFERENCES knowledge_points(owner,id) ON DELETE CASCADE
  ) STRICT;
  CREATE TABLE IF NOT EXISTS declined_textbook_relations (
    left_id TEXT NOT NULL REFERENCES knowledge_points ON DELETE CASCADE,
    right_id TEXT NOT NULL REFERENCES knowledge_points ON DELETE CASCADE,
    PRIMARY KEY(left_id,right_id), CHECK(left_id<right_id)
  ) STRICT;
  CREATE TRIGGER IF NOT EXISTS relation_identity BEFORE UPDATE ON knowledge_point_relations
  BEGIN SELECT RAISE(ABORT,'请先移除旧关系再添加新关系'); END;
  CREATE TRIGGER IF NOT EXISTS relation_scope BEFORE INSERT ON knowledge_point_relations
  WHEN NOT EXISTS(SELECT 1 FROM knowledge_points a JOIN knowledge_points b USING(owner,subject_id)
    WHERE a.id=NEW.knowledge_point_id AND b.id=NEW.related_point_id)
  BEGIN SELECT RAISE(ABORT,'只能关联同一学习档案和学科的知识点'); END;
  CREATE TRIGGER IF NOT EXISTS relation_cycle BEFORE INSERT ON knowledge_point_relations
  WHEN NEW.relation_type<>'related' AND EXISTS(
    WITH RECURSIVE path(id) AS (
      SELECT NEW.related_point_id UNION
      SELECT r.related_point_id FROM path JOIN knowledge_point_relations r ON r.knowledge_point_id=path.id
      WHERE r.relation_type=NEW.relation_type
    ) SELECT 1 FROM path WHERE id=NEW.knowledge_point_id
  ) BEGIN SELECT RAISE(ABORT,'知识点关系不能形成循环'); END;`);
}
/** Reviewed textbook associations never establish prerequisite or category direction. */
function importKnowledgeRelations(db, owner, bookId) {
	db.prepare(`INSERT INTO knowledge_point_relations(knowledge_point_id,related_point_id,relation_type)
    SELECT DISTINCT min(a.knowledge_point_id,b.knowledge_point_id),max(a.knowledge_point_id,b.knowledge_point_id),'related'
    FROM textbook_concept_relations r JOIN textbook_knowledge_points a USING(book_id,concept_id)
    JOIN textbook_knowledge_points b ON b.book_id=r.book_id AND b.owner=a.owner AND b.concept_id=r.related_id
    WHERE r.book_id=? AND a.owner=? AND a.knowledge_point_id<>b.knowledge_point_id
      AND NOT EXISTS(SELECT 1 FROM declined_textbook_relations d WHERE d.left_id=min(a.knowledge_point_id,b.knowledge_point_id)
        AND d.right_id=max(a.knowledge_point_id,b.knowledge_point_id)) ON CONFLICT DO NOTHING`).run(bookId, owner);
}
/** An explicit removal of a textbook association survives importing the same textbook again. */
function changeRelation(db, owner, from, to, type, add) {
	migrateTables(db, () => {
		if (from === to || !db.prepare(`SELECT 1 FROM knowledge_points a JOIN knowledge_points b USING(owner,subject_id)
      WHERE a.owner=? AND a.id=? AND b.id=?`).get(owner, from, to)) throw new Error("请选择同一档案和学科中的两个不同知识点");
		const [left, right] = type === "related" && from > to ? [to, from] : [from, to];
		if (type === "related") db.prepare(add ? "DELETE FROM declined_textbook_relations WHERE left_id=? AND right_id=?" : "INSERT INTO declined_textbook_relations VALUES(?,?) ON CONFLICT DO NOTHING").run(left, right);
		db.prepare(add ? "INSERT INTO knowledge_point_relations VALUES(?,?,?) ON CONFLICT DO NOTHING" : "DELETE FROM knowledge_point_relations WHERE knowledge_point_id=? AND related_point_id=? AND relation_type=?").run(left, right, type);
	});
}
//#endregion
//#region lib/types/student/knowledge/graph-edit.js
function rememberName(db, owner, pointId, key) {
	db.prepare(`INSERT INTO knowledge_aliases(owner,subject_id,name_key,knowledge_point_id)
    SELECT owner,subject_id,?,id FROM knowledge_points WHERE owner=? AND id=? AND name_key<>?
    ON CONFLICT(owner,subject_id,name_key) DO NOTHING`).run(key, owner, pointId, key);
}
function editPoint(db, owner, { pointId, details }) {
	const point = db.prepare("SELECT subject_id,name_key,name FROM knowledge_points WHERE owner=? AND id=?").get(owner, pointId);
	if (!point) throw new Error("找不到知识点");
	const subject = String(point.subject_id);
	const name = conceptName(subject, details.name);
	const key = name.normalize("NFKC").trim().replace(/\s+/gu, " ").toLowerCase();
	if (db.prepare(`SELECT 1 FROM knowledge_points WHERE owner=? AND subject_id=? AND name_key=? AND id<>?
    UNION ALL SELECT 1 FROM knowledge_aliases WHERE owner=? AND subject_id=? AND name_key=? AND knowledge_point_id<>?`).get(owner, subject, key, pointId, owner, subject, key, pointId)) throw new Error("此名称已属于其他知识点，请先核对是否需要合并");
	db.prepare(`UPDATE knowledge_points SET name=?,name_key=?,definition=?,example=?,explanation=?,edited=1
    WHERE owner=? AND id=?`).run(name, key, details.definition, details.example, details.explanation, owner, pointId);
	db.prepare("DELETE FROM knowledge_aliases WHERE knowledge_point_id=? AND name_key=?").run(pointId, key);
	rememberName(db, owner, pointId, String(point.name_key));
	if (name !== point.name) for (const row of db.prepare("SELECT question_id FROM question_knowledge_points WHERE knowledge_point_id=?").all(pointId)) publishQuestionChange(db, String(row.question_id), "links");
}
/** Reinsert with the ordinary cycle guards. An indirect path between the two identities can become a cycle. */
function redirectEdges(db, keep, alias) {
	const edges = db.prepare(`SELECT * FROM knowledge_point_relations WHERE knowledge_point_id=? OR related_point_id=?`).all(alias, alias);
	db.prepare("DELETE FROM knowledge_point_relations WHERE knowledge_point_id=? OR related_point_id=?").run(alias, alias);
	const insert = db.prepare("INSERT INTO knowledge_point_relations VALUES(?,?,?) ON CONFLICT DO NOTHING");
	for (const edge of edges) {
		const a = edge.knowledge_point_id === alias ? keep : String(edge.knowledge_point_id);
		const b = edge.related_point_id === alias ? keep : String(edge.related_point_id);
		if (a === b) continue;
		const reverse = edge.relation_type === "related" && a > b;
		insert.run(reverse ? b : a, reverse ? a : b, String(edge.relation_type));
	}
	db.prepare(`INSERT INTO declined_textbook_relations
    SELECT min(?,other),max(?,other) FROM (
      SELECT CASE WHEN left_id=? THEN right_id ELSE left_id END other FROM declined_textbook_relations
      WHERE left_id=? OR right_id=?
    ) WHERE other<>? ON CONFLICT DO NOTHING`).run(keep, keep, alias, alias, alias, keep);
	db.prepare(`DELETE FROM declined_textbook_relations WHERE (left_id=? OR right_id=?) AND EXISTS (
    SELECT 1 FROM knowledge_point_relations WHERE knowledge_point_id=left_id AND related_point_id=right_id AND relation_type='related'
  )`).run(keep, keep);
}
function redirectQuestions(db, keep, alias) {
	const affected = db.prepare(`SELECT q.id,q.reviewed_at FROM questions q JOIN question_knowledge_points p
    ON p.question_id=q.id WHERE p.knowledge_point_id=?`).all(alias);
	const links = db.prepare(`SELECT knowledge_point_id,lesson_id,concept_id FROM question_knowledge_points
    WHERE question_id=? ORDER BY position`);
	for (const q of affected) {
		const id = String(q.id);
		const targets = /* @__PURE__ */ new Map();
		for (const row of links.all(id)) {
			const knowledgePointId = row.knowledge_point_id === alias ? keep : String(row.knowledge_point_id);
			const previous = targets.get(knowledgePointId);
			if (previous && (row.concept_id === null || previous.conceptId && row.knowledge_point_id === alias)) continue;
			targets.set(knowledgePointId, {
				knowledgePointId,
				lessonId: row.lesson_id === null ? void 0 : String(row.lesson_id),
				conceptId: row.concept_id === null ? void 0 : String(row.concept_id)
			});
		}
		if (q.reviewed_at === null) throw new Error("请先核对题目的知识点关联");
		replaceQuestionPoints(db, id, [...targets.values()], Number(q.reviewed_at));
		publishQuestionChange(db, id, "links");
	}
}
/** The graph command owns the encompassing transaction, including validation of its reply. */
function mergePoint(db, owner, keep, alias) {
	const pair = db.prepare(`SELECT b.name_key,b.definition,b.example,b.explanation FROM knowledge_points a
    JOIN knowledge_points b USING(owner,subject_id) WHERE a.id=? AND b.id=? AND a.owner=? AND a.id<>b.id`).get(keep, alias, owner);
	if (!pair) throw new Error("请选择同一档案和学科中的两个不同知识点");
	redirectEdges(db, keep, alias);
	db.prepare("UPDATE textbook_knowledge_points SET knowledge_point_id=? WHERE knowledge_point_id=?").run(keep, alias);
	db.prepare(`INSERT INTO lesson_knowledge_points SELECT lesson_id,? FROM lesson_knowledge_points
    WHERE knowledge_point_id=? ON CONFLICT DO NOTHING`).run(keep, alias);
	redirectQuestions(db, keep, alias);
	db.prepare(`INSERT INTO question_proposals(question_id,knowledge_point_id,reason,created_at) SELECT question_id,?,reason,created_at FROM question_proposals
    WHERE knowledge_point_id=? ON CONFLICT DO NOTHING`).run(keep, alias);
	db.prepare(`DELETE FROM question_proposals WHERE knowledge_point_id=? AND question_id IN
    (SELECT question_id FROM question_knowledge_points WHERE knowledge_point_id=?)`).run(keep, keep);
	db.prepare("UPDATE knowledge_aliases SET knowledge_point_id=? WHERE knowledge_point_id=?").run(keep, alias);
	db.prepare("UPDATE merged_knowledge_points SET knowledge_point_id=? WHERE knowledge_point_id=?").run(keep, alias);
	db.prepare("INSERT INTO merged_knowledge_points VALUES(?,?,?)").run(alias, owner, keep);
	db.prepare(`UPDATE knowledge_points SET edited=1,
    definition=coalesce(nullif(definition,''),?), example=coalesce(nullif(example,''),?), explanation=coalesce(nullif(explanation,''),?)
    WHERE id=?`).run(String(pair.definition), String(pair.example), String(pair.explanation), keep);
	db.prepare("DELETE FROM knowledge_points WHERE owner=? AND id=?").run(owner, alias);
	rememberName(db, owner, keep, String(pair.name_key));
}
//#endregion
//#region lib/types/student/knowledge/graph-schema.js
const pointId = knowledgePointSchema.shape.id;
const text = z.string().trim().max(2e4);
const details = z.object({
	name: knowledgePointSchema.shape.name,
	definition: text,
	example: text,
	explanation: text
}).strict();
const relation = z.enum([
	"is_a",
	"requires",
	"related"
]);
const id = z.string().min(1);
const graphCommandSchema = z.discriminatedUnion("action", [
	z.object({
		action: z.literal("browse"),
		pointId: pointId.optional(),
		offset: z.int().nonnegative().optional()
	}).strict(),
	z.object({
		action: z.literal("mistake"),
		mistakeId: id
	}).strict(),
	z.object({
		action: z.literal("edit"),
		pointId,
		details
	}).strict(),
	z.object({
		action: z.literal("merge"),
		pointId,
		aliasId: pointId
	}).strict(),
	z.object({
		action: z.literal("relation"),
		pointId,
		otherId: pointId,
		type: relation,
		incoming: z.boolean(),
		add: z.boolean()
	}).strict()
]);
const count = z.int().nonnegative();
const node = knowledgePointSchema.extend({
	aliases: z.array(z.string()),
	questions: count,
	correct: count,
	wrong: count,
	partial: count,
	retry: count
});
const edge = z.object({
	from: pointId,
	to: pointId,
	type: relation
});
const lesson = z.object({
	bookId: id,
	book: z.string(),
	unitId: z.int().nullable(),
	unit: z.string().nullable(),
	lessonId: id,
	lesson: z.string()
});
const question = z.object({
	id,
	stem: z.string(),
	type: z.string(),
	reference: z.string().nullable(),
	explanation: z.string().nullable(),
	answers: z.array(z.object({
		id,
		source: id,
		judgment: z.enum([
			"correct",
			"wrong",
			"partial"
		]),
		response: z.string().nullable(),
		answeredAt: z.int().nullable(),
		mistakeId: id.nullable()
	}))
});
const graphReplySchema = z.object({
	nodes: z.array(node),
	edges: z.array(edge),
	mistakePointIds: z.array(pointId),
	focus: z.object({
		id: pointId,
		definition: z.string(),
		example: z.string(),
		explanation: z.string(),
		lessons: z.array(lesson),
		questions: z.array(question),
		offset: count
	}).nullable()
});
//#endregion
//#region lib/types/student/knowledge/graph-remote.js
const evidence = `WITH evidence AS (
  SELECT a.id,a.question_id,a.judgment,a.response,a.answered_at,t.source,
    row_number() OVER (PARTITION BY a.question_id ORDER BY coalesce(a.answered_at,t.submitted_at,t.started_at) DESC,a.rowid DESC) AS recent
  FROM answers a JOIN attempts t ON t.id=a.attempt_id JOIN questions q ON q.id=a.question_id AND q.owner=t.owner
  WHERE t.owner=? AND a.confirmed=1 AND a.judgment IN ('correct','partial','wrong')
)`;
function directory(db, owner) {
	const aliases = /* @__PURE__ */ new Map();
	for (const row of db.prepare("SELECT knowledge_point_id,name_key FROM knowledge_aliases WHERE owner=? ORDER BY name_key").all(owner)) {
		const id = String(row.knowledge_point_id);
		const names = aliases.get(id) ?? [];
		names.push(String(row.name_key));
		aliases.set(id, names);
	}
	return db.prepare(`${evidence}
    SELECT k.id,k.name,k.subject_id AS subject,count(DISTINCT p.question_id) AS questions,
      count(*) FILTER(WHERE e.judgment='correct') AS correct, count(*) FILTER(WHERE e.judgment='wrong') AS wrong,
      count(*) FILTER(WHERE e.judgment='partial') AS partial, count(*) FILTER(WHERE e.recent=1 AND e.judgment<>'correct') AS retry
    FROM knowledge_points k LEFT JOIN question_knowledge_points p ON p.knowledge_point_id=k.id
    LEFT JOIN evidence e ON e.question_id=p.question_id WHERE k.owner=?
    GROUP BY k.id ORDER BY retry DESC,k.subject_id,k.name,k.id`).all(owner, owner).map((row) => ({
		...row,
		id: String(row.id),
		aliases: aliases.get(String(row.id)) ?? []
	}));
}
function focusDetails(db, owner, id, offset) {
	const point = db.prepare("SELECT id,definition,example,explanation FROM knowledge_points WHERE owner=? AND id=?").get(owner, id);
	if (!point) throw new Error("找不到知识点");
	const lessons = db.prepare(`SELECT b.book_id AS bookId,b.title AS book,u.unit_id AS unitId,u.title AS unit,
      l.chapter_id AS lessonId,l.title AS lesson
    FROM lesson_knowledge_points p JOIN lessons l ON l.chapter_id=p.lesson_id JOIN textbooks b ON b.book_id=l.book_id
    LEFT JOIN units u ON u.unit_id=l.unit_id AND u.book_id=b.book_id
    WHERE p.knowledge_point_id=? AND l.retired_at IS NULL ORDER BY b.title,b.book_id,u.position,l.position,l.chapter_id`).all(id);
	const rows = db.prepare(`${evidence}, selected AS (
    SELECT q.id,coalesce(c.stem,q.stem) stem,q.type,coalesce(c.reference_answer,q.reference_answer) AS reference,q.explanation,q.created_at,
      CASE WHEN r.judgment IN ('wrong','partial') THEN 0 WHEN r.judgment IS NULL THEN 1 ELSE 2 END AS priority
    FROM question_knowledge_points p JOIN questions q ON q.id=p.question_id
    LEFT JOIN question_amendments c ON c.question_id=q.id
    LEFT JOIN evidence r ON r.question_id=q.id AND r.recent=1
    WHERE p.knowledge_point_id=? AND q.owner=? ORDER BY priority,q.created_at DESC,q.id LIMIT 20 OFFSET ?
  ) SELECT s.*,e.id AS answerId,e.source,e.answered_at AS answeredAt,e.response,e.judgment,m.id AS mistakeId
    FROM selected s LEFT JOIN evidence e ON e.question_id=s.id
    LEFT JOIN mistakes m ON m.answer_id=e.id AND m.status<>'revoked' AND e.judgment<>'correct'
    ORDER BY s.priority,s.created_at DESC,s.id,e.recent`).all(owner, id, owner, offset);
	const byId = /* @__PURE__ */ new Map();
	for (const row of rows) {
		const key = String(row.id);
		let question = byId.get(key);
		if (!question) {
			const { stem, type, reference, explanation } = row;
			question = {
				id: key,
				stem,
				type,
				reference,
				explanation,
				answers: []
			};
			byId.set(key, question);
		}
		if (row.answerId !== null) question.answers.push({
			id: row.answerId,
			source: row.source,
			answeredAt: row.answeredAt,
			response: row.response,
			judgment: row.judgment,
			mistakeId: row.mistakeId
		});
	}
	return {
		...point,
		lessons,
		questions: [...byId.values()],
		offset
	};
}
function fromMistake(db, owner, mistakeId) {
	const rows = db.prepare(`SELECT p.knowledge_point_id AS id FROM mistakes m
    JOIN answers a ON a.id=m.answer_id JOIN attempts t ON t.id=a.attempt_id JOIN questions q ON q.id=a.question_id AND q.owner=t.owner
    LEFT JOIN question_knowledge_points p ON p.question_id=q.id
    WHERE m.id=? AND t.owner=? AND a.confirmed=1 AND a.judgment IN ('wrong','partial') AND m.status<>'revoked'
    ORDER BY p.position`).all(mistakeId, owner);
	if (!rows.length) throw new Error("找不到已确认的错题");
	return rows.flatMap((r) => r.id === null ? [] : [String(r.id)]);
}
function readGraph(db, owner, command) {
	const nodes = directory(db, owner);
	const edges = db.prepare(`SELECT r.knowledge_point_id AS "from",r.related_point_id AS "to",r.relation_type AS type
    FROM knowledge_point_relations r JOIN knowledge_points a ON a.id=r.knowledge_point_id
    JOIN knowledge_points b ON b.id=r.related_point_id AND b.owner=a.owner AND b.subject_id=a.subject_id
    WHERE a.owner=? ORDER BY r.relation_type,r.knowledge_point_id,r.related_point_id`).all(owner);
	const mistakePointIds = command.action === "mistake" ? fromMistake(db, owner, command.mistakeId) : [];
	let id = command.action === "mistake" ? mistakePointIds[0] : command.pointId ?? nodes[0]?.id;
	if (id && command.action === "browse") {
		const target = db.prepare("SELECT knowledge_point_id FROM merged_knowledge_points WHERE old_id=? AND owner=?").get(id, owner);
		if (target) id = String(target.knowledge_point_id);
	}
	const offset = command.action === "browse" ? command.offset ?? 0 : 0;
	return graphReplySchema.parse({
		nodes,
		edges,
		mistakePointIds,
		focus: id ? focusDetails(db, owner, id, offset) : null
	});
}
/** The host derives owner from the authorized session, never from a wire field. */
function graphCommand(db, owner, request) {
	const command = graphCommandSchema.parse(request);
	if (command.action === "browse" || command.action === "mistake") return readGraph(db, owner, command);
	const write = () => {
		if (command.action === "edit") editPoint(db, owner, command);
		else if (command.action === "merge") mergePoint(db, owner, command.pointId, command.aliasId);
		else {
			const { incoming, pointId, otherId, type, add } = command;
			changeRelation(db, owner, incoming ? otherId : pointId, incoming ? pointId : otherId, type, add);
		}
		return readGraph(db, owner, command);
	};
	if (!db.isTransaction) return runImmediateTransaction(db, write);
	db.exec("SAVEPOINT graph_command");
	try {
		const result = write();
		db.exec("RELEASE graph_command");
		return result;
	} catch (error) {
		db.exec("ROLLBACK TO graph_command; RELEASE graph_command");
		throw error;
	}
}
//#endregion
//#region lib/types/student/knowledge/catalog.js
const keyOf = (value) => value.normalize("NFKC").trim().replace(/\s+/gu, " ").toLowerCase();
/** One learner-scoped identity shared by textbook concepts and workbook questions. */
var KnowledgePointCatalog = class {
	db;
	constructor(db) {
		this.db = db;
		db.exec(subjects);
		const previous = db.prepare("SELECT 1 FROM pragma_table_info('knowledge_points') WHERE name='subject'").get();
		if (previous) db.exec("CREATE TEMP TABLE previous_nodes AS SELECT * FROM knowledge_points; DROP TABLE knowledge_points");
		db.exec(`CREATE TABLE IF NOT EXISTS knowledge_points (
      id TEXT PRIMARY KEY,
      owner TEXT NOT NULL,
      subject_id TEXT NOT NULL REFERENCES subjects(id),
      definition TEXT NOT NULL DEFAULT '', example TEXT NOT NULL DEFAULT '', explanation TEXT NOT NULL DEFAULT '',
      edited INTEGER NOT NULL DEFAULT 0 CHECK(edited IN (0,1)),
      name TEXT NOT NULL,
      name_key TEXT NOT NULL,
      created_at INTEGER NOT NULL CHECK(created_at >= 0),
      UNIQUE(owner, subject_id, name_key),
      UNIQUE(owner, id)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS knowledge_aliases (
      owner TEXT NOT NULL, subject_id TEXT NOT NULL REFERENCES subjects, name_key TEXT NOT NULL, knowledge_point_id TEXT NOT NULL,
      PRIMARY KEY(owner,subject_id,name_key), FOREIGN KEY(owner,knowledge_point_id) REFERENCES knowledge_points(owner,id) ON DELETE CASCADE
    ) STRICT;
    CREATE TABLE IF NOT EXISTS lesson_knowledge_points (
      lesson_id TEXT NOT NULL REFERENCES lessons(chapter_id), knowledge_point_id TEXT NOT NULL REFERENCES knowledge_points ON DELETE CASCADE,
      PRIMARY KEY(lesson_id,knowledge_point_id)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS point_lessons ON lesson_knowledge_points(knowledge_point_id);
    CREATE TABLE IF NOT EXISTS textbook_knowledge_points (
      owner TEXT NOT NULL, book_id TEXT NOT NULL, concept_id TEXT NOT NULL, knowledge_point_id TEXT NOT NULL,
      PRIMARY KEY(owner,book_id,concept_id),
      FOREIGN KEY(book_id,concept_id) REFERENCES textbook_concepts,
      FOREIGN KEY(owner,knowledge_point_id) REFERENCES knowledge_points(owner,id)
    ) STRICT;`);
		ensureKnowledgeGraph(db);
		if (previous) db.exec("INSERT INTO knowledge_points(id,owner,subject_id,name,name_key,created_at) SELECT id,owner,subject,name,name_key,created_at FROM previous_nodes; DROP TABLE temp.previous_nodes");
		if (db.prepare("SELECT 1 FROM sqlite_temp_schema WHERE name='previous_points'").get()) db.exec("INSERT INTO textbook_knowledge_points SELECT * FROM previous_points; DROP TABLE temp.previous_points");
		if (db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='workbook_skills'").get()) migrateTables(db, () => db.exec(`INSERT INTO knowledge_points(id,owner,subject_id,name,name_key,created_at)
      SELECT id,owner,subject,name,name_key,created_at FROM workbook_skills; DROP TABLE workbook_skills`));
	}
	find(owner, subject, value) {
		const name = knowledgePointSchema.shape.name.parse(conceptName(subject, value));
		const row = this.db.prepare("SELECT id, subject_id AS subject, name FROM knowledge_points WHERE owner=? AND subject_id=? AND name_key=?").get(owner, subject, keyOf(name));
		if (row) return knowledgePointSchema.parse(row);
		const alias = this.db.prepare("SELECT knowledge_point_id FROM knowledge_aliases WHERE owner=? AND subject_id=? AND name_key=?").get(owner, subject, keyOf(name));
		return alias ? this.get(owner, String(alias.knowledge_point_id)) : void 0;
	}
	get(owner, id) {
		const row = this.db.prepare("SELECT id, subject_id AS subject, name FROM knowledge_points WHERE owner=? AND id=?").get(owner, id);
		return row ? knowledgePointSchema.parse({
			id: row.id,
			subject: row.subject,
			name: row.name
		}) : void 0;
	}
	getOrCreate(owner, subject, value) {
		const name = knowledgePointSchema.shape.name.parse(conceptName(subject, value));
		const known = this.find(owner, subject, name);
		if (known) return known;
		this.db.prepare(`INSERT INTO knowledge_points(id, owner, subject_id, name, name_key, created_at) VALUES(?,?,?,?,?,?)
      ON CONFLICT(owner, subject_id, name_key) DO NOTHING`).run(randomUUID(), owner, subject, name, keyOf(name), Date.now());
		const point = this.find(owner, subject, name);
		if (!point) throw new Error("Could not resolve the saved knowledge point.");
		return point;
	}
	/** Link each textbook description to the same point across edits, including a rename. */
	registerTextbookIndex(owner, subject, index) {
		if (!this.db.isTransaction) return runImmediateTransaction(this.db, () => this.registerTextbookIndex(owner, subject, index));
		const insert = this.db.prepare("INSERT INTO textbook_knowledge_points VALUES(?,?,?,?)");
		const stored = this.db.prepare("SELECT 1 FROM textbook_concepts WHERE book_id=? AND concept_id=? AND retired_at IS NULL");
		for (const concept of index.concepts) {
			if (!stored.get(index.bookId, concept.id)) continue;
			const id = this.textbookPoint(owner, index.bookId, concept.id);
			if (!id) {
				insert.run(owner, index.bookId, concept.id, this.getOrCreate(owner, subject, concept.name).id);
				continue;
			}
			const point = this.get(owner, id);
			if (!point || point.subject !== subject) throw new Error("知识点与教材学科不一致");
			const name = conceptName(subject, concept.name);
			if (point.name === name || this.db.prepare("SELECT 1 FROM knowledge_points WHERE id=? AND edited=1").get(id)) continue;
			const other = this.find(owner, subject, name);
			if (other && other.id !== id) throw new Error("知识点名称与已有知识点冲突，请先核对");
			if (!this.db.prepare(`SELECT 1 FROM textbook_knowledge_points m JOIN textbook_concepts c USING(book_id,concept_id)
        WHERE m.knowledge_point_id=? AND c.retired_at IS NULL AND c.name<>?`).get(id, concept.name)) this.db.prepare("UPDATE knowledge_points SET name=?, name_key=? WHERE owner=? AND id=?").run(name, keyOf(name), owner, id);
		}
		this.refreshSources(owner, index.bookId);
	}
	/** Keep the reviewed source text separate from the learner's edits to a shared point. */
	refreshSources(owner, bookId) {
		this.db.prepare(`DELETE FROM lesson_knowledge_points WHERE lesson_id IN (SELECT chapter_id FROM lessons WHERE book_id=?)
      AND knowledge_point_id IN (SELECT id FROM knowledge_points WHERE owner=?)`).run(bookId, owner);
		this.db.prepare(`INSERT INTO lesson_knowledge_points SELECT DISTINCT s.chapter_id,m.knowledge_point_id FROM textbook_concept_sources s
      JOIN textbook_knowledge_points m USING(book_id,concept_id) WHERE m.owner=? AND s.book_id=?`).run(owner, bookId);
		this.db.prepare(`UPDATE knowledge_points AS k SET (definition,example,explanation)=(
      SELECT c.definition,c.example,c.foundation FROM textbook_knowledge_points m JOIN textbook_concepts c USING(book_id,concept_id)
      WHERE m.knowledge_point_id=k.id AND c.retired_at IS NULL ORDER BY c.book_id,c.ordinal LIMIT 1)
      WHERE k.owner=? AND k.edited=0 AND k.id IN (SELECT m.knowledge_point_id FROM textbook_knowledge_points m
        JOIN textbook_concepts c USING(book_id,concept_id) WHERE c.book_id=? AND c.retired_at IS NULL)`).run(owner, bookId);
		importKnowledgeRelations(this.db, owner, bookId);
	}
	/** Only the currently reviewed textbook contributes source links to the profile. */
	sources(owner, books) {
		const current = new Map(books.flatMap((b) => b.index && b.indexState === "current" && b.book.enabled !== false ? [[b.book.id, b.index.review.candidateSha256]] : []));
		const result = /* @__PURE__ */ new Map();
		const rows = this.db.prepare(`SELECT DISTINCT s.book_id,b.directory_hash,s.chapter_id,s.concept_id,k.id,k.name,k.subject_id AS subject
      FROM textbook_concept_sources s JOIN textbooks b USING(book_id) JOIN textbook_knowledge_points m USING(book_id,concept_id)
      JOIN knowledge_points k ON k.id=m.knowledge_point_id AND k.owner=m.owner WHERE m.owner=?`).all(owner);
		for (const row of rows) {
			if (current.get(String(row.book_id)) !== row.directory_hash) continue;
			const lesson = String(row.chapter_id).slice(String(row.book_id).length + 1);
			result.set(JSON.stringify([
				row.book_id,
				row.directory_hash,
				lesson,
				row.concept_id
			]), knowledgePointSchema.parse({
				id: row.id,
				name: row.name,
				subject: row.subject
			}));
		}
		return result;
	}
	prerequisites(owner, book) {
		const entries = this.db.prepare(`SELECT DISTINCT a.concept_id,b.book_id,b.concept_id AS other
      FROM textbook_knowledge_points a JOIN knowledge_point_relations r ON r.knowledge_point_id=a.knowledge_point_id
      JOIN textbook_knowledge_points b ON b.knowledge_point_id=r.related_point_id AND b.owner=a.owner
      JOIN textbook_concepts c ON c.book_id=b.book_id AND c.concept_id=b.concept_id AND c.retired_at IS NULL
      WHERE a.owner=? AND a.book_id=? AND r.relation_type='requires' ORDER BY a.concept_id,b.book_id,c.ordinal`).all(owner, book);
		return Object.fromEntries([...Map.groupBy(entries, (row) => String(row.concept_id))].map(([id, rows]) => [id, rows.map((r) => ({
			bookId: String(r.book_id),
			conceptId: String(r.other)
		}))]));
	}
	textbookPoint(owner, bookId, conceptId) {
		const row = this.db.prepare("SELECT knowledge_point_id FROM textbook_knowledge_points WHERE owner=? AND book_id=? AND concept_id=?").get(owner, bookId, conceptId);
		return row && String(row.knowledge_point_id);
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
	fields;
	sources;
	quote;
	constructor(db, cfg) {
		this.db = db;
		this.cfg = cfg;
		this.fields = [
			cfg.keyField,
			...cfg.editableFields,
			...cfg.hasCategory ? ["category"] : []
		];
		this.sources = cfg.entriesTable.replace(/_entries$/u, "_sources");
		this.quote = cfg.keyField === "title" ? "excerpt" : "sentence";
		migrateTables(db, () => this.ensure());
	}
	ensure() {
		const { db, cfg: { entriesTable: entries, receiptsTable: receipts, hasCategory } } = this;
		const legacy = db.prepare("SELECT 1 FROM pragma_table_info(?) WHERE name='body'").get(entries);
		if (legacy) db.exec(`ALTER TABLE ${entries} RENAME TO old_${entries}`);
		const term = db.prepare("SELECT 1 FROM sqlite_schema WHERE name='terms'").get() ? "REFERENCES terms(term_id)" : "";
		db.exec(`CREATE TABLE IF NOT EXISTS ${entries} (
        term_id TEXT NOT NULL ${term}, id TEXT NOT NULL, revision INTEGER NOT NULL CHECK(revision > 0),
        normalized TEXT NOT NULL, ${this.fields.map((key) => key + " TEXT NOT NULL").join(", ")},
        created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, PRIMARY KEY(term_id,id),
        UNIQUE(term_id,${hasCategory ? "category," : ""}normalized)
      ) STRICT;
      CREATE INDEX IF NOT EXISTS ${entries}_term_updated ON ${entries}(term_id, updated_at DESC);
      CREATE TABLE IF NOT EXISTS ${this.sources} (
        term_id TEXT NOT NULL, entry_id TEXT NOT NULL, position INTEGER NOT NULL CHECK(position>=0),
        book_id TEXT NOT NULL, lesson_id TEXT NOT NULL, page_id TEXT NOT NULL,
        index_sha256 TEXT, content_sha256 TEXT NOT NULL, ${this.quote} TEXT,
        PRIMARY KEY(term_id,entry_id,position),
        FOREIGN KEY(term_id,entry_id) REFERENCES ${entries}(term_id,id) ON DELETE CASCADE
      ) STRICT;`);
		if (legacy) {
			for (const row of db.prepare(`SELECT * FROM old_${entries} ORDER BY rowid`).all()) {
				const entry = this.cfg.parseEntry(JSON.parse(String(row.body)));
				if (row.id !== entry.id || row.revision !== entry.revision || row.normalized !== entry.normalized || hasCategory && row.category !== entry.category) throw new Error("积累本条目与索引不一致");
				this.saveEntry(termId(db, String(row.owner)), entry, true);
			}
			db.exec(`DROP TABLE old_${entries}`);
		}
		const prior = db.prepare("SELECT 1 FROM pragma_table_info(?) WHERE name='owner'").get(receipts);
		if (prior) db.exec(`ALTER TABLE ${receipts} RENAME TO old_${receipts}`);
		db.exec(`CREATE TABLE IF NOT EXISTS ${receipts} (term_id TEXT NOT NULL ${term}, request_id TEXT NOT NULL,
      hash TEXT NOT NULL, result TEXT NOT NULL CHECK(json_valid(result)), PRIMARY KEY(term_id, request_id)) STRICT`);
		if (prior) {
			const insert = db.prepare(`INSERT INTO ${receipts} VALUES(?,?,?,?)`);
			for (const row of db.prepare(`SELECT * FROM old_${receipts}`).all()) insert.run(termId(db, String(row.owner)), row.request_id, row.hash, row.result);
			db.exec(`DROP TABLE old_${receipts}`);
		}
	}
	decode(row) {
		const sources = this.db.prepare(`SELECT book_id AS bookId, lesson_id AS lessonId, page_id AS pageId,
      index_sha256 AS indexSha256, content_sha256 AS contentSha256, ${this.quote}
      FROM ${this.sources} WHERE term_id=? AND entry_id=? ORDER BY position`).all(String(row.term_id), String(row.id)).map((source) => Object.fromEntries(Object.entries(source).filter(([, value]) => value !== null)));
		const { term_id, created_at, updated_at, ...fields } = row;
		return this.cfg.parseEntry({
			...fields,
			createdAt: created_at,
			updatedAt: updated_at,
			sources
		});
	}
	/** List current entries, optionally limited to one textbook, lesson, or category. */
	list(owner, bookId, lessonId, category) {
		return this.db.prepare(`SELECT * FROM ${this.cfg.entriesTable} WHERE term_id=? ORDER BY updated_at DESC, rowid DESC`).all(termId(this.db, owner)).map((row) => this.decode(row)).filter((entry) => (!category || entry.category === category) && (!bookId || entry.sources.some((s) => s.bookId === bookId)) && (!lessonId || entry.sources.some((s) => s.lessonId === lessonId)));
	}
	/** Count total saved entries for one learner owner. */
	count(owner) {
		return Number(this.db.prepare(`SELECT COUNT(*) AS n FROM ${this.cfg.entriesTable} WHERE term_id=?`).get(termId(this.db, owner))?.n ?? 0);
	}
	/** Read exact entries in request order; missing or foreign entries are omitted. */
	byIds(owner, ids) {
		const unique = [...new Set(ids)];
		if (!unique.length) return [];
		const rows = new Map(this.db.prepare(`SELECT * FROM ${this.cfg.entriesTable} WHERE term_id=? AND id IN (${unique.map(() => "?").join(",")})`).all(termId(this.db, owner), ...unique).map((row) => {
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
			owner = termId(this.db, owner);
			const digest = sha256$1(json$1(request));
			const prior = this.db.prepare(`SELECT hash,result FROM ${this.cfg.receiptsTable} WHERE term_id=? AND request_id=?`).get(owner, request.requestId);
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
				this.db.prepare(`DELETE FROM ${this.cfg.entriesTable} WHERE term_id=? AND id=?`).run(owner, entry.id);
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
		const row = this.cfg.hasCategory ? this.db.prepare(`SELECT * FROM ${this.cfg.entriesTable} WHERE term_id=? AND category=? AND normalized=?`).get(owner, item.category, normalized) : this.db.prepare(`SELECT * FROM ${this.cfg.entriesTable} WHERE term_id=? AND normalized=?`).get(owner, normalized);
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
		this.saveEntry(owner, created, true);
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
			if (nextCategory !== entry.category && this.db.prepare(`SELECT id FROM ${this.cfg.entriesTable} WHERE term_id=? AND category=? AND normalized=? AND id<>?`).get(owner, nextCategory, entry.normalized, entry.id)) throw new TextbookError("conflict", this.cfg.messages.categoryCollision ?? this.cfg.messages.revisionConflict);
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
		const row = this.db.prepare(`SELECT * FROM ${this.cfg.entriesTable} WHERE term_id=? AND id=?`).get(owner, id);
		if (!row) throw new TextbookError("missing", this.cfg.messages.missing);
		const entry = this.decode(row);
		if (entry.revision !== revision) throw new TextbookError("conflict", this.cfg.messages.revisionConflict);
		return entry;
	}
	saveEntry(term, entry, insert = false) {
		const { entriesTable } = this.cfg;
		const fields = new Map(Object.entries(entry));
		const values = this.fields.map((key) => String(fields.get(key)));
		if (insert) this.db.prepare(`INSERT INTO ${entriesTable}(term_id,id,revision,normalized,${this.fields.join(",")},created_at,updated_at)
        VALUES(?,?,?,?,${values.map(() => "?").join(",")},?,?)`).run(term, entry.id, entry.revision, entry.normalized, ...values, entry.createdAt, entry.updatedAt);
		else {
			this.db.prepare(`UPDATE ${entriesTable} SET revision=?,${this.fields.map((key) => key + "=?").join(",")},updated_at=? WHERE term_id=? AND id=?`).run(entry.revision, ...values, entry.updatedAt, term, entry.id);
			this.db.prepare(`DELETE FROM ${this.sources} WHERE term_id=? AND entry_id=?`).run(term, entry.id);
		}
		const add = this.db.prepare(`INSERT INTO ${this.sources} VALUES(?,?,?,?,?,?,?,?,?)`);
		for (const [position, source] of entry.sources.entries()) add.run(term, entry.id, position, source.bookId, source.lessonId, source.pageId, source.indexSha256 ?? null, source.contentSha256, source[this.quote] ?? null);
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
/** A practice submission projected from the activity, answer and selected material. */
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
//#region lib/types/student/practice/rows.js
/** A selection is a resume handle. The activity and answer carry the learner's submission. */
const schema$1 = `CREATE TABLE practice_context(
  attempt_id TEXT PRIMARY KEY REFERENCES attempts ON DELETE CASCADE, request_id TEXT NOT NULL UNIQUE, request_hash TEXT,
  title TEXT NOT NULL, recording INTEGER NOT NULL, target_id TEXT, concept_id TEXT, item_id TEXT, kind TEXT NOT NULL,
  book_id TEXT, lesson_id TEXT, directory_digest TEXT, mode TEXT, selected_concept TEXT, has_practice INTEGER NOT NULL,
  audio_id TEXT, audio_hash TEXT, resume_revision INTEGER, resume_digest TEXT, explain_mode TEXT, prompt_at_submission TEXT
) STRICT;
CREATE INDEX practice_item ON practice_context(item_id,kind);
CREATE TRIGGER preserve_practice_prompt BEFORE UPDATE OF stem ON questions WHEN NEW.stem IS NOT OLD.stem
BEGIN
  UPDATE practice_context SET prompt_at_submission=OLD.stem WHERE prompt_at_submission IS NULL
    AND attempt_id IN (SELECT attempt_id FROM answers WHERE question_id=OLD.id);
END;
CREATE TABLE practice_entry_targets(
  attempt_id TEXT REFERENCES practice_context ON DELETE CASCADE, position INTEGER NOT NULL, entry_id TEXT NOT NULL,
  PRIMARY KEY(attempt_id,position)
) STRICT;
CREATE TABLE practice_mistake_targets(
  attempt_id TEXT REFERENCES practice_context ON DELETE CASCADE, position INTEGER NOT NULL, mistake_id TEXT NOT NULL, revision INTEGER NOT NULL,
  prior_response TEXT, prior_hint INTEGER, prior_note TEXT, PRIMARY KEY(attempt_id,position)
) STRICT;
CREATE INDEX reviewed_mistake ON practice_mistake_targets(mistake_id);`;
function selection(db, row) {
	const { kind, attempt_id } = row;
	const lesson = {
		bookId: row.book_id,
		lessonId: row.lesson_id
	};
	if (kind === "mistake" || kind === "mistakes") {
		const questions = db.prepare("SELECT * FROM practice_mistake_targets WHERE attempt_id=? ORDER BY position").all(attempt_id).map((r) => ({
			mistakeId: r.mistake_id,
			revision: r.revision,
			...r.prior_response !== null && { priorAttempt: {
				answer: r.prior_response,
				...r.prior_hint !== null && { usedHint: !!r.prior_hint },
				...r.prior_note !== null && { note: r.prior_note }
			} }
		}));
		return kind === "mistake" ? {
			kind,
			...questions[0],
			...row.explain_mode && { explainMode: row.explain_mode }
		} : {
			kind,
			questions,
			group: {
				...lesson,
				...row.selected_concept && { conceptId: row.selected_concept }
			}
		};
	}
	return {
		kind,
		...lesson,
		indexSha256: row.directory_digest,
		...row.mode && { mode: row.mode },
		...row.has_practice && { practice: row.selected_concept ? { conceptId: row.selected_concept } : {} },
		...row.audio_id && {
			audioId: row.audio_id,
			sha256: row.audio_hash
		},
		...row.resume_revision !== null && { resumeRevision: row.resume_revision },
		...row.resume_digest && { resumeContentSha256: row.resume_digest },
		...[
			"vocabulary",
			"chinese-wordbook",
			"math-notebook"
		].includes(String(kind)) && { entryIds: db.prepare("SELECT entry_id FROM practice_entry_targets WHERE attempt_id=? ORDER BY position").all(attempt_id).map((v) => v.entry_id) }
	};
}
function writeSelection(db, id, item, sourceId, changedPrompt) {
	const sel = item.selection;
	const lesson = sel.kind === "mistakes" ? sel.group : "bookId" in sel ? sel : void 0;
	db.prepare("INSERT INTO practice_context VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").run(id, item.id, item.requestHash ?? null, item.title, Number(item.recording), item.targetId ?? null, item.conceptId ?? null, sourceId, sel.kind, lesson?.bookId ?? null, lesson?.lessonId ?? null, "indexSha256" in sel ? sel.indexSha256 : null, "mode" in sel ? sel.mode : null, (sel.kind === "mistakes" ? sel.group.conceptId : sel.kind === "passage" ? sel.practice?.conceptId : null) ?? null, Number(sel.kind === "passage" && !!sel.practice), sel.kind === "audio" ? sel.audioId : null, sel.kind === "audio" ? sel.sha256 : null, sel.kind === "audio" ? sel.resumeRevision ?? null : null, sel.kind === "recitation" ? sel.resumeContentSha256 ?? null : null, sel.kind === "mistake" ? sel.explainMode ?? null : null, changedPrompt);
	if ("entryIds" in sel) sel.entryIds.forEach((entry, i) => db.prepare("INSERT INTO practice_entry_targets VALUES(?,?,?)").run(id, i, entry));
	(sel.kind === "mistake" ? [sel] : sel.kind === "mistakes" ? sel.questions : []).forEach((target, i) => {
		const prev = target.priorAttempt;
		db.prepare("INSERT INTO practice_mistake_targets VALUES(?,?,?,?,?,?,?)").run(id, i, target.mistakeId, target.revision, prev?.answer ?? null, prev?.usedHint === void 0 ? null : Number(prev.usedHint), prev?.note ?? null);
	});
}
function materialId(input) {
	if (!input) return null;
	const source = input.source;
	switch (source.kind) {
		case "variant": return "variant/" + source.variantId;
		case "pack": return "pack/" + source.callId + "/" + source.itemId;
		case "lab3d": return "lab3d/" + source.callId;
		case "prepared-item": return "item/" + source.itemId;
		case "reading": return "reading/" + source.segmentId;
	}
}
function subjectOf(db, sel, original) {
	if (original) return String(original.subject_id);
	const bookId = "bookId" in sel ? sel.bookId : sel.kind === "mistakes" ? sel.group.bookId : null;
	const subject = bookId && db.prepare("SELECT subject_id FROM textbooks WHERE book_id=?").get(bookId)?.subject_id;
	if (subject) return String(subject);
	return sel.kind === "vocabulary" ? "english" : sel.kind === "chinese-wordbook" ? "chinese" : sel.kind.startsWith("math-") ? "math" : "other";
}
function practiceQuestion(db, owner, item, itemId, input) {
	const sel = item.selection;
	const mistakeId = sel.kind === "mistake" ? sel.mistakeId : sel.kind === "mistakes" ? item.targetId : void 0;
	const original = mistakeId ? db.prepare(`SELECT q.id,q.subject_id,q.stem,coalesce(c.stem,q.stem) reviewed FROM mistakes m
    JOIN answers a ON m.answer_id=a.id JOIN questions q ON q.id=a.question_id LEFT JOIN question_amendments c ON c.question_id=q.id
    WHERE m.id=? AND q.owner=?`).get(mistakeId, owner) : void 0;
	if (original && input?.source.kind !== "variant" && (item.question === original.stem || item.question === original.reviewed)) return {
		id: String(original.id),
		source: "redo",
		changed: original.stem !== item.question ? item.question : null
	};
	const source = original || input?.source.kind === "variant" ? "variant" : "practice";
	const subject = subjectOf(db, sel, original);
	if (itemId) {
		const existing = db.prepare(`SELECT q.id FROM practice_context p JOIN answers a USING(attempt_id) JOIN questions q ON q.id=a.question_id
      WHERE p.kind=? AND p.item_id=? AND p.target_id IS ? AND p.book_id IS ? AND p.lesson_id IS ? AND p.directory_digest IS ?
      AND q.owner=? AND q.subject_id=? AND q.stem=? AND q.reference_answer IS ? LIMIT 1`).get(sel.kind, itemId, item.targetId ?? null, "bookId" in sel ? sel.bookId : null, "lessonId" in sel ? sel.lessonId : null, "indexSha256" in sel ? sel.indexSha256 : null, owner, subject, item.question, input?.acceptedAnswers?.[0] ?? null);
		if (existing) return {
			id: String(existing.id),
			source,
			changed: null
		};
	}
	const id = randomUUID();
	db.prepare(`INSERT INTO questions(id,owner,subject_id,type,stem,reference_answer,created_at) VALUES(?,?,?,?,?,?,?)`).run(id, owner, subject, input?.checkKind ?? source, item.question, input?.acceptedAnswers?.[0] ?? null, item.at);
	if (item.conceptId && "bookId" in sel) {
		const ref = db.prepare(`SELECT m.knowledge_point_id FROM textbook_knowledge_points m JOIN textbook_concept_sources s USING(book_id,concept_id)
      JOIN textbooks b USING(book_id) WHERE m.owner=? AND m.book_id=? AND m.concept_id=? AND s.chapter_id=? AND b.directory_hash=?`).get(owner, sel.bookId, item.conceptId, sel.bookId + ":" + sel.lessonId, sel.indexSha256);
		if (ref) replaceQuestionPoints(db, id, [{
			knowledgePointId: String(ref.knowledge_point_id),
			lessonId: sel.lessonId,
			conceptId: item.conceptId
		}], item.at);
	} else if (original) db.prepare(`INSERT INTO question_proposals(question_id,knowledge_point_id,reason,created_at) SELECT ?,knowledge_point_id,'关联错题的知识点，需核对变式题',? FROM question_knowledge_points WHERE question_id=?`).run(id, item.at, original.id);
	return {
		id,
		source,
		changed: null
	};
}
var PracticeRows = class {
	db;
	constructor(db) {
		this.db = db;
		if (db.prepare("SELECT 1 FROM sqlite_schema WHERE name='practice_context'").get()) return;
		migrateTables(db, () => {
			db.exec(schema$1);
			if (!db.prepare("SELECT 1 FROM sqlite_schema WHERE name='practice_attempts'").get()) return;
			for (const row of db.prepare("SELECT * FROM practice_attempts ORDER BY rowid").all()) {
				const item = persistedPracticeAttemptSchema.parse(JSON.parse(String(row.body)));
				if (row.id !== item.id || row.session_id !== item.sessionId || row.at !== item.at) throw new Error("历史复习记录与身份不一致");
				this.insert(String(row.owner), item);
			}
			db.exec("DROP TABLE practice_attempts");
		});
	}
	insert(owner, item, input) {
		const db = this.db, id = randomUUID(), answerId = randomUUID(), source = materialId(input);
		const question = practiceQuestion(db, owner, item, source, input);
		const { learnerId, termId } = ownerParts(owner);
		db.prepare(`INSERT INTO attempts(id,owner,learner_id,term_id,source,source_session_id,started_at,submitted_at,status)
      VALUES(?,?,?,?,?,?,?,?,'confirmed')`).run(id, owner, learnerId, termId, question.source, item.sessionId, item.at, item.at);
		const judgment = item.outcome === "incorrect" ? "wrong" : item.outcome;
		db.prepare(`INSERT INTO answers(id,attempt_id,question_id,slot,response,display_response,judgment,grading,answered_at,feedback,hint,confirmed)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`).run(answerId, id, question.id, question.id, input?.answer ?? item.answer, input?.resolvedEvaluation ? item.answer : null, judgment, input?.selfOutcome ? "self" : input?.checkKind ?? "historical", item.at, item.feedback, item.hint, Number(judgment !== "unknown"));
		writeSelection(db, id, item, source, question.changed);
		const target = item.selection.kind === "mistake" ? item.selection.mistakeId : item.selection.kind === "mistakes" ? item.targetId : void 0;
		if (target) {
			const parent = db.prepare(`SELECT a.id,a.question_id FROM mistakes m JOIN answers a ON a.id=m.answer_id JOIN attempts t ON t.id=a.attempt_id
        WHERE m.id=? AND t.owner=?`).get(target, owner);
			if (parent) {
				db.prepare("INSERT INTO review_activities VALUES(?,?)").run(answerId, parent.id);
				if (question.source === "variant") db.prepare("UPDATE questions SET variant_of=? WHERE id=?").run(parent.question_id, question.id);
				refreshProgress(db, String(parent.id));
			}
		}
		return answerId;
	}
	read(row) {
		return persistedPracticeAttemptSchema.parse({
			id: row.request_id,
			...row.request_hash && { requestHash: row.request_hash },
			sessionId: row.source_session_id,
			at: row.started_at,
			title: row.title,
			question: row.prompt_at_submission ?? row.stem,
			answer: row.display_response ?? row.response ?? "",
			recording: !!row.recording,
			outcome: row.judgment === "wrong" ? "incorrect" : row.judgment,
			hint: row.hint,
			feedback: row.feedback,
			...row.target_id && { targetId: row.target_id },
			...row.concept_id && { conceptId: row.concept_id },
			selection: selection(this.db, row)
		});
	}
	query = `SELECT p.*,t.owner,t.source_session_id,t.started_at,q.stem,a.display_response,a.response,a.judgment,a.hint,a.feedback
    FROM practice_context p JOIN attempts t ON t.id=p.attempt_id JOIN answers a ON a.attempt_id=t.id JOIN questions q ON q.id=a.question_id`;
	find(owner, requestId) {
		const row = this.db.prepare(this.query + " WHERE p.request_id=?").get(requestId);
		if (!row) return;
		if (row.owner !== owner) throw new Error("练习记录的身份已用于其他学习档案");
		return this.read(row);
	}
	list(owner, limit) {
		return this.db.prepare(this.query + " WHERE t.owner=? ORDER BY t.started_at DESC,p.request_id LIMIT ?").all(owner, limit).map((row) => this.read(row));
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
//#region lib/types/student/practice/store.js
/** Practice is one of the sources of the shared answer history. */
var PracticeStore = class {
	db;
	mistakes;
	rows;
	constructor(db, mistakes) {
		this.db = db;
		this.mistakes = mistakes;
		this.rows = new PracticeRows(db);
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
		return runImmediateTransaction(this.db, () => {
			const prior = this.rows.find(owner, input.requestId);
			if (!prior) {
				const answerId = this.rows.insert(owner, attempt, input);
				publishPracticeAnswer(this.db, this.mistakes, owner, answerId);
				return {
					attempt,
					duplicated: false
				};
			}
			if (!(prior.sessionId === attempt.sessionId && prior.title === attempt.title && prior.question === attempt.question && prior.answer === attempt.answer && prior.recording === attempt.recording && prior.outcome === attempt.outcome && prior.hint === attempt.hint && prior.feedback === attempt.feedback && prior.targetId === attempt.targetId && prior.conceptId === attempt.conceptId && (prior.requestHash === void 0 || prior.requestHash === attempt.requestHash) && JSON.stringify(prior.selection) === JSON.stringify(attempt.selection))) throw new Error("该作答请求身份已用于不同的练习内容");
			return {
				attempt: prior,
				duplicated: true
			};
		});
	}
	/** Return an exact retry before its source is re-read, which may have expired or changed. */
	retry(owner, sessionId, raw) {
		const input = practiceRecordInputSchema.parse(raw);
		const prior = this.rows.find(owner, input.requestId);
		if (!prior) return void 0;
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
		return this.rows.list(owner, limit);
	}
	/** Project persisted local practice attempts into unified LearningEvidence rows. */
	evidence(owner) {
		return this.list(owner, -1).map((item) => ({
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
z.object({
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
const schema = `CREATE TABLE IF NOT EXISTS cadence_lessons (
  term_id TEXT NOT NULL REFERENCES terms(term_id),
  period TEXT NOT NULL CHECK(period IN ('daily','weekly','monthly')),
  window_start TEXT NOT NULL CHECK(length(window_start)=10 AND date(window_start) IS window_start),
  lesson_id TEXT NOT NULL,
  completed_at INTEGER,
  PRIMARY KEY(term_id, period, window_start, lesson_id),
  CHECK(period <> 'weekly' OR strftime('%w', window_start) IS '1'),
  CHECK(period <> 'monthly' OR substr(window_start, 9) = '01')
) STRICT;
CREATE TABLE IF NOT EXISTS cadence_mistakes (
  term_id TEXT NOT NULL REFERENCES terms(term_id),
  period TEXT NOT NULL CHECK(period IN ('daily','weekly','monthly')),
  window_start TEXT NOT NULL CHECK(length(window_start)=10 AND date(window_start) IS window_start),
  mistake_id TEXT NOT NULL,
  completed_at INTEGER,
  PRIMARY KEY(term_id, period, window_start, mistake_id),
  CHECK(period <> 'weekly' OR strftime('%w', window_start) IS '1'),
  CHECK(period <> 'monthly' OR substr(window_start, 9) = '01')
) STRICT;
CREATE TABLE IF NOT EXISTS cadence_papers (
  term_id TEXT NOT NULL REFERENCES terms(term_id),
  period TEXT NOT NULL CHECK(period IN ('daily','weekly','monthly')),
  window_start TEXT NOT NULL CHECK(length(window_start)=10 AND date(window_start) IS window_start),
  paper_id TEXT NOT NULL,
  position INTEGER NOT NULL CHECK(position >= 0),
  PRIMARY KEY(term_id, period, window_start, paper_id),
  UNIQUE(term_id, period, window_start, position),
  CHECK(period <> 'weekly' OR strftime('%w', window_start) IS '1'),
  CHECK(period <> 'monthly' OR substr(window_start, 9) = '01')
) STRICT;
CREATE TABLE IF NOT EXISTS english_touches (
  term_id TEXT NOT NULL REFERENCES terms(term_id),
  touch_date TEXT NOT NULL CHECK(length(touch_date)=10 AND date(touch_date) IS touch_date),
  kind TEXT NOT NULL CHECK(kind IN ('listening','reading','vocab')),
  note TEXT NOT NULL,
  at INTEGER NOT NULL,
  PRIMARY KEY(term_id, touch_date)
) STRICT;
CREATE TABLE IF NOT EXISTS reading_entries (
  id TEXT PRIMARY KEY,
  term_id TEXT NOT NULL REFERENCES terms(term_id),
  read_date TEXT NOT NULL CHECK(length(read_date)=10 AND date(read_date) IS read_date),
  title TEXT NOT NULL,
  category TEXT NOT NULL CHECK(category IN ('workbook','book','story','poem','science')),
  chars INTEGER NOT NULL CHECK(chars >= 0),
  pages INTEGER NOT NULL CHECK(pages >= 0),
  source_key TEXT,
  content TEXT,
  note TEXT NOT NULL,
  created_at INTEGER NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS reading_entries_term_date ON reading_entries(term_id, read_date DESC);
CREATE UNIQUE INDEX IF NOT EXISTS reading_entries_source_key ON reading_entries(term_id, source_key) WHERE source_key IS NOT NULL;`;
const DAY = 864e5;
const pad2 = (value) => String(value).padStart(2, "0");
const isoDate = (date) => `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
/** Convert a Host window key into its local calendar start without consulting the migration day. */
function windowStartOf(period, windowKey) {
	if (period === "daily") return windowKey;
	if (period === "monthly") return `${windowKey}-01`;
	const match = /^(\d{4})-W(\d{2})$/u.exec(windowKey);
	if (!match) throw new Error("Invalid cadence window key");
	const year = Number(match[1]), week = Number(match[2]);
	const januaryFourth = new Date(Date.UTC(year, 0, 4));
	const mondayOfWeekOne = new Date(Date.UTC(year, 0, 4 - ((januaryFourth.getUTCDay() || 7) - 1)));
	return isoDate(new Date(mondayOfWeekOne.getTime() + (week - 1) * 7 * DAY));
}
const tableExists = (db, table) => !!db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name=?").get(table);
const tableColumns = (db, table) => db.prepare(`PRAGMA table_info(${table})`).all().map((row) => String(row.name));
const isPeriod = (value) => value === "daily" || value === "weekly" || value === "monthly";
function transaction(db, fn) {
	let result;
	migrateTables(db, () => {
		result = fn();
	});
	return result;
}
/** Read legacy check-in JSON without applying the old 200/50 truncation limits. */
function legacyCheckIn(raw) {
	const value = JSON.parse(raw);
	if (!value || typeof value !== "object" || !isPeriod(value.period) || typeof value.windowKey !== "string" || !Array.isArray(value.completedLessonKeys) || !Array.isArray(value.completedMistakeIds) || !Array.isArray(value.examVersionIds)) throw new Error("Invalid legacy cadence check-in");
	return {
		period: value.period,
		windowKey: value.windowKey,
		completedLessonKeys: value.completedLessonKeys.map(String),
		completedMistakeIds: value.completedMistakeIds.map(String),
		examVersionIds: value.examVersionIds.map(String),
		updatedAt: Number(value.updatedAt)
	};
}
/** Owner-scoped relational storage for cadence check-ins, English daily touches, and Chinese reading accumulation. */
var CadenceStore = class {
	db;
	constructor(db) {
		this.db = db;
		transaction(db, () => this.ensure());
	}
	ensure() {
		this.db.exec(schema);
		if (tableExists(this.db, "study_cadence_checkins") && tableColumns(this.db, "study_cadence_checkins").includes("body")) {
			this.migrateCheckIns();
			this.db.exec("DROP TABLE study_cadence_checkins");
		}
		if (tableExists(this.db, "study_english_touches") && tableColumns(this.db, "study_english_touches").includes("body")) {
			this.migrateEnglishTouches();
			this.db.exec("DROP TABLE study_english_touches");
		}
		if (tableExists(this.db, "study_reading_entries") && tableColumns(this.db, "study_reading_entries").includes("body")) {
			this.migrateReadings();
			this.db.exec("DROP TABLE study_reading_entries");
		}
	}
	migrateCheckIns() {
		const insertLesson = this.db.prepare("INSERT OR IGNORE INTO cadence_lessons(term_id,period,window_start,lesson_id,completed_at) VALUES(?,?,?,?,NULL)");
		const insertMistake = this.db.prepare("INSERT OR IGNORE INTO cadence_mistakes(term_id,period,window_start,mistake_id,completed_at) VALUES(?,?,?,?,NULL)");
		const insertPaper = this.db.prepare("INSERT INTO cadence_papers(term_id,period,window_start,paper_id,position) VALUES(?,?,?,?,?)");
		for (const row of this.db.prepare("SELECT owner,body FROM study_cadence_checkins ORDER BY rowid").all()) {
			const checkIn = legacyCheckIn(String(row.body));
			const term = termId(this.db, String(row.owner));
			const windowStart = windowStartOf(checkIn.period, checkIn.windowKey);
			for (const lessonId of new Set(checkIn.completedLessonKeys)) insertLesson.run(term, checkIn.period, windowStart, lessonId);
			for (const mistakeId of new Set(checkIn.completedMistakeIds)) insertMistake.run(term, checkIn.period, windowStart, mistakeId);
			const resolve = this.db.prepare("SELECT 1 FROM sqlite_schema WHERE name='paper_version_aliases'").get() ? this.db.prepare("SELECT paper_id FROM paper_version_aliases WHERE version_id=?") : void 0;
			[...new Set(checkIn.examVersionIds.map((id) => String(resolve?.get(id)?.paper_id ?? id)))].forEach((paperId, index) => insertPaper.run(term, checkIn.period, windowStart, paperId, index));
		}
	}
	migrateEnglishTouches() {
		const insert = this.db.prepare("INSERT OR REPLACE INTO english_touches(term_id,touch_date,kind,note,at) VALUES(?,?,?,?,?)");
		for (const row of this.db.prepare("SELECT owner,body FROM study_english_touches ORDER BY rowid").all()) {
			const touch = englishTouchSchema.parse(JSON.parse(String(row.body)));
			insert.run(termId(this.db, String(row.owner)), touch.date, touch.kind, touch.note, touch.at);
		}
	}
	migrateReadings() {
		const insert = this.db.prepare(`INSERT OR IGNORE INTO reading_entries(id,term_id,read_date,title,category,chars,pages,source_key,content,note,created_at)
      VALUES(?,?,?,?,?,?,?,?,?,?,?)`);
		for (const row of this.db.prepare("SELECT owner,body FROM study_reading_entries ORDER BY rowid").all()) {
			const entry = readingEntrySchema.parse(JSON.parse(String(row.body)));
			insert.run(entry.id, termId(this.db, String(row.owner)), entry.date, entry.title, entry.category, entry.chars, entry.pages, entry.sourceKey ?? null, entry.content ?? null, entry.note, entry.at);
		}
	}
	/** Read one period check-in record, returning an empty baseline when none exists yet. */
	readCheckIn(owner, period, windowKey, now = Date.now()) {
		const term = termId(this.db, owner);
		const windowStart = windowStartOf(period, windowKey);
		const lessons = this.db.prepare("SELECT lesson_id,completed_at FROM cadence_lessons WHERE term_id=? AND period=? AND window_start=? ORDER BY rowid").all(term, period, windowStart);
		const mistakes = this.db.prepare("SELECT mistake_id,completed_at FROM cadence_mistakes WHERE term_id=? AND period=? AND window_start=? ORDER BY rowid").all(term, period, windowStart);
		const papers = this.db.prepare("SELECT paper_id FROM cadence_papers WHERE term_id=? AND period=? AND window_start=? ORDER BY position").all(term, period, windowStart);
		let updatedAt = 0;
		for (const row of [...lessons, ...mistakes]) if (row.completed_at !== null) updatedAt = Math.max(updatedAt, Number(row.completed_at));
		return {
			period,
			windowKey,
			completedLessonKeys: lessons.map((row) => String(row.lesson_id)),
			completedMistakeIds: mistakes.map((row) => String(row.mistake_id)),
			examVersionIds: papers.map((row) => String(row.paper_id)),
			updatedAt: updatedAt || now
		};
	}
	/** Toggle manual completion of one lesson or mistake item inside a specific review window without truncation. */
	setItemDone(owner, period, windowKey, itemKind, itemKey, done, now = Date.now()) {
		const term = termId(this.db, owner), windowStart = windowStartOf(period, windowKey);
		transaction(this.db, () => {
			const table = itemKind === "lesson" ? "cadence_lessons" : "cadence_mistakes";
			const column = itemKind === "lesson" ? "lesson_id" : "mistake_id";
			if (done) this.db.prepare(`INSERT INTO ${table}(term_id,period,window_start,${column},completed_at) VALUES(?,?,?,?,?)
          ON CONFLICT(term_id,period,window_start,${column}) DO UPDATE SET completed_at=COALESCE(${table}.completed_at,excluded.completed_at)`).run(term, period, windowStart, itemKey, now);
			else this.db.prepare(`DELETE FROM ${table} WHERE term_id=? AND period=? AND window_start=? AND ${column}=?`).run(term, period, windowStart, itemKey);
		});
		return this.readCheckIn(owner, period, windowKey, now);
	}
	/** Record a generated review paper against a cadence window, newest first, retaining every reference. */
	recordExamVersion(owner, period, windowKey, versionId, now = Date.now()) {
		const term = termId(this.db, owner), windowStart = windowStartOf(period, windowKey);
		transaction(this.db, () => {
			const papers = [versionId, ...this.db.prepare("SELECT paper_id FROM cadence_papers WHERE term_id=? AND period=? AND window_start=? ORDER BY position").all(term, period, windowStart).map((row) => String(row.paper_id)).filter((id) => id !== versionId)];
			this.db.prepare("DELETE FROM cadence_papers WHERE term_id=? AND period=? AND window_start=?").run(term, period, windowStart);
			const insert = this.db.prepare("INSERT INTO cadence_papers(term_id,period,window_start,paper_id,position) VALUES(?,?,?,?,?)");
			papers.forEach((paperId, index) => insert.run(term, period, windowStart, paperId, index));
		});
		return this.readCheckIn(owner, period, windowKey, now);
	}
	/** List daily English continuity touch records for one owner. */
	listEnglishTouches(owner) {
		const term = termId(this.db, owner);
		return this.db.prepare("SELECT touch_date,kind,note,at FROM english_touches WHERE term_id=? ORDER BY touch_date DESC").all(term).map((row) => englishTouchSchema.parse({
			date: String(row.touch_date),
			kind: row.kind,
			note: String(row.note),
			at: Number(row.at)
		}));
	}
	/** Idempotently record a daily English continuity touch; the last touch of the day replaces earlier ones. */
	recordEnglishTouch(owner, input) {
		const entry = englishTouchSchema.parse({
			date: input.date,
			kind: input.kind,
			note: input.note ?? "",
			at: input.at ?? Date.now()
		});
		const term = termId(this.db, owner);
		this.db.prepare(`INSERT INTO english_touches(term_id,touch_date,kind,note,at) VALUES(?,?,?,?,?)
      ON CONFLICT(term_id,touch_date) DO UPDATE SET kind=excluded.kind,note=excluded.note,at=excluded.at`).run(term, entry.date, entry.kind, entry.note, entry.at);
		return entry;
	}
	/** List Chinese reading accumulation entries for one owner, newest first. */
	listReadings(owner) {
		const term = termId(this.db, owner);
		return this.db.prepare(`SELECT id,read_date,title,category,chars,pages,source_key,content,note,created_at
      FROM reading_entries WHERE term_id=? ORDER BY read_date DESC, rowid DESC`).all(term).map((row) => readingEntrySchema.parse({
			id: String(row.id),
			date: String(row.read_date),
			title: String(row.title),
			category: row.category,
			chars: Number(row.chars),
			pages: Number(row.pages),
			note: String(row.note),
			at: Number(row.created_at),
			...row.source_key !== null ? { sourceKey: String(row.source_key) } : {},
			...row.content !== null ? { content: String(row.content) } : {}
		}));
	}
	/** Add one Chinese reading accumulation entry; deduplicates by sourceKey when marking a built-in passage read. */
	logReading(owner, input) {
		const term = termId(this.db, owner), now = input.at ?? Date.now();
		return transaction(this.db, () => {
			if (input.sourceKey) {
				const existing = this.db.prepare("SELECT id,read_date,title,category,chars,pages,source_key,content,note,created_at FROM reading_entries WHERE term_id=? AND source_key=?").get(term, input.sourceKey);
				if (existing) {
					const prior = readingEntrySchema.parse({
						id: String(existing.id),
						date: String(existing.read_date),
						title: String(existing.title),
						category: existing.category,
						chars: Number(existing.chars),
						pages: Number(existing.pages),
						note: String(existing.note),
						at: Number(existing.created_at),
						...existing.source_key !== null ? { sourceKey: String(existing.source_key) } : {},
						...existing.content !== null ? { content: String(existing.content) } : {}
					});
					const updated = readingEntrySchema.parse({
						...prior,
						date: input.date,
						title: input.title,
						chars: input.chars || prior.chars,
						pages: input.pages || prior.pages,
						note: input.note || prior.note,
						at: now
					});
					this.db.prepare("UPDATE reading_entries SET read_date=?,title=?,chars=?,pages=?,note=?,created_at=? WHERE id=? AND term_id=?").run(updated.date, updated.title, updated.chars, updated.pages, updated.note, updated.at, prior.id, term);
					return updated;
				}
			}
			const entry = readingEntrySchema.parse({
				...input,
				id: `read_${randomUUID().replace(/-/gu, "").slice(0, 16)}`,
				note: input.note ?? "",
				at: now
			});
			this.db.prepare(`INSERT INTO reading_entries(id,term_id,read_date,title,category,chars,pages,source_key,content,note,created_at)
        VALUES(?,?,?,?,?,?,?,?,?,?,?)`).run(entry.id, term, entry.date, entry.title, entry.category, entry.chars, entry.pages, entry.sourceKey ?? null, entry.content ?? null, entry.note, entry.at);
			return entry;
		});
	}
	/** Delete one Chinese reading entry owned by this learner/term. */
	removeReading(owner, id) {
		const term = termId(this.db, owner);
		return this.db.prepare("DELETE FROM reading_entries WHERE id=? AND term_id=?").run(id, term).changes > 0;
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
/** Additive SQLite storage for the extracurricular reading shelf (paper books) and private imported passage library. */
const bookColumns = `id,title,author,genre,total_pages AS totalPages,current_page AS currentPage,
  chars_per_page AS charsPerPage,status,catalog_id AS catalogId,note,started_at AS startedAt,
  finished_at AS finishedAt,updated_at AS updatedAt`;
const passageColumns = `id,title,author,genre,source_label AS sourceLabel,content,chars,read_count AS readCount,
  last_read_at AS lastReadAt,created_at AS createdAt,updated_at AS updatedAt`;
function decodeBook({ catalogId, ...row }) {
	return shelfBookSchema.parse(catalogId == null ? row : {
		...row,
		catalogId
	});
}
var ReadingStore = class {
	db;
	constructor(db) {
		this.db = db;
		migrateTables(db, () => {
			const term = db.prepare("SELECT 1 FROM sqlite_schema WHERE name='terms'").get() ? "REFERENCES terms(term_id)" : "";
			db.exec(`CREATE TABLE IF NOT EXISTS reading_books (
        id TEXT PRIMARY KEY, term_id TEXT NOT NULL ${term}, title TEXT NOT NULL, author TEXT NOT NULL, genre TEXT NOT NULL,
        total_pages INTEGER NOT NULL CHECK(total_pages>0), current_page INTEGER NOT NULL CHECK(current_page BETWEEN 0 AND total_pages),
        chars_per_page INTEGER NOT NULL, status TEXT NOT NULL CHECK(status IN ('reading','finished')),
        catalog_id TEXT, note TEXT NOT NULL, started_at INTEGER NOT NULL, finished_at INTEGER, updated_at INTEGER NOT NULL
      ) STRICT;
      CREATE INDEX IF NOT EXISTS reading_books_term ON reading_books(term_id,updated_at DESC);
      CREATE TABLE IF NOT EXISTS reading_passages (
        id TEXT PRIMARY KEY, term_id TEXT NOT NULL ${term}, title TEXT NOT NULL, author TEXT NOT NULL, genre TEXT NOT NULL,
        source_label TEXT NOT NULL, content TEXT NOT NULL, chars INTEGER NOT NULL, read_count INTEGER NOT NULL CHECK(read_count>=0),
        last_read_at INTEGER, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
      ) STRICT;
      CREATE INDEX IF NOT EXISTS reading_passages_term ON reading_passages(term_id,created_at DESC);`);
			for (const table of ["study_reading_books", "study_reading_passages"]) {
				if (!db.prepare("SELECT 1 FROM sqlite_schema WHERE name=?").get(table)) continue;
				for (const row of db.prepare(`SELECT * FROM ${table} ORDER BY rowid`).all()) {
					const raw = JSON.parse(String(row.body));
					if (table === "study_reading_books") this.insertBook(String(row.owner), shelfBookSchema.parse(raw));
					else this.insertPassage(String(row.owner), readingPassageSchema.parse(raw));
					if (!raw || typeof raw !== "object" || !("id" in raw) || raw.id !== row.id) throw new Error("阅读记录标识不一致");
				}
				db.exec(`DROP TABLE ${table}`);
			}
		});
	}
	transaction(fn) {
		return runImmediateTransaction(this.db, fn);
	}
	insertBook(owner, b) {
		this.db.prepare("INSERT INTO reading_books VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)").run(b.id, termId(this.db, owner), b.title, b.author, b.genre, b.totalPages, b.currentPage, b.charsPerPage, b.status, b.catalogId ?? null, b.note, b.startedAt, b.finishedAt, b.updatedAt);
	}
	insertPassage(owner, p) {
		this.db.prepare("INSERT INTO reading_passages VALUES(?,?,?,?,?,?,?,?,?,?,?,?)").run(p.id, termId(this.db, owner), p.title, p.author, p.genre, p.sourceLabel, p.content, p.chars, p.readCount, p.lastReadAt, p.createdAt, p.updatedAt);
	}
	/** List all books on the learner's extracurricular reading shelf, reading first then most recently updated. */
	listBooks(owner) {
		return this.db.prepare(`SELECT ${bookColumns} FROM reading_books WHERE term_id=? ORDER BY rowid DESC`).all(termId(this.db, owner)).map(decodeBook).sort((a, b) => a.status !== b.status ? a.status === "reading" ? -1 : 1 : b.updatedAt - a.updatedAt);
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
		this.insertBook(owner, book);
		return book;
	}
	/** Update reading progress on one shelf book and return both the updated book and delta pages read. */
	updateBookProgress(owner, id, currentPage, note, now = Date.now()) {
		const term = termId(this.db, owner);
		const row = this.db.prepare(`SELECT ${bookColumns} FROM reading_books WHERE id=? AND term_id=?`).get(id, term);
		if (!row) throw new Error("找不到书架上的这本书");
		const prior = decodeBook(row);
		const clamped = Math.min(prior.totalPages, Math.max(0, currentPage)), deltaPages = Math.max(0, clamped - prior.currentPage), finished = clamped >= prior.totalPages;
		const next = shelfBookSchema.parse({
			...prior,
			currentPage: clamped,
			status: finished ? "finished" : "reading",
			finishedAt: finished ? prior.finishedAt ?? now : null,
			note: note !== void 0 ? note : prior.note,
			updatedAt: now
		});
		this.db.prepare("UPDATE reading_books SET current_page=?,status=?,finished_at=?,note=?,updated_at=? WHERE id=? AND term_id=?").run(next.currentPage, next.status, next.finishedAt, next.note, now, id, term);
		return {
			book: next,
			deltaPages
		};
	}
	/** Remove one book from the reading shelf. */
	removeBook(owner, id) {
		return this.db.prepare("DELETE FROM reading_books WHERE id=? AND term_id=?").run(id, termId(this.db, owner)).changes > 0;
	}
	/** List all imported/pasted passages in the learner's private reading library, newest first. */
	listPassages(owner) {
		return this.db.prepare(`SELECT ${passageColumns} FROM reading_passages WHERE term_id=? ORDER BY created_at DESC,rowid DESC`).all(termId(this.db, owner)).map((row) => readingPassageSchema.parse(row));
	}
	/** Lightweight passage metadata for profile and cadence summaries without reading full passage bodies. */
	listPassageMeta(owner) {
		return this.db.prepare(`SELECT id, genre, read_count FROM reading_passages WHERE term_id=? ORDER BY rowid DESC`).all(termId(this.db, owner)).map((row) => ({
			id: String(row.id),
			genre: String(row.genre ?? "story"),
			readCount: Number(row.read_count ?? 0)
		}));
	}
	/** Import one or more parsed passages, deduplicating identical title+content pairs. */
	importPassages(owner, genre, items, now = Date.now()) {
		const existingKeys = new Set(this.listPassages(owner).map((p) => `${p.title}::${p.content}`));
		const added = [];
		for (const item of items) {
			const dedupKey = `${item.title}::${item.content}`;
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
			this.insertPassage(owner, passage);
			added.push(passage);
		}
		return added;
	}
	/** Increment read count for one private reading library passage. */
	markPassageRead(owner, id, now = Date.now()) {
		const term = termId(this.db, owner);
		const row = this.db.prepare(`SELECT ${passageColumns} FROM reading_passages WHERE id=? AND term_id=?`).get(id, term);
		if (!row) throw new Error("找不到这篇课外阅读短文");
		const prior = readingPassageSchema.parse(row);
		const next = readingPassageSchema.parse({
			...prior,
			readCount: prior.readCount + 1,
			lastReadAt: now,
			updatedAt: now
		});
		this.db.prepare("UPDATE reading_passages SET read_count=?,last_read_at=?,updated_at=? WHERE id=? AND term_id=?").run(next.readCount, now, now, id, term);
		return next;
	}
	/** Delete one private reading library passage. */
	removePassage(owner, id) {
		return this.db.prepare("DELETE FROM reading_passages WHERE id=? AND term_id=?").run(id, termId(this.db, owner)).changes > 0;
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
/** Upgrade older records to relational v5 storage and prevent older clients from reopening it. */
var StudentRecordStore = class {
	path;
	workspace;
	db;
	documents;
	courses;
	readCache = /* @__PURE__ */ new Map();
	readVersion = "";
	mistakes;
	audio;
	learningProfile;
	learningRewards;
	school;
	exams;
	bank;
	workbooks;
	knowledgePoints;
	vocabulary;
	chineseWordbook;
	mathNotebook;
	practice;
	cadence;
	reading;
	constructor(path, workspace = dirname(path), priorDirectories = []) {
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
			const { upgrading, references, initialized } = beginWorkspace(this.db);
			const pending = upgrading ? stageMistakes(this.db) : void 0;
			this.knowledgePoints = new KnowledgePointCatalog(this.db);
			ensureSections(this.db);
			this.courses = new CourseStore(this.db, workspace);
			this.documents = new StudentDocuments(this.db, workspace);
			this.mistakes = new MistakeStore(this.db, workspace, () => json(this.courseOwner()));
			const ownerKey = json(this.courseOwner());
			const missing = this.db.prepare(`SELECT DISTINCT b.book_id, b.subject_id AS subject FROM textbooks b
        JOIN textbook_concepts c ON c.book_id=b.book_id AND c.retired_at IS NULL
        LEFT JOIN textbook_knowledge_points s ON s.book_id=c.book_id AND s.concept_id=c.concept_id AND s.owner=?
        WHERE s.knowledge_point_id IS NULL AND b.subject_id!='other'`).all(ownerKey);
			for (const row of missing) {
				const index = knowledgeIndexSchema.parse(this.documents.read(`.study/textbooks/${row.book_id}/knowledge.json`));
				const subject = bookSchema.shape.subject.parse(row.subject);
				if (subject !== "other") this.knowledgePoints.registerTextbookIndex(ownerKey, subject, index);
			}
			if (upgrading) for (const row of this.db.prepare("SELECT DISTINCT owner,book_id FROM textbook_knowledge_points").all()) this.knowledgePoints.refreshSources(String(row.owner), String(row.book_id));
			const rows = WorkbookStore.openRows(this.db, this.knowledgePoints);
			this.workbooks = new WorkbookStore(this.db, this.mistakes, this.knowledgePoints, rows);
			pending?.prepare(this.mistakes.data, ownerKey, this.workbooks);
			this.school = new SchoolPaperStore(this.db, this.mistakes);
			this.exams = new ExamStore(this.db, workspace, this.mistakes);
			this.bank = new QuestionBank(this.db, this.knowledgePoints, this.mistakes, this.exams);
			if (upgrading) {
				for (const before of [...references, ...priorDirectories]) {
					const after = readDirectory(this.db, before.bookId);
					if (!after || before.review.candidateSha256 === after.review.candidateSha256) continue;
					const { bookId, pages, lessons, concepts } = before;
					if (recordHash(json({
						bookId,
						pages,
						lessons,
						concepts
					})) !== before.review.candidateSha256) throw new Error("Invalid legacy review digest");
					pending?.translate(this.migrateLinks(before, after, false));
				}
				const current = /* @__PURE__ */ new Map();
				for (const w of this.workbooks.snapshot(ownerKey).books) {
					if (w.archived) continue;
					const index = readDirectory(this.db, w.bookId);
					if (!index) continue;
					const book = bookSchema.parse(this.documents.read(`.study/textbooks/${w.bookId}/book.json`));
					const catalog = publishedBook(book, index, new Map(this.db.prepare("SELECT page_id,printed_page FROM pages WHERE book_id=?").all(w.bookId).map((p) => [String(p.page_id), String(p.printed_page)])));
					current.set(book.id, catalog);
					this.workbooks.reconcile(w, catalog);
				}
				pending?.finish(this.mistakes.data, ownerKey);
				this.bank.review.importWorkbook(ownerKey, this.workbooks, current);
			}
			ensureDiagnosis(this.db, ownerKey);
			this.audio = new LessonAudioStore(this.db, workspace);
			this.learningProfile = new LearningProfileStore(this.db);
			this.learningRewards = new LearningRewardStore(this.db);
			this.vocabulary = new VocabularyStore(this.db);
			this.chineseWordbook = new ChineseWordbookStore(this.db);
			this.mathNotebook = new MathNotebookStore(this.db);
			this.practice = new PracticeStore(this.db, this.mistakes);
			this.cadence = new CadenceStore(this.db);
			this.reading = new ReadingStore(this.db);
			this.unifyProfile();
			if (initialized && this.db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='review_receipts'").get() && !this.db.prepare("SELECT 1 FROM review_receipts LIMIT 1").get()) this.db.exec("DROP TABLE review_receipts");
			finishWorkspace(this.db, initialized);
		} catch (error) {
			if (this.db.isTransaction) this.db.exec("ROLLBACK");
			this.db.close();
			throw error;
		}
	}
	transaction(fn) {
		return runImmediateTransaction(this.db, fn);
	}
	scopedEvidence(rows, books, filter) {
		return scopeHistory(this.db, json(this.courseOwner()), rows, books, filter);
	}
	answerEvidence(session, contexts) {
		return recordEvidence(this.db, json(this.courseOwner()), session, contexts);
	}
	graph(command) {
		return graphCommand(this.db, json(this.courseOwner()), command);
	}
	migrateLinks(before, after, publication) {
		if (before.bookId !== after.bookId) throw new Error("Historical catalog belongs to another book.");
		const book = bookSchema.parse(this.documents.read(`.study/textbooks/${after.bookId}/book.json`));
		const printed = new Map(this.db.prepare("SELECT page_id, printed_page FROM pages WHERE book_id=?").all(book.id).map((p) => [String(p.page_id), String(p.printed_page ?? "")]));
		const migrate = catalogLinkMigration(book, before, after, printed, publication);
		this.workbooks.migrateCatalog(publishedBook(book, after, printed), publishedBook(book, before, printed), migrate, publication);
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
		return migrate;
	}
	runMigrationOnce(key, fn) {
		const done = () => !!this.db.prepare("SELECT 1 FROM storage_metadata WHERE key=?").get(key);
		if (done()) return;
		migrateTables(this.db, () => {
			if (done()) return;
			fn();
			this.db.prepare("INSERT INTO storage_metadata VALUES (?,'1')").run(key);
		});
	}
	/** Merge legacy term-settings profile fields into learning_profiles once and drop the duplicate copy. */
	unifyProfile() {
		if (!this.db.prepare("SELECT 1 FROM pragma_table_info('terms') WHERE name='settings_json'").get()) return;
		this.runMigrationOnce("profile-unified-v1", () => {
			for (const row of this.db.prepare("SELECT learner_id, term_id, settings_json FROM terms WHERE settings_json <> '{}'").all()) {
				const legacy = extractLegacyProfile(String(row.settings_json));
				if (!legacy) throw new Error("无法迁移学期设置，已保留原库");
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
		if (!this.db.prepare("SELECT 1 FROM terms WHERE settings_json <> '{}'").get()) this.db.exec("ALTER TABLE terms DROP COLUMN settings_json");
	}
	/** Remove only the superseded learning data on first use by the new Host. */
	cutover() {
		this.runMigrationOnce("interactive-course-cutover", () => {
			this.db.exec("DELETE FROM record_revisions WHERE path NOT LIKE '.study/textbooks/%'; DELETE FROM storage_metadata WHERE key LIKE '.study/activity-context/%'");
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
		this.courses.admit(id, admission, source, lesson, images);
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
		return this.courses.interactive(id);
	}
	interactiveCards() {
		return this.courses.cards(this.courseOwner());
	}
	/** All cached classroom evidence for the active learner; sidebar card limits do not discard history. */
	interactiveEvidence() {
		return this.courses.evidence(this.courseOwner());
	}
	saveInteractive(id, column, value, observations) {
		this.courses.save(id, column, value, observations);
	}
	/** Drop cached upload image payloads once a course has reached ready state. */
	clearInteractiveImages(id) {
		this.courses.clearImages(id);
	}
	/** Read or save bounded provider job metadata for the admitted course. */
	job(id, payload) {
		return this.courses.job(id, payload);
	}
	/** Claim the original question capture once for its course. */
	questionCapture(key, payload) {
		return this.courses.questionCapture(key, payload);
	}
	diagnosisJob() {
		return readDiagnosis(this.db, json(this.courseOwner()));
	}
	saveDiagnosis(owner, job) {
		saveDiagnosis(this.db, owner, job);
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
				if (indexPath) {
					const index = knowledgeIndexSchema.parse(value);
					const book = bookSchema.parse(this.documents.read(`.study/textbooks/${index.bookId}/book.json`));
					if (book.subject !== "other") this.knowledgePoints.registerTextbookIndex(json(this.courseOwner()), book.subject, index);
				}
				if (indexPath && prior) {
					const before = knowledgeIndexSchema.parse(prior), after = knowledgeIndexSchema.parse(value);
					if (before.review.candidateSha256 !== after.review.candidateSha256) this.migrateLinks(before, after, true);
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
						return !!page && (page.content?.path ?? "") === source.contentPath && page.position === source.position && (catalogPages.get(source.id)?.contentSha256 ?? hash("")) === source.contentSha256;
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
		answers: row.answers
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
* Ask the learner to confirm a model-initiated retry before the Host restarts a paused generation step.
* @param exec - Authorized Study agent and caller cancellation signal.
* @param raw - Course command; only `retry` needs confirmation.
*/
async function confirmCourseRetry(exec, raw) {
	const command = commandSchema.parse(raw);
	if (command.action !== "retry") return;
	const read = z.object({ lesson: lessonSchema }).parse(await runCourseCommand(exec, {
		action: "read",
		id: command.id
	}));
	validateLessonCommand(read.lesson, command);
	const questions = exec.agent?.ctx.get("userQuestions");
	if (!questions || !exec.agent) throw new Error("请在学习会话中确认重试后继续。");
	let answers;
	try {
		({answers} = await questions.ask({
			agent: exec.agent,
			signal: exec.signal,
			questions: [{
				id: "course-retry",
				header: "重试生成",
				question: `重试《${read.lesson.title}》的课堂生成吗？`,
				detail: command.elementId ? `只重试失败素材 ${command.elementId}，不会重新提交整堂课。` : "沿用原来的制课要求，从上次暂停的步骤继续，不会创建替代课程。",
				options: [{ label: "确认重试" }, { label: "暂不重试" }]
			}]
		}));
	} catch (error) {
		if (exec.signal.aborted) throw error;
		throw new Error("尚未收到用户点击“确认重试”，课堂尚未重试；请勿自动重试，等待用户在页面确认后再继续。");
	}
	const answer = answers.find((item) => item.id === "course-retry");
	if (answer?.custom?.trim()) throw new Error(`请按用户意见处理：\n${answer.custom.trim()}`);
	if (answer?.selected.length !== 1 || answer.selected[0] !== "确认重试") throw new Error("已保留课堂进度，等待用户决定是否重试。");
	exec.signal.throwIfAborted();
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
			store.saveInteractive(request.id, "result", answers, observations);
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
export { verifiedPracticeRecordInputSchema as $, isUnassignedAssessment as $t, confirmCourseRequirement as A, knowledgeIndexSchema as An, parseBatchDiagnosis as At, StudentRecordStore as B, ledgerSchema as Bt, STUDY_EXPLAINER_TOOL_NAME as C, normalizeVocabularyTerm as Cn, workbookPaperRequestSchema as Ct, isStudentTaskSession as D, normalizeChineseTerm as Dn, consolidateConcepts as Dt, validateExplainerDocument as E, chineseWordCommandSchema as En, conceptName as Et, readKnowledge as F, textbookId as Fn, REVIEW_LEDGER_PATH as Ft, cadencePaperRequestSchema as G, audioBelongsToLesson as Gt, READING_GENRES as H, reviewResponseSchema as Ht, selectedGenerationScope as I, uploadSchema as In, REVIEW_MODEL as It, buildMathHints as J, organizationKey as Jt, buildChineseWordHints as K, audioUploadSchema as Kt, selectedKnowledgeLesson as L, historySummary as Ln, REVIEW_RESERVE as Lt, courseEvidence as M, adjudicationReceiptSchema as Mn, subjectErrorTags as Mt, courseOperation as N, adjudicationSchema as Nn, trailingJsonObject as Nt, isStudentTaskWorkspace as O, validChineseTerm as On, buildSubjectConceptCatalog as Ot, courseRequests as P, textbookCommand as Pn, knowledgeLinks as Pt, prefetchedVariantSchema as Q, settled as Qt, applicationStudyFiles as R, REVIEW_RESERVE_NANO as Rt, resolveFeedbackScope as S, validMathNotebookTitle as Sn, rubricStepSchema as St, explainerMetaFrom as T, vocabularyCommandSchema as Tn, conceptGroup as Tt, readingCommandSchema as U, transcriptCommandSchema as Ut, recordHash as V, nanoToDollars as Vt, cadenceCommandSchema as W, transcriptSchema as Wt, practiceCheckKindSchema as X, commandSchema$1 as Xt, classifyMistakeCheck as Y, validateOrganization as Yt, practiceCommandSchema as Z, inWorkbookLesson as Zt, validateVolumeContainer as _, profileCommandSchema as _n, examQuestionSchema as _t, study3dLabMetaFrom as a, errorTagSchema as an, ExamError as at, practicePackMetaSchema as b, mathNotebookCommandSchema as bn, makeAnswerRules as bt, evaluateBalanceScaleChallenge as c, mistakeLinkKey as cn, schoolQuestionSchema as ct, evaluateVolumeContainerChallenge as d, regionSchema as dn, englishDictationPaperRequestSchema as dt, organizationSchema as en, graphCommandSchema as et, evaluateVoxelChallenge as f, responseEvidenceSchema as fn, examCommandSchema as ft, validateCubeNet as g, attemptMaterialSchema as gn, examQuestionKindSchema as gt, validateBalanceScale as h, rewardCommandSchema as hn, examPassageSchema as ht, sceneDioramaSpecSchema as i, captureSchema as in, skillHint as it, confirmCourseRetry as j, TextbookError as jn, resolveConceptLinks as jt, admitCourse as k, knowledgeGenerationSchema as kn, mergeDiagnosisNote as kt, evaluateCubeNetChallenge as l, mistakeLinkSchema as ln, SUBJECT_ANSWER_RULES as lt, normalizeVoxels as m, placedLessons as mn, examPageRanges as mt, lab3dSubmissionSchema as n, ENGLISH_ERROR_TAGS as nn, workbookExamSource as nt, study3dLabSpecSchema as o, missing as on, scoreExamAnswer as ot, hasValidSupport as p, responsePartsSchema as pn, examGenerationSchema as pt, buildEnglishWordHints as q, TextbookStore as qt, publicLab3dSpec as r, MATH_ERROR_TAGS as rn, pageSkills as rt, computeVoxelViews as s, mistakeCommandSchema as sn, schoolCommandSchema as st, LAB3D_TOOL_NAME as t, CHINESE_ERROR_TAGS as tn, bankCommandSchema as tt, evaluateSceneDioramaChallenge as u, mistakeSchema as un, chineseDictationPaperRequestSchema as ut, PRACTICE_PACK_TOOL_NAME as v, tutoringSelectionSchema as vn, examVersionSchema as vt, buildExplainerSteps as w, validVocabularyTerm as wn, mathDiagramSchema as wt, registerLearningFeedback as x, normalizeMathNotebookTitle as xn, mistakeExamRequestSchema as xt, practicePackMetaFrom as y, inferMathNotebookCategory as yn, inferExamQuestionKind as yt, workspaceStudyFiles as z, dollarsToNano as zt };
