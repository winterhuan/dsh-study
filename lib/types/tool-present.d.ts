/** Shared concurrency and card-presentation hooks for inline Study teaching tools. */
/**
 * Build the shared concurrency and presentation callbacks for an inline teaching tool.
 * @param callTitle - Generic title shown while the tool call is running.
 * @param resultPrefix - Prefix prepended to the resolved `meta.title` once completed.
 * @param metaFrom - Narrower extracting persisted metadata with a `title`.
 * @returns `isConcurrencySafe`, `presentCall`, and `presentResult` properties for `defineTool`.
 */
export declare function toolPresentation(callTitle: string, resultPrefix: string, metaFrom: (meta: unknown) => {
    title: string;
} | undefined): {
    isConcurrencySafe: () => boolean;
    presentCall: () => {
        card: "generic";
        title: string;
        kind: "other";
    };
    presentResult(_args: unknown, result: {
        isError?: boolean;
        meta?: unknown;
    }): {
        card: "generic";
        title: string;
    } | undefined;
};
//# sourceMappingURL=tool-present.d.ts.map