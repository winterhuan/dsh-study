/** Page-wide WebGL context budget manager keeping at most one active holder per fixed channel. */

/** Fixed WebGL channels; each channel admits a single active holder at a time. */
export type WebGLChannel = 'companion' | 'aid'

/** Registration for a WebGL tenant competing for one channel. */
export interface WebGLLease {
  /** Stable tenant identifier, unique within its channel. */
  id: string
  /** Channel this tenant renders into. */
  channel: WebGLChannel
  /**
   * Called synchronously when another tenant takes over the channel.
   * The previous holder should capture its last frame as a PNG snapshot and dispose its renderer.
   * @returns Optional PNG data URL kept as the channel's last eviction snapshot.
   */
  onEvict: () => string | void
}

/** Callback notified whenever channel ownership or pause state changes. */
export type WebGLSlotListener = () => void

/** Page-wide budget manager for WebGL contexts. */
export interface WebGLSlotManager {
  /**
   * Acquire a channel for a tenant, evicting the previous holder of the same channel first.
   * Re-acquiring with the current holder's own id refreshes its lease without self-eviction.
   * @param channel - Fixed channel to claim.
   * @param lease - Tenant registration with its eviction callback.
   */
  acquire(channel: WebGLChannel, lease: WebGLLease): void
  /**
   * Release a channel only when the given tenant is its current holder.
   * @param channel - Channel to release.
   * @param id - Tenant identifier attempting to release.
   */
  release(channel: WebGLChannel, id: string): void
  /**
   * Check whether a tenant currently owns a channel.
   * @param channel - Channel to inspect.
   * @param id - Tenant identifier to test.
   * @returns True when the tenant is the channel's active holder.
   */
  isActive(channel: WebGLChannel, id: string): boolean
  /**
   * Read the current active holder id for a channel.
   * @param channel - Channel to inspect.
   * @returns Active tenant id, or undefined when the channel is idle.
   */
  activeId(channel: WebGLChannel): string | undefined
  /**
   * Count channels with an active holder; bounded to at most 2.
   * @returns Number of currently occupied channels.
   */
  getActiveCount(): number
  /**
   * Subscribe to ownership or pause changes for React `useSyncExternalStore` or effects.
   * @param listener - Callback invoked after every change.
   * @returns Unsubscribe function.
   */
  subscribe(listener: WebGLSlotListener): () => void
  /**
   * Pause or resume every animation loop driven by the manager (hidden document, exam quiet mode).
   * @param paused - Desired paused state.
   */
  setPaused(paused: boolean): void
  /**
   * Read the global paused flag.
   * @returns True when animations should not advance.
   */
  isPaused(): boolean
  /**
   * Read the most recent snapshot returned by a channel's evicted holder.
   * @param channel - Channel whose last eviction snapshot to read.
   * @returns PNG data URL captured during the last eviction, or undefined when none was returned.
   */
  lastSnapshot(channel: WebGLChannel): string | undefined
}

/**
 * Create an isolated WebGL slot manager, useful for tests or independent UI roots.
 * @returns A fresh slot manager with empty channels.
 */
export function createWebGLSlotManager(): WebGLSlotManager {
  const holders = new Map<WebGLChannel, WebGLLease>()
  const snapshots = new Map<WebGLChannel, string>()
  const listeners = new Set<WebGLSlotListener>()
  let paused = false

  const notify = (): void => {
    for (const listener of [...listeners]) listener()
  }

  return {
    acquire(channel, lease) {
      const previous = holders.get(channel)
      if (previous !== undefined && previous.id === lease.id) {
        holders.set(channel, lease)
        return
      }
      if (previous !== undefined) {
        const snapshot = previous.onEvict()
        if (typeof snapshot === 'string') snapshots.set(channel, snapshot)
        else snapshots.delete(channel)
      }
      holders.set(channel, lease)
      notify()
    },
    release(channel, id) {
      const current = holders.get(channel)
      if (current === undefined || current.id !== id) return
      holders.delete(channel)
      notify()
    },
    isActive(channel, id) {
      return holders.get(channel)?.id === id
    },
    activeId(channel) {
      return holders.get(channel)?.id
    },
    getActiveCount() {
      return holders.size
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    setPaused(next) {
      if (paused === next) return
      paused = next
      notify()
    },
    isPaused() {
      return paused
    },
    lastSnapshot(channel) {
      return snapshots.get(channel)
    },
  }
}

/** Default page-wide WebGL slot manager shared by the companion and learning aid cards. */
export const webglSlots: WebGLSlotManager = createWebGLSlotManager()
