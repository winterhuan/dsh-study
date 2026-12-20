import type { Study3dLabMeta } from '../../../lab3d-meta.ts';
import type { Translate } from '../locales.ts';
type Spec = Extract<Study3dLabMeta['spec'], {
    engine: 'balance-scale';
}>;
interface Props {
    spec: Spec;
    mode: 'demo' | 'challenge';
    active3d: boolean;
    addedIndices: number[];
    answer: string;
    showHints: boolean;
    correct: boolean;
    onChangeAdded: (indices: number[]) => void;
    onChangeAnswer: (answer: string) => void;
    onCaptureSnapshot: (capture: (() => string | undefined) | undefined) => void;
    onContextLost: () => void;
    t: Translate;
}
/**
 * Render a toy balance with independent 3D and SVG stages and retained, accessible answer controls.
 * @param props - Public equation, pool selection, learner input and shared stage callbacks.
 * @returns An animated scale, finite weight pool and optional symbolic substitution editor.
 */
export declare function BalanceScaleScene(props: Props): import("react").JSX.Element;
export {};
//# sourceMappingURL=BalanceScaleScene.d.ts.map