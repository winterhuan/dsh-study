import type { Study3dLabMeta } from '../../../lab3d-meta.ts';
import type { Translate } from '../locales.ts';
type Spec = Extract<Study3dLabMeta['spec'], {
    engine: 'cube-net';
}>;
interface Props {
    spec: Spec;
    mode: 'demo' | 'challenge';
    active3d: boolean;
    foldLocked: boolean;
    maxFold: number;
    selectedCellId: string | undefined;
    selectedEmptyCell: {
        row: number;
        col: number;
    } | undefined;
    submittedResult: {
        outcome: string;
    } | undefined;
    onSelectCell: (id: string) => void;
    onSelectEmptyCell: (cell: {
        row: number;
        col: number;
    }) => void;
    onCaptureSnapshot: (capture: (() => string | undefined) | undefined) => void;
    onContextLost: () => void;
    t: Translate;
}
/**
 * Render a hinged cube net with equivalent keyboard-accessible flat selection controls.
 * @param props - Validated net, challenge locks, retained selections and stage lifecycle callbacks.
 * @returns The fold controls, optional WebGL scene and flat net editor.
 */
export declare function CubeNetScene(props: Props): import("react").JSX.Element;
export {};
//# sourceMappingURL=CubeNetScene.d.ts.map