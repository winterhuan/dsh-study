import { C as STUDY_EXPLAINER_TOOL_NAME, E as validateExplainerDocument, T as explainerMetaFrom, _ as validateVolumeContainer, a as study3dLabMetaFrom, b as practicePackMetaSchema, g as validateCubeNet, h as validateBalanceScale, j as courseOperation, m as normalizeVoxels, o as study3dLabSpecSchema, p as hasValidSupport, r as publicLab3dSpec, s as computeVoxelViews, t as LAB3D_TOOL_NAME, v as PRACTICE_PACK_TOOL_NAME, x as registerLearningFeedback, y as practicePackMetaFrom } from "./lab3d-meta-B0SmwZFb.js";
import { i as COURSE_REQUIREMENT_LIMIT, n as OpenmaicError, o as lessonSchema, r as boundedOpenmaicOperation } from "./connection-R2WC0rYc.js";
import "node:module";
import { z } from "zod";
import { readFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { setTimeout } from "node:timers/promises";
import { defineTool } from "@deepseek-ai/dsh-tools";
import { BUNDLED_SKILL_RANK } from "@deepseek-ai/dsh-skill";
import { postProcessInteractiveHtml } from "@openmaic/generation";
//#region \0rolldown/runtime.js
var __defProp = Object.defineProperty;
var __exportAll = (all, no_symbols) => {
	let target = {};
	for (var name in all) __defProp(target, name, {
		get: all[name],
		enumerable: true
	});
	if (!no_symbols) __defProp(target, Symbol.toStringTag, { value: "Module" });
	return target;
};
//#endregion
//#region lib/types/student/skill-provider.js
/** Provide the study skill from the installed package. */
function createStudySkillProvider() {
	const root = fileURLToPath(new URL("./knowledge/skills/study/", import.meta.resolve("@winterhuan/dsh-study/package.json")));
	const path = `${root}SKILL.md`;
	const read = async () => {
		const source = await readFile(path, "utf8");
		const match = /^---\r?\n[\s\S]*?^description: (.+)\r?\n[\s\S]*?^---\r?\n([\s\S]*)$/mu.exec(source);
		if (!match?.[1] || !match[2]) throw new Error("study SKILL.md requires description frontmatter and a body.");
		return {
			description: match[1],
			content: match[2]
		};
	};
	const identity = {
		name: "study",
		provider: "student",
		source: "bundled",
		invocation: {
			modelInvocable: true,
			userInvocable: true
		},
		resourceBase: {
			kind: "directory",
			path: root
		},
		path
	};
	return {
		name: "student",
		async list() {
			return [{
				...identity,
				description: (await read()).description,
				rank: BUNDLED_SKILL_RANK,
				locator: pathToFileURL(path)
			}];
		},
		async get(candidate) {
			if (candidate.name !== identity.name || candidate.provider !== identity.provider || candidate.path !== path) return void 0;
			return {
				...identity,
				...await read()
			};
		}
	};
}
//#endregion
//#region lib/types/student/records/tool.js
/** Register course discovery and recovery for selected textbook generation. */
function registerCourseTool(ctx) {
	ctx.effect(() => ctx.tools.register(defineTool({
		name: "study_course",
		description: "Inspect textbook courses, OpenMAIC capabilities and run media, or retry an existing run.",
		parameters: {
			action: {
				type: "string",
				required: true,
				enum: [
					"list",
					"read",
					"review",
					"capabilities",
					"media",
					"retry"
				],
				description: "read returns source and requirement. review returns classroom JSON in chunks. media lists IDs. retry needs user confirmation."
			},
			offset: {
				type: "integer",
				description: "Continue review at nextOffset."
			},
			elementId: {
				type: "string",
				description: "For retry of one failed image or video, use its ID from media."
			},
			id: {
				type: "string",
				description: "Course id from the textbook library."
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
		execute: (args, exec) => courseOperation(exec, args)
	})), "student: course operations");
}
//#endregion
//#region lib/types/client.js
/** Generate the selected textbook course and retain its job across interrupted calls. */
const inputSchema = z.object({
	blockId: z.string().min(1).max(160),
	requirement: z.string().trim().min(1).max(COURSE_REQUIREMENT_LIMIT)
});
/**
* Wait for the selected course while retaining accepted jobs across cancellation.
* @param raw - model-supplied course identity, requirements and generation options.
* @param exec - authorized Study session and cancellation signal.
* @returns the original classroom identity and playable URL.
*/
async function generateClassroom(raw, exec) {
	const { blockId, ...options } = inputSchema.parse(raw);
	if (!exec.agent) throw new Error("Open a Study session to generate a course.");
	const provider = exec.agent.ctx.get("studentOpenmaic");
	let lesson;
	try {
		return await boundedOpenmaicOperation(exec.signal, provider.maxWaitMs, async (signal) => {
			const execution = {
				...exec,
				signal
			};
			lesson = lessonSchema.parse(await courseOperation(execution, {
				action: "continue",
				id: blockId,
				...options
			}));
			while (lesson.status === "generating") {
				await setTimeout(provider.pollIntervalMs, void 0, { signal });
				try {
					lesson = lessonSchema.parse(await courseOperation(execution, {
						action: "continue",
						id: blockId
					}));
				} catch (error) {
					if (!(error instanceof OpenmaicError) || !(error.code === "operation-timeout" || error.code === "service-unavailable" && (error.status === void 0 || error.status >= 500))) throw error;
				}
			}
			if (lesson.status !== "ready" || !lesson.classroomId || !lesson.url) throw new Error(`Job ${lesson.jobId}: ${lesson.error ?? "OpenMAIC generation failed."}\nRetryable: ${lesson.retryable === true}`);
			return `Classroom ID: ${lesson.classroomId}\nClassroom URL:\n${lesson.url}${lesson.warning ? "\n" + lesson.warning : ""}`;
		});
	} catch (error) {
		if (error instanceof OpenmaicError && error.code === "operation-timeout" && lesson?.status === "generating") return `Job ID: ${lesson.jobId}\nPoll URL: ${lesson.pollUrl}\nResume this course to check its progress.`;
		throw error;
	}
}
//#endregion
//#region lib/types/fragment.js
/**
* Pure shared contract for the `openmaic_render` tool: fragment validation and
* the `tool/result` meta descriptor. No I/O and no DOM, so the node half, the
* browser half, and vitest all load it unchanged.
*
* A fragment is the model-authored inline-HTML body of one teaching card:
* literal markup without a document skeleton. The card owns the skeleton (it
* wraps the fragment in a sandboxed iframe document with its own CSP), so a
* fragment that ships its own `<!doctype>`/`<html>`/`<head>`/`<body>` would
* nest documents and is rejected loudly instead of rendered broken.
*
* @module @openmaic/dsh-openmaic/fragment
*/
/** Wire name of the tool, the keyed toolview, and the streaming-preview match. */
const OPENMAIC_RENDER_TOOL_NAME = "openmaic_render";
/** Document-skeleton tags a fragment must not contain (case-insensitive). */
const SKELETON_TAG = /<!doctype\b|<\s*(?:html|head|body)\b/iu;
/** UTF-8 byte length of a string. */
function byteLength(text) {
	return new TextEncoder().encode(text).length;
}
/**
* Validate one fragment against the inline contract.
* @param fragment - the markup the model wrote.
* @param maxBytes - deployment size ceiling for one fragment.
* @returns the fragment's UTF-8 size in bytes.
* @throws Error naming the violated rule; the tool surfaces it as `isError`.
*/
function validateFragment(fragment, maxBytes) {
	if (fragment.trim().length === 0) throw new Error("invalid openmaic fragment: the fragment is empty");
	const sizeBytes = byteLength(fragment);
	if (sizeBytes > maxBytes) throw new Error(`invalid openmaic fragment: fragment is ${sizeBytes} bytes, over the ${maxBytes}-byte limit; shrink the inline data first`);
	const skeleton = SKELETON_TAG.exec(fragment);
	if (skeleton) throw new Error(`invalid openmaic fragment: fragment contains a document-skeleton tag (${JSON.stringify(skeleton[0])}); write only the inline body`);
	return sizeBytes;
}
/**
* Narrow an opaque `tool/result` meta into a well-formed {@link OpenmaicMeta}.
* @param meta - the persisted meta value.
* @returns the narrowed descriptor, or `undefined` on any mismatch.
*/
function openmaicMetaFrom(meta) {
	if (typeof meta !== "object" || meta === null) return void 0;
	const m = meta;
	if (m.kind !== "openmaic-render") return void 0;
	if (typeof m.fragment !== "string" || typeof m.title !== "string") return void 0;
	return {
		kind: "openmaic-render",
		fragment: m.fragment,
		title: m.title
	};
}
//#endregion
//#region lib/types/tool.js
/**
* The model-facing `openmaic_render` tool: take one inline-HTML teaching
* fragment as a direct argument, validate it against the inline contract, and
* project it into the persisted `tool/result` meta so the browser half renders
* it as a sandboxed card and replay reproduces the same card byte for byte.
*
* Passing the markup as an argument (rather than a file path) keeps the node
* half free of any filesystem dependency; the model-facing result stays a
* one-line confirmation so the fragment (already in the model's own output)
* is not re-echoed into context.
*
* @module @openmaic/dsh-openmaic/tool
*/
/** Size ceiling for one fragment; teaching cards should stay well under it. */
const MAX_FRAGMENT_BYTES = 262144;
const DESCRIPTION$5 = "Show the user an interactive OpenMAIC teaching card (a concept card, quiz, step-by-step walkthrough, or slide) rendered inline in the conversation. Pass the markup in `fragment`: literal inline HTML only, no document skeleton. Load the `openmaic-render` skill for the authoring contract first.";
/**
* Build the `openmaic_render` tool definition.
* @returns the tool definition to register on `ctx.tools`.
*/
function openmaicRenderTool() {
	return defineTool({
		name: OPENMAIC_RENDER_TOOL_NAME,
		description: DESCRIPTION$5,
		parameters: {
			fragment: {
				type: "string",
				required: true,
				description: "The inline HTML fragment to render (markup, style, and script; no <!doctype>, <html>, <head>, or <body>)."
			},
			title: {
				type: "string",
				description: "Concise card title. Defaults to \"OpenMAIC 课堂\"."
			}
		},
		output: {
			schema: {
				type: "object",
				additionalProperties: false,
				properties: {
					title: {
						type: "string",
						required: true
					},
					sizeBytes: {
						type: "integer",
						required: true
					},
					fragment: {
						type: "string",
						required: true
					}
				}
			},
			render: (_args, value) => [{
				type: "text",
				text: `Rendered "${value.title}" inline (${value.sizeBytes} bytes). The user sees the interactive card in the conversation.`
			}],
			presentationMeta: (_args, value) => ({
				kind: "openmaic-render",
				fragment: value.fragment,
				title: value.title
			})
		},
		isConcurrencySafe: () => true,
		async execute(args) {
			const sizeBytes = validateFragment(args.fragment, MAX_FRAGMENT_BYTES);
			return {
				title: args.title?.trim() || "OpenMAIC 课堂",
				sizeBytes,
				fragment: args.fragment
			};
		},
		presentCall: () => ({
			card: "generic",
			title: "OpenMAIC",
			kind: "other"
		}),
		presentResult(_args, result) {
			if (result.isError) return void 0;
			const meta = openmaicMetaFrom(result.meta);
			if (meta === void 0) return void 0;
			return {
				card: "generic",
				title: `OpenMAIC · ${meta.title}`
			};
		}
	});
}
//#endregion
//#region lib/types/skill.js
/**
* Bundled skill provider for dsh-openmaic: the two authoring contracts the
* model loads before its first `openmaic_render` / `openmaic_widget` call.
* Mirrors the official `dsh-skill-badge` provider shape: bundled candidates
* whose bodies ship in this package's `assets/`.
*
* @module @openmaic/dsh-openmaic/skill
*/
const PROVIDER_NAME = "dsh-openmaic";
const RESOURCE_BASE = {
	kind: "directory",
	path: fileURLToPath(new URL("../assets/", import.meta.url))
};
const INVOCATION = {
	modelInvocable: true,
	userInvocable: true
};
const CANDIDATES = [
	{
		name: "openmaic-render",
		description: "Authoring contract for the openmaic_render tool, which renders interactive teaching cards inline in the conversation: concept cards, self-grading quizzes, step-by-step walkthroughs, and slides. Load before the first openmaic_render call in a session.",
		invocation: INVOCATION,
		provider: PROVIDER_NAME,
		source: "bundled",
		resourceBase: RESOURCE_BASE,
		rank: BUNDLED_SKILL_RANK,
		locator: new URL("../assets/openmaic-render.md", import.meta.url)
	},
	{
		name: "openmaic-widget",
		description: "Authoring contract for the openmaic_widget tool, which renders OpenMAIC interactive widgets inline: simulations, games, and code challenges. Load before the first openmaic_widget call in a session; it defines the widget structure, the embedded widget-config, and the postMessage listener.",
		invocation: INVOCATION,
		provider: PROVIDER_NAME,
		source: "bundled",
		resourceBase: RESOURCE_BASE,
		rank: BUNDLED_SKILL_RANK,
		locator: new URL("../assets/openmaic-widget.md", import.meta.url)
	},
	{
		name: "openmaic-slide",
		description: "Authoring contract for the openmaic_slide tool, which renders one OpenMAIC slide (PPTist-style Slide JSON) inline. Load before the first openmaic_slide call in a session; it defines the slide shape, element kinds, and geometry the tool validates.",
		invocation: INVOCATION,
		provider: PROVIDER_NAME,
		source: "bundled",
		resourceBase: RESOURCE_BASE,
		rank: BUNDLED_SKILL_RANK,
		locator: new URL("../assets/openmaic-slide.md", import.meta.url)
	},
	{
		name: "openmaic-teach",
		description: "Turn the current session into a Socratic OpenMAIC teaching session: teach by guided questioning and dynamically render slides, widgets, and concept cards as aids. Load it when the user wants to learn a topic.",
		invocation: INVOCATION,
		provider: PROVIDER_NAME,
		source: "bundled",
		resourceBase: RESOURCE_BASE,
		rank: BUNDLED_SKILL_RANK,
		locator: new URL("../assets/openmaic-teach.md", import.meta.url)
	},
	{
		name: "study-explainer",
		description: "Authoring contract for the study_explainer tool, which builds HyperFrames-compatible animated micro-lessons and step-by-step interactive slideshows with progressive fragments, branching hotspots, and synchronized narration. Load before the first study_explainer call.",
		invocation: INVOCATION,
		provider: PROVIDER_NAME,
		source: "bundled",
		resourceBase: RESOURCE_BASE,
		rank: BUNDLED_SKILL_RANK,
		locator: new URL("../assets/study-explainer.md", import.meta.url)
	}
];
/** The bundled provider registered on `ctx.skills`. */
const openmaicSkillProvider = {
	name: PROVIDER_NAME,
	list: () => Promise.resolve(CANDIDATES),
	async get(candidate) {
		const match = CANDIDATES.find((c) => c.name === candidate.name);
		if (!match) throw new Error(`Unknown OpenMAIC skill: ${candidate.name}`);
		return {
			name: match.name,
			description: match.description,
			invocation: match.invocation,
			provider: match.provider,
			source: match.source,
			resourceBase: RESOURCE_BASE,
			content: await readFile(match.locator, "utf8")
		};
	}
};
//#endregion
//#region lib/types/widget-meta.js
/**
* Pure shared contract for the `openmaic_widget` tool: the supported widget
* types and the `tool/result` meta descriptor. No I/O, no DOM, and no value
* import of a host package, so the node half, the browser half, and vitest all
* load it unchanged — same rule as `./fragment.ts`.
*
* The browser bundle must import the meta narrowing from here, never from
* `./widget.ts`: that module value-imports `@deepseek-ai/dsh-llm`,
* `@deepseek-ai/dsh-tools` and `@openmaic/generation`, which tsdown keeps
* external, so the client bundle would emit `require()` calls the web shell's
* frozen module table cannot answer and the plugin would fail to load.
*
* @module @openmaic/dsh-openmaic/widget-meta
*/
/** Wire name of the tool and of the keyed toolview. */
const OPENMAIC_WIDGET_TOOL_NAME = "openmaic_widget";
/** The widget types v0.3 wires up first. */
const SUPPORTED_WIDGET_TYPES = [
	"simulation",
	"game",
	"code"
];
/**
* Narrow an opaque `tool/result` meta into a well-formed {@link WidgetMeta}.
* @param meta - the persisted meta value.
* @returns the narrowed descriptor, or `undefined` on any mismatch.
*/
function widgetMetaFrom(meta) {
	if (typeof meta !== "object" || meta === null) return void 0;
	const m = meta;
	if (m.kind !== "openmaic-widget") return void 0;
	if (typeof m.html !== "string" || typeof m.title !== "string") return void 0;
	if (m.widgetType !== "simulation" && m.widgetType !== "game" && m.widgetType !== "code") return void 0;
	return {
		kind: "openmaic-widget",
		html: m.html,
		title: m.title,
		widgetType: m.widgetType
	};
}
//#endregion
//#region lib/types/widget.js
/**
* `openmaic_widget` tool: render a complete OpenMAIC widget document the model
* wrote (following the bundled `openmaic-widget` skill) as a sandboxed card.
* The model streams the HTML in its own output, so there is no tool-side LLM
* call and no timeout; the tool just post-processes (LaTeX to KaTeX) and
* projects the document into persisted meta for the browser half to render.
*
* @module @openmaic/dsh-openmaic/widget
*/
const DESCRIPTION$4 = "Render a complete OpenMAIC widget HTML document inline. Write the full document (with <!doctype>/<html>/<head>/<body>, an embedded widget-config JSON, and the postMessage listener) by following the openmaic-widget skill, then pass it in `html` with the `widgetType` and a short `title`.";
const MAX_WIDGET_BYTES = 524288;
/**
* Build the `openmaic_widget` tool definition.
* @returns the tool definition to register on `ctx.tools`.
*/
function openmaicWidgetTool() {
	return defineTool({
		name: OPENMAIC_WIDGET_TOOL_NAME,
		description: DESCRIPTION$4,
		parameters: {
			html: {
				type: "string",
				required: true,
				description: "The complete widget HTML document (simulation, game, or code), written per the openmaic-widget skill contract."
			},
			widgetType: {
				type: "string",
				enum: [...SUPPORTED_WIDGET_TYPES],
				description: "Widget kind: simulation, game, or code. Defaults to simulation."
			},
			title: {
				type: "string",
				description: "Concise widget title. Defaults to \"OpenMAIC 课堂\"."
			}
		},
		output: {
			schema: {
				type: "object",
				additionalProperties: false,
				properties: {
					html: {
						type: "string",
						required: true
					},
					title: {
						type: "string",
						required: true
					},
					widgetType: {
						type: "string",
						required: true,
						enum: [...SUPPORTED_WIDGET_TYPES]
					}
				}
			},
			render: (_args, value) => [{
				type: "text",
				text: `Rendered the ${value.widgetType} widget "${value.title}" inline.`
			}],
			presentationMeta: (_args, value) => ({
				kind: "openmaic-widget",
				html: value.html,
				title: value.title,
				widgetType: value.widgetType
			})
		},
		isConcurrencySafe: () => true,
		async execute(args) {
			const html = typeof args.html === "string" ? args.html.trim() : "";
			if (html === "") throw new Error("openmaic_widget: html is required");
			if (Buffer.byteLength(html, "utf8") > MAX_WIDGET_BYTES) throw new Error(`openmaic_widget: html exceeds ${MAX_WIDGET_BYTES} bytes`);
			const title = typeof args.title === "string" && args.title.trim() !== "" ? args.title.trim() : "OpenMAIC 课堂";
			const widgetType = args.widgetType ?? "simulation";
			return {
				html: postProcessInteractiveHtml(html),
				title,
				widgetType
			};
		},
		presentCall: () => ({
			card: "generic",
			title: "OpenMAIC widget",
			kind: "other"
		}),
		presentResult(_args, result) {
			if (result.isError) return void 0;
			const meta = widgetMetaFrom(result.meta);
			if (meta === void 0) return void 0;
			return {
				card: "generic",
				title: `OpenMAIC · ${meta.title}`
			};
		}
	});
}
//#endregion
//#region lib/types/slide-meta.js
/**
* Pure shared contract for the `openmaic_slide` tool: the wire name and the
* `tool/result` meta descriptor carrying one OpenMAIC slide (the
* `@openmaic/dsl` Slide object). No I/O and no host-package value import, so
* the node half, the browser half, and vitest all load it unchanged.
*
* @module @openmaic/dsh-openmaic/slide-meta
*/
/** Wire name of the tool and of the keyed toolview. */
const OPENMAIC_SLIDE_TOOL_NAME = "openmaic_slide";
/**
* Narrow an opaque `tool/result` meta into a well-formed {@link SlideMeta}.
* @param meta - the persisted meta value.
* @returns the narrowed descriptor, or `undefined` on any mismatch.
*/
function slideMetaFrom(meta) {
	if (typeof meta !== "object" || meta === null) return void 0;
	const m = meta;
	if (m.kind !== "openmaic-slide") return void 0;
	if (typeof m.title !== "string") return void 0;
	if (typeof m.slide !== "object" || m.slide === null || Array.isArray(m.slide)) return void 0;
	return {
		kind: "openmaic-slide",
		slide: m.slide,
		title: m.title
	};
}
//#endregion
//#region lib/types/slide.js
/**
* `openmaic_slide` tool: render one OpenMAIC slide inline. The model writes
* the slide JSON per the bundled `openmaic-slide` skill (which follows the
* @openmaic/generation slide-content contract, outputting `{background,
* elements}`). The tool normalizes it into a full PPTist Slide — it owns the
* canvas size and ratio (1280 × 720, i.e. viewportRatio 9/16) so the model
* cannot get the geometry wrong — and the browser half renders it with
* `@openmaic/renderer`'s SlideCanvas.
*
* @module @openmaic/dsh-openmaic/slide
*/
const CANVAS_WIDTH = 1280;
/** 9/16: the PPTist/renderer convention is height = width * viewportRatio. */
const CANVAS_RATIO = .5625;
const DEFAULT_THEME = {
	backgroundColor: "#ffffff",
	themeColors: [
		"#5b9bd5",
		"#ed7d31",
		"#a5a5a5",
		"#ffc000",
		"#4472c4",
		"#70ad47"
	],
	fontColor: "#333333",
	fontName: "Arial"
};
const DESCRIPTION$3 = "Render one OpenMAIC slide inline. Write the slide JSON as an object with an `elements` array (and optional `background`) per the openmaic-slide skill, then pass it in `slide` with a short `title`.";
const MAX_SLIDE_BYTES = 524288;
/** Normalize a model-authored slide into a full PPTist Slide. */
function normalizeSlide(input) {
	const elements = Array.isArray(input.elements) ? input.elements : [];
	const viewportSize = typeof input.viewportSize === "number" && Number.isFinite(input.viewportSize) && input.viewportSize > 0 ? input.viewportSize : CANVAS_WIDTH;
	const viewportRatio = typeof input.viewportRatio === "number" && Number.isFinite(input.viewportRatio) && input.viewportRatio > 0 ? input.viewportRatio : CANVAS_RATIO;
	return {
		id: typeof input.id === "string" && input.id !== "" ? input.id : crypto.randomUUID(),
		viewportSize,
		viewportRatio,
		theme: input.theme && typeof input.theme === "object" ? input.theme : DEFAULT_THEME,
		...input.background && typeof input.background === "object" ? { background: input.background } : {},
		elements
	};
}
/**
* Build the `openmaic_slide` tool definition.
* @returns the tool definition to register on `ctx.tools`.
*/
function openmaicSlideTool() {
	return defineTool({
		name: OPENMAIC_SLIDE_TOOL_NAME,
		description: DESCRIPTION$3,
		parameters: {
			slide: {
				type: "object",
				required: true,
				additionalProperties: true,
				description: "The slide JSON: an object with an `elements` array (and optional `background`), per the openmaic-slide skill."
			},
			title: {
				type: "string",
				description: "Concise slide title. Defaults to \"OpenMAIC 幻灯片\"."
			}
		},
		output: {
			schema: {
				type: "object",
				additionalProperties: false,
				properties: {
					slide: {
						type: "object",
						required: true,
						additionalProperties: true
					},
					title: {
						type: "string",
						required: true
					}
				}
			},
			render: (_args, value) => [{
				type: "text",
				text: `Rendered the slide "${value.title}" inline.`
			}],
			presentationMeta: (_args, value) => ({
				kind: "openmaic-slide",
				slide: value.slide,
				title: value.title
			})
		},
		isConcurrencySafe: () => true,
		async execute(args) {
			const raw = args.slide;
			if (!Array.isArray(raw.elements) || raw.elements.length === 0) throw new Error("openmaic_slide: slide must have a non-empty `elements` array");
			const normalized = normalizeSlide(raw);
			if (Buffer.byteLength(JSON.stringify(normalized), "utf8") > MAX_SLIDE_BYTES) throw new Error(`openmaic_slide: slide exceeds ${MAX_SLIDE_BYTES} bytes`);
			return {
				slide: normalized,
				title: typeof args.title === "string" && args.title.trim() !== "" ? args.title.trim() : "OpenMAIC 幻灯片"
			};
		},
		presentCall: () => ({
			card: "generic",
			title: "OpenMAIC slide",
			kind: "other"
		}),
		presentResult(_args, result) {
			if (result.isError) return void 0;
			const meta = slideMetaFrom(result.meta);
			if (meta === void 0) return void 0;
			return {
				card: "generic",
				title: `OpenMAIC · ${meta.title}`
			};
		}
	});
}
//#endregion
//#region lib/types/practice-pack.js
/** Declarative multi-step practice pack tool (`study_practice_pack`) for zero-wait local stepping and progressive hints. */
const DESCRIPTION$2 = "Deliver 1–5 structured practice questions (choice, fill, or calc) rendered natively without iframes. The client unlocks one question at a time without spoiling later items, opens progressive local hints in 0 ms, checks objective answers deterministically, and escalates misses or open questions back to the tutor. Use this for multi-item drills, variant sets, and quick comprehension checks instead of rewriting inline HTML each turn. Keep openmaic_render / openmaic_widget for custom visual manipulatives (ten-frames, number lines, geometric dissections).";
/** Build the `study_practice_pack` tool definition.
* @returns The tool definition to register on `ctx.tools`.
*/
function studyPracticePackTool() {
	return defineTool({
		name: PRACTICE_PACK_TOOL_NAME,
		description: DESCRIPTION$2,
		parameters: {
			title: {
				type: "string",
				required: true,
				description: "Concise pack title (e.g. \"变式巩固 · 两位数减法\")."
			},
			subject: {
				type: "string",
				enum: [
					"chinese",
					"math",
					"english",
					"other"
				],
				description: "Subject for normalized checking and symbol helpers."
			},
			itemsJson: {
				type: "string",
				required: true,
				description: "JSON array of 1–5 items: [{ id, prompt, kind: \"choice\"|\"fill\"|\"calc\", checkKind: \"english-spell\"|\"chinese-dictate\"|\"math-expr\"|\"exact\"|\"self-check\", options?, acceptedAnswers?, displayAnswer?, hints: [non-spoiler step hints], explanation?, speakText?, speakLanguage?, targetId?, conceptId?, mathDiagram? }]."
			}
		},
		output: {
			schema: {
				type: "object",
				additionalProperties: false,
				properties: {
					title: {
						type: "string",
						required: true
					},
					subject: {
						type: "string",
						required: true
					},
					count: {
						type: "integer",
						required: true
					},
					items: {
						type: "json",
						required: true
					}
				}
			},
			render: (_args, value) => [{
				type: "text",
				text: `Delivered native practice pack "${value.title}" with ${value.count} sequential item(s). Wait for the learner to complete or escalate before sending new questions.`
			}],
			presentationMeta: (_args, value) => ({
				kind: "study-practice-pack",
				title: value.title,
				subject: value.subject,
				items: value.items
			})
		},
		isConcurrencySafe: () => true,
		async execute(args) {
			const title = args.title.trim() || "闯关小练";
			const subject = args.subject === "chinese" || args.subject === "math" || args.subject === "english" ? args.subject : "other";
			let rawItems;
			try {
				rawItems = JSON.parse(args.itemsJson);
			} catch {
				throw new Error("itemsJson 必须是合法的 JSON 数组");
			}
			const parsed = practicePackMetaSchema.parse({
				kind: "study-practice-pack",
				title,
				subject,
				items: rawItems
			});
			return {
				title: parsed.title,
				subject: parsed.subject,
				count: parsed.items.length,
				items: z.json().parse(JSON.parse(JSON.stringify(parsed.items)))
			};
		},
		presentCall: () => ({
			card: "generic",
			title: "练习卡",
			kind: "other"
		}),
		presentResult(_args, result) {
			if (result.isError) return void 0;
			const meta = practicePackMetaFrom(result.meta);
			if (!meta) return void 0;
			return {
				card: "generic",
				title: `练习卡 · ${meta.title}`
			};
		}
	});
}
//#endregion
//#region lib/types/explainer.js
/** HyperFrames-compatible animated micro-lesson & step-by-step slideshow tool (`study_explainer`). */
const MAX_EXPLAINER_BYTES = 524288;
const DESCRIPTION$1 = "Render a HyperFrames-compatible animated micro-lesson / step-by-step interactive slideshow inline. Load the study-explainer skill before the first call, write a self-contained 1280×720 HTML composition with data-composition-id/data-start/data-duration scenes, a seekable timeline (window.__hfSeek(t) or window.__timelines), and a <script type=\"application/hyperframes-slideshow+json\"> island with progressive fragments, optional branching hotspots, and per-step narration. The client plays smooth animations between steps, reads narration aloud via Student TTS, supports timeline scrubbing and fullscreen cinema mode, and exports standalone HyperFrames HTML.";
/** Build the `study_explainer` tool definition.
* @returns The tool definition to register on `ctx.tools`.
*/
function studyExplainerTool() {
	return defineTool({
		name: STUDY_EXPLAINER_TOOL_NAME,
		description: DESCRIPTION$1,
		parameters: {
			title: {
				type: "string",
				required: true,
				description: "Concise explainer title (e.g. \"平行四边形面积 · 剪拼推导\")."
			},
			html: {
				type: "string",
				required: true,
				description: "Complete HyperFrames-compatible HTML document following the study-explainer skill contract."
			},
			slidesJson: {
				type: "string",
				description: "Optional JSON string overriding or supplying the application/hyperframes-slideshow+json manifest."
			}
		},
		output: {
			schema: {
				type: "object",
				additionalProperties: false,
				properties: {
					title: {
						type: "string",
						required: true
					},
					html: {
						type: "string",
						required: true
					},
					width: {
						type: "integer",
						required: true
					},
					height: {
						type: "integer",
						required: true
					},
					duration: {
						type: "number",
						required: true
					},
					scenes: {
						type: "json",
						required: true
					},
					manifest: {
						type: "json",
						required: true
					},
					sceneCount: {
						type: "integer",
						required: true
					},
					stepCount: {
						type: "integer",
						required: true
					},
					branchCount: {
						type: "integer",
						required: true
					}
				}
			},
			render: (_args, value) => [{
				type: "text",
				text: `Rendered animated explainer "${value.title}" (${value.sceneCount} scene(s), ${value.stepCount} step(s), ${value.branchCount} branch(es), ${value.duration.toFixed(1)}s) inline. Invite the learner to step through or play the narration and try any checkpoint question.`
			}],
			presentationMeta: (_args, value) => ({
				kind: "study-explainer",
				title: value.title,
				html: value.html,
				width: value.width,
				height: value.height,
				duration: value.duration,
				scenes: value.scenes,
				manifest: value.manifest
			})
		},
		isConcurrencySafe: () => true,
		async execute(args) {
			const title = typeof args.title === "string" && args.title.trim() ? args.title.trim() : "动画微课";
			const html = typeof args.html === "string" ? args.html.trim() : "";
			if (!html) throw new Error("study_explainer: html is required");
			if (Buffer.byteLength(html, "utf8") > MAX_EXPLAINER_BYTES) throw new Error(`study_explainer: html exceeds ${MAX_EXPLAINER_BYTES} bytes`);
			let manifestOverride;
			if (typeof args.slidesJson === "string" && args.slidesJson.trim()) try {
				manifestOverride = JSON.parse(args.slidesJson);
			} catch (err) {
				throw new Error(`study_explainer: slidesJson is not valid JSON (${err instanceof Error ? err.message : String(err)})`);
			}
			const validated = validateExplainerDocument(html, manifestOverride);
			if (Buffer.byteLength(validated.html, "utf8") > MAX_EXPLAINER_BYTES) throw new Error(`study_explainer: assembled html exceeds ${MAX_EXPLAINER_BYTES} bytes`);
			const stepCount = validated.manifest.slides.reduce((sum, slide) => sum + (slide.fragments && slide.fragments.length > 0 ? slide.fragments.length : 1), 0);
			return {
				title,
				html: validated.html,
				width: validated.width,
				height: validated.height,
				duration: validated.duration,
				scenes: z.json().parse(JSON.parse(JSON.stringify(validated.scenes))),
				manifest: z.json().parse(JSON.parse(JSON.stringify(validated.manifest))),
				sceneCount: validated.manifest.slides.length,
				stepCount,
				branchCount: validated.manifest.slideSequences.length
			};
		},
		presentCall: () => ({
			card: "generic",
			title: "动画微课",
			kind: "other"
		}),
		presentResult(_args, result) {
			if (result.isError) return void 0;
			const meta = explainerMetaFrom(result.meta);
			if (!meta) return void 0;
			return {
				card: "generic",
				title: `动画微课 · ${meta.title}`
			};
		}
	});
}
//#endregion
//#region lib/types/lab3d.js
/** Host tool for validated spatial, measurement and bilingual scene learning activities. */
const DESCRIPTION = "Create an interactive 3D activity: cube nets, voxel views, balance scales, volume, English treasure hunts or Chinese poem imagery scenes. Use challenge mode for learner work and demo mode for guided exploration.";
/** Create the Host definition for `study_3d_lab`. */
function study3dLabTool() {
	return defineTool({
		name: LAB3D_TOOL_NAME,
		description: DESCRIPTION,
		parameters: {
			title: {
				type: "string",
				required: true,
				description: "Short learner-facing activity title."
			},
			mode: {
				type: "string",
				required: true,
				enum: ["demo", "challenge"],
				description: "Guided demonstration or learner challenge."
			},
			specJson: {
				type: "string",
				required: true,
				description: "JSON spec for one engine. cube-net: {\"engine\":\"cube-net\",\"cells\":[{\"id\":\"a\",\"row\":1,\"col\":1,\"label\":\"底\"},... (5 or 6 four-connected faces)],\"baseCellId\":\"a\",\"challenge\":{\"kind\":\"opposite-face\",\"targetCellId\":\"a\"}|{\"kind\":\"complete-net\"}}. voxel-views: {\"engine\":\"voxel-views\",\"gridSize\":2..5,\"voxels\":[[x,y,z],...],\"requireGravity\":true|false,\"challenge\":{\"kind\":\"build-from-views\",\"exactCount?\":3,\"maxCount?\":6,\"requireGravity?\":true}|{\"kind\":\"draw-projection\",\"view\":\"front\"|\"left\"|\"top\"}}. balance-scale example: {\"engine\":\"balance-scale\",\"leftWeights\":[10],\"rightWeights\":[3],\"availableWeights\":[2,5,7],\"challenge\":{\"kind\":\"balance-weights\",\"targetSide\":\"right\",\"exactCount\":2}}. Each pool entry is usable once; duplicate entries allow repeated masses. Optional maxCount. Masses >0 and <=1000; each fixed pan <=10 entries, pool 1..12. Unknown example: {\"engine\":\"balance-scale\",\"leftWeights\":[2],\"rightWeights\":[12],\"unknown\":{\"side\":\"left\",\"count\":2,\"value\":5,\"symbol\":\"x\"},\"challenge\":{\"kind\":\"solve-unknown\"}}. Unknown count 1..6; reference value must balance the equation and is hidden from learners. volume-container examples: {\"engine\":\"volume-container\",\"variant\":\"fill-box\",\"dimensions\":[3,2,2],\"prefilledCount\":4,\"unitLabel\":\"cm³\",\"challenge\":{\"kind\":\"box-remaining-blocks\"}} (or box-total-volume). Dimensions are integers 1..5, product <=60; prefilledCount defaults to 0 and must be below product. {\"engine\":\"volume-container\",\"variant\":\"cone-cylinder\",\"radius\":2,\"height\":6,\"initialPours\":0,\"challenge\":{\"kind\":\"cone-pours-to-fill\"}}. Radius 1..10, height 1..20, initialPours integer 0..3. For cone-volume, provide positive cylinderVolume; answer is cylinderVolume/3. Pour-count question asks total full cones (not remaining pours). scene-diorama: {\"engine\":\"scene-diorama\",\"scene\":\"room\",\"props\":[{\"id\":\"a\",\"shape\":\"apple\",\"label\":\"apple\",\"slot\":0},{\"id\":\"c\",\"shape\":\"chair\",\"label\":\"chair\",\"slot\":1}],\"challenge\":{\"kind\":\"find-item\",\"prompt\":\"Find the apple\",\"speakText\":\"Find the apple\",\"speakLanguage\":\"en\",\"targetPropId\":\"a\"}}. Scenes: room, park, shop, poem-landscape; 2..8 props with unique ids and slots 0..7. Shapes: book, lamp, chair, table, apple, cup, clock, backpack, tree, bench, bird, flower, cat, ball, moon, boat, mountain, lantern, pavilion, bridge. Each prop may have speakText/speakLanguage for demo reading. Chinese imagery example: {\"engine\":\"scene-diorama\",\"scene\":\"poem-landscape\",\"props\":[{\"id\":\"m\",\"shape\":\"moon\",\"label\":\"明月\",\"slot\":0},{\"id\":\"b\",\"shape\":\"boat\",\"label\":\"小船\",\"slot\":1}],\"challenge\":{\"kind\":\"light-imagery\",\"clues\":[\"举头望明月\",\"孤帆远影碧空尽\"],\"targetOrder\":[\"m\",\"b\"]}}. Match 2..6 clues to distinct prop ids in order. Target ids and order stay Host-only; hints must not expose them. Optional targetId/conceptId; challenge is required when mode is \"challenge\" and omitted in \"demo\"."
			}
		},
		output: {
			schema: {
				type: "object",
				additionalProperties: false,
				properties: {
					title: {
						type: "string",
						required: true
					},
					mode: {
						type: "string",
						required: true
					},
					spec: {
						type: "json",
						required: true
					}
				}
			},
			render: (_args, value) => [{
				type: "text",
				text: `Opened 3D lab: ${value.title} (${value.mode}).`
			}],
			presentationMeta: (_args, value) => ({
				kind: "study-3d-lab",
				title: value.title,
				mode: value.mode,
				spec: value.spec
			})
		},
		isConcurrencySafe: () => true,
		async execute(args) {
			let raw;
			try {
				raw = JSON.parse(args.specJson);
			} catch {
				throw new Error("specJson 必须是合法的 JSON");
			}
			const spec = study3dLabSpecSchema.parse(raw);
			if (args.mode === "challenge" && !spec.challenge) throw new Error("挑战模式必须提供 challenge");
			if (spec.engine === "cube-net") {
				validateCubeNet(spec.cells, spec.baseCellId);
				const challenge = spec.challenge;
				if (args.mode === "challenge" && challenge?.kind === "opposite-face") {
					if (!spec.cells.some((cell) => cell.id === challenge.targetCellId)) throw new Error("目标面不在展开图中");
					if (spec.cells.length !== 6) throw new Error("相对面挑战需要完整的六面展开图");
				}
				if (args.mode === "challenge" && challenge?.kind === "complete-net" && spec.cells.length !== 5) throw new Error("补全展开图挑战必须从五个面开始");
			} else if (spec.engine === "balance-scale") validateBalanceScale(spec);
			else if (spec.engine === "volume-container") validateVolumeContainer(spec);
			else if (spec.engine === "voxel-views") {
				const voxels = normalizeVoxels(spec.voxels, spec.gridSize);
				if (!voxels.length) throw new Error("参考积木不能为空");
				if ((spec.requireGravity || spec.challenge?.kind === "build-from-views" && Boolean(spec.challenge.requireGravity)) && !hasValidSupport(voxels)) throw new Error("开启 requireGravity 时参考积木不能悬空");
				if (args.mode === "challenge" && spec.challenge?.kind === "build-from-views") {
					if (spec.challenge.exactCount !== void 0 && spec.challenge.maxCount !== void 0 && spec.challenge.exactCount > spec.challenge.maxCount) throw new Error("exactCount 不能大于 maxCount");
					if (spec.challenge.exactCount !== void 0 && voxels.length !== spec.challenge.exactCount) throw new Error("参考积木数量必须符合 exactCount");
					if (spec.challenge.maxCount !== void 0 && voxels.length > spec.challenge.maxCount) throw new Error("参考积木数量不能超过 maxCount");
					computeVoxelViews(voxels, spec.gridSize);
				}
			}
			const title = args.title.trim().slice(0, 160);
			if (!title) throw new Error("标题不能为空");
			const meta = study3dLabMetaFrom({
				kind: "study-3d-lab",
				title,
				mode: args.mode,
				spec: publicLab3dSpec(spec, args.mode)
			});
			if (!meta) throw new Error("3D 实验规格无法生成客户端展示数据");
			return {
				title: meta.title,
				mode: meta.mode,
				spec: z.json().parse(JSON.parse(JSON.stringify(meta.spec)))
			};
		},
		presentCall: () => ({
			card: "generic",
			title: "3D 空间实验",
			kind: "other"
		}),
		presentResult(_args, result) {
			if (result.isError) return void 0;
			const meta = study3dLabMetaFrom(result.meta);
			return meta ? {
				card: "generic",
				title: `3D 空间实验 · ${meta.title}`
			} : void 0;
		}
	});
}
//#endregion
//#region lib/types/index.js
/** OpenMAIC tools and prompts with persistent textbook generation. */
var types_exports = /* @__PURE__ */ __exportAll({
	LAB3D_PROMPT_TEXT: () => LAB3D_PROMPT_TEXT,
	apply: () => apply$1,
	inject: () => inject$1,
	name: () => name$1
});
const name$1 = "dsh-openmaic";
const inject$1 = [
	"tools",
	"systemPrompt",
	"skills",
	"studentOpenmaic"
];
const GENERATE_PROMPT_TEXT = `## Generate OpenMAIC classroom (openmaic_generate)
For a selected textbook course, load the study skill. Share the classroom URL and any OpenMAIC warning.`;
const RENDER_PROMPT_TEXT = `## Render OpenMAIC teaching card (openmaic_render)
Use openmaic_render when a visual helps more than text: explaining a concept, giving a custom visual quiz, walking through an algorithm or a multi-step process, or showing a compact diagram. Write the card as an inline HTML fragment (markup + style + optional script, no <!doctype>/<html>/<head>/<body>) using base classes (\`card\`, \`btn\`, \`viz-grid\`, \`viz-row\`) and \`window.openmaicSubmitAnswer(question, answer, targetId)\` for learner answers, then pass it in \`fragment\` with a short \`title\`. For 1–5 standard sequential choice/fill/calculation questions with progressive local hints, prefer \`study_practice_pack\` to avoid rewriting HTML on every turn. Load the \`openmaic-render\` skill only when you need detailed styling or layout examples.`;
const PRACTICE_PACK_PROMPT_TEXT = `## Multi-step native practice pack (study_practice_pack)
Use \`study_practice_pack\` for 1–5 structured questions (choice, fill, calc) such as variant drills, quick textbook comprehension checks, or progressive fill-ins. Include non-spoiler \`hints\` (up to 3 levels) and objective \`acceptedAnswers\` when deterministic checking applies. The client reveals one item at a time, opens local hints instantly, checks objective answers immediately, and escalates misses or open questions back to you.`;
const WIDGET_PROMPT_TEXT = `## Render OpenMAIC interactive widget (openmaic_widget)
Use openmaic_widget when the user wants an interactive teaching widget: a simulation, a quiz or puzzle game, or a runnable code challenge. Load the openmaic-widget skill, pick a \`widgetType\` (simulation, game, or code), write the complete HTML document per the template, then call openmaic_widget with it in \`html\`. The code streams as you write it; the tool renders the finished document inline. Prefer it over openmaic_render for anything that should be genuinely interactive.`;
const SLIDE_PROMPT_TEXT = `## Render OpenMAIC slide (openmaic_slide)
Use openmaic_slide when the user wants a structured slide (a single PPT-style page) rendered inline. Load the openmaic-slide skill, write the slide JSON (PPTist-style Slide: viewportSize, viewportRatio, and an elements array of text/image/shape/chart/code/latex/table elements), then call openmaic_slide with it in \`slide\` and a short \`title\`. The tool renders it with OpenMAIC's official renderer, so charts, formulas, and code all render.`;
const EXPLAINER_PROMPT_TEXT = `## Render animated step-by-step explainer (study_explainer)
Use \`study_explainer\` when dynamic motion or progressive visual building makes a concept click (e.g. geometry cut-and-paste derivations, fraction partitioning, number-line jumps, carry/borrow steps, poem/story scene walkthroughs, or branching "why?" explanations). Load the \`study-explainer\` skill first, write a self-contained 1280×720 HyperFrames-compatible HTML composition with \`data-composition-id\`/\`data-start\`/\`data-duration\` scenes, a seekable \`window.__hfSeek(t)\` or \`window.__timelines\` animation, and a \`<script type="application/hyperframes-slideshow+json">\` manifest with progressive non-spoiler \`fragments\`, optional branching \`hotspots\`, and concise per-step \`narration\`, then call \`study_explainer\`.`;
/** Concise prompt for spatial, measurement and bilingual scene activities. */
const LAB3D_PROMPT_TEXT = `## Interactive 3D math lab (study_3d_lab)
Use \`study_3d_lab\` for cube-net folding and opposite faces, completing cube nets, voxel structures from front/left/top views, balance scales and equations, box volume and cone/cylinder pouring, or scene-diorama English read-aloud treasure hunts and Chinese poem/text imagery lighting in sequence. Use challenge mode for learner work and keep hints visual and non-spoiling.`;
const TEXT_OUTPUT = {
	schema: { type: "string" },
	render: (_args, value) => [{
		type: "text",
		text: String(value)
	}]
};
/** Register classroom generation and the upstream teaching tools in the study preset. */
function apply$1(ctx) {
	const provider = ctx.studentOpenmaic;
	ctx.effect(() => ctx.tools.register(defineTool({
		name: "openmaic_generate",
		description: "Generate an OpenMAIC classroom (an interactive AI lesson) from a teaching requirement and return a playable classroom URL. Show the full requirement for user confirmation before uploading materials and starting the job.",
		parameters: {
			requirement: {
				type: "string",
				required: true,
				description: "Teaching requirements, course language and scene design. The Host attaches the selected material."
			},
			blockId: {
				type: "string",
				required: true,
				description: "Course id from the textbook selection. Reuse it when retrying or resuming generation."
			}
		},
		output: TEXT_OUTPUT,
		timeoutMs: provider.maxWaitMs,
		isConcurrencySafe: () => true,
		execute: (args, execution) => generateClassroom(args, execution)
	})), "dsh-openmaic.generate");
	ctx.effect(() => ctx.tools.register(openmaicRenderTool()), "dsh-openmaic.render");
	ctx.effect(() => ctx.tools.register(openmaicWidgetTool()), "dsh-openmaic.widget");
	ctx.effect(() => ctx.tools.register(openmaicSlideTool()), "dsh-openmaic.slide");
	ctx.effect(() => ctx.tools.register(studyPracticePackTool()), "dsh-openmaic.practice-pack");
	ctx.effect(() => ctx.tools.register(studyExplainerTool()), "dsh-openmaic.explainer");
	ctx.effect(() => ctx.tools.register(study3dLabTool()), "dsh-openmaic.lab3d");
	ctx.effect(() => ctx.skills.registerProvider(() => openmaicSkillProvider), "dsh-openmaic.skill");
	ctx.effect(() => ctx.systemPrompt.section({
		name: "tool:dsh-openmaic",
		order: 117,
		text: GENERATE_PROMPT_TEXT
	}), "dsh-openmaic.generate-prompt");
	ctx.effect(() => ctx.systemPrompt.section({
		name: "tool:dsh-openmaic-render",
		order: 118,
		text: RENDER_PROMPT_TEXT
	}), "dsh-openmaic.render-prompt");
	ctx.effect(() => ctx.systemPrompt.section({
		name: "tool:dsh-openmaic-widget",
		order: 119,
		text: WIDGET_PROMPT_TEXT
	}), "dsh-openmaic.widget-prompt");
	ctx.effect(() => ctx.systemPrompt.section({
		name: "tool:dsh-openmaic-slide",
		order: 120,
		text: SLIDE_PROMPT_TEXT
	}), "dsh-openmaic.slide-prompt");
	ctx.effect(() => ctx.systemPrompt.section({
		name: "tool:dsh-study-practice-pack",
		order: 121,
		text: PRACTICE_PACK_PROMPT_TEXT
	}), "dsh-openmaic.practice-pack-prompt");
	ctx.effect(() => ctx.systemPrompt.section({
		name: "tool:dsh-study-explainer",
		order: 122,
		text: EXPLAINER_PROMPT_TEXT
	}), "dsh-openmaic.explainer-prompt");
	ctx.effect(() => ctx.systemPrompt.section({
		name: "tool:dsh-study-lab3d",
		order: 123,
		text: LAB3D_PROMPT_TEXT
	}), "dsh-openmaic.lab3d-prompt");
}
//#endregion
//#region lib/types/student/agent.js
const name = "student-agent";
const inject = [
	"skills",
	"tools",
	"systemPrompt"
];
/** Register domain Skills and tools for the preset lifetime.
* @param context - preset-scoped host services.
*/
function apply(context) {
	context.effect(() => context.skills.registerProvider(() => createStudySkillProvider()), "student: skills");
	context.systemPrompt.section({
		name: "student-panel",
		order: 45,
		text: [
			"You are a patient Socratic tutor for selected textbook passages, mistakes, notebooks, listening, recitation, role-play and writing. Start tutoring directly from the supplied material without wasting a turn loading openmaic-teach or openmaic-render unless you need detailed subject templates.",
			"Core tutoring contract: ask ONE small question at a time; never spoil answers early; give the smallest hint first; use only supplied verified material; never fabricate pronunciation, handwriting, essay scores or mastery percentages. For 1–5 structured choice/fill/calculation steps with progressive local hints, prefer study_practice_pack. For step-by-step animated visual derivations with voice narration, load study-explainer and call study_explainer. For custom visual aids use openmaic_render with window.openmaicSubmitAnswer(question, answer, targetId).",
			"For spatial geometry such as cube-net folding or building from three orthographic views, prefer study_3d_lab.",
			"Formative feedback: when a learner submission includes attemptId (本次作答身份) and inline allowed concepts/targets, call study_learning_feedback ONCE with outcome, hint, reason (and exact conceptId/targetId when applicable). Only call study_learning_feedback with attemptId alone to inspect older messages lacking inline scope. Audio-only attempts must record outcome=\"unknown\"; assisted attempts must never be marked hint=\"independent\".",
			"For a full selected classroom, load study and use openmaic_generate. The course list opens classrooms and reads official results."
		].join("\n")
	});
	registerCourseTool(context);
	registerLearningFeedback(context);
	context.plugin(types_exports);
}
//#endregion
export { apply, inject, name };
