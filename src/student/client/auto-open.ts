/** One-shot client intent: expand the listening card for a just-admitted audio message. */
const pending = new Set<string>()
export function markAudioAutoOpen(requestId: string): void { pending.add(requestId) }
export function takeAudioAutoOpen(requestId: string): boolean { return pending.delete(requestId) }
