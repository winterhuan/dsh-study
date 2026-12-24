/** Lightweight WebGL stage and touch-friendly orbit controller with zero extra dependencies. */
import { PerspectiveCamera, Scene, WebGLRenderer } from 'three'
import { webglSlots } from './slot-manager.ts'

const ORBIT_POLAR_MIN = (15 * Math.PI) / 180
const ORBIT_POLAR_MAX = (65 * Math.PI) / 180
const ORBIT_POLAR_DEFAULT = 0.45
const ORBIT_DAMPING = 9
const REDUCED_MOTION_FRAME_MS = 120

/** Orbit camera state in radians; `azimuth` is unbounded for full 360-degree turning. */
export interface OrbitState {
  azimuth: number
  polar: number
  targetAzimuth: number
  targetPolar: number
  dragging: boolean
}

/** Options for {@link attachOrbitPointer}. */
export interface OrbitPointerOptions {
  minPolar?: number
  maxPolar?: number
  dragThreshold?: number
  sensitivity?: number
  onTap?: (ndcX: number, ndcY: number) => void
}

/** Per-frame context passed to the stage update callback. */
export interface SceneStageFrame {
  time: number
  dt: number
  width: number
  height: number
  reducedMotion: boolean
  orbit: OrbitState
}

/** Scene configuration for {@link mountSceneStage}. */
export interface SceneStageSetup {
  scene: Scene
  camera: PerspectiveCamera
  orbit?: OrbitState
  onFrame?: (frame: SceneStageFrame) => void
  onResize?: (width: number, height: number, camera: PerspectiveCamera) => void
  onContextLost?: () => void
  dispose?: () => void
  canvasClassName?: string
  fallbackSize?: number
  minSize?: number
  shouldContinue?: (reducedMotion: boolean) => boolean
}

/** Live handle returned by {@link mountSceneStage}. */
export interface SceneStageHandle {
  readonly renderer: WebGLRenderer
  readonly canvas: HTMLCanvasElement
  readonly orbit: OrbitState
  renderNow(): void
  captureSnapshot(): string | undefined
  dispose(): void
}

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value))

/**
 * Safely probe whether this environment can create a WebGL context, releasing the probe context immediately.
 * @returns True when WebGL2 or WebGL is available; false in jsdom or non-WebGL environments.
 */
export function probeWebGLSupport(): boolean {
  if (typeof document === 'undefined') return false
  if (typeof WebGLRenderingContext === 'undefined' && typeof WebGL2RenderingContext === 'undefined') return false
  try {
    const probe = document.createElement('canvas')
    const gl = probe.getContext('webgl2') ?? probe.getContext('webgl')
    if (!gl) return false
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    return true
  } catch {
    return false
  }
}

/**
 * Create an orbit state with sensible defaults, keeping azimuth and polar values in sync.
 * @param initial - Optional partial state to seed the orbit angles and drag flag.
 * @returns A fresh mutable orbit state.
 */
export function createOrbitState(initial?: Partial<OrbitState>): OrbitState {
  const polar = clamp(initial?.polar ?? initial?.targetPolar ?? ORBIT_POLAR_DEFAULT, ORBIT_POLAR_MIN, ORBIT_POLAR_MAX)
  const azimuth = initial?.azimuth ?? initial?.targetAzimuth ?? 0
  return {
    azimuth,
    polar,
    targetAzimuth: initial?.targetAzimuth ?? azimuth,
    targetPolar: clamp(initial?.targetPolar ?? polar, ORBIT_POLAR_MIN, ORBIT_POLAR_MAX),
    dragging: initial?.dragging ?? false,
  }
}

/**
 * Advance the damped orbit toward its target angles, giving smooth motion after drag release.
 * @param state - Orbit state mutated in place.
 * @param dt - Delta seconds since the previous step.
 * @param damping - Exponential damping rate; higher settles faster.
 */
