/** Cross-panel navigation intent for selecting a specific route or launching zero-wait local practice in the workbench. */
import type { TutoringSelection } from '../tutoring/schema.ts'
import { createIntentChannel } from './client-utils.tsx'

type WorkbenchRoutePayload =
  | { route: 'home' | 'courses' | 'library' | 'profile' | 'rewards' | 'words' | 'cadence' }
  | { route: 'practice'; selection: TutoringSelection }

/** One-shot workbench navigation or local practice launch intent. */
export type WorkbenchRouteIntent = WorkbenchRoutePayload & { sequence: number }

const channel = createIntentChannel<WorkbenchRoutePayload>()

/** Request switching the workbench to a specific top-level route. */
export function requestWorkbenchRoute(route: 'home' | 'courses' | 'library' | 'profile' | 'rewards' | 'words' | 'cadence'): void { channel.publish({ route }) }
/** Open the zero-wait local PracticeRunner inside the workbench for a verified Tier A/B selection. */
export function requestWorkbenchPractice(selection: TutoringSelection): void { channel.publish({ route: 'practice', selection }) }
/** Read the pending workbench route intent, if any. */
export function readWorkbenchRouteIntent(): WorkbenchRouteIntent | undefined { return channel.read() }
/** Clear a consumed workbench route intent. */
export function clearWorkbenchRouteIntent(value: WorkbenchRouteIntent): void { channel.consume(value.sequence) }
/** Subscribe to cross-panel workbench route intents. */
export function subscribeWorkbenchRouteIntent(listener: () => void): () => void { return channel.subscribe(listener) }
