import { i as COURSE_REQUIREMENT_LIMIT, n as OpenmaicError, o as lessonSchema, u as officialQuestionSchema, y as canonical } from "./connection-ByBoKGBL.js";
import { z } from "zod";
import { createHash, randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { chmodSync, constants as constants$1, existsSync, linkSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { parseBuffer } from "music-metadata";
import { link, lstat, mkdir, open, realpath, rename, unlink } from "node:fs/promises";
import { fromMarkdown } from "mdast-util-from-markdown";
//#region lib/types/student/textbooks/schema.js
/** Validated textbook files and commands shared by the desktop and phone. */
const textbookId = z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/u);
const revision = z.number().int().min(0);
const label = z.string().trim().min(1).max(200);
const modelSchema = z.object({
	provider: label,
	model: label
}).strict();
const assetSchema = z.object({
	path: z.string().max(300),
	left: z.number().int().min(0),
	top: z.number().int().min(0),
	width: z.number().int().positive(),
	height: z.number().int().positive()
}).strict();
const contentSchema = z.object({
	path: z.string().max(300),
	assets: z.array(assetSchema).max(40),
	issues: z.array(z.string().max(1e3)).max(100),
	source: z.enum(["agent", "manual"])
}).strict();
const organizationSchema = z.object({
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
	revision,
	enabled: z.boolean().optional(),
	confirmedAt: z.number().optional(),
	organization: organizationSchema.optional()
}).strict();
const pageSchema = z.object({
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
	revision,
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
	revision,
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
		revision,
		enabled: z.boolean()
	}).strict(),
	z.object({
		action: z.literal("configure"),
		bookId: textbookId,
		revision,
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
		revision,
		requestId: textbookId.optional()
	}).strict(),
	z.object({
		action: z.literal("exclude"),
		bookId: textbookId,
		pageId: textbookId,
		revision,
		excluded: z.boolean()
	}).strict(),
	z.object({
		action: z.literal("duplicate"),
		bookId: textbookId,
		pageId: textbookId,
		revision,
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
		revision,
		markdown: z.string().min(1).max(262144),
		printedPage: z.string().max(40),
		position: z.number().int().min(1).max(2e3),
		confirm: z.boolean(),
		useCandidate: z.boolean()
	}).strict(),
	z.object({
		action: z.literal("complete"),
		bookId: textbookId,
		revision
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
const text$3 = z.string().trim().min(1).max(2e3);
const digest = z.string().regex(/^[a-f0-9]{64}$/u);
/** Explicit lesson choice; the Host checks this index revision before admitting teaching. */
const knowledgeLessonSelectionSchema = z.object({
	bookId: textbookId,
	lessonId: textbookId,
	indexSha256: digest
}).strict();
/** A directory lookup is pinned to the reviewed revision the learner saw. */
const knowledgeGenerationSchema = knowledgeLessonSelectionSchema.omit({ lessonId: true }).extend({
	target: z.union([z.object({ unit: text$3 }).strict(), z.object({ lessonId: textbookId }).strict()]),
	mode: z.literal("course"),
	requirement: text$3.optional(),
	pageIds: z.array(textbookId).min(1).max(2e3).optional(),
	audioIds: z.array(textbookId).max(3).optional()
}).strict();
const fingerprint = z.object({
	id: textbookId,
	sha256: digest,
	contentSha256: digest,
	contentPath: z.string().max(300),
	position: z.number().int().positive()
}).strict();
const lesson = z.object({
	id: textbookId,
	unit: text$3,
	title: text$3,
	pageIds: z.array(textbookId).min(1).max(2e3),
	supplemental: z.boolean()
}).strict();
const source = z.object({
	lessonId: textbookId,
	pageId: textbookId
}).strict();
const concept = z.object({
	id: textbookId,
	name: text$3,
	definition: text$3,
	example: text$3,
	foundation: text$3,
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
		candidateSha256: digest,
		at: z.string().datetime(),
		requests: z.array(digest).min(1).max(5e3),
		minimumScore: z.number().min(0).max(1),
		threshold: z.number().min(.7).max(1),
		uncontestedMinimumScore: z.number().min(0).max(1).optional(),
		adjudications: z.array(digest).min(1).max(5e3).optional()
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
//#region lib/types/student/learning/activity-schema.js
/** Short learning activities keep source versions, answers and tutoring separate from classrooms. */
const id$1 = z.string().min(1).max(160).regex(/^[a-zA-Z0-9_-]+$/u);
const text$2 = z.string().max(12e3);
const hash$5 = z.string().regex(/^[a-f0-9]{64}$/u);
const ownerSchema = z.object({
	learnerId: z.string(),
	termId: z.string()
}).strict();
const selectionSchema = z.discriminatedUnion("kind", [
	knowledgeLessonSelectionSchema.extend({ kind: z.literal("passage") }),
	knowledgeLessonSelectionSchema.extend({
		kind: z.literal("audio"),
		audioId: id$1,
		sha256: hash$5
	}),
	z.object({
		kind: z.literal("mistake"),
		mistakeId: id$1,
		revision: z.number().int().positive()
	}).strict()
]);
const segmentSchema = z.object({
	id: id$1,
	start: z.number().nonnegative(),
	end: z.number().positive(),
	text: z.string().trim().min(1).max(2e3)
}).strict();
const transcriptSchema = z.object({
	audioId: id$1,
	sha256: hash$5,
	revision: z.number().int().positive(),
	duration: z.number().positive(),
	state: z.enum([
		"draft",
		"reviewed",
		"stale"
	]),
	segments: z.array(segmentSchema).min(1).max(500),
	reviewedAt: z.number().nullable()
}).strict().superRefine((value, ctx) => {
	if (new Set(value.segments.map((s) => s.id)).size !== value.segments.length || value.segments.some((s, i) => s.start >= s.end || s.end > value.duration || i > 0 && s.start < value.segments[i - 1].end)) ctx.addIssue({
		code: "custom",
		message: "Sentence times must be ordered, nonoverlapping and within the recording."
	});
});
const sourceSchema = z.object({
	title: z.string().max(300),
	subject: z.string().max(80),
	hash: hash$5,
	selection: selectionSchema,
	text: z.string().max(2e5),
	images: z.array(z.object({
		hash: hash$5,
		label: z.string().max(200)
	}).strict()).max(20),
	audio: lessonAudioSchema.optional(),
	transcript: transcriptSchema.optional(),
	original: z.object({
		answer: text$2,
		reference: text$2,
		note: text$2,
		grading: z.enum([
			"teacher",
			"parent",
			"self"
		]),
		judgment: z.enum([
			"unknown",
			"wrong",
			"partial"
		])
	}).strict().optional()
}).strict();
const questionInputSchema = z.object({
	prompt: z.string().trim().min(1).max(6e3),
	type: z.enum([
		"text",
		"single",
		"multiple"
	]),
	options: z.array(z.object({
		id: id$1,
		text: z.string().trim().min(1).max(1e3)
	}).strict()).max(12).default([]),
	hints: z.array(z.string().trim().min(1).max(2e3)).max(5).default([]),
	presentation: z.enum(["native", "card"]).default("native"),
	relatedQuestionId: id$1.optional()
}).strict().superRefine((q, ctx) => {
	if (q.type === "text" && q.options.length || q.type !== "text" && q.options.length < 2 || new Set(q.options.map((o) => o.id)).size !== q.options.length) ctx.addIssue({
		code: "custom",
		message: "Choice questions require distinct options; text questions have none."
	});
});
const questionSchema = questionInputSchema.safeExtend({
	id: id$1,
	revision: z.literal(1),
	instance: id$1,
	nonce: id$1,
	originId: id$1,
	accepting: z.boolean(),
	createdAt: z.number()
});
const checkpointSchema = z.object({
	questionId: id$1.optional(),
	draft: z.string().max(12e3).default(""),
	choices: z.array(id$1).max(12).default([]),
	hints: z.array(z.number().int().nonnegative().max(4)).max(5).default([]),
	audioPosition: z.number().nonnegative().max(7200).default(0),
	segmentId: id$1.optional(),
	speed: z.number().min(.5).max(2).default(1),
	loop: z.boolean().default(false),
	hideText: z.boolean().default(false)
}).strict();
const feedbackSchema = z.object({
	id: id$1,
	source: z.enum(["tutor", "parent"]),
	judgment: z.enum([
		"unknown",
		"resolved",
		"needs-help"
	]),
	text: z.string().trim().min(1).max(6e3),
	at: z.number()
}).strict();
const attemptSchema = z.object({
	id: id$1,
	questionId: id$1,
	questionRevision: z.literal(1),
	answer: z.union([text$2, z.array(id$1).max(12)]),
	skipped: z.boolean(),
	hints: z.array(z.number().int()).max(5),
	at: z.number(),
	feedback: z.array(feedbackSchema).max(50),
	deliveryId: id$1
}).strict();
const activitySchema = z.object({
	id: id$1,
	owner: ownerSchema,
	sessionId: z.string(),
	source: sourceSchema,
	state: z.enum([
		"active",
		"paused",
		"ended"
	]),
	revision: z.number().int().positive(),
	createdAt: z.number(),
	updatedAt: z.number(),
	checkpoint: checkpointSchema,
	questions: z.array(questionSchema).max(50),
	attempts: z.array(attemptSchema).max(200),
	events: z.array(z.object({
		id: id$1,
		kind: z.enum([
			"played",
			"read-aloud",
			"not-heard",
			"heard"
		]),
		segmentId: id$1.optional(),
		at: z.number()
	}).strict()).max(1e3),
	relatedActivityId: id$1.optional()
}).strict();
const mutation = z.object({
	id: id$1,
	requestId: id$1,
	revision: z.number().int().positive()
});
const learningCommandSchema = z.discriminatedUnion("action", [
	z.object({
		action: z.literal("start"),
		requestId: id$1,
		selection: selectionSchema
	}).strict(),
	mutation.extend({
		action: z.literal("checkpoint"),
		checkpoint: checkpointSchema,
		state: z.enum([
			"active",
			"paused",
			"ended"
		]).optional()
	}).strict(),
	mutation.extend({
		action: z.literal("answer"),
		questionId: id$1,
		questionRevision: z.literal(1),
		instance: id$1,
		nonce: id$1,
		answer: z.union([text$2, z.array(id$1).max(12)]),
		skipped: z.boolean().default(false)
	}).strict(),
	mutation.extend({
		action: z.literal("hint"),
		questionId: id$1,
		hint: z.number().int().min(0).max(4)
	}).strict(),
	mutation.extend({ action: z.literal("resume") }).strict(),
	mutation.extend({
		action: z.literal("retry"),
		questionId: id$1
	}).strict(),
	mutation.extend({
		action: z.literal("event"),
		kind: z.enum([
			"played",
			"read-aloud",
			"not-heard",
			"heard"
		]),
		segmentId: id$1.optional()
	}).strict(),
	mutation.extend({
		action: z.literal("confirm"),
		attemptId: id$1,
		judgment: z.enum(["resolved", "needs-help"]),
		text: z.string().trim().min(1).max(2e3)
	}).strict(),
	z.object({
		action: z.literal("deliver"),
		id: id$1
	}).strict(),
	z.object({
		action: z.literal("dismiss"),
		evidenceId: id$1,
		requestId: id$1
	}).strict(),
	z.object({
		action: z.literal("recommendation"),
		evidenceId: id$1,
		requestId: id$1
	}).strict()
]);
const transcriptCommandSchema = z.discriminatedUnion("action", [
	z.object({
		action: z.literal("read"),
		bookId: id$1,
		audioId: id$1,
		sha256: hash$5
	}).strict(),
	z.object({
		action: z.literal("save"),
		bookId: id$1,
		audioId: id$1,
		sha256: hash$5,
		revision: z.number().int().nonnegative(),
		requestId: id$1,
		segments: z.array(segmentSchema).min(1).max(500)
	}).strict(),
	z.object({
		action: z.literal("review"),
		bookId: id$1,
		audioId: id$1,
		sha256: hash$5,
		revision: z.number().int().positive(),
		requestId: id$1
	}).strict()
]);
//#endregion
//#region lib/types/student/files/schema.js
/** Existing optional learner profile retained with imported textbooks. */
const text$1 = z.string().trim().min(1).max(2e3);
const id = z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/u);
const time = z.number().int().nonnegative().max(864e13);
const profile = z.object({
	region: text$1,
	grade: z.number().int().min(1).max(6),
	term: z.enum(["first", "second"]),
	schoolYear: text$1,
	schoolSystem: z.enum(["five-four", "six-three"])
}).strict().extend({
	nickname: text$1,
	schoolAlias: z.string().trim().max(2e3),
	parentConfirmation: text$1.default("家长已确认学习档案")
}).strict();
/** Validate active profile fields without interpreting retired settings. */
const termSettingsSchema = z.object({
	format: z.literal(2),
	kind: z.literal("term-settings"),
	learnerId: id.transform((value) => value).optional(),
	termId: id.transform((value) => value),
	revision: time,
	updatedAt: time,
	profile
}).catchall(z.json());
//#endregion
//#region lib/types/student/records/textbooks.js
const json$2 = JSON.stringify;
const hash$4 = (value) => createHash("sha256").update(value).digest("hex");
const object = (value) => z.record(z.string(), z.json()).parse(JSON.parse(String(value ?? "{}")));
/** Read a registered file without following symlinks outside the owning workspace. */
function materialBytes(workspace, path) {
	if (isAbsolute(path) || path.split("/").some((part) => !part || part === ".." || part === ".") || path.includes("\\")) throw new Error("Invalid material path.");
	const root = realpathSync(workspace);
	let target = root;
	for (const part of path.split("/")) {
		target = join(target, part);
		if (lstatSync(target).isSymbolicLink()) throw new Error("Material paths cannot contain symbolic links.");
	}
	const local = relative(root, realpathSync(target));
	if (local.startsWith("..") || isAbsolute(local)) throw new Error("Material is outside the workspace.");
	const stat = lstatSync(target);
	if (!stat.isFile() || stat.size > 20971520) throw new Error("Invalid or oversized material file.");
	return readFileSync(target);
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
	}
	read(path) {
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
		return pageSchema.parse({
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
		const bytes = materialBytes(this.workspace, path), digest = hash$4(bytes), id = hash$4(path);
		const prior = this.db.prepare("SELECT * FROM files WHERE file_id=?").get(id);
		if (!prior) this.db.prepare("INSERT INTO files VALUES(?,?,?,?,?,?)").run(id, path, digest, bytes.length, mediaType, Date.now());
		else if (prior.sha256 !== digest || prior.byte_length !== bytes.length) this.db.prepare("UPDATE files SET sha256=?,byte_length=? WHERE file_id=?").run(digest, bytes.length, id);
		return id;
	}
	write(path, raw) {
		const artifact = /^\.study\/textbooks\/([^/]+)\/(processing\/([^/]+)|reviews)\/[a-zA-Z0-9_.-]+\.json$/u.exec(path);
		if (artifact) {
			const job = artifact[3] ? `${artifact[1]}:${artifact[3]}` : this.db.prepare("SELECT job_id FROM textbook_jobs WHERE book_id=? AND kind='index' ORDER BY created_at DESC,rowid DESC LIMIT 1").get(artifact[1])?.job_id;
			if (!job || !this.db.prepare("UPDATE textbook_jobs SET artifacts_json=json_set(artifacts_json,?,json(?)) WHERE job_id=? AND book_id=?").run(`$."${path}"`, json$2(raw), job, artifact[1]).changes) throw new Error("Unknown textbook processing task.");
			return;
		}
		if (path.endsWith("/book.json")) {
			const book = bookSchema.parse(raw);
			if (path !== `.study/textbooks/${book.id}/book.json`) throw new Error("Textbook path and identity differ.");
			const { id, title, subject, expectedPages, revision, format: _format, ...metadata } = book;
			this.db.prepare("INSERT INTO books(book_id,title,subject,expected_pages,row_revision,created_at,metadata_json) VALUES(?,?,?,?,?,?,?) ON CONFLICT(book_id) DO UPDATE SET title=excluded.title,subject=excluded.subject,expected_pages=excluded.expected_pages,row_revision=excluded.row_revision,metadata_json=excluded.metadata_json").run(id, title, subject, expectedPages, revision, Date.now(), json$2(metadata));
			return;
		}
		if (path.endsWith("/page.json")) {
			const page = pageSchema.parse(raw);
			const directory = `.study/textbooks/${page.bookId}/pages/${page.id}/`;
			if (path !== `${directory}page.json`) throw new Error("Page path and identity differ.");
			if ([page.original, ...[page.content, page.candidate].flatMap((content) => content ? [content.path, ...content.assets.map((asset) => asset.path)] : [])].some((path) => !path.startsWith(directory) || !/^[a-zA-Z0-9_./-]+$/u.test(path) || path.split("/").some((part) => !part || part === "." || part === ".."))) throw new Error("Page material must belong to its page.");
			const original = this.register(page.original, page.mediaType);
			if (this.db.prepare("SELECT sha256 FROM files WHERE file_id=?").get(original)?.sha256 !== page.sha256) throw new Error("Original photo hash differs.");
			const current = page.content ? this.register(page.content.path, "text/markdown") : null;
			const confirmed = page.status === "confirmed" ? page.updatedAt : null;
			const { id, bookId, position, printedPage, original: _original, sha256: _sha, mediaType: _media, revision, excluded, duplicateOf, format: _format, ...metadata } = page;
			this.db.prepare("INSERT INTO pages(page_id,book_id,position,printed_page,original_file_id,excluded,duplicate_of,markdown_file_id,confirmed_at,row_revision,created_at,metadata_json) VALUES(?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(page_id) DO UPDATE SET position=excluded.position,printed_page=excluded.printed_page,excluded=excluded.excluded,duplicate_of=excluded.duplicate_of,markdown_file_id=excluded.markdown_file_id,confirmed_at=excluded.confirmed_at,row_revision=excluded.row_revision,metadata_json=excluded.metadata_json").run(id, bookId, position, printedPage, original, excluded ? 1 : 0, duplicateOf ?? null, current, confirmed, revision, page.updatedAt, json$2(metadata));
			this.db.prepare("DELETE FROM page_assets WHERE page_id=?").run(id);
			for (const [index, asset] of (page.content?.assets ?? []).entries()) this.db.prepare("INSERT INTO page_assets VALUES(?,?,?,?)").run(id, index + 1, this.register(asset.path, "image/png"), json$2(asset));
			if (page.job) {
				const state = page.excluded || page.status === "received" ? "cancelled" : page.status === "queued" ? "queued" : page.status === "parsing" ? "running" : page.status === "failed" ? "failed" : "succeeded";
				this.db.prepare("INSERT INTO textbook_jobs(job_id,book_id,page_id,kind,request_key,input_hash,base_revision,model_json,state,created_at,updated_at) VALUES(?,?,?,'parse',?,?,?,?,?,?,?) ON CONFLICT(job_id) DO UPDATE SET state=excluded.state,updated_at=excluded.updated_at").run(`${bookId}:${page.job.id}`, bookId, id, page.job.id, page.sha256, revision, json$2(page.job.model), state, page.updatedAt, page.updatedAt);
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
			this.db.prepare("INSERT INTO textbook_jobs(job_id,book_id,kind,request_key,input_hash,base_revision,model_json,state,checkpoint_json,created_at,updated_at) VALUES(?,?,'index',?,?,?,?,?,?,?,?) ON CONFLICT(job_id) DO UPDATE SET state=excluded.state,checkpoint_json=excluded.checkpoint_json,updated_at=excluded.updated_at").run(`${job.bookId}:${job.id}`, job.bookId, job.id, hash$4(job.sourceKey ?? job.id), book.row_revision, json$2(job.model), state, json$2(job), job.updatedAt, job.updatedAt);
			return;
		}
		const index = knowledgeIndexSchema.parse(raw);
		if (path !== `.study/textbooks/${index.bookId}/knowledge.json`) throw new Error("Unknown directory book.");
		for (const page of index.pages) if (this.db.prepare("SELECT files.sha256 FROM pages JOIN files ON files.file_id=pages.markdown_file_id WHERE book_id=? AND page_id=? AND excluded=0").get(index.bookId, page.id)?.sha256 !== page.contentSha256 || hash$4(materialBytes(this.workspace, page.contentPath)) !== page.contentSha256) throw new Error("Directory requires current confirmed Markdown.");
		this.db.prepare("DELETE FROM chapter_pages WHERE book_id=?").run(index.bookId);
		this.db.prepare("UPDATE chapters SET retired_at=? WHERE book_id=?").run(Date.now(), index.bookId);
		for (const [position, chapter] of index.lessons.entries()) {
			const id = `${index.bookId}:${chapter.id}`;
			this.db.prepare("INSERT INTO chapters VALUES(?,?,?,?,?,?,NULL) ON CONFLICT(chapter_id) DO UPDATE SET title=excluded.title,unit_title=excluded.unit_title,position=excluded.position,supplemental=excluded.supplemental,retired_at=NULL").run(id, index.bookId, chapter.title, chapter.unit, position + 1, chapter.supplemental ? 1 : 0);
			for (const [pagePosition, page] of chapter.pageIds.entries()) this.db.prepare("INSERT INTO chapter_pages VALUES(?,?,?,?)").run(index.bookId, id, page, pagePosition + 1);
		}
		this.db.prepare("UPDATE books SET directory_revision=directory_revision+1,directory_hash=?,index_json=? WHERE book_id=?").run(index.review.candidateSha256, json$2(index), index.bookId);
	}
};
//#endregion
//#region lib/types/student/records/documents.js
const json$1 = JSON.stringify;
const hash$3 = (value) => createHash("sha256").update(value).digest("hex");
/** Project only textbook records and the retained learner profile. */
var StudentDocuments = class {
	db;
	workspace;
	textbooks;
	constructor(db, workspace) {
		this.db = db;
		this.workspace = workspace;
		this.textbooks = new TextbookRecords(db, workspace);
	}
	read(path) {
		if (path.startsWith(".study/textbooks/")) return this.textbooks.read(path);
		if (path === ".study/settings.json") {
			const row = this.db.prepare("SELECT settings_json FROM workspace_settings JOIN terms ON active_term_id=term_id WHERE singleton=1").get();
			return row ? termSettingsSchema.parse(JSON.parse(String(row.settings_json))) : void 0;
		}
	}
	write(path, raw) {
		if (path.startsWith(".study/textbooks/")) return this.textbooks.write(path, raw);
		if (path === ".study/settings.json") {
			const settings = termSettingsSchema.parse(raw);
			if (!settings.learnerId) throw new Error("A Student profile requires a learner ID.");
			this.db.prepare("INSERT INTO learners VALUES(?,?,?) ON CONFLICT(learner_id) DO UPDATE SET display_name=excluded.display_name").run(settings.learnerId, settings.profile.nickname ?? null, settings.updatedAt);
			this.db.prepare("INSERT INTO terms(term_id,learner_id,label,grade,settings_json,row_revision) VALUES(?,?,?,?,?,?) ON CONFLICT(term_id) DO UPDATE SET label=excluded.label,grade=excluded.grade,settings_json=excluded.settings_json,row_revision=excluded.row_revision").run(settings.termId, settings.learnerId, `${settings.profile.schoolYear} ${settings.profile.term}`, settings.profile.grade, json$1(settings), settings.revision);
			this.db.prepare("INSERT INTO workspace_settings VALUES(1,?,?,?,1) ON CONFLICT(singleton) DO UPDATE SET learner_id=excluded.learner_id,active_term_id=excluded.active_term_id,row_revision=workspace_settings.row_revision+1").run(hash$3(this.workspace), settings.learnerId, settings.termId);
			return;
		}
		throw new Error("This path is not a Student textbook or profile.");
	}
};
//#endregion
//#region lib/types/student/mistakes/schema.js
/** Current paper mistakes and temporary intake data, without revision archives. */
const text = z.string().max(8e3);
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
const mistakeSchema = z.object({
	id: textbookId,
	batchId: textbookId,
	number: z.string().max(40),
	stem: text,
	answer: text,
	reference: text,
	note: text,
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
	regions: z.array(regionSchema).min(1).max(20),
	links: z.array(mistakeLinkSchema).max(20)
}).strict().superRefine((q, ctx) => {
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
	pages: z.array(sourcePageSchema).max(40)
}).strict();
const write = {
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
		...write,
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
		...write,
		question: mistakeSchema
	}).strict(),
	z.object({
		action: z.literal("delete"),
		...write,
		id: textbookId
	}).strict(),
	z.object({
		action: z.literal("finish"),
		...write,
		id: textbookId
	}).strict(),
	z.object({
		action: z.literal("clean-empty"),
		...write,
		id: textbookId
	}).strict(),
	z.object({
		action: z.literal("recognize"),
		...write,
		id: textbookId,
		pageId: textbookId
	}).strict(),
	z.object({
		action: z.literal("recognize-paper"),
		...write,
		id: textbookId,
		pageIds: z.array(textbookId).min(1).max(40)
	}).strict()
]);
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
//#region lib/types/student/mistakes/store.js
const hash$2 = (bytes) => createHash("sha256").update(bytes).digest("hex");
/** Used only by the owning StudentRecordStore connection. */
var MistakeStore = class {
	db;
	workspace;
	previews = /* @__PURE__ */ new Map();
	constructor(db, workspace) {
		this.db = db;
		this.workspace = workspace;
		db.exec("CREATE TABLE IF NOT EXISTS mistake_current (key TEXT PRIMARY KEY, revision INTEGER NOT NULL, operation_id TEXT NOT NULL, operation_hash TEXT NOT NULL, body TEXT) STRICT; CREATE TABLE IF NOT EXISTS mistake_clock (id INTEGER PRIMARY KEY CHECK(id=1), value INTEGER NOT NULL) STRICT; INSERT OR IGNORE INTO mistake_clock VALUES(1,0)");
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
		return this.db.prepare("SELECT * FROM mistake_current WHERE key LIKE 'question/%' AND body IS NOT NULL").all().map((row) => mistakeSchema.parse(this.decode(row).value)).filter((q) => !batchId || q.batchId === batchId);
	}
	/** Only model submissions hash the question itself; human saves hash their complete command. */
	recognitionCandidates(batchId) {
		return this.questions(batchId).map((question) => {
			const row = this.db.prepare("SELECT * FROM mistake_current WHERE key=?").get("question/" + question.id);
			if (question.confirmed || row.operation_hash !== hash$2(JSON.stringify(question))) throw new TextbookError("conflict", "已有人工核对内容，请继续核对或手动补题；重新识别需新建录入");
			return {
				key: String(row.key),
				revision: Number(row.revision)
			};
		});
	}
	batches() {
		return this.db.prepare("SELECT * FROM mistake_current WHERE key LIKE 'batch/%' AND body IS NOT NULL").all().map((row) => captureSchema.parse(this.decode(row).value));
	}
	changes(after) {
		const all = this.db.prepare("SELECT * FROM mistake_current WHERE revision>? ORDER BY revision LIMIT 9").all(after), rows = all.slice(0, 8).map((row) => this.decode(row));
		return {
			rows,
			cursor: rows.at(-1)?.revision ?? after,
			more: all.length > 8
		};
	}
	/** One transaction covers the latest content and the retry receipt, never old content. */
	write(key, revision, operationId, input, change) {
		this.db.exec("BEGIN IMMEDIATE");
		try {
			const old = this.db.prepare("SELECT * FROM mistake_current WHERE key=?").get(key), fingerprint = hash$2(JSON.stringify(input));
			if (old?.operation_id === operationId) {
				if (old.operation_hash !== fingerprint) throw new TextbookError("conflict", "相同请求不能修改内容");
				this.db.exec("COMMIT");
				return this.decode(old);
			}
			if ((Number(old?.revision) || 0) !== revision || old?.body === null) throw new TextbookError("conflict", "资料已有更新，请同步后核对再保存");
			const value = change();
			this.db.exec("UPDATE mistake_clock SET value=value+1 WHERE id=1");
			const next = Number(this.db.prepare("SELECT value FROM mistake_clock WHERE id=1").get().value);
			this.db.prepare("INSERT INTO mistake_current VALUES(?,?,?,?,?) ON CONFLICT(key) DO UPDATE SET revision=excluded.revision,operation_id=excluded.operation_id,operation_hash=excluded.operation_hash,body=excluded.body").run(key, next, operationId, fingerprint, value === null ? null : JSON.stringify(value));
			this.db.exec("COMMIT");
			return this.row(key);
		} catch (error) {
			this.db.exec("ROLLBACK");
			throw error;
		}
	}
	/** Close a reviewed intake or remove an empty one, checking current content in the write transaction.
	* @param command - Revision-checked close or empty cleanup request.
	* @returns The resulting current row, including the deletion marker for empty intakes.
	*/
	endIntake(command) {
		const result = this.write("batch/" + command.id, command.revision, command.operationId, command, () => {
			const batch = this.batch(command.id), questions = this.questions(batch.id);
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
		if (hash$2(bytes) !== page.sha256) throw new TextbookError("conflict", "来源照片已改变，请重新录入");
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
		const { bytes } = this.image(batchId, pageId);
		const key = `${batchId}/${pageId}/${sha256}`;
		let result = this.previews.get(key);
		if (result) {
			this.previews.delete(key);
			this.previews.set(key, result);
			return result;
		}
		result = sharp(bytes, { limitInputPixels: 6e7 }).rotate().resize({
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
		this.previews.set(key, result);
		while (this.previews.size > 24) this.previews.delete(this.previews.keys().next().value);
		return result;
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
				this.db.prepare("INSERT INTO mistake_current VALUES(?,?,?,?,?)").run("question/" + q.id, revision, requestId, hash$2(JSON.stringify(q)), JSON.stringify(q));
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
	/** Photo bytes are durable before their metadata becomes visible; repeated uploads reuse their page. */
	async upload(batchId, pageId, bytes) {
		const batch = this.batch(batchId), fingerprint = hash$2(bytes), prior = batch.pages.find((p) => p.id === pageId);
		if (prior) {
			if (prior.sha256 !== fingerprint) throw new TextbookError("conflict", "这张照片已存在，请使用新的照片编号");
			return this.row("batch/" + batchId);
		}
		if (batch.pages.some((page) => page.state === "running")) throw new TextbookError("conflict", "整份试卷正在识别，请完成后再补拍并重新识别");
		if (batch.closed || batch.pages.length >= 40) throw new TextbookError("invalid", "录入已完成或超过 40 张照片，请新建录入");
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
		const path = this.path(batchId, pageId), parts = path.split("/");
		let directory = this.workspace;
		for (const part of parts.slice(0, -1)) {
			directory = join(directory, part);
			if (lstatSync(directory, { throwIfNoEntry: false })?.isSymbolicLink()) throw new TextbookError("invalid", "资料目录不能是符号链接");
			mkdirSync(directory, { recursive: true });
		}
		const target = join(this.workspace, path), temp = target + ".upload";
		if ([target, temp].some((p) => lstatSync(p, { throwIfNoEntry: false })?.isSymbolicLink())) throw new TextbookError("invalid", "资料文件不能是符号链接");
		writeFileSync(temp, bytes, {
			mode: 384,
			flush: true
		});
		renameSync(temp, target);
		const rotated = [
			5,
			6,
			7,
			8
		].includes(metadata.orientation ?? 1);
		batch.pages.push({
			id: pageId,
			sha256: fingerprint,
			mediaType: metadata.format === "jpeg" ? "image/jpeg" : metadata.format === "png" ? "image/png" : "image/webp",
			width: rotated ? metadata.height : metadata.width,
			height: rotated ? metadata.width : metadata.height,
			state: "received",
			error: "",
			requestId: ""
		});
		return this.write("batch/" + batchId, this.row("batch/" + batchId).revision, "upload-" + pageId, {
			pageId,
			fingerprint
		}, () => batch);
	}
	/** Prune metadata first; an interrupted file removal is retried on the next read. */
	cleanup(batchId) {
		const row = this.row("batch/" + textbookId.parse(batchId));
		if (!row) return;
		const batch = row.value ? captureSchema.parse(row.value) : null;
		if (batch && !batch.closed) return;
		this.db.exec("BEGIN IMMEDIATE");
		try {
			if (batch) {
				for (const q of this.questions(batchId).filter((q) => !q.confirmed)) this.replace("question/" + q.id, null);
				const used = new Set(this.questions(batchId).flatMap((q) => q.regions.map((r) => r.pageId)));
				const pages = batch.pages.filter((page) => used.has(page.id)).map((page) => ({
					...page,
					state: "ready",
					error: "",
					requestId: ""
				}));
				if (JSON.stringify(pages) !== JSON.stringify(batch.pages) || !pages.length) this.replace(row.key, pages.length ? {
					...batch,
					pages
				} : null);
			}
			this.db.exec("COMMIT");
		} catch (error) {
			this.db.exec("ROLLBACK");
			throw error;
		}
		const current = this.row(row.key)?.value;
		const used = new Set(current ? captureSchema.parse(current).pages.map((page) => page.id) : []);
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
		for (const row of this.db.prepare("SELECT key FROM mistake_current WHERE key LIKE 'batch/%'").all()) this.cleanup(String(row.key).slice(6));
	}
};
//#endregion
//#region lib/types/student/learning/activity-store.js
const learningHash = (value) => createHash("sha256").update(canonical(value)).digest("hex");
const bytesHash = (value) => createHash("sha256").update(value).digest("hex");
const deliverySchema = z.object({
	id: z.string(),
	activityId: z.string(),
	sessionId: z.string(),
	kind: z.enum([
		"start",
		"answer",
		"end"
	]),
	attemptId: z.string().optional(),
	state: z.enum(["pending", "delivered"])
}).strict();
const sameOwner = (a, b) => a.learnerId === b.learnerId && a.termId === b.termId;
var LearningStore = class {
	db;
	constructor(db) {
		this.db = db;
		db.exec(`CREATE TABLE IF NOT EXISTS learning_activities (id TEXT PRIMARY KEY, learner TEXT NOT NULL, term TEXT NOT NULL, session TEXT NOT NULL, updated INTEGER NOT NULL, body TEXT NOT NULL) STRICT;
      CREATE INDEX IF NOT EXISTS learning_activities_owner ON learning_activities(learner,term,updated);
      CREATE TABLE IF NOT EXISTS learning_assets (hash TEXT PRIMARY KEY, media_type TEXT NOT NULL, bytes BLOB NOT NULL) STRICT;
      CREATE TABLE IF NOT EXISTS learning_receipts (id TEXT PRIMARY KEY, hash TEXT NOT NULL, result TEXT NOT NULL) STRICT;
      CREATE TABLE IF NOT EXISTS learning_delivery (id TEXT PRIMARY KEY, activity TEXT NOT NULL REFERENCES learning_activities(id), body TEXT NOT NULL) STRICT;
      CREATE TABLE IF NOT EXISTS learning_transcripts (audio TEXT NOT NULL, revision INTEGER NOT NULL, body TEXT NOT NULL, PRIMARY KEY(audio,revision)) STRICT;
      CREATE TABLE IF NOT EXISTS learning_dismissals (learner TEXT NOT NULL, term TEXT NOT NULL, evidence TEXT NOT NULL, PRIMARY KEY(learner,term,evidence)) STRICT;`);
	}
	transaction(run) {
		this.db.exec("BEGIN IMMEDIATE");
		try {
			const value = run();
			this.db.exec("COMMIT");
			return value;
		} catch (error) {
			this.db.exec("ROLLBACK");
			throw error;
		}
	}
	receipt(key, request, run, decode) {
		return this.transaction(() => {
			const digest = learningHash(request), prior = this.db.prepare("SELECT * FROM learning_receipts WHERE id=?").get(key);
			if (prior) {
				if (prior.hash !== digest) throw new Error("同一次操作的内容已改变，请刷新后重试");
				return decode(JSON.parse(String(prior.result)));
			}
			const value = run();
			this.db.prepare("INSERT INTO learning_receipts VALUES(?,?,?)").run(key, digest, JSON.stringify(value));
			return value;
		});
	}
	write(activity) {
		const parsed = activitySchema.parse(activity);
		this.db.prepare("INSERT INTO learning_activities VALUES(?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET updated=excluded.updated,body=excluded.body").run(parsed.id, parsed.owner.learnerId, parsed.owner.termId, parsed.sessionId, parsed.updatedAt, JSON.stringify(parsed));
	}
	get(owner, id, sessionId) {
		const row = this.db.prepare("SELECT body FROM learning_activities WHERE id=? AND learner=? AND term=?").get(id, owner.learnerId, owner.termId);
		if (!row) throw new Error("当前学习者或学期无法访问这次学习");
		const activity = activitySchema.parse(JSON.parse(String(row.body)));
		if (!sameOwner(owner, activity.owner) || sessionId !== void 0 && activity.sessionId !== sessionId) throw new Error("请打开这次学习所属的会话");
		return activity;
	}
	list(owner, limit = 60) {
		return this.db.prepare("SELECT body FROM learning_activities WHERE learner=? AND term=? ORDER BY updated DESC LIMIT ?").all(owner.learnerId, owner.termId, limit).map((row) => activitySchema.parse(JSON.parse(String(row.body))));
	}
	priorStart(owner, sessionId, requestId, request) {
		const row = this.db.prepare("SELECT * FROM learning_receipts WHERE id=?").get(learningHash([
			owner,
			sessionId,
			requestId
		]));
		if (!row) return;
		if (row.hash !== learningHash(request)) throw new Error("开始请求已用于另一份材料");
		return this.get(owner, z.string().parse(JSON.parse(String(row.result))), sessionId);
	}
	start(owner, sessionId, requestId, request, source, assets, related) {
		const key = learningHash([
			owner,
			sessionId,
			requestId
		]);
		const id = this.receipt(key, request, () => {
			for (const asset of assets) {
				if (bytesHash(asset.bytes) !== asset.hash) throw new Error("学习材料校验失败");
				this.db.prepare("INSERT OR IGNORE INTO learning_assets VALUES(?,?,?)").run(asset.hash, asset.mediaType, asset.bytes);
			}
			const now = Date.now();
			const original = related?.questionId ? related.activity.questions.find((q) => q.id === related.questionId) : void 0;
			const question = original ? {
				...original,
				id: randomUUID(),
				instance: randomUUID(),
				nonce: randomUUID(),
				accepting: true,
				createdAt: now
			} : source.original ? this.newQuestion({
				prompt: source.text,
				type: "text",
				options: [],
				hints: [source.original.note || "请先说说题目中已知的条件，再尝试第一步。"],
				presentation: "native"
			}) : void 0;
			if (question && source.selection.kind === "mistake" && !original) question.originId = learningHash([
				"mistake",
				source.selection.mistakeId,
				source.selection.revision
			]).slice(0, 40);
			const activity = {
				id: key.slice(0, 40),
				owner,
				sessionId,
				source,
				state: "active",
				revision: 1,
				createdAt: now,
				updatedAt: now,
				questions: question ? [question] : [],
				attempts: [],
				events: [],
				checkpoint: {
					draft: "",
					choices: [],
					hints: [],
					audioPosition: 0,
					speed: 1,
					loop: false,
					hideText: false,
					...question ? { questionId: question.id } : {},
					...related?.segmentId ? {
						segmentId: related.segmentId,
						audioPosition: source.transcript?.segments.find((s) => s.id === related.segmentId)?.start ?? 0
					} : {}
				},
				...related ? { relatedActivityId: related.activity.id } : {}
			};
			this.write(activity);
			this.enqueue(activity, "start");
			return activity.id;
		}, (value) => z.string().parse(value));
		return this.get(owner, id, sessionId);
	}
	asset(owner, activityId, hash) {
		const activity = this.get(owner, activityId);
		if (!activity.source.images.some((image) => image.hash === hash) && activity.source.audio?.sha256 !== hash) throw new Error("材料不属于这次学习");
		const row = this.db.prepare("SELECT * FROM learning_assets WHERE hash=?").get(hash);
		if (!row || !(row.bytes instanceof Uint8Array) || bytesHash(row.bytes) !== hash) throw new Error("这份材料暂不可用，已保存的回答仍可查看");
		return {
			data: Buffer.from(row.bytes).toString("base64"),
			mediaType: String(row.media_type)
		};
	}
	enqueue(activity, kind, attemptId) {
		const delivery = {
			id: `learning-${attemptId ?? activity.id + "-" + kind}`,
			activityId: activity.id,
			sessionId: activity.sessionId,
			kind,
			...attemptId ? { attemptId } : {},
			state: "pending"
		};
		this.db.prepare("INSERT INTO learning_delivery VALUES(?,?,?)").run(delivery.id, activity.id, JSON.stringify(delivery));
	}
	deliveries(owner, sessionId, activityId) {
		return this.db.prepare("SELECT d.body FROM learning_delivery d JOIN learning_activities a ON a.id=d.activity WHERE a.learner=? AND a.term=? AND a.session=?").all(owner.learnerId, owner.termId, sessionId).map((row) => deliverySchema.parse(JSON.parse(String(row.body)))).filter((row) => !activityId || row.activityId === activityId);
	}
	delivered(delivery) {
		this.db.prepare("UPDATE learning_delivery SET body=? WHERE id=?").run(JSON.stringify({
			...delivery,
			state: "delivered"
		}), delivery.id);
	}
	newQuestion(input) {
		const id = randomUUID();
		return questionSchema.parse({
			...input,
			id,
			originId: id,
			revision: 1,
			accepting: true,
			instance: randomUUID(),
			nonce: randomUUID(),
			createdAt: Date.now()
		});
	}
	question(owner, sessionId, activityId, requestId, input) {
		this.receipt(learningHash([
			owner,
			sessionId,
			requestId
		]), {
			activityId,
			input
		}, () => {
			const activity = this.get(owner, activityId, sessionId);
			if (activity.state !== "active") throw new Error("学习已暂停或结束，请等待用户继续");
			const current = activity.checkpoint.questionId;
			if (current && activity.questions.some((q) => q.id === current && q.accepting)) throw new Error("请先等待当前问题的回答，不要替换未完成的问题");
			if (input.relatedQuestionId && !activity.questions.some((q) => q.id === input.relatedQuestionId)) throw new Error("关联题目不属于本次学习");
			const question = this.newQuestion(input);
			activity.questions.push(question);
			activity.checkpoint = {
				...activity.checkpoint,
				questionId: question.id,
				draft: "",
				choices: [],
				hints: []
			};
			this.advance(activity);
			return activityId;
		}, (value) => z.string().parse(value));
		return this.get(owner, activityId, sessionId);
	}
	feedback(owner, sessionId, id, attemptId, requestId, text, judgment) {
		this.receipt(learningHash([
			owner,
			sessionId,
			requestId
		]), {
			id,
			attemptId,
			text,
			judgment
		}, () => {
			const activity = this.get(owner, id, sessionId), attempt = activity.attempts.find((a) => a.id === attemptId);
			if (!attempt || attempt.skipped) throw new Error("请选择已保存的回答");
			attempt.feedback.push({
				id: randomUUID(),
				source: "tutor",
				text,
				judgment,
				at: Date.now()
			});
			this.advance(activity);
			return id;
		}, (value) => z.string().parse(value));
		return this.get(owner, id, sessionId);
	}
	advance(activity) {
		activity.revision++;
		activity.updatedAt = Date.now();
		this.write(activity);
	}
	command(owner, sessionId, command) {
		this.receipt(learningHash([
			owner,
			sessionId,
			command.requestId
		]), command, () => {
			const activity = this.get(owner, command.id, sessionId);
			if (activity.revision !== command.revision) throw new Error("学习记录已在另一处更新，请刷新后继续；当前草稿已保留");
			if (activity.state === "ended" && command.action !== "confirm") throw new Error("这次学习已结束，请开始新活动");
			if (command.action === "resume") activity.state = "active";
			else if (command.action === "checkpoint") {
				const cp = command.checkpoint, q = activity.questions.find((q) => q.id === cp.questionId);
				if (cp.questionId && !q) throw new Error("续学题目不存在");
				if (cp.questionId !== activity.checkpoint.questionId || cp.hints.some((h) => !q?.hints[h]) || activity.checkpoint.hints.some((h) => !cp.hints.includes(h))) throw new Error("请通过看提示或再答一次更新题目状态");
				if (cp.segmentId && !activity.source.transcript?.segments.some((s) => s.id === cp.segmentId)) throw new Error("音频片段不存在");
				if (cp.audioPosition > (activity.source.audio?.duration ?? 0)) throw new Error("播放位置超出音频长度");
				activity.checkpoint = cp;
				activity.state = command.state ?? activity.state;
				if (command.state === "ended") this.enqueue(activity, "end");
			} else if (command.action === "answer") {
				const q = activity.questions.find((q) => q.id === command.questionId);
				if (activity.state !== "active" || !q || !q.accepting || q.id !== activity.checkpoint.questionId || q.instance !== command.instance || q.nonce !== command.nonce || q.revision !== command.questionRevision) throw new Error("这张题卡已过期，请使用当前题目");
				if (activity.attempts.some((a) => a.questionId === q.id && a.at > 0 && a.id === learningHash(command).slice(0, 40))) throw new Error("回答已提交");
				if (!command.skipped) {
					if (q.type === "text" ? typeof command.answer !== "string" || !command.answer.trim() : !Array.isArray(command.answer) || !command.answer.length || new Set(command.answer).size !== command.answer.length || command.answer.some((v) => !q.options.some((o) => o.id === v)) || q.type === "single" && command.answer.length !== 1) throw new Error("请填写回答或选择选项");
				}
				const id = learningHash([activity.id, command.requestId]).slice(0, 40);
				activity.attempts.push({
					id,
					questionId: q.id,
					questionRevision: 1,
					answer: command.answer,
					skipped: command.skipped,
					hints: [...activity.checkpoint.hints],
					at: Date.now(),
					feedback: [],
					deliveryId: `learning-${id}`
				});
				q.accepting = false;
				activity.checkpoint = {
					...activity.checkpoint,
					draft: "",
					choices: []
				};
				this.enqueue(activity, "answer", id);
			} else if (command.action === "hint" || command.action === "retry") {
				const q = activity.questions.find((q) => q.id === command.questionId);
				if (!q || q.id !== activity.checkpoint.questionId || activity.state !== "active") throw new Error("请先继续当前题目");
				if (command.action === "hint") {
					if (!q.hints[command.hint]) throw new Error("提示不存在");
					activity.checkpoint.hints = [.../* @__PURE__ */ new Set([...activity.checkpoint.hints, command.hint])];
				} else {
					q.instance = randomUUID();
					q.nonce = randomUUID();
					q.accepting = true;
					activity.checkpoint = {
						...activity.checkpoint,
						draft: "",
						choices: [],
						hints: []
					};
				}
			} else if (command.action === "event") {
				if ((command.kind === "not-heard" || command.kind === "heard") && (!command.segmentId || activity.source.transcript?.state !== "reviewed" || !activity.source.transcript.segments.some((s) => s.id === command.segmentId))) throw new Error("请先选择已核对的音频片段");
				activity.events.push({
					id: randomUUID(),
					kind: command.kind,
					...command.segmentId ? { segmentId: command.segmentId } : {},
					at: Date.now()
				});
			} else {
				const attempt = activity.attempts.find((a) => a.id === command.attemptId);
				if (!attempt || attempt.skipped) throw new Error("请先提交回答");
				attempt.feedback.push({
					id: randomUUID(),
					source: "parent",
					judgment: command.judgment,
					text: command.text,
					at: Date.now()
				});
			}
			this.advance(activity);
			return activity.id;
		}, (value) => z.string().parse(value));
		return this.get(owner, command.id, sessionId);
	}
	transcript(audioId, sha256) {
		const row = this.db.prepare("SELECT body FROM learning_transcripts WHERE audio=? ORDER BY revision DESC LIMIT 1").get(audioId);
		if (!row) return;
		const value = transcriptSchema.parse(JSON.parse(String(row.body)));
		return value.sha256 === sha256 ? value : {
			...value,
			state: "stale"
		};
	}
	saveTranscript(command, duration) {
		return this.receipt(learningHash([
			"transcript",
			command.audioId,
			command.requestId
		]), command, () => {
			const current = this.transcript(command.audioId, command.sha256);
			if ((current?.revision ?? 0) !== command.revision) throw new Error("转写已更新，请重新打开后核对");
			if (command.action === "review" && (!current || current.state !== "draft")) throw new Error("请先保存转写草稿，再对照音频核对");
			const value = transcriptSchema.parse({
				audioId: command.audioId,
				sha256: command.sha256,
				duration,
				revision: command.revision + 1,
				state: command.action === "review" ? "reviewed" : "draft",
				segments: command.action === "save" ? command.segments : current.segments,
				reviewedAt: command.action === "review" ? Date.now() : null
			});
			this.db.prepare("INSERT INTO learning_transcripts VALUES(?,?,?)").run(value.audioId, value.revision, JSON.stringify(value));
			return value;
		}, (value) => transcriptSchema.parse(value));
	}
	dismiss(owner, id) {
		this.db.prepare("INSERT OR IGNORE INTO learning_dismissals VALUES(?,?,?)").run(owner.learnerId, owner.termId, id);
	}
	recommendations(owner) {
		const activities = this.list(owner, 300), candidates = [];
		const resolved = /* @__PURE__ */ new Map();
		const questionKey = (a, q) => learningHash([a.source.hash, q.originId]);
		for (const a of activities) for (const attempt of a.attempts) {
			const q = a.questions.find((q) => q.id === attempt.questionId);
			const latest = attempt.feedback.filter((f) => f.source === "parent").at(-1);
			if (!attempt.skipped && !attempt.hints.length && latest?.judgment === "resolved") resolved.set(questionKey(a, q), Math.max(resolved.get(questionKey(a, q)) ?? 0, latest.at));
		}
		const keys = /* @__PURE__ */ new Map();
		for (const a of activities) {
			for (const attempt of a.attempts) {
				if (attempt.skipped) continue;
				const q = a.questions.find((q) => q.id === attempt.questionId), explicit = attempt.feedback.filter((f) => f.source === "parent").at(-1);
				const reason = explicit?.judgment === "needs-help" ? "error" : attempt.hints.length ? "hint" : void 0;
				if (!reason || (resolved.get(questionKey(a, q)) ?? 0) >= attempt.at) continue;
				const value = {
					id: explicit?.judgment === "needs-help" ? explicit.id : attempt.id,
					activityId: a.id,
					sessionId: a.sessionId,
					title: a.source.title,
					reason,
					questionId: q.id,
					attemptId: attempt.id,
					source: reason === "error" ? "parent" : "self",
					at: explicit?.at ?? attempt.at
				};
				const key = questionKey(a, q) + reason, old = keys.get(key);
				if (!old || value.at > old.at) keys.set(key, value);
			}
			if (a.source.original && ["teacher", "parent"].includes(a.source.original.grading) && !a.attempts.length && a.questions[0] && !(resolved.get(questionKey(a, a.questions[0])) ?? 0)) keys.set(questionKey(a, a.questions[0]) + "error", {
				id: a.id,
				activityId: a.id,
				sessionId: a.sessionId,
				title: a.source.title,
				reason: "error",
				questionId: a.questions[0].id,
				source: a.source.original.grading === "teacher" ? "teacher" : "parent",
				at: a.createdAt
			});
			for (const event of a.events.filter((e) => e.kind === "not-heard")) {
				const key = learningHash([
					a.source.audio?.sha256,
					a.source.transcript?.revision,
					event.segmentId
				]);
				if (activities.some((other) => other.source.audio?.sha256 === a.source.audio?.sha256 && other.source.transcript?.revision === a.source.transcript?.revision && other.events.some((e) => e.kind === "heard" && e.segmentId === event.segmentId && e.at > event.at))) continue;
				const value = {
					id: event.id,
					activityId: a.id,
					sessionId: a.sessionId,
					title: a.source.title,
					reason: "listening",
					segmentId: event.segmentId,
					source: "self",
					at: event.at
				};
				if (!keys.has(key) || keys.get(key).at < event.at) keys.set(key, value);
			}
		}
		for (const value of keys.values()) if (!this.db.prepare("SELECT 1 FROM learning_dismissals WHERE learner=? AND term=? AND evidence=?").get(owner.learnerId, owner.termId, value.id)) candidates.push(value);
		const priority = {
			error: 0,
			hint: 1,
			listening: 2
		};
		return candidates.sort((a, b) => priority[a.reason] - priority[b.reason] || b.at - a.at);
	}
};
//#endregion
//#region lib/types/student/knowledge/audio-store.js
const hash$1 = (value) => createHash("sha256").update(value).digest("hex");
/** One connection owns associations; source files remain available to admitted courses after removal. */
var LessonAudioStore = class {
	db;
	workspace;
	constructor(db, workspace) {
		this.db = db;
		this.workspace = workspace;
		db.exec("CREATE TABLE IF NOT EXISTS textbook_audio (id TEXT PRIMARY KEY, book_id TEXT NOT NULL REFERENCES books(book_id), body TEXT NOT NULL CHECK(json_valid(body))) STRICT");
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
		const digest = hash$1(bytes), id = hash$1(JSON.stringify([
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
				mkdirSync(directory);
			} catch (error) {
				if (!(error instanceof Error && "code" in error && error.code === "EEXIST")) throw error;
			}
			const stat = lstatSync(directory);
			if (!stat.isDirectory() || stat.isSymbolicLink()) throw new TextbookError("invalid", "音频目录必须位于当前学习工作区");
		}
		const temporary = join(directory, randomUUID() + ".tmp");
		writeFileSync(temporary, bytes, {
			flag: "wx",
			mode: 384
		});
		try {
			try {
				linkSync(temporary, join(this.workspace, path));
			} catch (error) {
				if (!(error instanceof Error && "code" in error && error.code === "EEXIST")) throw error;
			}
		} finally {
			unlinkSync(temporary);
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
		this.bytes(recording);
		this.db.prepare("INSERT OR IGNORE INTO textbook_audio VALUES(?,?,?)").run(id, input.bookId, JSON.stringify(recording));
		return this.list(input.bookId).find((item) => item.id === id);
	}
	/** Remove a library association; courses retain their original source reference. */
	remove(bookId, id) {
		this.db.prepare("DELETE FROM textbook_audio WHERE book_id=? AND id=?").run(textbookId.parse(bookId), textbookId.parse(id));
	}
	/** Read the exact retained original and reject file replacement or path escape. */
	bytes(recording) {
		if (!recording.path.startsWith(`.study/textbooks/${textbookId.parse(recording.bookId)}/audio/${recording.sha256}.`)) throw new TextbookError("invalid", "音频来源与课本不一致");
		const bytes = materialBytes(this.workspace, recording.path);
		if (bytes.length !== recording.byteLength || hash$1(bytes) !== recording.sha256) throw new TextbookError("conflict", "音频原文件已改变，请重新导入");
		return bytes;
	}
};
//#endregion
//#region lib/types/student/records/store.js
/** Protected entity storage with document projections for the existing Student client. */
const json = JSON.stringify;
const legacyRecordPath = /^\.study\/(?:state\.json$|collections\.json$|(?:worksheets|plans|archives|backups)(?:\/|$))/u;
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
	learning;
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
		if (!this.db.prepare("PRAGMA table_info(interactive_courses)").all().some((row) => row.name === "images")) this.db.exec("ALTER TABLE interactive_courses ADD COLUMN images TEXT NOT NULL DEFAULT '[]'");
		this.documents = new StudentDocuments(this.db, workspace);
		this.mistakes = new MistakeStore(this.db, workspace);
		this.audio = new LessonAudioStore(this.db, workspace);
		this.learning = new LearningStore(this.db);
	}
	/** Remove only the superseded learning data on first use by the new Host. */
	cutover() {
		if (this.db.prepare("SELECT 1 FROM storage_metadata WHERE key='interactive-course-cutover'").get()) return;
		this.transaction(() => {
			if (this.db.prepare("SELECT 1 FROM storage_metadata WHERE key='interactive-course-cutover'").get()) return;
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
			this.db.exec("DELETE FROM record_revisions WHERE path NOT LIKE '.study/textbooks/%' AND path <> '.study/settings.json'; DELETE FROM storage_metadata WHERE key LIKE '.study/activity-context/%'");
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
			this.db.prepare("INSERT INTO storage_metadata VALUES ('interactive-course-cutover','1')").run();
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
	interactiveCards() {
		const owner = this.courseOwner();
		return this.db.prepare("SELECT admission,lesson FROM interactive_courses WHERE json_extract(admission,'$.learnerId')=? AND json_extract(admission,'$.termId')=? ORDER BY rowid DESC LIMIT 80").all(owner.learnerId, owner.termId);
	}
	saveInteractive(id, column, value) {
		if (!this.db.prepare(`UPDATE interactive_courses SET ${column}=? WHERE id=?`).run(json(value), id).changes) throw new Error("Course not found.");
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
	read(path) {
		const version = `${this.db.prepare("PRAGMA data_version").get()?.data_version}:${this.db.prepare("SELECT total_changes() AS changes").get()?.changes}`;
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
	rows(prefix = ".study/") {
		return this.db.prepare("SELECT path FROM record_revisions WHERE substr(path,1,?)=? ORDER BY path").all(prefix.length, prefix).flatMap((row) => {
			const value = this.read(String(row.path));
			return value ? [value] : [];
		});
	}
	transaction(operation) {
		this.db.exec("BEGIN IMMEDIATE");
		try {
			const result = operation();
			this.db.exec("COMMIT");
			return result;
		} catch (error) {
			this.db.exec("ROLLBACK");
			throw error;
		}
	}
	commit(changes, snapshot) {
		this.transaction(() => {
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
				this.documents.write(change.path, JSON.parse(change.body));
				this.db.prepare("INSERT INTO record_revisions VALUES(?,1) ON CONFLICT(path) DO UPDATE SET revision=revision+1").run(change.path);
			}
		});
	}
	chapterCourses(bookId) {
		return this.interactiveCards().flatMap((row) => {
			const { id, title, selection } = JSON.parse(String(row.admission));
			return selection.bookId === bookId && selection.target.lessonId ? [{
				id,
				title,
				chapterId: selection.target.lessonId,
				state: JSON.parse(String(row.lesson)).status
			}] : [];
		});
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
				for (const row of this.db.prepare("SELECT path FROM record_revisions WHERE substr(path,1,?)=? ORDER BY path").all(prefix.length, prefix)) {
					const tail = String(row.path).slice(prefix.length);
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
	return /^\.study\/(?:settings\.json|openmaic-lessons\.json|(?:blocks|requests|activity-context)\/.*|textbooks\/[^/]+\/(?:(?:book|knowledge|processing)\.json|pages\/[^/]+\/page\.json|(?:processing|reviews)\/[a-zA-Z0-9_./-]+\.json))$/u.test(path);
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
const signal = () => new AbortController().signal;
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const bookPath = (id) => `${root}/${textbookId.parse(id)}`;
const pagePath = (bookId, pageId) => `${bookPath(bookId)}/pages/${textbookId.parse(pageId)}`;
const replacements = /* @__PURE__ */ new Set();
/** A workspace-bound store. Metadata writes use the existing DSH filesystem CAS. */
var TextbookStore = class {
	workspace;
	files;
	replacing = false;
	constructor(workspace, files) {
		this.workspace = workspace;
		this.files = files;
	}
	/** Read contained processing metadata together with its CAS observation. */
	async record(path, parse) {
		if (!/^\.study\/textbooks\/[a-zA-Z0-9_./-]+$/u.test(path) || path.split("/").includes("..")) throw new TextbookError("invalid", "非法课本记录路径");
		const observed = await this.files.stat(path, signal());
		return {
			observed,
			value: observed ? parse(JSON.parse(Buffer.from(await this.files.read(path, signal(), 2097152)).toString("utf8"))) : void 0
		};
	}
	/** Publish processing metadata against the exact observed file; stale writers must reread. */
	async saveRecord(path, value, observed) {
		if (!/^\.study\/textbooks\/[a-zA-Z0-9_./-]+$/u.test(path) || path.split("/").includes("..")) throw new TextbookError("invalid", "非法课本记录路径");
		if (!this.files.write) throw new TextbookError("unavailable", "课本工作区不可写");
		const text = JSON.stringify(value, null, 2) + "\n";
		if (Buffer.byteLength(text) > 2097152) throw new TextbookError("invalid", "课本记录超过 2 MB");
		await this.files.write(path, text, observed ? {
			kind: "replaceIfVersion",
			version: observed.version
		} : { kind: "createIfAbsent" }, signal());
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
		const observed = await this.files.stat(path, signal());
		if (!observed) return void 0;
		const bytes = await this.files.read(path, signal(), 2097152);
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
			} : { kind: "createIfAbsent" }, signal());
		} catch (error) {
			if (error instanceof Error && "code" in error && ["FS_STALE_VERSION", "FS_NOT_OBSERVED"].includes(String(error.code))) throw new TextbookError("conflict", "内容已更新，请刷新后重试。");
			throw error;
		}
	}
	async updateBook(book, expected) {
		const path = `${bookPath(book.id)}/book.json`;
		const observed = await this.files.stat(path, signal());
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
		const record = await this.load(path, pageSchema.parse);
		if (!record || record.value.id !== pageId || record.value.bookId !== bookId) throw new TextbookError("missing", "课本页面不存在。");
		return this.validatePage(record.value, path);
	}
	/** List committed books; temporary/orphaned files are not records. */
	async books() {
		const entries = await this.files.list(root, signal());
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
		const entries = await this.files.list(`${bookPath(bookId)}/pages`, signal());
		return (await Promise.all(entries.filter((entry) => entry.type === "directory" && textbookId.safeParse(entry.name).success).map(async (entry) => {
			const path = `${pagePath(bookId, entry.name)}/page.json`;
			const record = await this.load(path, pageSchema.parse);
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
				if (hash(await this.bytes(path)) !== hash(bytes)) throw new TextbookError("conflict", "文件标识已被不同内容使用。");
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
		const observed = await this.files.stat(path, signal());
		const current = await this.page(page.bookId, page.id);
		if (!observed || current.revision !== expected) throw new TextbookError("conflict", "页面已有新修订，手机上的修改已保留，请核对后再保存。");
		const next = pageSchema.parse({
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
			value: pageSchema.parse({
				...page,
				revision: page.revision + 1,
				updatedAt: Date.now()
			})
		}))];
		const changes = [];
		for (const item of values) {
			const observed = await this.files.stat(item.path, signal());
			if (!observed) throw new TextbookError("conflict", "整理期间课本记录已改变");
			if ((item.path.endsWith("/book.json") ? await this.book(book.id) : await this.page(book.id, item.value.id)).revision !== item.value.revision - 1) throw new TextbookError("conflict", "整理期间课本记录已改变");
			changes.push({
				path: item.path,
				body: JSON.stringify(item.value),
				expected: String(observed.version)
			});
		}
		await this.files.writeBatch(changes, signal());
	}
	/** Receive original bytes idempotently; decoding precedes durable acceptance. */
	async upload(request, bytes, model) {
		if (request.requestId && !model) throw new TextbookError("unavailable", "请先在 Student 中选择视觉模型。");
		const book = await this.book(request.bookId);
		if (!bytes.length || bytes.length > maxPhotoBytes) throw new TextbookError("invalid", "照片须为 1 字节至 20 MB。");
		const path = pagePath(request.bookId, request.pageId);
		const existing = await this.load(`${path}/page.json`, pageSchema.parse);
		if (existing) {
			if (existing.value.sha256 !== hash(bytes)) throw new TextbookError("conflict", "页面 ID 已用于其他照片。");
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
			sha256: hash(bytes),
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
					sha256: hash(markdown),
					previousSha256: hash(await this.bytes(content.path)),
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
			await this.page(page.bookId, page.id);
			for (const path of [previousPath, pendingPath]) await unlink(path).catch((error) => {
				if (error.code !== "ENOENT") throw error;
			});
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
			content: pageSchema.shape.content.unwrap(),
			status: z.string(),
			position: z.number(),
			printedPage: z.string()
		}).parse(JSON.parse(bytes));
		const record = await this.load(recordPath, pageSchema.parse);
		if (!(record && record.value.revision >= receipt.revision && JSON.stringify(record.value.content) === JSON.stringify(receipt.content) && hash(await this.bytes(relativePath)) === receipt.sha256)) {
			if (record && record.value.revision >= receipt.revision) throw new TextbookError("conflict", "正文恢复与已保存记录不一致，请保留恢复文件并核对。");
			try {
				await this.bytes(`${relativePath}.previous`);
				await rename(`${target}.previous`, target);
			} catch (error) {
				if (!(error instanceof Error && "code" in error && error.code === "ENOENT") || !receipt.previousSha256 || hash(await this.bytes(relativePath)) !== receipt.previousSha256) throw error;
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
//#region lib/types/student/knowledge/read.js
/** Resolve an explicit lesson against a current reviewed index and confirmed pages.
* @param books - Independently read catalog.
* @param selection - Observed book, lesson and index fingerprint.
* @returns Exact lesson sources; throws when the selection needs refreshing or proofreading.
*/
function selectedKnowledgeLesson(books, selection) {
	const { book, lessons } = selectedGenerationScope(books, {
		...selection,
		target: { lessonId: selection.lessonId }
	});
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
function selectedGenerationScope(books, selection) {
	const book = books.find((item) => item.book.id === selection.bookId);
	const { target } = selection;
	const lessons = book?.index?.lessons.filter((item) => !item.supplemental && ("unit" in target ? item.unit === target.unit : item.id === target.lessonId));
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
	const store = new TextbookStore(workspace, files);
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
					if (page.content) entry.pages.find((item) => item.id === page.id).contentSha256 = createHash("sha256").update(await store.bytes(page.content.path)).digest("hex");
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
			status: "planned"
		});
		exec.signal.throwIfAborted();
		store.admitInteractive(id, request, text, lesson, images);
		return request;
	});
}
async function courseOperation(exec, raw) {
	const command = commandSchema.parse(raw);
	const result = await runCourseCommand(exec, command);
	if (command.action !== "continue") return result;
	const review = z.object({
		reviewRequirement: z.string(),
		title: z.string(),
		audioTitles: z.array(z.string())
	}).safeParse(result);
	if (!review.success) return result;
	const { reviewRequirement, title } = review.data;
	const questions = exec.agent?.ctx.get("userQuestions");
	if (!questions || !exec.agent) throw new Error("请在学习会话中打开制课要求并确认后生成。");
	const { answers } = await questions.ask({
		agent: exec.agent,
		signal: exec.signal,
		questions: [{
			id: "course-requirement",
			header: "制课要求",
			question: `按以下要求生成《${title}》吗？`,
			detail: reviewRequirement + (review.data.audioTitles.length ? `\n\n随课上传的示范音频：\n${review.data.audioTitles.map((title) => `- ${title}`).join("\n")}` : ""),
			options: [{ label: "确认生成" }, { label: "暂不生成" }]
		}]
	});
	const answer = answers.find((item) => item.id === "course-requirement");
	if (answer?.custom?.trim()) throw new Error(`请按用户意见修改制课要求，再展示完整新稿：\n${answer.custom.trim()}`);
	if (answer?.selected.length !== 1 || answer.selected[0] !== "确认生成") throw new Error("已保留制课要求，等待用户决定是否生成。");
	exec.signal.throwIfAborted();
	return runCourseCommand(exec, command, reviewRequirement);
}
async function runCourseCommand(exec, command, approved) {
	const agent = exec.agent;
	if (!agent?.session.header.cwd) throw new Error("Open a Student workspace.");
	const workspace = agent.session.header.cwd, records = agent.ctx.get("studentRecords");
	return records.run(workspace, async () => {
		const store = records.ensure(exec);
		if (command.action === "list") return z.json().parse({ requests: courseRequests(store) });
		const provider = agent.ctx.get("studentOpenmaic");
		if (command.action === "capabilities") return z.json().parse(await provider.connection.capabilities(exec.signal));
		const row = store.interactive(command.id ?? "");
		if (!row) throw new Error("Select an existing textbook course.");
		const request = requestSchema.parse(JSON.parse(String(row.admission)));
		const lesson = lessonSchema.parse(JSON.parse(String(row.lesson)));
		const active = store.courseOwner();
		if (request.learnerId !== active.learnerId || request.termId !== active.termId) throw new Error("Course belongs to a different learner or term.");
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
			const { run } = z.object({ run: z.object({ media: z.record(z.string(), z.object({
				status: z.string(),
				retryable: z.boolean().optional()
			})) }) }).parse(detail);
			return z.json().parse(run.media);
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
				const content = JSON.stringify(scenes);
				const offset = command.offset ?? 0;
				const text = content.slice(offset, offset + 8e3);
				const end = offset + text.length;
				return {
					contentHash,
					text,
					nextOffset: end < content.length ? end : null
				};
			}
			const saved = z.array(z.object({
				id: z.string(),
				question: z.string(),
				answer: z.union([z.string(), z.array(z.string())]),
				grade: z.number().nullable(),
				feedback: z.string()
			})).parse(JSON.parse(String(row.result ?? "[]")));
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
			const values = new Map(saved.map((item) => [item.id, item]));
			for (const observation of observations) {
				const question = officialQuestionSchema.safeParse(observation.question.snapshot);
				const grade = observation.official?.result;
				const previous = values.get(observation.responseId);
				if (previous && JSON.stringify(previous.answer) !== JSON.stringify(observation.source.submittedAnswer)) throw new Error("The original classroom answer changed.");
				values.set(observation.responseId, {
					id: observation.responseId,
					question: question.data ? [question.data.question, ...(question.data.options ?? []).map((option) => `${option.value}. ${option.label}`)].join("\n") : observation.source.questionId,
					answer: observation.source.submittedAnswer,
					grade: grade?.earned ?? (observation.official ? null : previous?.grade ?? null),
					feedback: grade?.aiComment ?? (observation.official ? "" : previous?.feedback ?? "")
				});
			}
			const answers = [...values.values()];
			store.saveInteractive(request.id, "result", answers);
			return z.json().parse({ answers });
		}
		if (command.action === "retry" && !command.elementId && (lesson.status !== "failed" || lesson.retryable === false)) throw new Error("Only a paused generation step can be retried.");
		if (command.action === "retry" && !lesson.jobId) throw new Error("The course has no accepted job to retry.");
		if (lesson.status === "ready" && command.action !== "retry") return z.json().parse(lesson);
		const original = request.selection.requirement;
		const requirement = command.requirement === void 0 || command.requirement === lesson.requirement ? lesson.requirement : original && !command.requirement.includes(original) ? `用户要求：\n${original}\n\n制课说明：\n${command.requirement}` : command.requirement;
		lessonSchema.shape.requirement.parse(requirement);
		if (approved !== void 0 && (approved !== lesson.requirement || approved !== requirement)) throw new Error("制课要求已更新，请查看并确认最新版本。");
		if (lesson.jobId && requirement !== lesson.requirement) throw new Error("This course already has a generation job. Resume with the original instructions.");
		if (!lesson.jobId && lesson.approvedRequirementHash !== recordHash(requirement)) {
			if (approved === void 0) {
				store.saveInteractive(request.id, "lesson", {
					...lesson,
					requirement,
					approvedRequirementHash: void 0
				});
				return {
					reviewRequirement: requirement,
					title: lesson.title,
					audioTitles: (request.audio ?? []).map((item) => item.title)
				};
			}
			lesson.approvedRequirementHash = recordHash(requirement);
			store.saveInteractive(request.id, "lesson", lesson);
		}
		try {
			const result = await provider.generation(workspace).run({
				...owner,
				...lesson.jobId ? {
					jobId: lesson.jobId,
					...command.action === "retry" ? { retry: { elementId: command.elementId } } : {}
				} : {
					requirement,
					material: {
						filename: request.title.slice(0, 100) + ".md",
						text: String(row.source),
						images: z.array(z.object({
							filename: z.string(),
							data: z.string()
						})).parse(JSON.parse(String(row.images ?? "[]"))),
						...request.audio?.length ? { audio: request.audio.map((item) => ({
							filename: item.filename,
							mediaType: item.mediaType,
							data: store.audio.bytes(item).toString("base64")
						})) } : {}
					}
				}
			}, exec.signal);
			const updated = lessonSchema.parse({
				...lesson,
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
			return z.json().parse(JSON.parse(JSON.stringify(updated)));
		} catch (error) {
			store.saveInteractive(request.id, "lesson", {
				...lesson,
				requirement,
				error: String(error instanceof Error ? error.message : error).slice(0, 500)
			});
			throw error;
		}
	});
}
//#endregion
export { adjudicationReceiptSchema as A, sourceSchema as C, knowledgeGenerationSchema as D, audioUploadSchema as E, textbookCommand as M, textbookId as N, knowledgeIndexSchema as O, uploadSchema as P, questionInputSchema as S, audioBelongsToLesson as T, mistakeLinkKey as _, selectedKnowledgeLesson as a, termSettingsSchema as b, validateOrganization as c, StudentRecordStore as d, recordHash as f, mistakeCommandSchema as g, missing as h, selectedGenerationScope as i, adjudicationSchema as j, TextbookError as k, applicationStudyFiles as l, captureSchema as m, courseOperation as n, TextbookStore as o, learningHash as p, readKnowledge as r, organizationKey as s, admitCourse as t, workspaceStudyFiles as u, mistakeSchema as v, transcriptCommandSchema as w, learningCommandSchema as x, regionSchema as y };
