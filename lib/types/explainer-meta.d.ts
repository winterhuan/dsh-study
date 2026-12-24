/** Pure client-safe metadata schema and HyperFrames slideshow contract validator for `study_explainer`. */
import { z } from 'zod';
/** Wire name of the `study_explainer` tool. */
export declare const STUDY_EXPLAINER_TOOL_NAME = "study_explainer";
/** Script MIME type of the embedded HyperFrames slideshow JSON manifest. */
export declare const EXPLAINER_ISLAND_TYPE = "application/hyperframes-slideshow+json";
/** Percentage hit region inside the 16:9 stage for a branching hotspot. */
export declare const explainerHotspotRegionSchema: z.ZodObject<{
    x: z.ZodNumber;
    y: z.ZodNumber;
    w: z.ZodNumber;
    h: z.ZodNumber;
}, z.core.$strict>;
/** Interactive hotspot jumping from a slide into a named branch sequence. */
export declare const explainerHotspotSchema: z.ZodObject<{
    id: z.ZodString;
    label: z.ZodString;
    target: z.ZodString;
    region: z.ZodOptional<z.ZodObject<{
        x: z.ZodNumber;
        y: z.ZodNumber;
        w: z.ZodNumber;
        h: z.ZodNumber;
    }, z.core.$strict>>;
}, z.core.$strict>;
/** One slide entry in the HyperFrames slideshow JSON island. */
export declare const explainerSlideSchema: z.ZodObject<{
    sceneId: z.ZodString;
    label: z.ZodOptional<z.ZodString>;
    notes: z.ZodOptional<z.ZodString>;
    narration: z.ZodOptional<z.ZodString>;
    fragments: z.ZodOptional<z.ZodArray<z.ZodNumber>>;
    fragmentNarrations: z.ZodOptional<z.ZodArray<z.ZodString>>;
    hotspots: z.ZodOptional<z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        label: z.ZodString;
        target: z.ZodString;
        region: z.ZodOptional<z.ZodObject<{
            x: z.ZodNumber;
            y: z.ZodNumber;
            w: z.ZodNumber;
            h: z.ZodNumber;
        }, z.core.$strict>>;
    }, z.core.$strict>>>;
    speakLanguage: z.ZodOptional<z.ZodEnum<{
        auto: "auto";
        zh: "zh";
        en: "en";
    }>>;
}, z.core.$strict>;
/** Named branch sequence reachable from slide hotspots. */
export declare const explainerSequenceSchema: z.ZodObject<{
    id: z.ZodString;
    label: z.ZodString;
    slides: z.ZodArray<z.ZodObject<{
        sceneId: z.ZodString;
        label: z.ZodOptional<z.ZodString>;
        notes: z.ZodOptional<z.ZodString>;
        narration: z.ZodOptional<z.ZodString>;
        fragments: z.ZodOptional<z.ZodArray<z.ZodNumber>>;
        fragmentNarrations: z.ZodOptional<z.ZodArray<z.ZodString>>;
        hotspots: z.ZodOptional<z.ZodArray<z.ZodObject<{
            id: z.ZodString;
            label: z.ZodString;
            target: z.ZodString;
            region: z.ZodOptional<z.ZodObject<{
                x: z.ZodNumber;
                y: z.ZodNumber;
                w: z.ZodNumber;
                h: z.ZodNumber;
            }, z.core.$strict>>;
        }, z.core.$strict>>>;
        speakLanguage: z.ZodOptional<z.ZodEnum<{
            auto: "auto";
            zh: "zh";
            en: "en";
        }>>;
    }, z.core.$strict>>;
}, z.core.$strict>;
/** Validated HyperFrames slideshow manifest (`application/hyperframes-slideshow+json`). */
export declare const explainerManifestSchema: z.ZodObject<{
    slides: z.ZodArray<z.ZodObject<{
        sceneId: z.ZodString;
        label: z.ZodOptional<z.ZodString>;
        notes: z.ZodOptional<z.ZodString>;
        narration: z.ZodOptional<z.ZodString>;
        fragments: z.ZodOptional<z.ZodArray<z.ZodNumber>>;
        fragmentNarrations: z.ZodOptional<z.ZodArray<z.ZodString>>;
        hotspots: z.ZodOptional<z.ZodArray<z.ZodObject<{
            id: z.ZodString;
            label: z.ZodString;
            target: z.ZodString;
            region: z.ZodOptional<z.ZodObject<{
                x: z.ZodNumber;
                y: z.ZodNumber;
                w: z.ZodNumber;
                h: z.ZodNumber;
            }, z.core.$strict>>;
        }, z.core.$strict>>>;
        speakLanguage: z.ZodOptional<z.ZodEnum<{
            auto: "auto";
            zh: "zh";
            en: "en";
        }>>;
    }, z.core.$strict>>;
    slideSequences: z.ZodDefault<z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        label: z.ZodString;
        slides: z.ZodArray<z.ZodObject<{
            sceneId: z.ZodString;
            label: z.ZodOptional<z.ZodString>;
            notes: z.ZodOptional<z.ZodString>;
            narration: z.ZodOptional<z.ZodString>;
            fragments: z.ZodOptional<z.ZodArray<z.ZodNumber>>;
            fragmentNarrations: z.ZodOptional<z.ZodArray<z.ZodString>>;
            hotspots: z.ZodOptional<z.ZodArray<z.ZodObject<{
                id: z.ZodString;
                label: z.ZodString;
                target: z.ZodString;
                region: z.ZodOptional<z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                    w: z.ZodNumber;
                    h: z.ZodNumber;
                }, z.core.$strict>>;
            }, z.core.$strict>>>;
            speakLanguage: z.ZodOptional<z.ZodEnum<{
                auto: "auto";
                zh: "zh";
                en: "en";
            }>>;
        }, z.core.$strict>>;
    }, z.core.$strict>>>;
}, z.core.$strict>;
/** Discovered `[data-composition-id]` scene metadata from the composition HTML. */
export declare const explainerSceneSchema: z.ZodObject<{
    id: z.ZodString;
    start: z.ZodNumber;
    duration: z.ZodNumber;
    label: z.ZodOptional<z.ZodString>;
}, z.core.$strict>;
/** Persisted meta payload for a rendered `study_explainer` card. */
export declare const explainerMetaSchema: z.ZodObject<{
    kind: z.ZodLiteral<"study-explainer">;
    title: z.ZodString;
    html: z.ZodString;
    width: z.ZodNumber;
    height: z.ZodNumber;
    duration: z.ZodNumber;
    scenes: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        start: z.ZodNumber;
        duration: z.ZodNumber;
        label: z.ZodOptional<z.ZodString>;
    }, z.core.$strict>>;
    manifest: z.ZodObject<{
        slides: z.ZodArray<z.ZodObject<{
            sceneId: z.ZodString;
            label: z.ZodOptional<z.ZodString>;
            notes: z.ZodOptional<z.ZodString>;
            narration: z.ZodOptional<z.ZodString>;
            fragments: z.ZodOptional<z.ZodArray<z.ZodNumber>>;
            fragmentNarrations: z.ZodOptional<z.ZodArray<z.ZodString>>;
            hotspots: z.ZodOptional<z.ZodArray<z.ZodObject<{
                id: z.ZodString;
                label: z.ZodString;
                target: z.ZodString;
                region: z.ZodOptional<z.ZodObject<{
                    x: z.ZodNumber;
                    y: z.ZodNumber;
                    w: z.ZodNumber;
                    h: z.ZodNumber;
                }, z.core.$strict>>;
            }, z.core.$strict>>>;
            speakLanguage: z.ZodOptional<z.ZodEnum<{
                auto: "auto";
                zh: "zh";
                en: "en";
            }>>;
        }, z.core.$strict>>;
        slideSequences: z.ZodDefault<z.ZodArray<z.ZodObject<{
            id: z.ZodString;
            label: z.ZodString;
            slides: z.ZodArray<z.ZodObject<{
                sceneId: z.ZodString;
                label: z.ZodOptional<z.ZodString>;
                notes: z.ZodOptional<z.ZodString>;
                narration: z.ZodOptional<z.ZodString>;
                fragments: z.ZodOptional<z.ZodArray<z.ZodNumber>>;
                fragmentNarrations: z.ZodOptional<z.ZodArray<z.ZodString>>;
                hotspots: z.ZodOptional<z.ZodArray<z.ZodObject<{
                    id: z.ZodString;
                    label: z.ZodString;
                    target: z.ZodString;
                    region: z.ZodOptional<z.ZodObject<{
                        x: z.ZodNumber;
                        y: z.ZodNumber;
                        w: z.ZodNumber;
                        h: z.ZodNumber;
                    }, z.core.$strict>>;
                }, z.core.$strict>>>;
                speakLanguage: z.ZodOptional<z.ZodEnum<{
                    auto: "auto";
                    zh: "zh";
                    en: "en";
                }>>;
            }, z.core.$strict>>;
        }, z.core.$strict>>>;
    }, z.core.$strict>;
}, z.core.$strict>;
/** Percentage hit region inside the explainer stage. */
export type ExplainerHotspotRegion = z.infer<typeof explainerHotspotRegionSchema>;
/** Interactive hotspot jumping into a named branch sequence. */
export type ExplainerHotspot = z.infer<typeof explainerHotspotSchema>;
/** One slide entry in the slideshow manifest. */
export type ExplainerSlide = z.infer<typeof explainerSlideSchema>;
/** Named branch sequence in the slideshow manifest. */
export type ExplainerSequence = z.infer<typeof explainerSequenceSchema>;
/** Validated HyperFrames slideshow manifest. */
export type ExplainerManifest = z.infer<typeof explainerManifestSchema>;
/** Discovered scene timing metadata from composition HTML. */
export type ExplainerScene = z.infer<typeof explainerSceneSchema>;
/** Persisted tool metadata for `study_explainer`. */
export type ExplainerMeta = z.infer<typeof explainerMetaSchema>;
/** One resolved hold step along the active slideshow track (main line or hotspot branch). */
export interface ExplainerStep {
    index: number;
    sceneId: string;
    slideIndex: number;
    fragmentIndex: number;
    label: string;
    fromTime: number;
    time: number;
    sceneStart: number;
    sceneEnd: number;
    narration: string;
    notes: string;
    speakLanguage: 'zh' | 'en' | 'auto';
    hotspots: readonly ExplainerHotspot[];
}
/**
 * Extract HyperFrames `[data-composition-id][data-start][data-duration]` scenes and canvas dimensions from HTML.
 * @param html - Complete HyperFrames composition HTML.
 * @returns Discovered scenes, dimensions, and any static contract errors.
 */
