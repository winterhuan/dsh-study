import { z } from "zod";
import { constants, publicEncrypt } from "node:crypto";
//#region lib/types/student/learning/shared.js
/** Key order is not part of a record. Retries that only reorder fields match. */
function canonical(value) {
	if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
	if (value !== null && typeof value === "object") return `{${Object.keys(value).sort().filter((key) => Reflect.get(value, key) !== void 0).map((key) => `${JSON.stringify(key)}:${canonical(Reflect.get(value, key))}`).join(",")}}`;
	return JSON.stringify(value);
}
//#endregion
//#region lib/types/student/capability-schema.js
/** Capability contracts shared by the browser and Host. Packaged content is loaded by the Host. */
/** Stable capability, family and source IDs admit dots; entity filenames retain their existing alphabet. */
const knowledgeIdSchema = z.string().regex(/^[a-zA-Z0-9_.-]{1,80}$/u);
const text = z.string().trim().min(1).max(4e3);
/** The tested range is explicit; a broader range never inherits merely by goal name. */
const capabilityScopeSchema = z.object({
	id: knowledgeIdSchema,
	description: text,
	modality: z.enum([
		"written",
		"oral",
		"listening",
		"audiovisual",
		"performed"
	]),
	numberMax: z.number().int().positive().max(1e4).optional(),
	vocabulary: z.array(text.max(240)).max(2e3).optional()
}).strict();
//#endregion
//#region lib/types/student/openmaic/feedback-schema.js
/** Official source identities and frozen snapshots shared by files and authorized readers. */
const sourceId = z.string().min(1).max(500).refine((value) => value !== "." && value !== ".." && !/[\u0000-\u001f]/u.test(value), "Use one opaque source identifier.");
const stamp$1 = z.string().min(1).max(80).refine((value) => Number.isFinite(Date.parse(value)), "Preserve a valid source timestamp.");
const sourceJsonSchema = z.json();
/** Quiz answer representation is preserved without label or option substitution. */
const officialAnswerSchema = z.union([z.string().max(2e3), z.array(z.string().max(2e3)).max(100)]);
/** Original official browser grading, separate from Student effective grading. */
const officialResultSchema = z.object({
	questionId: sourceId,
	correct: z.boolean().nullable(),
	status: z.enum(["correct", "incorrect"]),
	earned: z.number().finite().nonnegative(),
	aiComment: z.string().max(2e3).optional()
}).catchall(sourceJsonSchema);
/** Current official grading record; a correction retains the original response identity. */
const officialReviewSchema = z.object({
	recordId: sourceId,
	seq: z.number().int().nonnegative(),
	createdAt: stamp$1,
	result: officialResultSchema.nullable()
}).strict();
/** An immutable submitted answer; reviewed records belong to its assessment. */
const openmaicResponseSourceSchema = z.object({
	kind: z.literal("openmaic"),
	bindingId: sourceId,
	attemptId: sourceId,
	sceneId: sourceId,
	questionId: sourceId,
	submission: z.object({
		id: sourceId,
		seq: z.number().int().nonnegative(),
		createdAt: stamp$1
	}).strict(),
	submittedAnswer: officialAnswerSchema
}).strict();
/** Original runtime payload and extension fields retained for unresolved source associations. */
const officialRuntimePayloadSchema = z.object({
	payloadVersion: z.literal(1),
	phase: z.enum([
		"draft",
		"submitted",
		"reviewed"
	]),
	answers: z.record(sourceId, officialAnswerSchema),
	results: z.array(officialResultSchema).max(200).optional()
}).catchall(z.json());
/** Complete source event; its ID identifies an event, never a Student answer. */
const officialRuntimeRecordSchema = z.object({
	id: sourceId,
	sessionId: sourceId,
	seq: z.number().int().nonnegative(),
	createdAt: stamp$1,
	sceneId: sourceId.optional(),
	payload: officialRuntimePayloadSchema
}).catchall(z.json());
/** Content freshness is a revision observation, never an answer date. */
const snapshotRevisionSchema = z.discriminatedUnion("kind", [z.object({
	kind: z.literal("manifest"),
	stageRev: z.number().int().nonnegative(),
	sceneRev: z.number().int().nonnegative()
}).strict(), z.object({ kind: z.literal("unavailable") }).strict()]);
/** Exact source question bytes remain frozen when today's content changes. */
const openmaicQuestionSchema = z.object({
	bindingId: sourceId,
	sceneId: sourceId,
	questionId: sourceId,
	snapshot: z.json(),
	snapshotHash: z.string().regex(/^[a-f0-9]{64}$/u),
	revision: snapshotRevisionSchema
}).strict();
/** Original explicit Student ownership returned by the protected source preparation. */
const feedbackBindingSchema = z.object({
	bindingId: sourceId,
	learnerId: knowledgeIdSchema,
	termId: knowledgeIdSchema,
	blockId: knowledgeIdSchema,
	goalId: knowledgeIdSchema,
	familyId: knowledgeIdSchema,
	scope: capabilityScopeSchema
}).strict();
/** Unassociated source facts stay within their original academic owner and never become response evidence. */
const pendingOpenmaicSchema = z.object({
	binding: feedbackBindingSchema,
	record: officialRuntimeRecordSchema,
	reason: z.enum([
		"missing-submission",
		"conflicting-submissions",
		"ambiguous-session",
		"unresolved-question"
	])
}).strict();
/** Host advances this capture checkpoint atomically with saved original answers; it does not grant assessed evidence. */
const feedbackCheckpointSchema = z.object({
	bindingId: sourceId,
	attempts: z.array(z.object({
		attemptId: sourceId,
		seq: z.number().int().min(-1)
	}).strict()).max(100)
}).strict().superRefine((checkpoint, ctx) => {
	if (new Set(checkpoint.attempts.map((attempt) => attempt.attemptId)).size !== checkpoint.attempts.length) ctx.addIssue({
		code: "custom",
		path: ["attempts"],
		message: "Keep one checkpoint head per original attempt."
	});
});
/** Parsed frozen official quiz question; passthrough retains source extension fields. */
const officialQuestionSchema = z.object({
	id: sourceId,
	type: z.enum([
		"single",
		"multiple",
		"short_answer"
	]),
	question: z.string().min(1).max(2e3),
	options: z.array(z.object({
		value: z.string().max(2e3),
		label: z.string().max(2e3)
	}).passthrough()).max(100).optional(),
	answer: officialAnswerSchema.optional(),
	analysis: z.string().max(2e3).optional(),
	commentPrompt: z.string().max(2e3).optional(),
	hasAnswer: z.boolean().optional(),
	points: z.number().finite().nonnegative().optional()
}).passthrough();
//#endregion
//#region lib/types/student/openmaic.js
/** Default OpenMAIC origin when the parent has not saved one and OPENMAIC_BASE is unset. */
const DEFAULT_OPENMAIC_BASE = "https://open.maic.chat";
const stamp = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/u).refine((value) => Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 19) === value.slice(0, 19), "Use an actual UTC lifecycle time.");
const lessonId = z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/u);
/**
* Accept an http(s) origin or origin-plus-path. Credentials, queries and hashes are rejected
* so a saved address cannot smuggle a secret.
* @param value - parent input or environment value.
* @returns the normalized base, an empty string when the input is blank, or undefined when it is unsafe.
*/
function normalizeOpenmaicBase(value) {
	const trimmed = value.trim();
	if (trimmed === "") return "";
	let url;
	try {
		url = new URL(trimmed);
	} catch {
		return;
	}
	if (url.username !== "" || url.password !== "") return void 0;
	if (url.protocol !== "http:" && url.protocol !== "https:") return void 0;
	if (url.search !== "" || url.hash !== "") return void 0;
	if (url.hostname === "") return void 0;
	const path = url.pathname.replace(/\/+$/u, "");
	if (path.split("/").includes("..")) return void 0;
	return `${url.protocol}//${url.host}${path}`;
}
/**
* Parent setting wins, then OPENMAIC_BASE, then the default origin.
* An invalid saved or environment value is skipped rather than failing a status read.
* @param saved - the parent's saved base, when present.
* @param env - the OPENMAIC_BASE environment value, when present.
* @returns the first valid base or the default origin.
*/
function effectiveOpenmaicBase(saved, env) {
	const fromSaved = saved !== void 0 && saved !== "" ? normalizeOpenmaicBase(saved) : "";
	if (fromSaved) return fromSaved;
	const fromEnv = env !== void 0 && env !== "" ? normalizeOpenmaicBase(env) : "";
	if (fromEnv) return fromEnv;
	return DEFAULT_OPENMAIC_BASE;
}
/**
* Validate a lesson URL before opening it in the browser.
* @param value - the recorded lesson address.
* @returns an http(s) URL with no embedded credentials, or undefined when it is unsafe or invalid.
*/
function lessonHttpUrl(value) {
	let url;
	try {
		url = new URL(value);
	} catch {
		return;
	}
	if (url.username !== "" || url.password !== "") return void 0;
	if (url.protocol !== "http:" && url.protocol !== "https:") return void 0;
	return url.href;
}
const httpLessonUrl = z.string().trim().max(2e3).refine((value) => lessonHttpUrl(value) !== void 0, "课堂地址需要是 http 或 https URL");
const pollUrl = z.string().trim().max(500).refine((value) => value.startsWith("/") && !value.startsWith("//") || lessonHttpUrl(value) !== void 0, "轮询地址需要是相对路径或 http(s) URL");
/** Maximum UTF-16 length of the complete outbound classroom requirement. */
const COURSE_REQUIREMENT_LIMIT = 8e3;
/** Validated interactive course saved in the protected database. */
const lessonSchema = z.object({
	id: lessonId,
	status: z.enum([
		"planned",
		"unknown",
		"generating",
		"ready",
		"failed"
	]),
	createdAt: stamp,
	updatedAt: stamp,
	title: z.string().trim().min(1).max(120),
	requirement: z.string().trim().min(1).max(COURSE_REQUIREMENT_LIMIT),
	approvedRequirementHash: z.string().regex(/^[a-f0-9]{64}$/u).optional(),
	subject: z.enum([
		"chinese",
		"math",
		"english"
	]).optional(),
	audioTitles: z.array(z.string().trim().max(160)).max(3).optional(),
	objectiveId: knowledgeIdSchema.optional(),
	base: z.string().trim().min(1).max(200).refine((value) => normalizeOpenmaicBase(value) !== void 0 && normalizeOpenmaicBase(value) !== "", "OpenMAIC 地址无效"),
	learnerId: lessonId.optional(),
	termId: lessonId.optional(),
	blockId: lessonId.optional(),
	learnerKey: z.string().trim().min(1).max(200).optional(),
	jobId: z.string().trim().min(1).max(200).optional(),
	pollUrl: pollUrl.optional(),
	runId: z.string().trim().min(1).max(200).optional(),
	commandId: z.string().trim().min(1).max(200).optional(),
	retryable: z.boolean().optional(),
	classroomId: z.string().trim().min(1).max(200).regex(/^\S+$/u).optional(),
	url: httpLessonUrl.optional(),
	warning: z.string().trim().max(1e3).optional(),
	error: z.string().trim().max(1e3).optional(),
	feedback: feedbackBindingSchema.optional(),
	checkpoint: feedbackCheckpointSchema.optional(),
	summary: z.object({
		fetchedAt: stamp,
		outline: z.string().trim().min(1).max(2e3),
		scenes: z.array(z.object({
			title: z.string().trim().min(1).max(120),
			summary: z.string().trim().max(400).optional()
		}).strict()).max(12)
	}).strict().optional()
}).strict().superRefine((lesson, ctx) => {
	if (lesson.feedback && (lesson.feedback.learnerId !== lesson.learnerId || lesson.feedback.termId !== lesson.termId || lesson.feedback.blockId !== lesson.blockId || !lesson.classroomId || !lesson.learnerKey)) ctx.addIssue({
		code: "custom",
		path: ["feedback"],
		message: "Retain the original learner, term, block and classroom source binding."
	});
	if (lesson.checkpoint && lesson.checkpoint.bindingId !== lesson.feedback?.bindingId) ctx.addIssue({
		code: "custom",
		path: ["checkpoint"],
		message: "Checkpoint belongs to the original prepared feedback binding."
	});
	if (lesson.updatedAt < lesson.createdAt) ctx.addIssue({
		code: "custom",
		path: ["updatedAt"],
		message: "Use lifecycle times with update after creation."
	});
});
/** Retained learning content for the current learner and term, independent of daily arrangements. */
/**
* Build the settings half of the projection before a file read.
* @param savedBase - the parent's saved base, when present.
* @param lessons - the lesson rows to display; defaults to an empty list.
* @param error - a read failure to display alongside the remaining workbench.
* @returns the lesson rows and resolved service address.
*/
function interactiveLessonsView(savedBase, lessons = [], error) {
	return {
		baseUrl: effectiveOpenmaicBase(savedBase, process.env.OPENMAIC_BASE),
		lessons,
		...error !== void 0 ? { error } : {}
	};
}
//#endregion
//#region lib/types/student/openmaic/connection.js
/** Authorized official-service reads and recoverable generation; never writes learning records. */
const authSchema = z.object({
	token: z.string().min(1),
	accountId: z.string().min(1),
	learnerKey: z.string().min(1),
	expiresAt: z.number(),
	baseUrl: z.string(),
	accountBaseUrl: z.string()
});
const jsonObject = z.record(z.string(), z.unknown());
/** Credential failures expose only actionable codes, never server messages or secret payloads. */
var OpenmaicError = class extends Error {
	code;
	status;
	constructor(code, status) {
		super(`OpenMAIC ${code}. ${code === "login-required" || code === "login-challenge" ? "A parent can restore authorization using the official sign-in page or Host credential settings." : "Keep the current activity and retry its existing identity after checking the service."}`);
		this.code = code;
		this.status = status;
	}
};
/**
* Bound local waiting without reporting that the remote job was canceled.
* @param signal - Caller cancellation; its arbitrary reason is never exposed.
* @param timeoutMs - Total operation deadline in milliseconds.
* @param operation - Work receiving the combined cancellation signal.
* @returns The operation result, or a sanitized cancellation/deadline failure.
*/
async function boundedOpenmaicOperation(signal, timeoutMs, operation) {
	const timeout = new AbortController();
	const bounded = AbortSignal.any([signal, timeout.signal]);
	const failure = () => new OpenmaicError(signal.aborted ? "operation-canceled" : "operation-timeout");
	if (bounded.aborted) throw failure();
	const timer = setTimeout(() => timeout.abort(), timeoutMs);
	timer.unref();
	let onAbort = () => {};
	try {
		return await Promise.race([operation(bounded), new Promise((_resolve, reject) => {
			onAbort = () => reject(failure());
			bounded.addEventListener("abort", onAbort, { once: true });
			if (bounded.aborted) onAbort();
		})]);
	} catch (error) {
		if (bounded.aborted) throw failure();
		throw error;
	} finally {
		clearTimeout(timer);
		bounded.removeEventListener("abort", onAbort);
	}
}
/** Same-account login renewal is serialized and replacement follows learner verification. */
var OpenmaicConnection = class {
	config;
	store;
	network;
	/** Normalized official classroom origin used by tools and safe links. */
	baseUrl;
	/** Total local wait limit shared by authorization, generation and continuation. */
	operationTimeoutMs;
	accountBaseUrl;
	external;
	now;
	renewal;
	loaded;
	accessCookie = "";
	disposeSignal;
	constructor(config, store, network = {}) {
		this.config = config;
		this.store = store;
		this.network = network;
		const base = normalizeOpenmaicBase(config.baseUrl);
		const account = normalizeOpenmaicBase(config.accountBaseUrl);
		if (!base || !account) throw new OpenmaicError("unsafe-origin");
		this.baseUrl = base;
		this.accountBaseUrl = account;
		this.external = network.fetch ?? fetch;
		this.now = network.now ?? Date.now;
		this.operationTimeoutMs = config.operationTimeoutMs ?? 12e4;
		this.disposeSignal = network.disposeSignal;
	}
	async wire(url, init, signal, consume) {
		return boundedOpenmaicOperation(signal, this.config.requestTimeoutMs ?? 3e4, async (signal) => {
			try {
				const origin = new URL(url).origin;
				for (let redirects = 0; redirects <= 5; redirects++) {
					const response = await this.external(url, {
						...init,
						signal,
						redirect: "manual"
					});
					if (![
						301,
						302,
						303,
						307,
						308
					].includes(response.status)) return await consume(response);
					const location = response.headers.get("location");
					await response.body?.cancel();
					let target;
					try {
						if (!location) throw new Error();
						target = new URL(location, url);
					} catch {
						throw new OpenmaicError("unsafe-origin");
					}
					if (!["http:", "https:"].includes(target.protocol) || target.origin !== origin || target.username || target.password || target.hash) throw new OpenmaicError("unsafe-origin");
					if (!["GET", "HEAD"].includes((init.method ?? "GET").toUpperCase()) || redirects === 5) throw new OpenmaicError("service-unavailable");
					url = target.href;
				}
				throw new OpenmaicError("service-unavailable");
			} catch (error) {
				if (signal.aborted || error instanceof OpenmaicError) throw error;
				throw new OpenmaicError("service-unavailable");
			}
		});
	}
	async body(response) {
		if (!response.ok) {
			await response.body?.cancel();
			throw new OpenmaicError(response.status === 401 ? "login-required" : response.status === 403 ? "permission-denied" : response.status === 404 ? "not-found" : "service-unavailable", response.status);
		}
		if (!response.body) throw new OpenmaicError("invalid-response");
		const reader = response.body.getReader();
		const chunks = [];
		let bytes = 0;
		try {
			for (;;) {
				const part = await reader.read();
				if (part.done) break;
				bytes += part.value.byteLength;
				if (bytes > 8388608) {
					await reader.cancel();
					throw new OpenmaicError("response-too-large");
				}
				chunks.push(part.value);
			}
			return JSON.parse(Buffer.concat(chunks, bytes).toString("utf8"));
		} catch (error) {
			if (error instanceof OpenmaicError) throw error;
			throw new OpenmaicError("invalid-response");
		} finally {
			reader.releaseLock();
		}
	}
	async account(path, input, signal) {
		const reply = jsonObject.safeParse(await this.wire(`${this.accountBaseUrl}/${path}`, {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify(input)
		}, signal, (response) => this.body(response)));
		if (!reply.success) throw new OpenmaicError("invalid-response");
		const data = "content" in reply.data ? jsonObject.safeParse(reply.data.content) : reply;
		if (!data.success || data.data.is_success !== true) throw new OpenmaicError("login-challenge");
		return data.data.data;
	}
	async learner(token, signal) {
		const data = jsonObject.safeParse(await this.wire(`${this.baseUrl}/api/persistence/learner-key`, { headers: { cookie: `auth_token=${token}` } }, signal, (response) => this.body(response)));
		if (!data.success || typeof data.data.learnerKey !== "string" || !data.data.learnerKey.startsWith("user:")) throw new OpenmaicError("invalid-response");
		return data.data.learnerKey;
	}
	expires(token) {
		try {
			const exp = z.object({ exp: z.number() }).parse(JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString())).exp * 1e3;
			if (exp <= this.now()) throw new Error();
			return exp;
		} catch {
			throw new OpenmaicError("login-required");
		}
	}
	async renew(signal) {
		const account = await this.store.resolve(this.config.accountRef);
		const password = await this.store.resolve(this.config.passwordRef);
		if (!account || !password) throw new OpenmaicError("login-required");
		const key = z.string().safeParse(await this.account("user/get_public_key", {}, signal));
		if (!key.success) throw new OpenmaicError("invalid-response");
		const encrypt = this.network.encryptPassword ?? (async (plain, publicKey) => publicEncrypt({
			key: publicKey,
			padding: constants.RSA_PKCS1_OAEP_PADDING,
			oaepHash: "sha256"
		}, Buffer.from(plain)).toString("base64"));
		let encrypted;
		try {
			encrypted = await encrypt(password, key.data);
		} catch {
			throw new OpenmaicError("login-challenge");
		}
		let data = jsonObject.safeParse(await this.account("user/login", {
			account,
			password: encrypted,
			platform: "WEB",
			domain: new URL(this.baseUrl).hostname
		}, signal));
		if (!data.success) throw new OpenmaicError("invalid-response");
		if (typeof data.data.token !== "string") {
			const accounts = z.array(z.object({ account_user_id: z.string() })).safeParse(data.data.accounts);
			const selected = accounts.success ? accounts.data.filter((item) => !this.config.accountId || item.account_user_id === this.config.accountId) : [];
			if (selected.length !== 1 || typeof data.data.auth_token !== "string") throw new OpenmaicError("login-challenge");
			data = jsonObject.safeParse(await this.account("user/account/sign", {
				auth_token: data.data.auth_token,
				account_user_id: selected[0].account_user_id
			}, signal));
		}
		if (!data.success || typeof data.data.token !== "string" || typeof data.data.id !== "string") throw new OpenmaicError("invalid-response");
		const token = data.data.token;
		const learnerKey = await this.learner(token, signal);
		if (this.loaded && (this.loaded.accountId !== data.data.id || this.loaded.learnerKey !== learnerKey)) throw new OpenmaicError("identity-changed");
		if (this.config.accountId && this.config.accountId !== data.data.id) throw new OpenmaicError("identity-changed");
		const fresh = {
			token,
			accountId: data.data.id,
			learnerKey,
			expiresAt: this.expires(token),
			baseUrl: this.baseUrl,
			accountBaseUrl: this.accountBaseUrl
		};
		await this.store.save(fresh);
		this.loaded = fresh;
		return fresh;
	}
	loading;
	waitFor(promise, signal) {
		if (signal.aborted) return Promise.reject(new OpenmaicError("operation-canceled"));
		return new Promise((resolve, reject) => {
			const onAbort = () => reject(new OpenmaicError("operation-canceled"));
			signal.addEventListener("abort", onAbort, { once: true });
			promise.then((value) => {
				signal.removeEventListener("abort", onAbort);
				resolve(value);
			}, (error) => {
				signal.removeEventListener("abort", onAbort);
				reject(error);
			});
		});
	}
	backgroundSignal() {
		const timeout = AbortSignal.timeout(this.operationTimeoutMs);
		return this.disposeSignal ? AbortSignal.any([timeout, this.disposeSignal]) : timeout;
	}
	async ensureLoaded() {
		if (this.loaded) return;
		if (this.loading) {
			await this.loading;
			return;
		}
		const task = (async () => {
			const saved = authSchema.safeParse(await this.store.load());
			if (saved.success && saved.data.baseUrl === this.baseUrl && saved.data.accountBaseUrl === this.accountBaseUrl) {
				this.loaded = saved.data;
				return;
			}
			if (this.config.tokenRef) {
				const token = await this.store.resolve(this.config.tokenRef);
				if (token) try {
					const learnerKey = await this.learner(token, this.backgroundSignal());
					if (this.disposeSignal?.aborted) return;
					this.loaded = {
						token,
						learnerKey,
						accountId: learnerKey.slice(5),
						expiresAt: this.expires(token),
						baseUrl: this.baseUrl,
						accountBaseUrl: this.accountBaseUrl
					};
				} catch (error) {
					if (!(error instanceof OpenmaicError) || error.code !== "login-required") throw error;
				}
			}
		})();
		this.loading = task;
		try {
			await task;
		} finally {
			if (this.loading === task) this.loading = void 0;
		}
	}
	async auth(signal, force = false) {
		if (this.renewal) return this.waitFor(this.renewal, signal);
		await this.waitFor(this.ensureLoaded(), signal);
		if (this.renewal) return this.waitFor(this.renewal, signal);
		const tokenOnly = !!this.config.tokenRef && !this.config.accountRef && !this.config.passwordRef;
		if (!force && this.loaded && this.loaded.expiresAt - this.now() >= (tokenOnly ? 6e4 : 864e5)) return this.loaded;
		const renewal = this.renew(this.backgroundSignal());
		this.renewal = renewal;
		const clear = () => {
			if (this.renewal === renewal) this.renewal = void 0;
		};
		renewal.then(clear, clear);
		return this.waitFor(renewal, signal);
	}
	/**
	* Read safe current account facts after renewal when less than 24 hours remain.
	* @param signal - Cancellation for authorized account operations.
	* @returns Verified account identity without secret values.
	*/
	async identity(signal) {
		return boundedOpenmaicOperation(signal, this.operationTimeoutMs, async (signal) => {
			const { token: _token, accountBaseUrl: _accountBase, ...identity } = await this.auth(signal);
			return identity;
		});
	}
	/**
	* Read authorized persistence JSON without login loops for permission or not-found refusals.
	* @param path - Same-origin persistence API path without a query or fragment.
	* @param signal - Cancellation for this source read.
	* @returns Original official source JSON without evaluating learning results.
	*/
	async read(path, signal) {
		let url;
		try {
			url = new URL(path, this.baseUrl);
		} catch {
			throw new OpenmaicError("unsafe-origin");
		}
		if (!path.startsWith("/api/persistence/") || !url.pathname.startsWith("/api/persistence/") || url.origin !== new URL(this.baseUrl).origin || url.search || url.hash) throw new OpenmaicError("unsafe-origin");
		return this.request(path, {}, signal);
	}
	/**
	* Request the same-origin service; safe reads retry a 401 once, submissions never replay.
	* @param path - Official service path or same-origin URL.
	* @param init - Non-secret request payload and options; Host adds authorization.
	* @param signal - Cancellation for this request and renewal.
	* @returns Official response JSON.
	*/
	async request(path, init, signal) {
		return boundedOpenmaicOperation(signal, this.operationTimeoutMs, (signal) => this.performRequest(path, init, signal));
	}
	/** Read the generation capabilities published by the configured server before account sign-in.
	* @param signal - Cancels the capability query.
	* @returns The server's advertised media capabilities and material limits.
	*/
	async capabilities(signal) {
		return this.wire(`${this.baseUrl}/api/generate-classroom/capabilities`, {}, signal, (response) => this.body(response));
	}
	async performRequest(path, init, signal) {
		let url;
		try {
			url = new URL(path, `${this.baseUrl}/`);
		} catch {
			throw new OpenmaicError("unsafe-origin");
		}
		if (!["http:", "https:"].includes(url.protocol) || url.origin !== new URL(this.baseUrl).origin || url.username || url.password || url.hash) throw new OpenmaicError("unsafe-origin");
		let auth = await this.auth(signal);
		const send = () => this.wire(url.href, {
			...init,
			headers: {
				...Object.fromEntries(new Headers(init.headers)),
				cookie: `auth_token=${auth.token}${this.accessCookie ? `; openmaic_access=${this.accessCookie}` : ""}`
			}
		}, signal, (response) => this.body(response));
		try {
			return await send();
		} catch (error) {
			if (!(error instanceof OpenmaicError) || error.status !== 401 || !["GET", "HEAD"].includes((init.method ?? "GET").toUpperCase())) throw error;
			auth = await this.auth(signal, true);
			return send();
		}
	}
	/**
	* Verify the separate generation access code without exposing its value to a tool.
	* @param signal - Cancellation for access verification.
	*/
	async prepareGeneration(signal) {
		return boundedOpenmaicOperation(signal, this.operationTimeoutMs, (signal) => this.verifyAccess(signal));
	}
	async verifyAccess(signal) {
		const code = this.config.accessCodeRef ? await this.store.resolve(this.config.accessCodeRef) : void 0;
		if (!code) return;
		const auth = await this.auth(signal);
		await this.wire(`${this.baseUrl}/api/access-code/verify`, {
			method: "POST",
			headers: {
				"content-type": "application/json",
				cookie: `auth_token=${auth.token}`
			},
			body: JSON.stringify({ code })
		}, signal, async (response) => {
			const result = jsonObject.safeParse(await this.body(response));
			if (!result.success || result.data.success === false) throw new OpenmaicError("permission-denied");
			this.accessCookie = /(?:^|[;,\s])openmaic_access=([^;,\s]+)/u.exec(response.headers.get("set-cookie") ?? "")?.[1] ?? "";
		});
	}
	/**
	* Build an official browser sign-in recovery URL, separate from Host renewal.
	* @param classroomId - Original classroom identity to resume after sign-in.
	* @returns A safe parent-sign-in URL with no token.
	*/
	browserHandoff(classroomId) {
		const classroom = new URL(`/classroom/${encodeURIComponent(classroomId)}`, this.baseUrl);
		return {
			url: `${this.baseUrl}/api/auth/login?from=${encodeURIComponent(classroom.href)}`,
			automatic: false
		};
	}
};
//#endregion
export { pendingOpenmaicSchema as _, interactiveLessonsView as a, feedbackCheckpointSchema as c, officialResultSchema as d, officialReviewSchema as f, openmaicResponseSourceSchema as g, openmaicQuestionSchema as h, COURSE_REQUIREMENT_LIMIT as i, officialAnswerSchema as l, officialRuntimeRecordSchema as m, OpenmaicError as n, lessonSchema as o, officialRuntimePayloadSchema as p, boundedOpenmaicOperation as r, feedbackBindingSchema as s, OpenmaicConnection as t, officialQuestionSchema as u, snapshotRevisionSchema as v, canonical as y };
