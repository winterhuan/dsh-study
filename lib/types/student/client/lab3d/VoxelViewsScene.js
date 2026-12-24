import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useRef, useState } from 'react';
import { BoxGeometry, OrthographicCamera, Raycaster, Vector2 } from 'three';
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { computeVoxelViews } from "../../../lab3d-math.js";
import { SCENE3D_PALETTE } from "../scene3d/materials.js";
import { makeGroup, placeParts } from "../scene3d/primitives.js";
import { positionOrbitCamera, useLab3dStage } from "./use-lab3d-stage.js";
import css from './lab3d.module.css';
const viewKeys = { iso: 'lab3dIso', front: 'lab3dFront', left: 'lab3dLeft', top: 'lab3dTop' };
const BLOCK_COLORS = [SCENE3D_PALETTE.coral, SCENE3D_PALETTE.mint, SCENE3D_PALETTE.amber, SCENE3D_PALETTE.sky, SCENE3D_PALETTE.lavender];
function Projection({ grid, difference, view, t }) {
    return _jsxs("div", { className: css.view, children: [_jsx("span", { children: t(viewKeys[view]) }), _jsx("svg", { viewBox: `0 0 ${grid.length} ${grid.length}`, role: "img", "aria-label": t('lab3dProjection').replace('{view}', t(viewKeys[view])), children: grid.flatMap((row, y) => row.map((filled, x) => _jsx("rect", { x: x + 0.06, y: y + 0.06, width: 0.88, height: 0.88, className: `${filled ? css.viewFull : css.viewEmpty} ${difference?.[y]?.[x] ? css.viewDiff : ''}` }, `${x},${y}`))) })] });
}
/**
 * Render voxel observation, supported building and projection drawing with complete flat editors.
 * @param props - Validated public exercise, retained answer grids and scene lifecycle callbacks.
 * @returns Target views, viewing controls, optional 3D stage and accessible layer/projection grids.
 */
