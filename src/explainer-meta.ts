/** Pure client-safe metadata schema and HyperFrames slideshow contract validator for `study_explainer`. */
import { z } from 'zod'

/** Wire name of the `study_explainer` tool. */
export const STUDY_EXPLAINER_TOOL_NAME = 'study_explainer'
/** Script MIME type of the embedded HyperFrames slideshow JSON manifest. */
export const EXPLAINER_ISLAND_TYPE = 'application/hyperframes-slideshow+json'

/** Percentage hit region inside the 16:9 stage for a branching hotspot. */
export const explainerHotspotRegionSchema = z.object({
  x: z.number().min(0).max(100),
  y: z.number().min(0).max(100),
  w: z.number().gt(0).max(100),
  h: z.number().gt(0).max(100),
}).strict()

/** Interactive hotspot jumping from a slide into a named branch sequence. */
export const explainerHotspotSchema = z.object({
  id: z.string().trim().min(1).max(80),
  label: z.string().trim().min(1).max(120),
  target: z.string().trim().min(1).max(80),
  region: explainerHotspotRegionSchema.optional(),
}).strict()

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
}).strict()

/** Named branch sequence reachable from slide hotspots. */
export const explainerSequenceSchema = z.object({
  id: z.string().trim().min(1).max(80),
  label: z.string().trim().min(1).max(120),
  slides: z.array(explainerSlideSchema).min(1).max(12),
}).strict()

/** Validated HyperFrames slideshow manifest (`application/hyperframes-slideshow+json`). */
export const explainerManifestSchema = z.object({
  slides: z.array(explainerSlideSchema).min(1).max(24),
  slideSequences: z.array(explainerSequenceSchema).max(12).default([]),
}).strict()

/** Discovered `[data-composition-id]` scene metadata from the composition HTML. */
export const explainerSceneSchema = z.object({
  id: z.string().trim().min(1).max(80),
  start: z.number().finite().nonnegative(),
  duration: z.number().finite().positive(),
  label: z.string().trim().max(120).optional(),
}).strict()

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
}).strict()

/** Percentage hit region inside the explainer stage. */
export type ExplainerHotspotRegion = z.infer<typeof explainerHotspotRegionSchema>
/** Interactive hotspot jumping into a named branch sequence. */
export type ExplainerHotspot = z.infer<typeof explainerHotspotSchema>
/** One slide entry in the slideshow manifest. */
export type ExplainerSlide = z.infer<typeof explainerSlideSchema>
/** Named branch sequence in the slideshow manifest. */
export type ExplainerSequence = z.infer<typeof explainerSequenceSchema>
/** Validated HyperFrames slideshow manifest. */
export type ExplainerManifest = z.infer<typeof explainerManifestSchema>
/** Discovered scene timing metadata from composition HTML. */
export type ExplainerScene = z.infer<typeof explainerSceneSchema>
/** Persisted tool metadata for `study_explainer`. */
export type ExplainerMeta = z.infer<typeof explainerMetaSchema>

/** One resolved hold step along the active slideshow track (main line or hotspot branch). */
export interface ExplainerStep {
  index: number
  sceneId: string
  slideIndex: number
  fragmentIndex: number
  label: string
  fromTime: number
  time: number
  sceneStart: number
  sceneEnd: number
  narration: string
  notes: string
  speakLanguage: 'zh' | 'en' | 'auto'
  hotspots: readonly ExplainerHotspot[]
}

const DEFAULT_WIDTH = 1280
const DEFAULT_HEIGHT = 720
const TIME_EPSILON = 0.015
const SLIDESHOW_ISLAND_RE = /<script\b[^>]*\btype\s*=\s*(?:"application\/hyperframes-slideshow\+json"|'application\/hyperframes-slideshow\+json')[^>]*>([\s\S]*?)<\/script>/iu

function readAttr(tag: string, name: string): string | undefined {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')
  const match = new RegExp(`\\b${escaped}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'=<>` + '`]+))', 'iu').exec(tag)
  return match ? match[1] ?? match[2] ?? match[3] : undefined
}

