/** Pure client-safe metadata schema and HyperFrames slideshow contract validator for `study_explainer`. */
import { z } from 'zod';
export const STUDY_EXPLAINER_TOOL_NAME = 'study_explainer';
export const EXPLAINER_ISLAND_TYPE = 'application/hyperframes-slideshow+json';
/** Percentage hit region inside the 16:9 stage for a branching hotspot. */
export const explainerHotspotRegionSchema = z.object({
    x: z.number().min(0).max(100),
    y: z.number().min(0).max(100),
    w: z.number().gt(0).max(100),
    h: z.number().gt(0).max(100),
}).strict();
/** Interactive hotspot jumping from a slide into a named branch sequence. */
export const explainerHotspotSchema = z.object({
    id: z.string().trim().min(1).max(80),
    label: z.string().trim().min(1).max(120),
    target: z.string().trim().min(1).max(80),
    region: explainerHotspotRegionSchema.optional(),
}).strict();
/** One slide entry in the HyperFrames slideshow JSON island. */
export const explainerSlideSchema = z.object({
    sceneId: z.string().trim().min(1).max(80),
    label: z.string().trim().max(120).optional(),
    notes: z.string().trim().max(800).optional(),
    narration: z.string().trim().max(600).optional(),
    fragments: z.array(z.number().finite().nonnegative()).max(20).optional(),
    fragmentNarrations: z.array(z.string().trim().max(600)).max(20).optional(),
    hotspots: z.array(explainerHotspotSchema).max(8).optional(),
    speakLanguage: z.enum(['zh', 'en', 'auto']).optional(),
}).strict();
/** Named branch sequence reachable from slide hotspots. */
export const explainerSequenceSchema = z.object({
    id: z.string().trim().min(1).max(80),
    label: z.string().trim().min(1).max(120),
    slides: z.array(explainerSlideSchema).min(1).max(12),
}).strict();
/** Validated HyperFrames slideshow manifest (`application/hyperframes-slideshow+json`). */
export const explainerManifestSchema = z.object({
    slides: z.array(explainerSlideSchema).min(1).max(24),
    slideSequences: z.array(explainerSequenceSchema).max(12).default([]),
}).strict();
/** Discovered `[data-composition-id]` scene metadata from the composition HTML. */
export const explainerSceneSchema = z.object({
    id: z.string().trim().min(1).max(80),
    start: z.number().finite().nonnegative(),
    duration: z.number().finite().positive(),
    label: z.string().trim().max(120).optional(),
}).strict();
/** Persisted meta payload for a rendered `study_explainer` card. */
export const explainerMetaSchema = z.object({
    kind: z.literal('study-explainer'),
    title: z.string().trim().min(1).max(160),
    html: z.string().min(1),
    width: z.number().int().min(320).max(3840),
    height: z.number().int().min(240).max(2160),
    duration: z.number().finite().positive(),
    scenes: z.array(explainerSceneSchema).min(1).max(40),
    manifest: explainerManifestSchema,
}).strict();
const DEFAULT_WIDTH = 1280;
const DEFAULT_HEIGHT = 720;
const TIME_EPSILON = 0.015;
const SLIDESHOW_ISLAND_RE = /<script\b[^>]*\btype\s*=\s*(?:"application\/hyperframes-slideshow\+json"|'application\/hyperframes-slideshow\+json')[^>]*>([\s\S]*?)<\/script>/iu;
function readAttr(tag, name) {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
    const match = new RegExp(`\\b${escaped}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'=<>` + '`]+))', 'iu').exec(tag);
    if (!match)
        return undefined;
    return match[1] ?? match[2] ?? match[3];
}
/** Extract HyperFrames `[data-composition-id][data-start][data-duration]` scenes and canvas dimensions from HTML.
 * @param html - Complete HyperFrames composition HTML.
 * @returns Discovered scenes, dimensions, and any static contract errors.
 */
