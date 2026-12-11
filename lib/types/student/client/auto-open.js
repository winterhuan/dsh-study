/** One-shot client intent: expand the listening card for a just-admitted audio message. */
const pending = new Set();
export function markAudioAutoOpen(requestId) { pending.add(requestId); }
export function takeAudioAutoOpen(requestId) { return pending.delete(requestId); }
//# sourceMappingURL=auto-open.js.map