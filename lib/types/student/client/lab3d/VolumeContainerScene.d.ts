import type { Study3dLabMeta } from '../../../lab3d-meta.ts';
import type { Translate } from '../locales.ts';
type Spec = Extract<Study3dLabMeta['spec'], {
    engine: 'volume-container';
}>;
interface Props {
    spec: Spec;
    mode: 'demo' | 'challenge';
    active3d: boolean;
    answer: string;
    showHints: boolean;
    correct: boolean;
    onChangeAnswer: (answer: string) => void;
    onCaptureSnapshot: (capture: (() => string | undefined) | undefined) => void;
    onContextLost: () => void;
    t: Translate;
}
/**
 * Render volume demonstrations and locked challenges with SVG equivalents of both 3D scenes.
 * @param props - Valid public measurements, retained input, hint state and scene lifecycle callbacks.
 * @returns A box/pouring stage, exploration controls and a numerical answer input in challenge mode.
 */
export declare function VolumeContainerScene(props: Props): import("react").JSX.Element;
export {};
//# sourceMappingURL=VolumeContainerScene.d.ts.map