export function extractScenesFromHtml(html) {
    const scenes = [];
    const errors = [];
    const seen = new Set();
    let width = DEFAULT_WIDTH;
    let height = DEFAULT_HEIGHT;
    let foundWidth = false;
    let foundHeight = false;
    const tagRe = /<[a-z][a-z0-9-]*\b[^>]*>/giu;
    let match;
    while ((match = tagRe.exec(html)) !== null) {
        const tag = match[0];
        if (!foundWidth) {
            const rawW = readAttr(tag, 'data-width');
            if (rawW !== undefined) {
                const parsed = Number(rawW);
                if (Number.isInteger(parsed) && parsed >= 320 && parsed <= 3840) {
                    width = parsed;
                    foundWidth = true;
                }
            }
        }
        if (!foundHeight) {
            const rawH = readAttr(tag, 'data-height');
            if (rawH !== undefined) {
                const parsed = Number(rawH);
                if (Number.isInteger(parsed) && parsed >= 240 && parsed <= 2160) {
                    height = parsed;
                    foundHeight = true;
                }
            }
        }
        const id = readAttr(tag, 'data-composition-id')?.trim();
        if (!id)
            continue;
        const rawStart = readAttr(tag, 'data-start');
        const rawDuration = readAttr(tag, 'data-duration');
        // Allow an outer root composition container without start/duration when child scenes carry them.
        if (rawStart === undefined && rawDuration === undefined)
            continue;
        const start = Number(rawStart);
        const duration = Number(rawDuration);
        if (!Number.isFinite(start) || start < 0) {
            errors.push(`Scene "${id}" has invalid data-start (${rawStart ?? 'missing'}).`);
            continue;
        }
        if (!Number.isFinite(duration) || duration <= 0) {
            errors.push(`Scene "${id}" has invalid data-duration (${rawDuration ?? 'missing'}).`);
            continue;
        }
        if (seen.has(id)) {
            errors.push(`Duplicate data-composition-id "${id}".`);
            continue;
        }
        seen.add(id);
        const label = readAttr(tag, 'data-label')?.trim();
        scenes.push({ id, start, duration, ...(label ? { label } : {}) });
    }
    return { scenes, width, height, errors };
}
/** Extract the raw JSON inside `<script type="application/hyperframes-slideshow+json">`, if present. */
export function extractSlideshowIsland(html) {
    const match = SLIDESHOW_ISLAND_RE.exec(html);
    if (!match)
        return { found: false };
    return { found: true, raw: match[1]?.trim() ?? '' };
}
/** Embed or replace the HyperFrames slideshow JSON island in a composition HTML document. */
export function upsertSlideshowIsland(html, manifest) {
    const safeJson = JSON.stringify(manifest, null, 2).replaceAll('<', '\\u003c');
    const island = `<script type="${EXPLAINER_ISLAND_TYPE}">\n${safeJson}\n</script>`;
    if (SLIDESHOW_ISLAND_RE.test(html)) {
        return html.replace(SLIDESHOW_ISLAND_RE, () => island);
    }
    const bodyOpen = /<body\b[^>]*>/iu.exec(html);
    if (bodyOpen) {
        const insertAt = bodyOpen.index + bodyOpen[0].length;
        return `${html.slice(0, insertAt)}\n${island}${html.slice(insertAt)}`;
    }
    return `${island}\n${html}`;
}
/** Validate a HyperFrames-compatible explainer document and manifest against static slideshow rules.
 * @param html - Complete composition HTML document.
 * @param manifestOverride - Optional pre-parsed manifest overriding/supplying the HTML island.
 * @returns Normalized HTML, scenes, validated manifest, dimensions, and total main-line duration.
 */
