/** Large retained images and audio load only when their conversation card requests them. */
import type { Context } from '@deepseek-ai/cordis';
import type { ResourceProvider } from '@deepseek-ai/dsh-client-resources/client';
import type { StudentSessionId } from '../types.ts';
declare module '@deepseek-ai/dsh-client-ui-slots' {
    interface ResourceProtocolMap {
        'student-learning-asset': {
            data: string;
            mediaType: string;
        };
    }
}
export declare function learningAssetAddress(sessionId: StudentSessionId, id: string, hash: string): string;
export declare function learningAssetProvider(remote: Context['remote']['student']): ResourceProvider<'student-learning-asset'>;
//# sourceMappingURL=learning-asset.d.ts.map