function parseDimAttr(tag: string, attr: string, min: number, max: number): number | undefined {
  const raw = readAttr(tag, attr)
  if (raw === undefined) return undefined
  const parsed = Number(raw)
  return Number.isInteger(parsed) && parsed >= min && parsed <= max ? parsed : undefined
}

/**
 * Extract HyperFrames `[data-composition-id][data-start][data-duration]` scenes and canvas dimensions from HTML.
 * @param html - Complete HyperFrames composition HTML.
 * @returns Discovered scenes, dimensions, and any static contract errors.
 */
export function extractScenesFromHtml(html: string): { scenes: ExplainerScene[]; width: number; height: number; errors: string[] } {
  const scenes: ExplainerScene[] = []
  const errors: string[] = []
  const seen = new Set<string>()
  let width: number | undefined
  let height: number | undefined

  const tagRe = /<[a-z][a-z0-9-]*\b[^>]*>/giu
  let match: RegExpExecArray | null
  while ((match = tagRe.exec(html)) !== null) {
    const tag = match[0]
    if (width === undefined) width = parseDimAttr(tag, 'data-width', 320, 3840)
    if (height === undefined) height = parseDimAttr(tag, 'data-height', 240, 2160)
    const id = readAttr(tag, 'data-composition-id')?.trim()
    if (!id) continue
    const rawStart = readAttr(tag, 'data-start')
    const rawDuration = readAttr(tag, 'data-duration')
    if (rawStart === undefined && rawDuration === undefined) continue
    const start = Number(rawStart)
    const duration = Number(rawDuration)
    if (!Number.isFinite(start) || start < 0) { errors.push(`Scene "${id}" has invalid data-start (${rawStart ?? 'missing'}).`); continue }
    if (!Number.isFinite(duration) || duration <= 0) { errors.push(`Scene "${id}" has invalid data-duration (${rawDuration ?? 'missing'}).`); continue }
    if (seen.has(id)) { errors.push(`Duplicate data-composition-id "${id}".`); continue }
    seen.add(id)
    const label = readAttr(tag, 'data-label')?.trim()
    scenes.push({ id, start, duration, ...(label ? { label } : {}) })
  }
  return { scenes, width: width ?? DEFAULT_WIDTH, height: height ?? DEFAULT_HEIGHT, errors }
}

/**
 * Extract the raw JSON inside `<script type="application/hyperframes-slideshow+json">`, if present.
 * @param html - Composition HTML document.
 * @returns Discovery flag and trimmed JSON text when found.
 */
export function extractSlideshowIsland(html: string): { found: boolean; raw?: string } {
  const match = SLIDESHOW_ISLAND_RE.exec(html)
  return match ? { found: true, raw: match[1]?.trim() ?? '' } : { found: false }
}

/**
 * Embed or replace the HyperFrames slideshow JSON island in a composition HTML document.
 * @param html - Composition HTML document.
 * @param manifest - Validated slideshow manifest to serialize.
 * @returns HTML document containing the serialized slideshow island.
 */
export function upsertSlideshowIsland(html: string, manifest: ExplainerManifest): string {
  const safeJson = JSON.stringify(manifest, null, 2).replaceAll('<', '\\u003c')
  const island = `<script type="${EXPLAINER_ISLAND_TYPE}">\n${safeJson}\n</script>`
  if (SLIDESHOW_ISLAND_RE.test(html)) return html.replace(SLIDESHOW_ISLAND_RE, () => island)
  const bodyOpen = /<body\b[^>]*>/iu.exec(html)
  if (!bodyOpen) return `${island}\n${html}`
  const insertAt = bodyOpen.index + bodyOpen[0].length
  return `${html.slice(0, insertAt)}\n${island}${html.slice(insertAt)}`
}

