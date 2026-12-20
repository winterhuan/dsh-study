import type { Study3dLabMeta } from '../../../lab3d-meta.ts';
import type { Translate } from '../locales.ts';
type Spec = Extract<Study3dLabMeta['spec'], {
    engine: 'voxel-views';
}>;
type Voxel = [number, number, number];
interface Props {
    spec: Spec;
    mode: 'demo' | 'challenge';
    active3d: boolean;
    builtVoxels: Voxel[];
    drawGrid: boolean[][];
    showHints: boolean;
    submitted?: boolean;
    onChangeVoxels: (voxels: Voxel[]) => void;
    onChangeDrawGrid: (grid: boolean[][]) => void;
    onCaptureSnapshot?: (capture: (() => string | undefined) | undefined) => void;
    onContextLost: () => void;
    t: Translate;
}
/**
 * Render voxel observation, supported building and projection drawing with complete flat editors.
 * @param props - Validated public exercise, retained answer grids and scene lifecycle callbacks.
 * @returns Target views, viewing controls, optional 3D stage and accessible layer/projection grids.
 */
export declare function VoxelViewsScene(props: Props): import("react").JSX.Element;
export {};
//# sourceMappingURL=VoxelViewsScene.d.ts.map