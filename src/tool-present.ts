/** Shared concurrency and card-presentation hooks for inline Study teaching tools. */

/**
 * Build the shared concurrency and presentation callbacks for an inline teaching tool.
 * @param callTitle - Generic title shown while the tool call is running.
 * @param resultPrefix - Prefix prepended to the resolved `meta.title` once completed.
 * @param metaFrom - Narrower extracting persisted metadata with a `title`.
 * @returns `isConcurrencySafe`, `presentCall`, and `presentResult` properties for `defineTool`.
 */
export function toolPresentation(
  callTitle: string,
  resultPrefix: string,
  metaFrom: (meta: unknown) => { title: string } | undefined,
) {
  return {
    isConcurrencySafe: () => true,
    presentCall: () => ({ card: 'generic' as const, title: callTitle, kind: 'other' as const }),
    presentResult(_args: unknown, result: { isError?: boolean; meta?: unknown }) {
      if (result.isError) return undefined
      const meta = metaFrom(result.meta)
      return meta ? { card: 'generic' as const, title: `${resultPrefix} · ${meta.title}` } : undefined
    },
  }
}
