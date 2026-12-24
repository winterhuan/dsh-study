/** The shared resource supervisor owns reconnection and cancellation of dossier reads. */
import type { Context } from '@deepseek-ai/cordis';
import type { ResourceProvider } from '@deepseek-ai/dsh-client-resources/client';
import type { RemoteStream, RemoteStreamOptions } from '@deepseek-ai/dsh-api-gateway/client';
import type { StudentSessionId } from '../types.ts';
import type { LearningProfileView } from '../profile/schema.ts';
import type { ProfileQuery } from '../profile/service.ts';
declare module '@deepseek-ai/dsh-client-ui-slots' {
    interface ResourceProtocolMap {
        'student-profile': LearningProfileView;
    }
}
/** Build a resource address for reading a session's learning profile dossier. */
export declare function profileAddress(sessionId: StudentSessionId, query: ProfileQuery, refresh?: number): string;
/** Narrow transport surface allows resource lifecycle checks with the native stream supervisor. */
interface ProfileRemote {
    studentProfile: Pick<Context['remote']['studentProfile'], 'watch'>;
    $stream<T>(options: RemoteStreamOptions<T>): RemoteStream<T>;
}
/** Own every active stream until cancellation has settled, including Client plugin disposal. */
export declare function createProfileResourceOwner(remote: ProfileRemote): {
    provider: ResourceProvider<'student-profile'>;
    dispose(): Promise<void>;
};
export {};
//# sourceMappingURL=profile-resource.d.ts.map