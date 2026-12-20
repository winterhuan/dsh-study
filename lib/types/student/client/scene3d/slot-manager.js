/** Page-wide WebGL context budget manager keeping at most one active holder per fixed channel. */
/**
 * Create an isolated WebGL slot manager, useful for tests or independent UI roots.
 * @returns A fresh slot manager with empty channels.
 */
export function createWebGLSlotManager() {
    const holders = new Map();
    const snapshots = new Map();
    const listeners = new Set();
    let paused = false;
    const notify = () => {
        for (const listener of [...listeners])
            listener();
    };
    return {
        acquire(channel, lease) {
            const previous = holders.get(channel);
            if (previous !== undefined && previous.id === lease.id) {
                holders.set(channel, lease);
                return;
            }
            if (previous !== undefined) {
                const snapshot = previous.onEvict();
                if (typeof snapshot === 'string')
                    snapshots.set(channel, snapshot);
                else
                    snapshots.delete(channel);
            }
            holders.set(channel, lease);
            notify();
        },
        release(channel, id) {
            const current = holders.get(channel);
            if (current === undefined || current.id !== id)
                return;
            holders.delete(channel);
            notify();
        },
        isActive(channel, id) {
            return holders.get(channel)?.id === id;
        },
        activeId(channel) {
            return holders.get(channel)?.id;
        },
        getActiveCount() {
            return holders.size;
        },
        subscribe(listener) {
            listeners.add(listener);
            return () => {
                listeners.delete(listener);
            };
        },
        setPaused(next) {
            if (paused === next)
                return;
            paused = next;
            notify();
        },
        isPaused() {
            return paused;
        },
        lastSnapshot(channel) {
            return snapshots.get(channel);
        },
    };
}
/** Default page-wide WebGL slot manager shared by the companion and learning aid cards. */
export const webglSlots = createWebGLSlotManager();
//# sourceMappingURL=slot-manager.js.map