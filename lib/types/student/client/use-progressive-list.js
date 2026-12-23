/** Shared progressive pagination hook to prevent mounting hundreds of heavy cards in one frame. */
import { useEffect, useState } from 'react';
/** Slice a list progressively and reset the visible window whenever filter keys change. */
export function useProgressiveList(items, resetDeps, pageSize = 30) {
    const [visibleCount, setVisibleCount] = useState(pageSize);
    useEffect(() => {
        setVisibleCount(pageSize);
    }, [...resetDeps, pageSize]);
    const visible = items.slice(0, visibleCount);
    const hasMore = items.length > visibleCount;
    return {
        visible,
        visibleCount: Math.min(visibleCount, items.length),
        total: items.length,
        hasMore,
        showMore: () => setVisibleCount(count => count + pageSize),
        showAll: () => setVisibleCount(items.length),
    };
}
//# sourceMappingURL=use-progressive-list.js.map