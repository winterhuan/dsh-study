/** Shared concurrency and card-presentation hooks for inline Study teaching tools. */
/**
 * Build the shared concurrency and presentation callbacks for an inline teaching tool.
 * @param callTitle - Generic title shown while the tool call is running.
 * @param resultPrefix - Prefix prepended to the resolved `meta.title` once completed.
 * @param metaFrom - Narrower extracting persisted metadata with a `title`.
 * @returns `isConcurrencySafe`, `presentCall`, and `presentResult` properties for `defineTool`.
 */
export function toolPresentation(callTitle, resultPrefix, metaFrom) {
    return {
        isConcurrencySafe: () => true,
        presentCall: () => ({ card: 'generic', title: callTitle, kind: 'other' }),
        presentResult(_args, result) {
            if (result.isError)
                return undefined;
            const meta = metaFrom(result.meta);
            return meta ? { card: 'generic', title: `${resultPrefix} · ${meta.title}` } : undefined;
        },
    };
}
//# sourceMappingURL=tool-present.js.map