function validateSlideFragments(slide: ExplainerSlide, scene: ExplainerScene, errors: string[]): void {
  if (!slide.fragments?.length) return
  const sceneEnd = scene.start + scene.duration
  let prev = -Infinity
  for (const t of slide.fragments) {
    if (t < scene.start - TIME_EPSILON || t > sceneEnd + TIME_EPSILON) {
      errors.push(`Fragment ${t}s in slide "${slide.sceneId}" is outside its scene range [${scene.start}, ${sceneEnd}].`)
    }
    if (t < prev - TIME_EPSILON) {
      errors.push(`Fragments in slide "${slide.sceneId}" must be sorted in ascending timeline order.`)
      break
    }
    prev = t
  }
}

function validateSlideHotspots(slide: ExplainerSlide, sequenceIds: ReadonlySet<string>, errors: string[]): void {
  if (!slide.hotspots) return
  const seen = new Set<string>()
  for (const hotspot of slide.hotspots) {
    if (seen.has(hotspot.id)) errors.push(`Duplicate hotspot id "${hotspot.id}" in slide "${slide.sceneId}".`)
    seen.add(hotspot.id)
    if (!sequenceIds.has(hotspot.target)) {
      errors.push(`Hotspot "${hotspot.id}" in slide "${slide.sceneId}" targets unknown slideSequence "${hotspot.target}".`)
    }
  }
}

/**
 * Validate a HyperFrames-compatible explainer document and manifest against static slideshow rules.
 * @param html - Complete composition HTML document.
 * @param manifestOverride - Optional pre-parsed manifest overriding/supplying the HTML island.
 * @returns Normalized HTML, scenes, validated manifest, dimensions, and total main-line duration.
 */
export function validateExplainerDocument(html: string, manifestOverride?: unknown): {
  html: string
  width: number
  height: number
  duration: number
  scenes: ExplainerScene[]
  manifest: ExplainerManifest
} {
  const trimmed = html.trim()
  if (!trimmed) throw new Error('study_explainer: html is required.')
  const { scenes, width, height, errors } = extractScenesFromHtml(trimmed)
  if (scenes.length === 0) {
    errors.push('Composition must declare at least one scene element with data-composition-id, data-start, and data-duration.')
  }

  const island = extractSlideshowIsland(trimmed)
  let rawManifest: unknown = manifestOverride
  let shouldUpsertIsland = manifestOverride !== undefined
  if (rawManifest === undefined) {
    if (island.found) {
      try { rawManifest = JSON.parse(island.raw || '{}') }
      catch (err) { errors.push(`Invalid JSON in <script type="${EXPLAINER_ISLAND_TYPE}">: ${err instanceof Error ? err.message : String(err)}`) }
    } else if (scenes.length > 0) {
      const sorted = [...scenes].sort((a, b) => a.start - b.start)
      rawManifest = { slides: sorted.map(scene => ({ sceneId: scene.id, ...(scene.label ? { label: scene.label } : {}) })), slideSequences: [] }
      shouldUpsertIsland = true
    }
  }

  let manifest: ExplainerManifest | undefined
  if (rawManifest !== undefined) {
    const parsed = explainerManifestSchema.safeParse(rawManifest)
    if (parsed.success) manifest = parsed.data
    else for (const issue of parsed.error.issues) {
      errors.push(`Slideshow manifest (${issue.path.length > 0 ? issue.path.join('.') : 'manifest'}): ${issue.message}`)
    }
  }

  const sceneById = new Map(scenes.map(scene => [scene.id, scene]))
  if (manifest) {
    const sequenceIds = new Set<string>()
    for (const seq of manifest.slideSequences) {
      if (sequenceIds.has(seq.id)) errors.push(`Duplicate slideSequence id "${seq.id}".`)
      sequenceIds.add(seq.id)
    }

    const mainIds = new Set<string>()
    const mainScenes: ExplainerScene[] = []
    const validateSlides = (slides: readonly ExplainerSlide[], branchId?: string) => {
      for (const slide of slides) {
        const scene = sceneById.get(slide.sceneId)
        if (!scene) {
          errors.push(`${branchId ? `Branch "${branchId}" slide` : 'Main slide'} sceneId "${slide.sceneId}" does not match any data-composition-id in HTML.`)
          continue
        }
        if (branchId) {
          if (mainIds.has(slide.sceneId)) errors.push(`Branch scene "${slide.sceneId}" in sequence "${branchId}" must not also appear in main slides.`)
        } else {
          mainIds.add(slide.sceneId)
          mainScenes.push(scene)
        }
        validateSlideFragments(slide, scene, errors)
        validateSlideHotspots(slide, sequenceIds, errors)
      }
    }

    validateSlides(manifest.slides)
    const sortedMain = [...mainScenes].sort((a, b) => a.start - b.start)
    for (let i = 1; i < sortedMain.length; i++) {
      const prev = sortedMain[i - 1]!
      const curr = sortedMain[i]!
      if (prev.start + prev.duration > curr.start + TIME_EPSILON) {
        errors.push(`Main-line scenes "${prev.id}" (ends ${prev.start + prev.duration}s) and "${curr.id}" (starts ${curr.start}s) overlap.`)
      }
    }
    for (const seq of manifest.slideSequences) validateSlides(seq.slides, seq.id)
  }

  if (errors.length > 0 || !manifest) {
    throw new Error(`study_explainer contract check failed:\n- ${errors.join('\n- ')}`)
  }

  const mainEndTimes = manifest.slides
    .map(slide => sceneById.get(slide.sceneId))
    .filter((scene): scene is ExplainerScene => scene !== undefined)
    .map(scene => scene.start + scene.duration)
  const duration = Math.max(...mainEndTimes, 0.1)
  return { html: shouldUpsertIsland ? upsertSlideshowIsland(trimmed, manifest) : trimmed, width, height, duration, scenes, manifest }
}