export function validateExplainerDocument(html, manifestOverride) {
    const trimmed = html.trim();
    if (!trimmed)
        throw new Error('study_explainer: html is required.');
    const { scenes, width, height, errors } = extractScenesFromHtml(trimmed);
    if (scenes.length === 0) {
        errors.push('Composition must declare at least one scene element with data-composition-id, data-start, and data-duration.');
    }
    const island = extractSlideshowIsland(trimmed);
    let rawManifest = manifestOverride;
    let shouldUpsertIsland = manifestOverride !== undefined;
    if (rawManifest === undefined) {
        if (island.found) {
            try {
                rawManifest = JSON.parse(island.raw || '{}');
            }
            catch (err) {
                errors.push(`Invalid JSON in <script type="${EXPLAINER_ISLAND_TYPE}">: ${err instanceof Error ? err.message : String(err)}`);
            }
        }
        else if (scenes.length > 0) {
            const sorted = [...scenes].sort((a, b) => a.start - b.start);
            rawManifest = {
                slides: sorted.map(scene => ({ sceneId: scene.id, ...(scene.label ? { label: scene.label } : {}) })),
                slideSequences: [],
            };
            shouldUpsertIsland = true;
        }
    }
    let manifest;
    if (rawManifest !== undefined) {
        const parsed = explainerManifestSchema.safeParse(rawManifest);
        if (!parsed.success) {
            for (const issue of parsed.error.issues) {
                const path = issue.path.length > 0 ? issue.path.join('.') : 'manifest';
                errors.push(`Slideshow manifest (${path}): ${issue.message}`);
            }
        }
        else {
            manifest = parsed.data;
        }
    }
    const sceneById = new Map(scenes.map(scene => [scene.id, scene]));
    if (manifest) {
        const sequenceIds = new Set();
        for (const seq of manifest.slideSequences) {
            if (sequenceIds.has(seq.id))
                errors.push(`Duplicate slideSequence id "${seq.id}".`);
            sequenceIds.add(seq.id);
        }
        const mainIds = new Set();
        const mainScenes = [];
        for (const slide of manifest.slides) {
            const scene = sceneById.get(slide.sceneId);
            if (!scene) {
                errors.push(`Main slide sceneId "${slide.sceneId}" does not match any data-composition-id in HTML.`);
                continue;
            }
            mainIds.add(slide.sceneId);
            mainScenes.push(scene);
            validateSlideFragments(slide, scene, errors);
            validateSlideHotspots(slide, sequenceIds, errors);
        }
        // Check main-line scenes do not overlap in timeline order.
        const sortedMain = [...mainScenes].sort((a, b) => a.start - b.start);
        for (let i = 1; i < sortedMain.length; i++) {
            const prev = sortedMain[i - 1];
            const curr = sortedMain[i];
            if (prev.start + prev.duration > curr.start + TIME_EPSILON) {
                errors.push(`Main-line scenes "${prev.id}" (ends ${prev.start + prev.duration}s) and "${curr.id}" (starts ${curr.start}s) overlap.`);
            }
        }
        for (const seq of manifest.slideSequences) {
            for (const slide of seq.slides) {
                const scene = sceneById.get(slide.sceneId);
                if (!scene) {
                    errors.push(`Branch "${seq.id}" slide sceneId "${slide.sceneId}" does not match any data-composition-id in HTML.`);
                    continue;
                }
                if (mainIds.has(slide.sceneId)) {
                    errors.push(`Branch scene "${slide.sceneId}" in sequence "${seq.id}" must not also appear in main slides.`);
                }
                validateSlideFragments(slide, scene, errors);
                validateSlideHotspots(slide, sequenceIds, errors);
            }
        }
    }
    if (errors.length > 0 || !manifest) {
        throw new Error(`study_explainer contract check failed:\n- ${errors.join('\n- ')}`);
    }
    const mainEndTimes = manifest.slides
        .map(slide => sceneById.get(slide.sceneId))
        .filter((scene) => scene !== undefined)
        .map(scene => scene.start + scene.duration);
    const duration = Math.max(...mainEndTimes, 0.1);
    const finalHtml = shouldUpsertIsland ? upsertSlideshowIsland(trimmed, manifest) : trimmed;
    return { html: finalHtml, width, height, duration, scenes, manifest };
}
function validateSlideFragments(slide, scene, errors) {
    if (!slide.fragments || slide.fragments.length === 0)
        return;
    const sceneEnd = scene.start + scene.duration;
    let prev = -Infinity;
    for (const t of slide.fragments) {
        if (t < scene.start - TIME_EPSILON || t > sceneEnd + TIME_EPSILON) {
            errors.push(`Fragment ${t}s in slide "${slide.sceneId}" is outside its scene range [${scene.start}, ${sceneEnd}].`);
        }
        if (t < prev - TIME_EPSILON) {
            errors.push(`Fragments in slide "${slide.sceneId}" must be sorted in ascending timeline order.`);
            break;
        }
        prev = t;
    }
}
function validateSlideHotspots(slide, sequenceIds, errors) {
    if (!slide.hotspots)
        return;
    const seen = new Set();
    for (const hotspot of slide.hotspots) {
        if (seen.has(hotspot.id))
            errors.push(`Duplicate hotspot id "${hotspot.id}" in slide "${slide.sceneId}".`);
        seen.add(hotspot.id);
        if (!sequenceIds.has(hotspot.target)) {
            errors.push(`Hotspot "${hotspot.id}" in slide "${slide.sceneId}" targets unknown slideSequence "${hotspot.target}".`);
        }
    }
}
/** Build ordered step hold points for either the main slide deck or a hotspot branch sequence.
 * @param scenes - Discovered scenes in the composition.
 * @param slides - Slide entries for the active track.
 * @returns Flattened step list with transition ranges, narration text, and hotspots.
 */
