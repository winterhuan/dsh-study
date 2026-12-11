import type { ResourceSnapshot } from '@deepseek-ai/dsh-client-resources/client';
import type { Capture, Mistake, StudentSessionId } from '../types.ts';
import { type MistakeResource } from './mistakes-resource.ts';
import type { Translate } from './mistakes-copy.ts';
/** Resource hook shared by the full source viewer and lazy previews. */
export type UseMistakes = (address: string) => ResourceSnapshot<MistakeResource>;
type ImageSourceProps = {
    session: StudentSessionId;
    useResource: UseMistakes;
    active: boolean;
    t: Translate;
};
type SourceProps = ImageSourceProps & {
    batch: Capture;
};
/** Fetch a shared bounded preview only while the question is near the viewport. */
export declare function MistakePreview({ session, batch, q, useResource, active, t }: SourceProps & {
    q: Mistake;
}): import("react").JSX.Element;
/** Read each stored region in its original orientation without rewriting source bytes. */
export declare function MistakeSources({ session, batch, regions, examSource, onRegion, useResource, active, t }: SourceProps & {
    regions: Mistake['regions'];
    examSource?: Mistake['examSource'];
    onRegion?: ((index: number, region: Mistake['regions'][number]) => void) | undefined;
}): import("react").JSX.Element;
export {};
//# sourceMappingURL=mistakes-source.d.ts.map