export function stepOrbit(state: OrbitState, dt: number, damping: number = ORBIT_DAMPING): void {
  const factor = 1 - Math.exp(-Math.max(0, dt) * damping)
  state.azimuth += (state.targetAzimuth - state.azimuth) * factor
  state.polar += (state.targetPolar - state.polar) * factor
  if (Math.abs(state.targetAzimuth - state.azimuth) < 0.0005) state.azimuth = state.targetAzimuth
  if (Math.abs(state.targetPolar - state.polar) < 0.0005) state.polar = state.targetPolar
}

/**
 * Attach pointer drag rotation and tap detection to an element, returning a cleanup function.
 * @param element - Interactive element that receives pointer events (usually the stage container).
 * @param state - Orbit state mutated by drags and damping targets.
 * @param options - Polar bounds, drag threshold, sensitivity and tap callback.
 * @returns Cleanup function that removes listeners and restores the element's touch-action.
 */
export function attachOrbitPointer(element: HTMLElement, state: OrbitState, options: OrbitPointerOptions = {}): () => void {
  const minPolar = options.minPolar ?? ORBIT_POLAR_MIN
  const maxPolar = options.maxPolar ?? ORBIT_POLAR_MAX
  const threshold = options.dragThreshold ?? 6
  const sensitivity = options.sensitivity ?? 0.008
  const previousTouchAction = element.style.touchAction
  element.style.touchAction = 'pan-y'

  let pointerId: number | undefined
  let startX = 0, startY = 0, lastX = 0, lastY = 0, moved = false, velocityAzimuth = 0, velocityPolar = 0

  const onPointerDown = (event: PointerEvent): void => {
    if (pointerId !== undefined || (event.pointerType === 'mouse' && event.button !== 0)) return
    pointerId = event.pointerId
    startX = lastX = event.clientX
    startY = lastY = event.clientY
    moved = state.dragging = false
    velocityAzimuth = velocityPolar = 0
    try { element.setPointerCapture?.(event.pointerId) } catch {}
  }

  const onPointerMove = (event: PointerEvent): void => {
    if (event.pointerId !== pointerId) return
    if (!moved) {
      if (Math.hypot(event.clientX - startX, event.clientY - startY) < threshold) return
      moved = state.dragging = true
    }
    velocityAzimuth = -(event.clientX - lastX) * sensitivity
    velocityPolar = -(event.clientY - lastY) * sensitivity
    lastX = event.clientX
    lastY = event.clientY
    state.azimuth = state.targetAzimuth += velocityAzimuth
    state.polar = state.targetPolar = clamp(state.targetPolar + velocityPolar, minPolar, maxPolar)
    if (event.cancelable) event.preventDefault()
  }

  const finish = (event: PointerEvent, allowTap: boolean): void => {
    if (event.pointerId !== pointerId) return
    pointerId = undefined
    const wasDragging = moved
    state.dragging = moved = false
    try { element.releasePointerCapture?.(event.pointerId) } catch {}
    if (wasDragging) {
      state.targetAzimuth += velocityAzimuth * 6
      state.targetPolar = clamp(state.targetPolar + velocityPolar * 4, minPolar, maxPolar)
    } else if (allowTap) {
      const rect = element.getBoundingClientRect()
      if (rect.width > 0 && rect.height > 0) {
        options.onTap?.(((event.clientX - rect.left) / rect.width) * 2 - 1, -(((event.clientY - rect.top) / rect.height) * 2 - 1))
      }
    }
    velocityAzimuth = velocityPolar = 0
  }

  const listeners: readonly [keyof HTMLElementEventMap, (event: PointerEvent) => void][] = [
    ['pointerdown', onPointerDown],
    ['pointermove', onPointerMove],
    ['pointerup', event => finish(event, true)],
    ['pointercancel', event => finish(event, false)],
  ]
  for (const [type, handler] of listeners) element.addEventListener(type, handler as EventListener)

  return () => {
    for (const [type, handler] of listeners) element.removeEventListener(type, handler as EventListener)
    element.style.touchAction = previousTouchAction
    pointerId = undefined
    state.dragging = false
  }
}

/**
 * Mount a lightweight transparent WebGL stage with resize observation, reduced-motion throttling,
 * context-loss handling, snapshot capture and complete teardown.
 * @param container - DOM element that hosts the renderer canvas.
 * @param setup - Scene, camera and optional frame, resize, context-loss and dispose callbacks.
 * @returns A handle exposing the renderer, canvas, orbit state, snapshot capture and dispose.
 */
