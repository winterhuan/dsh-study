import type { ResourceSnapshot } from '@deepseek-ai/dsh-client-resources/client';
import type { Capture, Mistake, StudentSessionId } from '../types.ts';
import { type MistakeResource } from './mistakes-resource.ts';
import type { Translate } from './mistakes-copy.ts';
/** Resource hook shared by the full source viewer and lazy previews. */
export type UseMistakes = (address: string) => ResourceSnapshot<MistakeResource>;
type SourceProps = {
    session: StudentSessionId;
    batch: Capture;
    useResource: UseMistakes;
    active: boolean;
    t: Translate;
};
/** Fetch a shared bounded preview only while the question is near the viewport. */
export declare function MistakePreview({ session, batch, q, useResource, active, t }: SourceProps & {
    q: Mistake;
}): import("react/jsx-runtime").JSX.Element;
/** Read each stored region in its original orientation without rewriting source bytes. */
export declare function MistakeSources({ session, batch, regions, onRegion, useResource, active, t }: SourceProps & {
    regions: Mistake['regions'];
    onRegion?: ((index: number, region: Mistake['regions'][number]) => void) | undefined;
}): import("react/jsx-runtime").JSX.Element;
export {};
//# sourceMappingURL=mistakes-source.d.ts.map