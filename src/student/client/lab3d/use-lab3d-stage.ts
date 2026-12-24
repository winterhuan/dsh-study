/** Shared WebGL stage hook, orbit camera framing and canvas label textures for lab3d scenes. */
import { useEffect, useRef, type DependencyList, type RefObject } from 'react'
import { CanvasTexture, PerspectiveCamera, Scene } from 'three'
import { addToyLighting, createResourceCollector, type ToyResourceCollector } from '../scene3d/materials.ts'
import { attachOrbitPointer, mountSceneStage, probeWebGLSupport, type OrbitState, type SceneStageFrame } from '../scene3d/stage.ts'

/** Setup context provided to a lab3d scene builder inside {@link useLab3dStage}. */
export interface Lab3dStageContext { scene: Scene; camera: PerspectiveCamera; resources: ToyResourceCollector }

/** Frame and tap hooks returned by a lab3d scene builder. */
export interface Lab3dStageHooks { onFrame: (frame: SceneStageFrame) => void; onTap?: (ndcX: number, ndcY: number) => void }

/** Configuration for {@link useLab3dStage}. */
export interface UseLab3dStageOptions {
  container: RefObject<HTMLDivElement | null>
  active3d: boolean
  far?: number
  disposeOnSnapshot?: boolean
  onContextLost: () => void
  onCaptureSnapshot?: ((capture: (() => string | undefined) | undefined) => void) | undefined
  build: (ctx: Lab3dStageContext) => Lab3dStageHooks
}

/**
 * Mount and manage a Three.js WebGL stage for a lab3d scene with orbit pointer controls,
 * snapshot capture registration, automatic resource disposal and context-loss fallback.
 * @param options - Stage container, lifecycle callbacks and scene builder.
 * @param deps - Additional React dependencies that require rebuilding the 3D scene.
 */
export function useLab3dStage(options: UseLab3dStageOptions, deps: DependencyList): void {
  const latest = useRef(options)
  latest.current = options
  const { container, active3d } = options

  useEffect(() => {
    const host = container.current
    if (!active3d || !host) return
    if (!probeWebGLSupport()) { latest.current.onContextLost(); return }

    const resources = createResourceCollector()
    const scene = new Scene()
    addToyLighting(scene)
    const camera = new PerspectiveCamera(38, 1, 0.1, latest.current.far ?? 100)
    const hooks = latest.current.build({ scene, camera, resources })

    let detach = () => {}
    let stage: ReturnType<typeof mountSceneStage> | undefined
    const dispose = () => { detach(); resources.dispose() }
    try {
      stage = mountSceneStage(host, {
        scene, camera, onFrame: hooks.onFrame, onContextLost: () => latest.current.onContextLost(), dispose,
      })
      const mounted = stage
      detach = attachOrbitPointer(host, mounted.orbit, hooks.onTap ? { onTap: hooks.onTap } : {})
      const disposeOnSnapshot = latest.current.disposeOnSnapshot ?? true
      latest.current.onCaptureSnapshot?.(() => {
        const png = mounted.captureSnapshot()
        if (disposeOnSnapshot) mounted.dispose()
        return png
      })
    } catch {
      stage?.dispose(); dispose(); latest.current.onContextLost()
      return
    }
    return () => { latest.current.onCaptureSnapshot?.(undefined); stage?.dispose() }
  }, [active3d, container, ...deps])
}

/**
 * Position a perspective camera on a sphere around `(0, lookAtY, 0)` driven by `orbit`.
 * @param camera - Camera to position and aim.
 * @param orbit - Live orbit angles.
 * @param distance - Orbit radius from the target point.
 * @param lookAtY - World Y coordinate of the look-at target.
 * @param options - Optional azimuth offset, polar override and Y position origin.
 */
export function positionOrbitCamera(
  camera: PerspectiveCamera,
  orbit: OrbitState,
  distance: number,
  lookAtY: number,
  options?: { azimuthOffset?: number; polar?: number; cameraYOffset?: number },
): void {
  const azimuth = orbit.azimuth + (options?.azimuthOffset ?? 0)
  const polar = options?.polar ?? orbit.polar
  const yOrigin = options?.cameraYOffset ?? lookAtY
  camera.position.set(Math.sin(azimuth) * Math.sin(polar) * distance, yOrigin + Math.cos(polar) * distance, Math.cos(azimuth) * Math.sin(polar) * distance)
  camera.lookAt(0, lookAtY, 0)
}

/**
 * Render centered label text onto a tracked Three.js `CanvasTexture`.
 * @param resources - Collector that owns and disposes the created texture.
 * @param text - Label text to paint.
 * @param options - Dimensions, colors, font and text width bound.
 * @returns The tracked texture, or `undefined` when 2D canvas rendering is unavailable.
 */
export function createCanvasLabelTexture(
  resources: ToyResourceCollector,
  text: string,
  options: { width: number; height: number; bg: string; fg: string; font: string; maxWidth: number },
): CanvasTexture | undefined {
  const canvas = document.createElement('canvas')
  canvas.width = options.width; canvas.height = options.height
  const ctx = canvas.getContext('2d')
  if (!ctx) return undefined
  ctx.fillStyle = options.bg; ctx.fillRect(0, 0, options.width, options.height)
  ctx.fillStyle = options.fg; ctx.font = options.font; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  ctx.fillText(text, options.width / 2, options.height / 2, options.maxWidth)
  return resources.tex(new CanvasTexture(canvas))
}