export declare function extractScenesFromHtml(html: string): {
    scenes: ExplainerScene[];
    width: number;
    height: number;
    errors: string[];
};
/**
 * Extract the raw JSON inside `<script type="application/hyperframes-slideshow+json">`, if present.
 * @param html - Composition HTML document.
 * @returns Discovery flag and trimmed JSON text when found.
 */
export declare function extractSlideshowIsland(html: string): {
    found: boolean;
    raw?: string;
};
/**
 * Embed or replace the HyperFrames slideshow JSON island in a composition HTML document.
 * @param html - Composition HTML document.
 * @param manifest - Validated slideshow manifest to serialize.
 * @returns HTML document containing the serialized slideshow island.
 */
export declare function upsertSlideshowIsland(html: string, manifest: ExplainerManifest): string;
/**
 * Validate a HyperFrames-compatible explainer document and manifest against static slideshow rules.
 * @param html - Complete composition HTML document.
 * @param manifestOverride - Optional pre-parsed manifest overriding/supplying the HTML island.
 * @returns Normalized HTML, scenes, validated manifest, dimensions, and total main-line duration.
 */
export declare function validateExplainerDocument(html: string, manifestOverride?: unknown): {
    html: string;
    width: number;
    height: number;
    duration: number;
    scenes: ExplainerScene[];
    manifest: ExplainerManifest;
};
/**
 * Build ordered step hold points for either the main slide deck or a hotspot branch sequence.
 * @param scenes - Discovered scenes in the composition.
 * @param slides - Slide entries for the active track.
 * @returns Flattened step list with transition ranges, narration text, and hotspots.
 */
export declare function buildExplainerSteps(scenes: readonly ExplainerScene[], slides: readonly ExplainerSlide[]): ExplainerStep[];
/**
 * Extract a validated explainer meta block from persisted tool result meta.
 * @param meta - Unknown persisted meta object.
 * @returns Parsed ExplainerMeta or undefined when absent/invalid.
 */
export declare function explainerMetaFrom(meta: unknown): ExplainerMeta | undefined;
//# sourceMappingURL=explainer-meta.d.ts.map