export function buildExplainerSteps(scenes, slides) {
    const sceneById = new Map(scenes.map(scene => [scene.id, scene]));
    const steps = [];
    slides.forEach((slide, slideIndex) => {
        const scene = sceneById.get(slide.sceneId);
        if (!scene)
            return;
        const sceneStart = scene.start;
        const sceneEnd = scene.start + scene.duration;
        const label = slide.label ?? scene.label ?? scene.id;
        const hotspots = slide.hotspots ?? [];
        const notes = slide.notes ?? '';
        const speakLanguage = slide.speakLanguage ?? 'auto';
        const fragments = slide.fragments && slide.fragments.length > 0 ? slide.fragments : undefined;
        if (!fragments) {
            steps.push({
                index: steps.length,
                sceneId: scene.id,
                slideIndex,
                fragmentIndex: 0,
                label,
                fromTime: sceneStart,
                time: sceneEnd,
                sceneStart,
                sceneEnd,
                narration: slide.narration ?? slide.fragmentNarrations?.[0] ?? '',
                notes,
                speakLanguage,
                hotspots,
            });
            return;
        }
        fragments.forEach((t, fragmentIndex) => {
            const clamped = Math.max(sceneStart, Math.min(sceneEnd, t));
            const fromTime = fragmentIndex === 0 ? sceneStart : Math.max(sceneStart, Math.min(sceneEnd, fragments[fragmentIndex - 1]));
            const narration = slide.fragmentNarrations?.[fragmentIndex] ?? (fragmentIndex === 0 ? slide.narration ?? '' : '');
            steps.push({
                index: steps.length,
                sceneId: scene.id,
                slideIndex,
                fragmentIndex,
                label,
                fromTime,
                time: clamped,
                sceneStart,
                sceneEnd,
                narration,
                notes,
                speakLanguage,
                hotspots,
            });
        });
    });
    return steps;
}
/** Extract a validated explainer meta block from persisted tool result meta.
 * @param meta - Unknown persisted meta object.
 * @returns Parsed ExplainerMeta or undefined when absent/invalid.
 */
export function explainerMetaFrom(meta) {
    const parsed = explainerMetaSchema.safeParse(meta);
    return parsed.success ? parsed.data : undefined;
}
//# sourceMappingURL=explainer-meta.js.map