/** Cross-panel navigation intent for selecting a specific route in the learning workbench. */
export type WorkbenchRouteIntent = { route: 'home' | 'courses' | 'library' | 'profile' | 'rewards' | 'words'; sequence: number }

let current: WorkbenchRouteIntent | undefined
let sequence = 0
const listeners = new Set<() => void>()

export function requestWorkbenchRoute(route: WorkbenchRouteIntent['route']): void {
  current = { route, sequence: ++sequence }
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
