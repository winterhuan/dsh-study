/** Deterministic, dependency-free geometry and answer evaluation for the 3D lab. */
/** A square in a 2D cube net. Rows increase downward and columns increase rightward. */
export interface CubeNetCell {
    id: string;
    row: number;
    col: number;
    label?: string | undefined;
    color?: string | undefined;
}
/** An integer unit vector in the folded cube's local coordinate system. */
export type CubeVector = readonly [number, number, number];
/** One face's parent hinge and folded outward normal. */
export interface CubeNetFold {
    id: string;
    parentId: string | null;
    hingeEdge: 'top' | 'right' | 'bottom' | 'left' | null;
    normal: CubeVector;
}
/** A validated net tree and the opposite face lookup for every face. */
export interface CubeNetValidation {
    folds: CubeNetFold[];
    oppositeMap: Record<string, string>;
}
/** A cube-net answer checked by the Host. */
export type CubeNetSubmission = {
    kind: 'opposite-face';
    selectedCellId: string;
} | {
    kind: 'complete-net';
    row: number;
    col: number;
};
/** A deterministic challenge result suitable for evidence storage. */
export interface Lab3dEvaluation {
    outcome: 'correct' | 'incorrect';
    feedback: string;
    summaryAnswer: string;
}
/** A single voxel coordinate `[x, y, z]`. */
export type Voxel = readonly [number, number, number];
/** Three orthographic occupancy projections, each indexed by row then column. */
export interface VoxelViews {
    front: boolean[][];
    left: boolean[][];
    top: boolean[][];
}
/** Known masses, optional symbolic masses and a finite pool used by the balance lab. */
export interface BalanceScaleSpec {
    engine?: 'balance-scale';
    leftWeights: readonly number[];
    rightWeights: readonly number[];
    unknown?: {
        side: 'left' | 'right';
        count: number;
        value?: number | undefined;
        symbol?: string | undefined;
    } | undefined;
    availableWeights?: readonly number[] | undefined;
    challenge?: {
        kind: 'balance-weights';
        targetSide: 'left' | 'right';
        exactCount?: number | undefined;
        maxCount?: number | undefined;
    } | {
        kind: 'solve-unknown';
    } | undefined;
}
/** Learner-selected masses or a numerical substitution for a symbolic mass. */
export type BalanceScaleSubmission = {
    kind: 'balance-weights';
    addedWeights: number[];
} | {
    kind: 'solve-unknown';
    value: number;
};
/** Box dimensions or equal-base, equal-height cone/cylinder measurements. */
export interface VolumeContainerSpec {
    engine?: 'volume-container';
    variant: 'fill-box' | 'cone-cylinder';
    dimensions?: readonly [number, number, number] | undefined;
    prefilledCount?: number | undefined;
    unitLabel?: string | undefined;
    radius?: number | undefined;
    height?: number | undefined;
    cylinderVolume?: number | undefined;
    initialPours?: number | undefined;
    challenge?: {
        kind: 'box-total-volume' | 'box-remaining-blocks' | 'cone-pours-to-fill' | 'cone-volume';
    } | undefined;
}
/**
 * Compute signed left-minus-right mass, substituting an answer without needing a stored solution.
 * @param spec - Public or authored balance measurements.
 * @param addedWeights - Masses added to the challenge's target pan.
 * @param value - Optional learner substitution for every symbolic block.
 * @returns Positive for a heavier left pan, negative for a heavier right pan.
 */
export declare function balanceScaleDifference(spec: BalanceScaleSpec, addedWeights?: readonly number[], value?: number): number;
/**
 * Reject invalid masses and unsolvable authored balance challenges, including count-constrained pools.
 * @param spec - Model-authored balance, including the reference value of any unknown.
 * @returns Nothing; throws when the exercise cannot be played fairly.
 */
export declare function validateBalanceScale(spec: BalanceScaleSpec): void;
/**
 * Check a balance answer against the public equation and the pool's multiset, never a client verdict.
 * @param spec - Public equation; solving an unknown does not require its hidden reference value.
 * @param submission - Selected physical masses or a finite numeric substitution.
 * @returns Deterministic result with directional, non-combination feedback.
 */
export declare function evaluateBalanceScaleChallenge(spec: BalanceScaleSpec, submission: BalanceScaleSubmission): Lab3dEvaluation;
/**
 * Validate bounded box geometry, pour counts and mode-specific volume challenges.
 * @param spec - Authored or public volume measurements.
 * @returns Nothing; throws for incompatible challenges or invalid measurements.
 */
