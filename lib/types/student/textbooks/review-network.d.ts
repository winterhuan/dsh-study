type ReviewPost = {
    method: 'POST';
    headers: Record<string, string>;
    body: string;
    signal: AbortSignal;
    redirect: 'error';
};
/** Keep explicit review routing independent of the process-wide fetch dispatcher. */
export declare function reviewTransport(endpoint: string, configured?: string, env?: NodeJS.ProcessEnv): typeof fetch | ((_endpoint: string, init: ReviewPost) => Promise<Response>);
export {};
//# sourceMappingURL=review-network.d.ts.map