/**
 * Build ordered step hold points for either the main slide deck or a hotspot branch sequence.
 * @param scenes - Discovered scenes in the composition.
 * @param slides - Slide entries for the active track.
 * @returns Flattened step list with transition ranges, narration text, and hotspots.
 */
export function buildExplainerSteps(scenes: readonly ExplainerScene[], slides: readonly ExplainerSlide[]): ExplainerStep[] {
  const sceneById = new Map(scenes.map(scene => [scene.id, scene]))
  const steps: ExplainerStep[] = []
  slides.forEach((slide, slideIndex) => {
    const scene = sceneById.get(slide.sceneId)
    if (!scene) return
    const sceneStart = scene.start
    const sceneEnd = scene.start + scene.duration
    const label = slide.label ?? scene.label ?? scene.id
    const hotspots = slide.hotspots ?? []
    const notes = slide.notes ?? ''
    const speakLanguage = slide.speakLanguage ?? 'auto'
    const hasFragments = Boolean(slide.fragments?.length)
    const points = hasFragments ? slide.fragments! : [sceneEnd]

    points.forEach((t, fragmentIndex) => {
      const clamp = (value: number) => Math.max(sceneStart, Math.min(sceneEnd, value))
      const fromTime = fragmentIndex === 0 ? sceneStart : clamp(points[fragmentIndex - 1]!)
      const narration = hasFragments
        ? slide.fragmentNarrations?.[fragmentIndex] ?? (fragmentIndex === 0 ? slide.narration ?? '' : '')
        : slide.narration ?? slide.fragmentNarrations?.[0] ?? ''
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
        hotspots,
      })
    })
  })
  return steps
}

/**
 * Extract a validated explainer meta block from persisted tool result meta.
 * @param meta - Unknown persisted meta object.
 * @returns Parsed ExplainerMeta or undefined when absent/invalid.
 */
export function explainerMetaFrom(meta: unknown): ExplainerMeta | undefined {
  const parsed = explainerMetaSchema.safeParse(meta)
  return parsed.success ? parsed.data : undefined
}
