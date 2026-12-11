/** Native resources own bounded mistake refreshes and image reads. */
import type { Context } from '@deepseek-ai/cordis';
import type { ResourceProvider } from '@deepseek-ai/dsh-client-resources/client';
import type { StudentSessionId, MistakeRow, MistakeLink } from '../types.ts';
export interface MistakeResource {
    rows: MistakeRow[];
    links: MistakeLink[];
    image?: {
        data: string;
        mediaType: string;
    };
}
declare module '@deepseek-ai/dsh-client-ui-slots' {
    interface ResourceProtocolMap {
        'student-mistakes': MistakeResource;
    }
}
type MistakeImageRequest = {
    batchId: string;
    pageId: string;
    preview?: string;
} | {
    examAttemptId: string;
    photoId: string;
};
export declare function mistakeAddress(session: StudentSessionId, refresh?: number, image?: MistakeImageRequest): string;
export declare function mistakeProvider(remote: Pick<Context['remote']['student'], 'mistakes' | 'mistakeImage' | 'mistakePreview' | 'examImage'>): ResourceProvider<'student-mistakes'>;
export {};
//# sourceMappingURL=mistakes-resource.d.ts.map