export declare function validateVolumeContainer(spec: VolumeContainerSpec): void;
/**
 * Compare a numerical volume answer to exact block counts or the cone's one-third volume.
 * @param spec - Valid volume challenge measurements.
 * @param submission - Frontend-parsed integer, decimal or fraction answer.
 * @returns Deterministic verdict with an absolute tolerance of 1e-4.
 */
export declare function evaluateVolumeContainerChallenge(spec: VolumeContainerSpec, submission: {
    kind: 'volume-answer';
    value: number;
}): Lab3dEvaluation;
/**
 * Parse one integer, decimal or simple fraction without executing expressions.
 * @param text - Learner input; a fraction may use a slash or the fraction slash.
 * @returns Finite numeric value, or undefined for incomplete/invalid input and zero denominators.
 */
export declare function parseLab3dNumber(text: string): number | undefined;
/** Validate connectivity, fold a net from its base, and derive all opposite faces. */
export declare function validateCubeNet(cells: readonly CubeNetCell[], baseCellId: string): CubeNetValidation;
/** Return the unique opposite face for a valid six-square cube net. */
export declare function findCubeNetOpposite(cells: readonly CubeNetCell[], baseCellId: string, targetCellId: string): string;
/** Check an opposite-face or five-face completion challenge without revealing the answer on a miss. */
export declare function evaluateCubeNetChallenge(spec: {
    cells: readonly CubeNetCell[];
    baseCellId: string;
    challenge: {
        kind: 'opposite-face';
        targetCellId: string;
    } | {
        kind: 'complete-net';
    };
}, submission: CubeNetSubmission): Lab3dEvaluation;
/** Deduplicate and sort voxel coordinates by y, then z, then x; reject invalid grid coordinates. */
export declare function normalizeVoxels(voxels: readonly Voxel[], gridSize: number): Voxel[];
/** Return whether every voxel above the floor has a supporting voxel immediately below it. */
export declare function hasValidSupport(voxels: readonly Voxel[]): boolean;
/** Project voxels to front (+Z), left (-X), and top (+Y) views. Matrices are `[row][column]`: `front[gridSize - 1 - y][x]`, `left[gridSize - 1 - y][z]`, and `top[z][x]`. */
export declare function computeVoxelViews(voxels: readonly Voxel[], gridSize: number): VoxelViews;
/** Evaluate a voxel build or a single orthographic projection against a validated target. */
export declare function evaluateVoxelChallenge(spec: {
    gridSize: number;
    challenge: {
        kind: 'build-from-views';
        targetViews: VoxelViews;
        exactCount?: number | undefined;
        maxCount?: number | undefined;
        requireGravity?: boolean | undefined;
    } | {
        kind: 'draw-projection';
        view: 'front' | 'left' | 'top';
        target: boolean[][];
    };
}, submission: {
    kind: 'build-from-views';
    voxels: Voxel[];
} | {
    kind: 'draw-projection';
    grid: boolean[][];
}): Lab3dEvaluation;
/** Host-owned scene objects and optional hidden treasure or imagery solution. */
export interface SceneDioramaSpec {
    /** Clickable objects; identifiers and placement slots must be unique. */
    props: readonly {
        id: string;
        slot: number;
        label: string;
    }[];
    /** Authored solution, never included in public scene metadata. */
    challenge?: {
        kind: 'find-item';
        targetPropId: string;
    } | {
        kind: 'light-imagery';
        clues: readonly string[];
        targetOrder: readonly string[];
    } | undefined;
}
/**
 * Validate scene placement and references without a rendering or schema dependency.
 * @param spec - Authored scene with two to eight objects and optional solution.
 * @returns Nothing; throws for duplicate slots, identifiers or invalid challenge references.
 */
export declare function validateSceneDiorama(spec: SceneDioramaSpec): void;
/**
 * Check a scene choice or ordered imagery sequence without disclosing its solution.
 * @param spec - Host-owned, fully authored scene.
 * @param submission - Learner-selected object or sequence.
 * @returns Deterministic feedback naming only the submitted choice or first incorrect step.
 */
export declare function evaluateSceneDioramaChallenge(spec: SceneDioramaSpec, submission: {
    kind: 'scene-pick';
    propId: string;
} | {
    kind: 'scene-sequence';
    propIds: string[];
}): Lab3dEvaluation;
//# sourceMappingURL=lab3d-math.d.ts.map