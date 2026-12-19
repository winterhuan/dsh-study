/** Cross-panel navigation intent for selecting a specific route or launching zero-wait local practice in the workbench. */
import type { TutoringSelection } from '../tutoring/schema.ts'

export type WorkbenchRouteIntent =
  | { route: 'home' | 'courses' | 'library' | 'profile' | 'rewards' | 'words' | 'cadence'; sequence: number }
  | { route: 'practice'; selection: TutoringSelection; sequence: number }

let current: WorkbenchRouteIntent | undefined
let sequence = 0
const listeners = new Set<() => void>()

export function requestWorkbenchRoute(route: 'home' | 'courses' | 'library' | 'profile' | 'rewards' | 'words' | 'cadence'): void {
  current = { route, sequence: ++sequence }
  for (const listener of listeners) listener()
}

/** Open the zero-wait local PracticeRunner inside the workbench for a verified Tier A/B selection.
 * @param selection - Verified tutoring selection eligible for local deterministic practice.
 */
export function requestWorkbenchPractice(selection: TutoringSelection): void {
  current = { route: 'practice', selection, sequence: ++sequence }
  for (const listener of listeners) listener()
}

export function readWorkbenchRouteIntent(): WorkbenchRouteIntent | undefined { return current }

export function clearWorkbenchRouteIntent(value: WorkbenchRouteIntent): void {
  if (current?.sequence === value.sequence) current = undefined
}

export function subscribeWorkbenchRouteIntent(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
