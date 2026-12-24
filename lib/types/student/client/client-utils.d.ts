import type { DiffPart } from './text-diff.ts';
/** Result shape returned by Typert remote command calls. */
export type RemoteResult<T> = {
    ok: true;
    value: T;
} | {
    ok: false;
    error: {
        message: string;
    };
};
/** Unwrap a Typert remote call or throw its error message. */
export declare function unwrapRemote<T>(call: Promise<RemoteResult<T>>): Promise<T>;
/** Read a Blob/File as raw base64 data (without the `data:...;base64,` prefix). */
export declare function readFileAsBase64(blob: Blob): Promise<string>;
/** Warn before leaving the page while an unsaved learner edit or review is active. */
export declare function useBeforeUnloadGuard(dirty: boolean): void;
/** Render contiguous text diff parts with semantic `<ins>`, `<del>`, and `<span>` tags. */
export declare function TextDiffView({ parts }: {
    parts: readonly DiffPart[];
}): import("react").JSX.Element;
/** Create a lightweight in-memory one-shot intent channel with subscription support. */
export declare function createIntentChannel<T extends object>(): {
    publish(intent: T): number;
    read: () => (T & {
        sequence: number;
    }) | undefined;
    consume(expected?: number): void;
    subscribe(listener: () => void): () => void;
};
//# sourceMappingURL=client-utils.d.ts.map