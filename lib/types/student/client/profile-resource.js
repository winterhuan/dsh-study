import { RemoteError } from '@deepseek-ai/dsh-typert-protocol';
import { TYPERT_REMOTE } from '@winterhuan/dsh-study/remote';
import { createStreamResourceOwner } from "./resource.js";
/** Build a resource address for reading a session's learning profile dossier. */
export function profileAddress(sessionId, query, refresh = 0) {
    return 'dsh-resource://student-profile/' + encodeURIComponent(sessionId) + '?query=' + encodeURIComponent(JSON.stringify(query)) + '&refresh=' + refresh;
}
/** Own every active stream until cancellation has settled, including Client plugin disposal. */
export function createProfileResourceOwner(remote) {
    return createStreamResourceOwner(remote, {
        protocol: 'student-profile',
        name: 'Learning profile',
        disconnectedMessage: 'Learning profile disconnected',
        unavailableMessage: 'Learning profile unavailable',
        continueOnFrameAbort: true,
        parseAddress(address) {
            try {
                const url = new URL(address);
                if (url.protocol !== 'dsh-resource:' || url.hostname !== 'student-profile' || url.pathname.split('/').length !== 2)
                    throw new Error('Invalid learning profile address');
                return { ok: true, input: TYPERT_REMOTE.methods['studentProfile/read'].input({ strict: true }).create().parse({ sessionId: decodeURIComponent(url.pathname.slice(1)), query: JSON.parse(url.searchParams.get('query') ?? '{}') }) };
            }
            catch {
                return { ok: false, result: { ok: false, error: new RemoteError('student/invalid-address', 'Invalid learning profile address.', {}) } };
            }
        },
        openStream: (input, signal) => remote.studentProfile.watch(input.sessionId, input.query, signal),
        mapFrame: frame => 'value' in frame ? { ok: true, value: frame.value } : { ok: false, error: new RemoteError('student/unavailable', frame.error, {}) },
    });
}
//# sourceMappingURL=profile-resource.js.map