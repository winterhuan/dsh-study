/** Slice a list progressively and reset the visible window whenever filter keys change. */
export declare function useProgressiveList<T>(items: readonly T[], resetDeps: readonly unknown[], pageSize?: number): {
    visible: T[];
    visibleCount: number;
    total: number;
    hasMore: boolean;
    showMore: () => void;
    showAll: () => void;
};
//# sourceMappingURL=use-progressive-list.d.ts.map