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
export declare function mistakeAddress(session: StudentSessionId, refresh?: number, image?: {
    batchId: string;
    pageId: string;
    preview?: string;
}): string;
export declare function mistakeProvider(remote: Pick<Context['remote']['student'], 'mistakes' | 'mistakeImage' | 'mistakePreview'>): ResourceProvider<'student-mistakes'>;
//# sourceMappingURL=mistakes-resource.d.ts.map