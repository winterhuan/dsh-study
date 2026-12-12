import { c as feedbackCheckpointSchema, h as openmaicQuestionSchema, i as COURSE_REQUIREMENT_LIMIT, m as officialRuntimeRecordSchema, n as OpenmaicError, o as lessonSchema, p as officialRuntimePayloadSchema, r as boundedOpenmaicOperation, s as feedbackBindingSchema, t as OpenmaicConnection, u as officialQuestionSchema, y as canonical } from "./connection-R2WC0rYc.js";
import { Remote, TypertRemoteService } from "@deepseek-ai/dsh-typert-protocol";
import { z } from "zod";
import sharp from "sharp";
import { createHash, randomUUID } from "node:crypto";
import z$1 from "@deepseek-ai/schemastery";
import { Service } from "@deepseek-ai/cordis";
import { credentialKey, credentialRef } from "@deepseek-ai/dsh-credentials";
//#region lib/types/student/openmaic/playback.js
var __runInitializers = function(thisArg, initializers, value) {
	var useValue = arguments.length > 2;
	for (var i = 0; i < initializers.length; i++) value = useValue ? initializers[i].call(thisArg, value) : initializers[i].call(thisArg);
	return useValue ? value : void 0;
};
var __esDecorate = function(ctor, descriptorIn, decorators, contextIn, initializers, extraInitializers) {
	function accept(f) {
		if (f !== void 0 && typeof f !== "function") throw new TypeError("Function expected");
		return f;
	}
	var kind = contextIn.kind, key = kind === "getter" ? "get" : kind === "setter" ? "set" : "value";
	var target = !descriptorIn && ctor ? contextIn["static"] ? ctor : ctor.prototype : null;
	var descriptor = descriptorIn || (target ? Object.getOwnPropertyDescriptor(target, contextIn.name) : {});
	var _, done = false;
	for (var i = decorators.length - 1; i >= 0; i--) {
		var context = {};
		for (var p in contextIn) context[p] = p === "access" ? {} : contextIn[p];
		for (var p in contextIn.access) context.access[p] = contextIn.access[p];
		context.addInitializer = function(f) {
			if (done) throw new TypeError("Cannot add initializers after decoration has completed");
			extraInitializers.push(accept(f || null));
		};
		var result = (0, decorators[i])(kind === "accessor" ? {
			get: descriptor.get,
			set: descriptor.set
		} : descriptor[key], context);
		if (kind === "accessor") {
			if (result === void 0) continue;
			if (result === null || typeof result !== "object") throw new TypeError("Object expected");
			if (_ = accept(result.get)) descriptor.get = _;
			if (_ = accept(result.set)) descriptor.set = _;
			if (_ = accept(result.init)) initializers.unshift(_);
		} else if (_ = accept(result)) {
			if (kind === "field") initializers.unshift(_);
			else descriptor[key] = _;
		}
	}
	if (target) Object.defineProperty(target, contextIn.name, descriptor);
	done = true;
};
/** Browser opening is a Client action, not a model-visible secret exchange. */
let StudentOpenmaicPlayback = (() => {
	let _classSuper = TypertRemoteService;
	let _instanceExtraInitializers = [];
	let _open_decorators;
	return class StudentOpenmaicPlayback extends _classSuper {
		static {
			const _metadata = typeof Symbol === "function" && Symbol.metadata ? Object.create(_classSuper[Symbol.metadata] ?? null) : void 0;
			_open_decorators = [Remote({ resources: { session: (sessionId) => sessionId } })];
			__esDecorate(this, null, _open_decorators, {
				kind: "method",
				name: "open",
				static: false,
				private: false,
				access: {
					has: (obj) => "open" in obj,
					get: (obj) => obj.open
				},
				metadata: _metadata
			}, null, _instanceExtraInitializers);
			if (_metadata) Object.defineProperty(this, Symbol.metadata, {
				enumerable: true,
				configurable: true,
				writable: true,
				value: _metadata
			});
		}
		static inject = [
			"typert",
			"agents",
			"remoteAccess"
		];
		constructor(ctx) {
			super(ctx, "studentOpenmaicPlayback");
			__runInitializers(this, _instanceExtraInitializers);
		}
		/**
		* Return the original classroom link after checking the local learner and term; record the requested continuation.
		* @param sessionId - Registered main Student conversation identity.
		* @param lessonId - Original agent-authored lesson-log entry.
		* @param signal - Cancellation before returning the link and recording continuation.
		* @returns A link for the client to open; this does not certify browser login or page loading.
		*/
		async open(sessionId, lessonId, signal) {
			const agent = this.ctx.agents.get(sessionId);
			if (!agent || agent.session.id !== sessionId || agent.session.header.parentSession || agent.session.header.origin === "subagent") return {
				status: "unavailable",
				reason: "Open the original Student conversation to continue this classroom."
			};
			const records = agent.ctx.get("studentRecords");
			return records && agent.session.header.cwd ? records.run(agent.session.header.cwd, () => this.openLesson(agent, lessonId, signal)) : this.openLesson(agent, lessonId, signal);
		}
		async openLesson(agent, lessonId, signal) {
			const store = agent.ctx.get("studentRecords")?.ensure({
				agent,
				signal
			});
			const row = store?.interactive(lessonId);
			if (!row) return {
				status: "unavailable",
				reason: "Course not found."
			};
			const lesson = lessonSchema.parse(JSON.parse(String(row.lesson)));
			if (lesson.status !== "ready" || !lesson.classroomId || !lesson.learnerKey || !lesson.learnerId || !lesson.termId) return {
				status: "unavailable",
				reason: "The classroom is not ready."
			};
			const active = store.courseOwner();
			if (active.learnerId !== lesson.learnerId || active.termId !== lesson.termId) return {
				status: "ownership-unresolved",
				reason: "Course belongs to a different learner or term."
			};
			if (!/^[a-zA-Z0-9_-]{1,200}$/u.test(lesson.classroomId)) return {
				status: "unavailable",
				reason: "Invalid classroom identity."
			};
			const classroomUrl = new URL("/classroom/" + lesson.classroomId, lesson.base).href;
			signal.throwIfAborted();
			store.learningProfile.opened(JSON.stringify(active), lessonId);
			return {
				status: "opened",
				classroomUrl
			};
		}
	};
})();
//#endregion
//#region lib/types/student/openmaic/feedback.js
/** Authorized original classroom records feed the shared reader; only the native agent writes academic files. */
const sourceId = z.string().min(1).max(500).refine((value) => value !== "." && value !== ".." && !/[\u0000-\u001f]/u.test(value));
const stamp = z.string().max(80).refine((value) => Number.isFinite(Date.parse(value)));
const sessionSchema = z.object({
	id: sourceId,
	runtimeDslVersion: z.literal("0.1.0"),
	kind: z.string(),
	stageId: sourceId,
	learnerKey: sourceId,
	status: z.enum([
		"active",
		"completed",
		"archived"
	]),
	createdAt: stamp,
	updatedAt: stamp
}).passthrough();
const recordSchema = officialRuntimeRecordSchema;
const payloadSchema = officialRuntimePayloadSchema;
const manifestSchema = z.object({
	rev: z.number().int().nonnegative(),
	scenes: z.array(z.object({
		id: sourceId,
		order: z.number().int(),
		rev: z.number().int().nonnegative()
	}).strict()).max(500)
}).strict();
const documentSchema = z.object({
	dslVersion: z.literal("0.3.0"),
	stage: z.object({ id: sourceId }).passthrough(),
	scenes: z.array(z.object({
		id: sourceId,
		stageId: sourceId,
		type: z.string(),
		content: z.unknown()
	}).passthrough()).max(500)
}).passthrough();
const captureSchema = z.object({
	binding: feedbackBindingSchema,
	stageId: sourceId,
	base: z.string(),
	learnerKey: sourceId,
	questions: z.array(openmaicQuestionSchema).max(200),
	heads: feedbackCheckpointSchema.shape.attempts
}).strict();
function parseSource(schema, value) {
	const parsed = schema.safeParse(value);
	if (parsed.success) return parsed.data;
	if (parsed.error.issues.some((issue) => issue.path.some((part) => [
		"runtimeDslVersion",
		"payloadVersion",
		"dslVersion"
	].includes(String(part))))) throw new OpenmaicError("unsupported-version");
	throw new OpenmaicError(parsed.error.issues.some((issue) => issue.code === "too_big") ? "read-limit" : "incomplete-read");
}
const digest = (value) => createHash("sha256").update(canonical(value)).digest("hex");
const part = (value) => encodeURIComponent(sourceId.parse(value));
/**
* Return stable Student entity identity for one source question or response.
* @param kind - Academic entity identity to derive.
* @param tuple - Full opaque original binding, attempt, scene and question tuple.
* @returns Filename-safe identity; records and grading do not change response identity.
*/
function openmaicEntityId(kind, tuple) {
	return `maic-${kind}-${digest(tuple).slice(0, 32)}`;
}
/** Source reader reauthorizes every read; protected captures authenticate content without persisting grades. */
var OpenmaicFeedback = class {
	connection;
	captures;
	owns;
	constructor(connection, captures, owns) {
		this.connection = connection;
		this.captures = captures;
		this.owns = owns;
	}
	key(owner) {
		return digest([
			owner.base,
			owner.classroomId,
			owner.learnerKey
		]);
	}
	async authorize(owner, signal) {
		const identity = await this.connection.identity(signal);
		if (!owner.learnerId || !owner.termId || !owner.blockId || identity.baseUrl !== owner.base || identity.learnerKey !== owner.learnerKey || !await this.owns(owner, owner.classroomId, signal)) throw new OpenmaicError("identity-changed");
		if (z.object({ learnerKey: sourceId }).parse(await this.connection.read("/api/persistence/learner-key", signal)).learnerKey !== owner.learnerKey) throw new OpenmaicError("identity-changed");
	}
	async manifest(stage, signal) {
		try {
			return manifestSchema.parse(await this.connection.request(`/api/stages/${part(stage)}/manifest`, {}, signal));
		} catch (error) {
			if (error instanceof OpenmaicError && ["not-found", "permission-denied"].includes(error.code)) return void 0;
			throw error;
		}
	}
	async runtime(owner, signal) {
		const sessions = parseSource(z.array(sessionSchema).max(100), await this.connection.read(`/api/persistence/runtime/stages/${part(owner.classroomId)}/learners/${part(owner.learnerKey)}/sessions`, signal));
		if (new Set(sessions.map((item) => item.id)).size !== sessions.length || sessions.some((item) => item.stageId !== owner.classroomId || item.learnerKey !== owner.learnerKey)) throw new OpenmaicError("identity-changed");
		let bytes = Buffer.byteLength(JSON.stringify(sessions));
		const attempts = [];
		for (const listed of sessions.filter((item) => item.kind === "quizAttempt")) {
			const session = parseSource(sessionSchema, await this.connection.read(`/api/persistence/runtime/sessions/${part(listed.id)}`, signal));
			if (session.id !== listed.id || session.stageId !== owner.classroomId || session.learnerKey !== owner.learnerKey || session.kind !== "quizAttempt") throw new OpenmaicError("identity-changed");
			const records = parseSource(z.array(recordSchema).max(2e3), await this.connection.read(`/api/persistence/runtime/sessions/${part(session.id)}/records`, signal));
			bytes += Buffer.byteLength(JSON.stringify(records));
			if (bytes > 8388608) throw new OpenmaicError("read-limit");
			records.sort((a, b) => a.seq - b.seq);
			if (records.some((record, index) => record.seq !== index || record.sessionId !== session.id) || new Set(records.map((item) => item.id)).size !== records.length || canonical(session) !== canonical(listed)) throw new OpenmaicError("incomplete-read");
			attempts.push({
				id: session.id,
				records
			});
		}
		const final = parseSource(z.array(sessionSchema).max(100), await this.connection.read(`/api/persistence/runtime/stages/${part(owner.classroomId)}/learners/${part(owner.learnerKey)}/sessions`, signal));
		if (canonical([...sessions].sort((a, b) => a.id.localeCompare(b.id))) !== canonical(final.sort((a, b) => a.id.localeCompare(b.id)))) throw new OpenmaicError("incomplete-read");
		return attempts.sort((left, right) => left.id.localeCompare(right.id));
	}
	contentCache = /* @__PURE__ */ new Map();
	/** Read a stable classroom document for content review without changing learning records.
	* @param owner - Original authorized classroom.
	* @param signal - Cancels both revision reads and the bounded document fetch.
	* @returns Original scenes and their complete content fingerprint.
	*/
	async content(owner, signal) {
		return boundedOpenmaicOperation(signal, this.connection.operationTimeoutMs, async (signal) => {
			signal.throwIfAborted();
			await this.authorize(owner, signal);
			const cacheKey = `${owner.base}\0${owner.learnerKey}\0${owner.learnerId}\0${owner.termId}\0${owner.blockId}\0${owner.classroomId}`;
			const cached = this.contentCache.get(cacheKey);
			if (cached && Date.now() - cached.at < 3e4) {
				this.contentCache.delete(cacheKey);
				this.contentCache.set(cacheKey, cached);
				return cached.value;
			}
			const before = await this.manifest(owner.classroomId, signal);
			const document = parseSource(documentSchema, await this.connection.read(`/api/persistence/documents/${part(owner.classroomId)}`, signal));
			const after = await this.manifest(owner.classroomId, signal);
			if (canonical(before) !== canonical(after)) throw new OpenmaicError("service-unavailable");
			if (document.stage.id !== owner.classroomId || document.scenes.some((scene) => scene.stageId !== owner.classroomId) || new Set(document.scenes.map((scene) => scene.id)).size !== document.scenes.length) throw new OpenmaicError("invalid-response");
			const value = {
				contentHash: digest(document),
				scenes: document.scenes
			};
			this.contentCache.delete(cacheKey);
			this.contentCache.set(cacheKey, {
				at: Date.now(),
				value
			});
			if (this.contentCache.size > 8) {
				const oldest = this.contentCache.keys().next().value;
				if (oldest !== void 0) this.contentCache.delete(oldest);
			}
			return value;
		});
	}
	/**
	* Capture the original generated classroom before playback; an existing partition keeps its owner and capture.
	* @param owner - Independently validated original lesson and Student ownership.
	* @param target - Current capability/family/scope selected in formal learning files.
	* @param signal - Cancellation for source and protected capture admission.
	* @returns Exact source question snapshots and the binding for native agent authoring.
	*/
	async prepare(owner, target, signal) {
		return boundedOpenmaicOperation(signal, this.connection.operationTimeoutMs, async (signal) => {
			await this.authorize(owner, signal);
			const key = this.key(owner);
			const existing = await this.captures.load(key);
			if (existing !== void 0) return this.preparation(this.capture(existing, owner), target);
			let questions = [];
			const binding = feedbackBindingSchema.parse({
				...target,
				learnerId: owner.learnerId,
				termId: owner.termId,
				blockId: owner.blockId,
				bindingId: `maic-binding-${key.slice(0, 32)}`
			});
			for (let retry = 0; retry < 3; retry++) {
				const before = await this.manifest(owner.classroomId, signal);
				const document = parseSource(documentSchema, await this.connection.read(`/api/persistence/documents/${part(owner.classroomId)}`, signal));
				const after = await this.manifest(owner.classroomId, signal);
				if (canonical(before) !== canonical(after)) {
					if (retry === 2) throw new OpenmaicError("service-unavailable");
					continue;
				}
				if (document.stage.id !== owner.classroomId || document.scenes.some((scene) => scene.stageId !== owner.classroomId) || new Set(document.scenes.map((scene) => scene.id)).size !== document.scenes.length || before && canonical(before.scenes.map((scene) => scene.id).sort()) !== canonical(document.scenes.map((scene) => scene.id).sort())) throw new OpenmaicError("invalid-response");
				questions = document.scenes.flatMap((scene) => {
					if (scene.type !== "quiz") return [];
					const content = z.object({
						type: z.literal("quiz"),
						questions: z.array(officialQuestionSchema).max(200)
					}).passthrough().parse(scene.content);
					if (new Set(content.questions.map((question) => question.id)).size !== content.questions.length) throw new OpenmaicError("invalid-response");
					const rev = before?.scenes.find((item) => item.id === scene.id)?.rev;
					return content.questions.map((question) => openmaicQuestionSchema.parse({
						bindingId: binding.bindingId,
						sceneId: scene.id,
						questionId: question.id,
						snapshot: question,
						snapshotHash: digest(question),
						revision: before && rev !== void 0 ? {
							kind: "manifest",
							stageRev: before.rev,
							sceneRev: rev
						} : { kind: "unavailable" }
					}));
				});
				break;
			}
			if (questions.length > 200) throw new OpenmaicError("invalid-response");
			const attempts = await this.runtime(owner, signal);
			const capture = captureSchema.parse({
				binding,
				stageId: owner.classroomId,
				base: owner.base,
				learnerKey: owner.learnerKey,
				questions,
				heads: attempts.map((attempt) => ({
					attemptId: attempt.id,
					seq: attempt.records.at(-1)?.seq ?? -1
				}))
			});
			await this.authorize(owner, signal);
			return this.preparation(this.capture(await this.captures.claim(key, capture), owner), target);
		});
	}
	capture(raw, owner) {
		const capture = captureSchema.parse(raw);
		if (capture.base !== owner.base || capture.stageId !== owner.classroomId || capture.learnerKey !== owner.learnerKey || capture.binding.learnerId !== owner.learnerId || capture.binding.termId !== owner.termId || capture.binding.blockId !== owner.blockId) throw new OpenmaicError("identity-changed");
		return capture;
	}
	preparation(capture, target) {
		if (canonical({
			goalId: capture.binding.goalId,
			familyId: capture.binding.familyId,
			scope: capture.binding.scope
		}) !== canonical(target)) throw new OpenmaicError("identity-changed");
		return {
			binding: capture.binding,
			questions: capture.questions
		};
	}
	/**
	* Recheck original source authorization after downstream file reads.
	* @param owner - Original source partition and Student owner.
	* @param binding - Saved binding checked against protected capture metadata.
	* @param signal - Caller cancellation.
	* @param revision - Original read fingerprint; a changed source requires another complete file/source read.
	* @returns Whether source content still matches the independently observed cut.
	*/
	async verify(owner, binding, signal, revision) {
		return boundedOpenmaicOperation(signal, this.connection.operationTimeoutMs, async (signal) => {
			await this.authorize(owner, signal);
			if (canonical(this.capture(await this.captures.load(this.key(owner)), owner).binding) !== canonical(binding)) throw new OpenmaicError("identity-changed");
			return revision === void 0 || digest([await this.manifest(owner.classroomId, signal), await this.runtime(owner, signal)]) === revision;
		});
	}
	/**
	* Reread exact original partition/attempts and compare current revisions with its protected capture.
	* @param owner - Original authorized classroom ownership.
	* @param binding - Agent-authored declaration checked against the protected original binding.
	* @param signal - Cancellation for complete independent source reads.
	* @returns Source responses and grades with explicit historical/revision uncertainty; performs no academic writes.
	*/
	async read(owner, binding, signal) {
		return boundedOpenmaicOperation(signal, this.connection.operationTimeoutMs, async (signal) => {
			await this.authorize(owner, signal);
			const capture = this.capture(await this.captures.load(this.key(owner)), owner);
			if (canonical(capture.binding) !== canonical(binding)) throw new OpenmaicError("identity-changed");
			const before = await this.manifest(owner.classroomId, signal);
			const attempts = await this.runtime(owner, signal);
			const after = await this.manifest(owner.classroomId, signal);
			if (canonical(before) !== canonical(after)) throw new OpenmaicError("incomplete-read");
			const observations = [];
			const pending = /* @__PURE__ */ new Map();
			let drafts = 0;
			for (const attempt of attempts) {
				const grouped = /* @__PURE__ */ new Map();
				const latest = /* @__PURE__ */ new Map();
				for (const record of attempt.records) {
					const payload = payloadSchema.parse(record.payload);
					if (payload.phase === "draft") {
						drafts++;
						continue;
					}
					if (!record.sceneId) throw new OpenmaicError("invalid-response");
					if (payload.results && (new Set(payload.results.map((item) => item.questionId)).size !== payload.results.length || payload.results.some((item) => !Object.hasOwn(payload.answers, item.questionId)))) throw new OpenmaicError("invalid-response");
					for (const [questionId, answer] of Object.entries(payload.answers)) {
						const tuple = canonical([record.sceneId, questionId]);
						let key = payload.phase === "submitted" ? canonical([
							record.sceneId,
							questionId,
							record.id
						]) : latest.get(tuple) ?? canonical([
							record.sceneId,
							questionId,
							record.id
						]);
						if (payload.phase === "reviewed") {
							const matches = [...grouped].filter(([, row]) => row.submission && row.submission.sceneId === record.sceneId && row.questionId === questionId && canonical(row.answer) === canonical(answer));
							if (matches.length === 1) key = matches[0][0];
							else if (matches.length > 1) {
								pending.set(canonical([record.sessionId, record.id]), {
									binding,
									record,
									reason: "ambiguous-session"
								});
								continue;
							}
						}
						const row = grouped.get(key) ?? {
							questionId,
							conflict: false,
							history: [],
							records: []
						};
						row.records.push(record);
						if (payload.phase === "submitted") {
							row.submission = record;
							row.answer = answer;
							latest.set(tuple, key);
						}
						if (payload.phase === "reviewed") {
							if (row.answer !== void 0 && canonical(row.answer) !== canonical(answer)) row.conflict = true;
							row.review = record;
							row.result = payload.results?.find((item) => item.questionId === questionId) ?? null;
							row.history.push({
								recordId: record.id,
								seq: record.seq,
								createdAt: record.createdAt,
								result: row.result
							});
							if (row.answer === void 0) row.answer = answer;
						}
						grouped.set(key, row);
					}
				}
				for (const [tuple, row] of grouped) {
					const [sceneId, questionId] = z.tuple([
						z.string(),
						z.string(),
						z.string()
					]).parse(JSON.parse(tuple));
					const snapshot = capture.questions.find((item) => item.sceneId === sceneId && item.questionId === questionId);
					const association = row.conflict ? "conflicting-submissions" : !row.submission || row.history.some((review) => review.seq <= row.submission.seq) ? "missing-submission" : void 0;
					if (association) {
						for (const record of row.records) pending.set(canonical([record.sessionId, record.id]), {
							binding,
							record,
							reason: association
						});
						continue;
					}
					const original = row.submission;
					const question = snapshot ?? openmaicQuestionSchema.parse({
						bindingId: binding.bindingId,
						sceneId,
						questionId,
						snapshot: null,
						snapshotHash: digest(null),
						revision: { kind: "unavailable" }
					});
					const revision = question.revision;
					const known = !!row.submission && !!snapshot && !row.conflict && original.seq > (capture.heads.find((head) => head.attemptId === attempt.id)?.seq ?? -1) && revision.kind === "manifest" && before?.rev === revision.stageRev && before.scenes.find((scene) => scene.id === sceneId)?.rev === revision.sceneRev && canonical(before) === canonical(after);
					if (!known) for (const record of row.records) pending.set(canonical([record.sessionId, record.id]), {
						binding,
						record,
						reason: "unresolved-question"
					});
					const official = row.review ? {
						recordId: row.review.id,
						seq: row.review.seq,
						createdAt: row.review.createdAt,
						result: row.result ?? null
					} : void 0;
					const grade = official?.result ? {
						result: official.result.status,
						grading: "aligned"
					} : {
						result: "unassessed",
						grading: "pending"
					};
					observations.push({
						binding,
						questionId: openmaicEntityId("q", [
							binding.bindingId,
							sceneId,
							questionId
						]),
						responseId: openmaicEntityId("r", [
							binding.bindingId,
							attempt.id,
							sceneId,
							questionId,
							original.id
						]),
						question,
						source: {
							kind: "openmaic",
							bindingId: binding.bindingId,
							attemptId: attempt.id,
							sceneId,
							questionId,
							submission: {
								id: original.id,
								seq: original.seq,
								createdAt: original.createdAt
							},
							submittedAnswer: row.answer
						},
						...official ? {
							official,
							officialHistory: row.history
						} : {},
						sourceStatus: known ? "known" : "unknown",
						...!known ? { reason: row.conflict ? "Attempt contains conflicting submitted answers." : !row.submission ? "Original submitted record is unavailable." : "Original question capture or content revision is unresolved." } : {},
						result: known ? grade.result : "unassessed",
						grading: known ? grade.grading : "pending"
					});
				}
			}
			for (const observation of observations) if (observations.some((other) => other.source.attemptId !== observation.source.attemptId && other.source.sceneId === observation.source.sceneId && other.source.questionId === observation.source.questionId && other.official)) observation.answerExposure = "possible";
			await this.authorize(owner, signal);
			if (observations.length > 500 || pending.size > 2e3) throw new OpenmaicError("read-limit");
			return {
				sessions: attempts,
				revision: digest([after, attempts]),
				observations,
				pending: [...pending.values()],
				drafts,
				omitted: 0,
				checkpoint: {
					bindingId: binding.bindingId,
					attempts: attempts.map((attempt) => ({
						attemptId: attempt.id,
						seq: attempt.records.at(-1)?.seq ?? -1
					})).sort((a, b) => a.attemptId.localeCompare(b.attemptId))
				}
			};
		});
	}
};
//#endregion
//#region lib/types/student/openmaic/generation.js
/** Durable generation transport identity is separate from agent-authored learning files. */
const id = z.string().min(1).max(200);
/** Generation and continuation input with stable Student activity ownership. */
const generationRequestSchema = z.object({
	learnerId: id,
	termId: id,
	blockId: id,
	material: z.object({
		filename: z.string().min(1).max(200),
		text: z.string().min(1),
		images: z.array(z.object({
			filename: z.string().min(1).max(200),
			data: z.string().min(1)
		})).max(20).optional(),
		audio: z.array(z.object({
			filename: z.string().min(1).max(200),
			mediaType: z.enum([
				"audio/mp4",
				"audio/mpeg",
				"audio/wav"
			]),
			data: z.string().min(1)
		})).max(3).optional()
	}).optional(),
	jobId: id.optional(),
	requirement: z.string().trim().min(1).max(COURSE_REQUIREMENT_LIMIT).optional(),
	retry: z.object({ elementId: id.optional() }).strict().optional()
}).strict();
const jobSchema = z.object({
	learnerId: id,
	termId: id,
	blockId: id,
	learnerKey: id,
	baseUrl: z.string(),
	requirementHash: z.string(),
	status: z.enum([
		"starting",
		"generating",
		"ready",
		"failed"
	]),
	jobId: id.optional(),
	pollUrl: z.string().optional(),
	classroomId: id.optional(),
	url: z.string().optional(),
	warning: z.string().optional(),
	error: z.string().optional(),
	retryable: z.boolean().optional(),
	pendingRetry: z.object({
		commandId: id,
		elementId: id.optional()
	}).optional()
}).strict();
function object(value) {
	const parsed = z.record(z.string(), z.unknown()).safeParse(value);
	if (!parsed.success) throw new OpenmaicError("invalid-response");
	return parsed.data;
}
function pollingUrl(value, jobId, base) {
	let poll;
	try {
		poll = new URL(value, base);
	} catch {
		throw new OpenmaicError("unsafe-origin");
	}
	if (!["http:", "https:"].includes(poll.protocol) || poll.origin !== new URL(base).origin || poll.pathname !== `/api/generate-classroom/${encodeURIComponent(jobId)}` || poll.search || poll.hash || poll.username || poll.password) throw new OpenmaicError("unsafe-origin");
	return poll.href;
}
/** Submit once per activity; subsequent calls poll the durably retained official job. */
var OpenmaicGeneration = class {
	connection;
	jobs;
	running = /* @__PURE__ */ new Map();
	constructor(connection, jobs) {
		this.connection = connection;
		this.jobs = jobs;
	}
	/**
	* Return structured job identity promptly; a missing result never causes a new submission.
	* @param input - Stable Student ownership and initial requirement or original job identity.
	* @param signal - Cancel local waiting; an accepted job remains durable and is not canceled remotely.
	* @returns Safe generation state from the same durable official job.
	*/
	async run(input, signal) {
		const request = generationRequestSchema.parse(input);
		return boundedOpenmaicOperation(signal, this.connection.operationTimeoutMs, (signal) => this.resume(request, signal));
	}
	/** Poll only a previously retained job; this entry can never submit a classroom.
	* @param input - Original academic owner and optional job ID.
	* @param signal - Cancels the status read.
	* @returns Existing generation metadata or a recoverable unknown/missing error.
	*/
	async poll(input, signal) {
		const saved = jobSchema.safeParse(await this.jobs.load(input));
		if (!saved.success || !saved.data.jobId) throw new OpenmaicError("generation-unknown");
		return this.run({
			...input,
			jobId: input.jobId ?? saved.data.jobId
		}, signal);
	}
	async resume(request, signal) {
		const key = JSON.stringify([
			request.learnerId,
			request.termId,
			request.blockId
		]);
		const existing = this.running.get(key);
		if (existing) return existing;
		const work = this.perform(request, signal);
		this.running.set(key, work);
		try {
			return await work;
		} finally {
			if (this.running.get(key) === work) this.running.delete(key);
		}
	}
	/**
	* Verify the protected original job without polling or creating another classroom.
	* @param owner - Explicit original Student learner, term and block.
	* @param classroomId - Saved official classroom identity.
	* @param signal - Cancellation for same-account verification.
	* @returns Whether the protected ready job owns this exact classroom.
	*/
	async verify(owner, classroomId, signal) {
		const identity = await this.connection.identity(signal);
		const job = jobSchema.safeParse(await this.jobs.load(owner));
		return job.success && job.data.status === "ready" && job.data.classroomId === classroomId && job.data.baseUrl === identity.baseUrl && job.data.learnerKey === identity.learnerKey && job.data.learnerId === owner.learnerId && job.data.termId === owner.termId && job.data.blockId === owner.blockId;
	}
	async perform(request, signal) {
		const identity = await this.connection.identity(signal);
		const saved = await this.jobs.load(request);
		let job;
		const failed = jobSchema.safeParse(saved);
		const retryRefusedSubmission = request.material && request.requirement && failed.success && failed.data.status === "failed" && !failed.data.jobId && failed.data.learnerId === request.learnerId && failed.data.termId === request.termId && failed.data.blockId === request.blockId && failed.data.learnerKey === identity.learnerKey && failed.data.baseUrl === identity.baseUrl;
		if (saved !== void 0 && !retryRefusedSubmission) {
			const parsed = jobSchema.safeParse(saved);
			if (!parsed.success) throw new OpenmaicError("invalid-response");
			job = parsed.data;
			if (job.baseUrl !== identity.baseUrl || job.learnerKey !== identity.learnerKey || job.learnerId !== request.learnerId || job.termId !== request.termId || job.blockId !== request.blockId || request.jobId && request.jobId !== job.jobId) throw new OpenmaicError("identity-changed");
			if (request.requirement && createHash("sha256").update(request.requirement).digest("hex") !== job.requirementHash) throw new OpenmaicError("identity-changed");
			if (!job.jobId || !job.pollUrl) throw new OpenmaicError("generation-unknown");
			job.pollUrl = pollingUrl(job.pollUrl, job.jobId, identity.baseUrl);
		} else {
			if (request.jobId || request.retry) throw new OpenmaicError("identity-changed");
			if (!request.requirement) throw new OpenmaicError("invalid-response");
			job = {
				learnerId: request.learnerId,
				termId: request.termId,
				blockId: request.blockId,
				learnerKey: identity.learnerKey,
				baseUrl: identity.baseUrl,
				requirementHash: createHash("sha256").update(request.requirement).digest("hex"),
				status: "starting"
			};
			await this.connection.prepareGeneration(signal);
			const material = request.material;
			const attachment = material && z.object({ materialId: id }).parse(await this.connection.request("/api/materials", {
				method: "POST",
				headers: {
					"content-type": "text/markdown",
					"x-material-filename": encodeURIComponent(material.filename),
					"x-request-id": request.blockId
				},
				body: material.text
			}, signal));
			const materialIds = attachment ? [attachment.materialId] : [];
			const audio = material?.audio ?? [];
			for (const recording of audio) {
				const uploaded = z.object({ materialId: id }).parse(await this.connection.request("/api/materials", {
					method: "POST",
					headers: {
						"content-type": recording.mediaType,
						"x-material-filename": encodeURIComponent(recording.filename),
						"x-request-id": request.blockId
					},
					body: Buffer.from(recording.data, "base64")
				}, signal));
				materialIds.push(uploaded.materialId);
			}
			const images = material?.images ?? [];
			const groupSize = Math.max(1, Math.ceil(images.length / Math.max(1, 5 - materialIds.length)));
			for (let first = 0; first < images.length; first += groupSize) {
				const pages = images.slice(first, first + groupSize);
				const buffers = pages.map((page) => Buffer.from(page.data, "base64"));
				const image = pages[0];
				const filename = pages.length === 1 ? image.filename : pages.map((page) => page.filename.replace(/\.webp$/u, "")).join("_") + ".webp";
				let bytes;
				if (pages.length === 1) {
					const single = buffers[0];
					const meta = await sharp(single).rotate().metadata().catch(() => void 0);
					const w = meta?.width ?? 0, h = meta?.height ?? 0;
					bytes = w > 16e3 || h > 16e3 ? Buffer.from(await sharp(single).rotate().resize({
						width: 16e3,
						height: 16e3,
						fit: "inside",
						withoutEnlargement: true
					}).webp({ quality: 90 }).toBuffer()) : single;
				} else {
					const upright = await Promise.all(buffers.map(async (buf) => {
						const { data, info } = await sharp(buf).rotate().toBuffer({ resolveWithObject: true });
						return {
							data,
							width: info.width,
							height: info.height
						};
					}));
					const totalHeight = upright.reduce((sum, item) => sum + item.height, 0);
					const maxWidth = upright.reduce((max, item) => Math.max(max, item.width), 0);
					const scale = Math.min(1, totalHeight > 16e3 ? 16e3 / totalHeight : 1, maxWidth > 16e3 ? 16e3 / maxWidth : 1);
					const joined = scale < 1 ? await Promise.all(upright.map((item) => sharp(item.data).resize({
						width: Math.max(1, Math.floor(item.width * scale)),
						height: Math.max(1, Math.floor(item.height * scale)),
						fit: "inside",
						withoutEnlargement: true
					}).toBuffer())) : upright.map((item) => item.data);
					bytes = Buffer.from(await sharp(joined, { join: {
						across: 1,
						background: "white"
					} }).webp({ quality: 90 }).toBuffer());
				}
				const uploaded = z.object({ materialId: id }).parse(await this.connection.request("/api/materials", {
					method: "POST",
					headers: {
						"content-type": "image/webp",
						"x-material-filename": encodeURIComponent(filename),
						"x-request-id": request.blockId
					},
					body: bytes
				}, signal));
				materialIds.push(uploaded.materialId);
			}
			await this.jobs.save(request, job);
			const submitted = object(await this.connection.request("/api/generate-classroom", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({
					requirement: request.requirement,
					...materialIds.length ? { materialIds } : {}
				})
			}, signal).catch(async (error) => {
				if (error instanceof OpenmaicError && [
					400,
					401,
					403,
					404,
					413,
					415,
					422,
					429
				].includes(error.status ?? 0)) await this.jobs.save(request, {
					...job,
					status: "failed"
				});
				throw error;
			}));
			if (typeof submitted.jobId !== "string" || !submitted.jobId || typeof submitted.pollUrl !== "string") throw new OpenmaicError("invalid-response");
			const poll = pollingUrl(submitted.pollUrl, submitted.jobId, identity.baseUrl);
			job = {
				...job,
				status: "generating",
				jobId: submitted.jobId,
				pollUrl: poll
			};
			await this.jobs.save(request, job);
			return this.result(job);
		}
		if (request.retry) {
			const { elementId } = request.retry;
			const previous = job.pendingRetry;
			if (previous && previous.elementId !== elementId) throw new Error("Resume the pending retry before choosing another element.");
			const commandId = previous?.commandId ?? randomUUID();
			job.pendingRetry = {
				elementId,
				commandId
			};
			await this.jobs.save(request, job);
			try {
				await this.connection.request(`/api/generation-runs/${encodeURIComponent(job.jobId)}/retry`, {
					method: "POST",
					headers: { "content-type": "application/json" },
					body: JSON.stringify({
						commandId,
						...elementId ? { media: { elementId } } : {}
					})
				}, signal);
			} catch (error) {
				if (error instanceof OpenmaicError && error.status && error.status < 500) {
					delete job.pendingRetry;
					await this.jobs.save(request, job);
				}
				throw error;
			}
			delete job.pendingRetry;
			await this.jobs.save(request, job);
		}
		let response;
		try {
			response = object(await this.connection.request(job.pollUrl, {}, signal));
		} catch (error) {
			if (!(error instanceof OpenmaicError) || error.status !== 404) throw error;
			response = {
				status: "failed",
				error: `Job ${job.jobId} was not found for this account (404).`
			};
		}
		if (response.jobId !== void 0 && response.jobId !== job.jobId) throw new OpenmaicError("identity-changed");
		if (response.status === "succeeded") {
			const result = object(response.result);
			if (typeof result.classroomId !== "string" || !result.classroomId) throw new OpenmaicError("invalid-response");
			const expected = new URL(`/classroom/${encodeURIComponent(result.classroomId)}`, identity.baseUrl);
			const url = typeof result.url === "string" ? new URL(result.url, identity.baseUrl) : expected;
			if (url.origin !== expected.origin || url.pathname !== expected.pathname || url.username || url.password || url.search || url.hash) throw new OpenmaicError("unsafe-origin");
			job = {
				...job,
				status: "ready",
				classroomId: result.classroomId,
				url: url.href,
				warning: typeof result.warning === "string" ? result.warning : void 0,
				error: void 0,
				retryable: false
			};
		} else if (response.status === "failed") job = {
			...job,
			status: "failed",
			error: typeof response.error === "string" ? response.error : "OpenMAIC generation failed.",
			retryable: response.runState === "paused" && response.retryable === true
		};
		else if (![
			"queued",
			"running",
			"pending",
			"generating",
			"awaiting_outline_confirmation"
		].includes(String(response.status))) throw new OpenmaicError("invalid-response");
		else job = {
			...job,
			status: "generating",
			warning: void 0,
			error: void 0,
			retryable: false
		};
		await this.jobs.save(request, job);
		return this.result(job);
	}
	result(job) {
		if (!job.jobId || !job.pollUrl || job.status === "starting") throw new OpenmaicError("generation-unknown");
		return {
			status: job.status,
			jobId: job.jobId,
			pollUrl: job.pollUrl,
			base: job.baseUrl,
			learnerId: job.learnerId,
			termId: job.termId,
			blockId: job.blockId,
			learnerKey: job.learnerKey,
			...job.classroomId ? { classroomId: job.classroomId } : {},
			...job.url ? { url: job.url } : {},
			...job.warning ? { warning: job.warning } : {},
			...job.error ? { error: job.error } : {},
			retryable: job.retryable === true
		};
	}
};
//#endregion
//#region lib/types/student/openmaic/service.js
/** Host OpenMAIC connection reuses DSH's protected credential provider. */
/** Host defaults for the official service, credential references. */
const openmaicConfig = z$1.object({
	pollIntervalMs: z$1.number().step(1).min(1e3).max(2147483647).default(6e4),
	maxWaitMs: z$1.number().step(1).min(1e3).max(2147483647).default(6e5),
	requestTimeoutMs: z$1.number().step(1).min(1).max(2147483647).default(3e4),
	operationTimeoutMs: z$1.number().step(1).min(1).max(2147483647).default(12e4),
	baseUrl: z$1.string().default("https://open.maic.chat"),
	accountBaseUrl: z$1.string().default("https://maic.chat/api"),
	accountRef: z$1.string().default("OPEN_MAIC_USER"),
	passwordRef: z$1.string().default("OPEN_MAIC_PASSWORD"),
	accessCodeRef: z$1.string().default("OPEN_MAIC_ACCESS_CODE"),
	tokenRef: z$1.string().default("OPENMAIC_AUTH_TOKEN"),
	accountId: z$1.string().default("")
});
/** Installed once at Host scope, shared by every Student agent. */
var StudentOpenmaic = class extends Service {
	static inject = ["credentials", "studentRecords"];
	static Config = openmaicConfig;
	/** Verified account transport shared across Student conversations. */
	connection;
	/** Delay between classroom generation status reads. */
	pollIntervalMs;
	/** Maximum wait for one native generation tool call. */
	maxWaitMs;
	feedbackReaders = /* @__PURE__ */ new Map();
	generations = /* @__PURE__ */ new Map();
	constructor(ctx, config) {
		super(ctx, "studentOpenmaic");
		this.pollIntervalMs = config.pollIntervalMs ?? 6e4;
		this.maxWaitMs = config.maxWaitMs ?? 6e5;
		for (const ref of [
			config.accountRef,
			config.passwordRef,
			config.accessCodeRef,
			config.tokenRef
		]) if (ref) credentialRef(ref);
		const authKey = credentialKey("student-openmaic", `account-${createHash("sha256").update(JSON.stringify([
			config.baseUrl,
			config.accountBaseUrl,
			config.accountRef,
			config.accountId
		])).digest("hex")}`);
		const shutdown = new AbortController();
		this.connection = new OpenmaicConnection(config, {
			async resolve(ref) {
				return ref ? (await ctx.credentials.resolve(credentialRef(ref)))?.value : void 0;
			},
			async load() {
				const record = await ctx.credentials.readRecord(authKey);
				return record?.kind === "grant" ? record.payload : void 0;
			},
			async save(payload) {
				if (!shutdown.signal.aborted) await ctx.credentials.modifyRecord(authKey, async () => ({
					kind: "grant",
					payload
				}));
			}
		}, { disposeSignal: shutdown.signal });
		ctx.effect(() => () => {
			shutdown.abort();
			this.feedbackReaders.clear();
			this.generations.clear();
		});
	}
	/**
	* Read original authorized feedback with protected capture ownership shared across children.
	* @param workspace - Authorized original workspace used to verify its generation job.
	* @returns Read-only source transport; academic writes remain native agent operations.
	*/
	feedback(workspace) {
		let reader = this.feedbackReaders.get(workspace);
		if (!reader) {
			const store = this.ctx.studentRecords.current(workspace);
			reader = new OpenmaicFeedback(this.connection, {
				load: async (partition) => store.questionCapture(partition),
				claim: async (partition, payload) => store.questionCapture(partition, payload)
			}, (owner, stage, signal) => this.generation(workspace).verify(owner, stage, signal));
			this.feedbackReaders.set(workspace, reader);
		}
		return reader;
	}
	/**
	* Recover jobs within their original workspace, learner, term and learning block.
	* @param workspace - Original Student workspace path from the authorized agent.
	* @returns Workspace-scoped official job transport.
	*/
	generation(workspace) {
		let generation = this.generations.get(workspace);
		if (!generation) {
			const store = this.ctx.studentRecords.current(workspace);
			generation = new OpenmaicGeneration(this.connection, {
				load: async (owner) => store.job(owner.blockId),
				save: async (owner, payload) => {
					store.job(owner.blockId, payload);
				}
			});
			this.generations.set(workspace, generation);
		}
		return generation;
	}
};
//#endregion
export { OpenmaicFeedback as a, generationRequestSchema as i, openmaicConfig as n, openmaicEntityId as o, OpenmaicGeneration as r, StudentOpenmaicPlayback as s, StudentOpenmaic as t };