export function VoxelViewsScene(props) {
    const { spec, mode, active3d, builtVoxels, drawGrid, showHints, submitted, t } = props;
    const [view, setView] = useState('iso');
    const [layer, setLayer] = useState(0);
    const [remove, setRemove] = useState(false);
    const [supportNotice, setSupportNotice] = useState(false);
    const container = useRef(null);
    const latest = useRef(props);
    latest.current = props;
    const building = mode === 'challenge' && spec.challenge?.kind === 'build-from-views';
    const drawing = mode === 'challenge' && spec.challenge?.kind === 'draw-projection';
    const requireGravity = spec.challenge?.kind === 'build-from-views' ? spec.challenge.requireGravity : spec.requireGravity;
    const currentView = drawing && !submitted && spec.challenge?.kind === 'draw-projection' && view === spec.challenge.view ? 'iso' : view;
    const stageState = useRef({ view: currentView, remove, building, requireGravity });
    stageState.current = { view: currentView, remove, building, requireGravity };
    const voxels = building ? builtVoxels : spec.voxels ?? [];
    const indices = Array.from({ length: spec.gridSize }, (_, index) => index);
    const views = computeVoxelViews(builtVoxels, spec.gridSize);
    const targetViews = spec.challenge?.kind === 'build-from-views' ? spec.challenge.targetViews : undefined;
    function editVoxel(x, y, z, removing) {
        const current = latest.current.builtVoxels;
        const exists = current.some(voxel => voxel[0] === x && voxel[1] === y && voxel[2] === z);
        setSupportNotice(false);
        if (removing) {
            if (!exists)
                return;
            latest.current.onChangeVoxels(current.filter(voxel => !(voxel[0] === x && voxel[2] === z && (stageState.current.requireGravity ? voxel[1] >= y : voxel[1] === y))));
        }
        else if (!exists && y < spec.gridSize) {
            if (stageState.current.requireGravity && y > 0 && !current.some(voxel => voxel[0] === x && voxel[1] === y - 1 && voxel[2] === z)) {
                setSupportNotice(true);
                return;
            }
            latest.current.onChangeVoxels([...current, [x, y, z]]);
        }
    }
    const edit = useRef(editVoxel);
    edit.current = editVoxel;
    useLab3dStage({
        container,
        active3d,
        far: 200,
        onContextLost: () => latest.current.onContextLost(),
        onCaptureSnapshot: capture => latest.current.onCaptureSnapshot?.(capture),
        build: ({ scene, camera, resources }) => {
            const root = makeGroup(scene);
            const ortho = new OrthographicCamera(-3, 3, 3, -3, 0.1, 200);
            const raycaster = new Raycaster();
            const n = spec.gridSize;
            const halfOffset = (n - 1) / 2;
            const tileGeo = resources.geo(new BoxGeometry(0.98, 0.06, 0.98));
            const cubeGeo = resources.geo(new BoxGeometry(0.94, 0.94, 0.94));
            const parts = [];
            for (let z = 0; z < n; z++)
                for (let x = 0; x < n; x++) {
                    parts.push({ geo: tileGeo, mat: (x + z) % 2 ? SCENE3D_PALETTE.sky : SCENE3D_PALETTE.cream, pos: [x - halfOffset, -0.08, z - halfOffset], userData: { x, y: -1, z } });
                }
            for (const [x, y, z] of voxels) {
                parts.push({ geo: cubeGeo, mat: BLOCK_COLORS[y % BLOCK_COLORS.length], pos: [x - halfOffset, y + 0.5, z - halfOffset], userData: { x, y, z } });
            }
            placeParts(root, resources, parts);
            return {
                onFrame: ({ orbit, width, height }) => {
                    const direction = stageState.current.view;
                    const targetY = n / 2 - 0.25;
                    if (direction === 'iso') {
                        camera.up.set(0, 1, 0);
                        positionOrbitCamera(camera, orbit, n * 3 * Math.max(1, height / width), targetY, { azimuthOffset: 0.6 });
                        camera.updateProjectionMatrix();
                    }
                    else {
                        const half = (n + 1) / 2;
                        const aspect = width / height;
                        ortho.left = -half * Math.max(1, aspect);
                        ortho.right = -ortho.left;
                        ortho.top = half * Math.max(1, 1 / aspect);
                        ortho.bottom = -ortho.top;
                        ortho.up.set(0, direction === 'top' ? 0 : 1, direction === 'top' ? -1 : 0);
                        ortho.position.set(direction === 'left' ? -20 : 0, direction === 'top' ? 20 : targetY, direction === 'front' ? 20 : 0);
                        ortho.lookAt(0, direction === 'top' ? 0 : targetY, 0);
                        ortho.updateProjectionMatrix();
                        ortho.updateMatrixWorld(true);
                        // The shared stage owns a perspective camera; copy the exact orthographic projection.
                        camera.position.copy(ortho.position);
                        camera.quaternion.copy(ortho.quaternion);
                        camera.projectionMatrix.copy(ortho.projectionMatrix);
                        camera.projectionMatrixInverse.copy(ortho.projectionMatrixInverse);
                    }
                },
                onTap: (x, y) => {
                    if (!stageState.current.building)
                        return;
                    raycaster.setFromCamera(new Vector2(x, y), stageState.current.view === 'iso' ? camera : ortho);
                    const hit = raycaster.intersectObjects(root.children)[0];
                    if (!hit)
                        return;
                    const { x: vx, y: vy, z: vz } = hit.object.userData;
                    if (typeof vx !== 'number' || typeof vy !== 'number' || typeof vz !== 'number')
                        return;
                    if (stageState.current.remove && vy >= 0)
                        edit.current(vx, vy, vz, true);
                    else if (!stageState.current.remove && (vy === -1 || hit.face?.normal.y === 1))
                        edit.current(vx, vy + 1, vz, false);
                },
            };
        },
    }, [spec, voxels]);
    return _jsxs("div", { className: css.scene, children: [building && spec.challenge?.kind === 'build-from-views' && _jsxs(_Fragment, { children: [_jsx("div", { className: css.views, role: "group", "aria-label": t('lab3dTargets'), children: ['front', 'left', 'top'].map(direction => _jsx(Projection, { t: t, view: direction, grid: targetViews?.[direction] ?? [], difference: showHints ? targetViews?.[direction].map((row, y) => row.map((cell, x) => cell !== views[direction][y]?.[x])) : undefined }, direction)) }), _jsxs("div", { className: css.toolbar, children: [_jsx("span", { children: t('lab3dCount').replace('{n}', String(builtVoxels.length)) }), spec.challenge.exactCount !== undefined && _jsx("span", { children: t('lab3dExact').replace('{n}', String(spec.challenge.exactCount)) }), spec.challenge.maxCount !== undefined && _jsx("span", { children: t('lab3dMax').replace('{n}', String(spec.challenge.maxCount)) }), requireGravity && _jsx("span", { children: t('lab3dGravity') })] })] }), _jsx("div", { className: css.toolbar, role: "group", "aria-label": t('lab3dViews'), children: ['iso', 'front', 'left', 'top'].map(direction => _jsx(Button, { type: "button", size: "sm", variant: currentView === direction ? 'primary' : 'outline', "aria-pressed": currentView === direction, disabled: drawing && !submitted && spec.challenge?.kind === 'draw-projection' && direction === spec.challenge.view, title: drawing && !submitted && spec.challenge?.kind === 'draw-projection' && direction === spec.challenge.view ? t('lab3dViewLocked') : t(viewKeys[direction]), onClick: () => setView(direction), children: t(viewKeys[direction]) }, direction)) }), active3d && _jsx("div", { className: css.stage, ref: container, role: "img", "aria-label": t('lab3dScene') }), building && _jsxs("div", { className: css.toolbar, role: "group", "aria-label": t('lab3dEditMode'), children: [_jsx(Button, { type: "button", size: "sm", variant: !remove ? 'primary' : 'outline', "aria-pressed": !remove, onClick: () => setRemove(false), children: t('lab3dPlace') }), _jsx(Button, { type: "button", size: "sm", variant: remove ? 'primary' : 'outline', "aria-pressed": remove, onClick: () => setRemove(true), children: t('lab3dRemove') }), _jsx(Button, { type: "button", size: "sm", variant: "outline", onClick: () => props.onChangeVoxels([]), children: t('lab3dClear') })] }), _jsxs("div", { className: css.columns, children: [_jsxs("div", { className: css.editor, children: [_jsx("div", { className: css.toolbar, role: "group", "aria-label": t('lab3dLayers'), children: indices.map(y => _jsx(Button, { type: "button", size: "sm", variant: layer === y ? 'primary' : 'outline', "aria-pressed": layer === y, onClick: () => setLayer(y), children: t('lab3dLayer').replace('{n}', String(y + 1)) }, y)) }), _jsx("div", { className: css.grid, role: "group", "aria-label": t('lab3dLayer').replace('{n}', String(layer + 1)), style: { gridTemplateColumns: `repeat(${spec.gridSize}, minmax(0, 1fr))` }, children: indices.flatMap(z => indices.map(x => {
                                    const filled = voxels.some(voxel => voxel[0] === x && voxel[1] === layer && voxel[2] === z);
                                    return _jsx("button", { type: "button", className: `${css.cell} ${filled ? css.filled : ''}`, "aria-pressed": filled, disabled: !building, "aria-label": t('lab3dVoxel').replace('{x}', String(x)).replace('{y}', String(layer)).replace('{z}', String(z)), onClick: () => editVoxel(x, layer, z, remove), children: filled ? t('lab3dCount').replace('{n}', '1') : t('lab3dPlus') }, `${x},${z}`);
                                })) }), !building && _jsx("div", { className: css.grid, role: "img", "aria-label": t('lab3dHeight'), style: { gridTemplateColumns: `repeat(${spec.gridSize}, minmax(0, 1fr))` }, children: indices.flatMap(z => indices.map(x => {
                                    const height = Math.max(0, ...voxels.filter(voxel => voxel[0] === x && voxel[2] === z).map(voxel => voxel[1] + 1));
                                    return _jsx("span", { className: css.cell, "aria-label": t('lab3dHeightCell').replace('{x}', String(x)).replace('{z}', String(z)).replace('{n}', String(height)), children: height }, `${x},${z}`);
                                })) })] }), drawing && spec.challenge?.kind === 'draw-projection' && _jsxs("div", { className: css.editor, children: [_jsx("span", { children: t('lab3dProjection').replace('{view}', t(viewKeys[spec.challenge.view])) }), _jsx("div", { className: css.grid, role: "group", "aria-label": t('lab3dProjection').replace('{view}', t(viewKeys[spec.challenge.view])), style: { gridTemplateColumns: `repeat(${spec.gridSize}, minmax(0, 1fr))` }, children: drawGrid.flatMap((row, y) => row.map((filled, x) => _jsx("button", { type: "button", className: `${css.cell} ${filled ? css.filled : ''}`, "aria-pressed": filled, "aria-label": t('lab3dProjectionCell').replace('{row}', String(y + 1)).replace('{col}', String(x + 1)), onClick: () => props.onChangeDrawGrid(drawGrid.map((line, rowIndex) => line.map((cell, colIndex) => rowIndex === y && colIndex === x ? !cell : cell))), children: filled ? t('lab3dCount').replace('{n}', '1') : t('lab3dPlus') }, `${x},${y}`))) })] })] }), supportNotice && _jsx("p", { role: "status", className: css.notice, children: t('lab3dSupportNotice') })] });
}
//# sourceMappingURL=VoxelViewsScene.js.map