export function mountSceneStage(container: HTMLElement, setup: SceneStageSetup): SceneStageHandle {
  const renderer = new WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power', preserveDrawingBuffer: true })
  renderer.setClearColor(0x000000, 0)
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  const canvas = renderer.domElement
  if (setup.canvasClassName) canvas.className = setup.canvasClassName
  else Object.assign(canvas.style, { display: 'block', width: '100%', height: '100%' })
  canvas.setAttribute('aria-hidden', 'true')
  container.replaceChildren(canvas)

  const orbit = setup.orbit ?? createOrbitState()
  const fallbackSize = setup.fallbackSize ?? 1
  const minSize = setup.minSize ?? 1
  const reducedQuery = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : undefined

  let disposed = false, contextLost = false, rafId = 0, width = 1, height = 1, last = performance.now(), lastReducedRender = 0
  const start = last
  let observer: ResizeObserver | undefined

  const renderOnce = (now: number): void => {
    if (disposed || contextLost) return
    const dt = Math.min(0.08, Math.max(0.001, (now - last) / 1000))
    last = now
    stepOrbit(orbit, dt)
    setup.onFrame?.({ time: (now - start) / 1000, dt, width, height, reducedMotion: !!reducedQuery?.matches, orbit })
    renderer.render(setup.scene, setup.camera)
  }

  const resize = (): void => {
    if (disposed) return
    width = Math.max(container.clientWidth || fallbackSize, minSize)
    height = Math.max(container.clientHeight || fallbackSize, minSize)
    renderer.setSize(width, height, false)
    setup.camera.aspect = width / height
    setup.camera.updateProjectionMatrix()
    setup.onResize?.(width, height, setup.camera)
    if (!contextLost) renderOnce(performance.now())
  }

  const schedule = (): void => { if (!disposed && !contextLost && !rafId) rafId = requestAnimationFrame(frame) }

  const frame = (now: number): void => {
    rafId = 0
    if (disposed || contextLost) return
    const reduced = !!reducedQuery?.matches
    const paused = (typeof document !== 'undefined' && document.hidden) || webglSlots.isPaused()
    const throttle = !setup.shouldContinue && reduced && now - lastReducedRender < REDUCED_MOTION_FRAME_MS
    if (!paused && !throttle) {
      if (reduced) lastReducedRender = now
      renderOnce(now)
    } else {
      last = now
    }
    if (!setup.shouldContinue || setup.shouldContinue(reduced)) schedule()
  }

  const onContextLost = (event: Event): void => {
    event.preventDefault()
    contextLost = true
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0 }
    setup.onContextLost?.()
  }
  const onContextRestored = (): void => { contextLost = false; last = performance.now(); schedule() }
  const onReducedChange = (): void => { lastReducedRender = 0; schedule() }

  resize()
  if (typeof ResizeObserver !== 'undefined') { observer = new ResizeObserver(resize); observer.observe(container) }
  canvas.addEventListener('webglcontextlost', onContextLost, false)
  canvas.addEventListener('webglcontextrestored', onContextRestored, false)
  reducedQuery?.addEventListener?.('change', onReducedChange)
  schedule()

  return {
    renderer,
    canvas,
    orbit,
    renderNow(): void {
      renderOnce(performance.now())
      if (!setup.shouldContinue || setup.shouldContinue(!!reducedQuery?.matches)) schedule()
    },
    captureSnapshot(): string | undefined {
      if (disposed || contextLost) return undefined
      try { renderOnce(performance.now()); return canvas.toDataURL('image/png') } catch { return undefined }
    },
    dispose(): void {
      if (disposed) return
      disposed = true
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0 }
      observer?.disconnect()
      reducedQuery?.removeEventListener?.('change', onReducedChange)
      canvas.removeEventListener('webglcontextlost', onContextLost)
      canvas.removeEventListener('webglcontextrestored', onContextRestored)
      setup.dispose?.()
      renderer.dispose()
      renderer.forceContextLoss()
      if (canvas.parentNode === container) canvas.remove()
    },
  }
}
