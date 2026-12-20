import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useRef, useState } from 'react';
import { BoxGeometry, CanvasTexture, Color, DoubleSide, Group, Mesh, MeshStandardMaterial, PerspectiveCamera, Quaternion, Raycaster, Scene, Vector2, Vector3 } from 'three';
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { validateCubeNet } from "../../../lab3d-math.js";
import { addToyLighting, createResourceCollector, makeToyMaterial, SCENE3D_PALETTE } from "../scene3d/materials.js";
import { attachOrbitPointer, mountSceneStage, probeWebGLSupport } from "../scene3d/stage.js";
import css from './lab3d.module.css';
const colors = [SCENE3D_PALETTE.coral, SCENE3D_PALETTE.sky, SCENE3D_PALETTE.mint, SCENE3D_PALETTE.amber, SCENE3D_PALETTE.lavender, SCENE3D_PALETTE.blush];
function emptyNeighbors(cells) {
    const occupied = new Set(cells.map(cell => `${cell.row},${cell.col}`));
    const empty = new Map();
    for (const cell of cells)
        for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
            const row = cell.row + dr, col = cell.col + dc;
            if (Math.abs(row) <= 20 && Math.abs(col) <= 20 && !occupied.has(`${row},${col}`))
                empty.set(`${row},${col}`, { row, col });
        }
    return [...empty.values()];
}
function hingeFor(parent, child) {
    if (child.col > parent.col)
        return 'right';
    if (child.col < parent.col)
        return 'left';
    return child.row > parent.row ? 'bottom' : 'top';
}
function hingeOffset(edge) {
    return edge === 'right' ? [0.5, 0] : edge === 'left' ? [-0.5, 0] : edge === 'bottom' ? [0, 0.5] : [0, -0.5];
}
/**
 * Render a hinged cube net with equivalent keyboard-accessible flat selection controls.
 * @param props - Validated net, challenge locks, retained selections and stage lifecycle callbacks.
 * @returns The fold controls, optional WebGL scene and flat net editor.
 */
export function CubeNetScene(props) {
    const { spec, mode, active3d, foldLocked, maxFold, selectedCellId, selectedEmptyCell, submittedResult, t } = props;
    const [fold, setFold] = useState(0);
    const container = useRef(null);
    const latest = useRef(props);
    latest.current = props;
    const foldTarget = useRef(0);
    const allowedFold = foldLocked ? 0 : Math.max(0, Math.min(1, maxFold));
    foldTarget.current = Math.min(fold, allowedFold);
    const baseValidation = validateCubeNet(spec.cells, spec.baseCellId);
    const completing = mode === 'challenge' && spec.challenge?.kind === 'complete-net';
    const empties = completing ? emptyNeighbors(spec.cells) : [];
    const cells = [...spec.cells];
    let folds = baseValidation.folds;
    let oppositeMap = baseValidation.oppositeMap;
    let conflicts = [];
    if (completing && submittedResult && selectedEmptyCell) {
        const extra = { ...selectedEmptyCell, id: '__submitted__', label: t('lab3dPlus') };
        cells.push(extra);
        try {
            const completed = validateCubeNet(cells, spec.baseCellId);
            folds = completed.folds;
            oppositeMap = completed.oppositeMap;
        }
        catch {
            // The five-face tree still animates an invalid sixth face, exposing its overlap.
            const parent = spec.cells.find(cell => Math.abs(cell.row - extra.row) + Math.abs(cell.col - extra.col) === 1);
            folds = [...folds, { id: extra.id, parentId: parent.id, hingeEdge: hingeFor(parent, extra), normal: [0, 0, 0] }];
            conflicts = [extra.id];
        }
    }
    const model = useRef({ cells, folds, conflicts, oppositeMap });
    model.current = { cells, folds, conflicts, oppositeMap };
    useEffect(() => {
        if (submittedResult?.outcome === 'correct')
            setFold(1);
    }, [submittedResult]);
    useEffect(() => {
        if (!active3d || !container.current)
            return;
        if (!probeWebGLSupport()) {
            latest.current.onContextLost();
            return;
        }
        const resources = createResourceCollector();
        const textures = [];
        const scene = new Scene();
        const root = new Group();
        scene.add(root);
        addToyLighting(scene);
        const camera = new PerspectiveCamera(38, 1, 0.1, 100);
        const centers = new Map();
        const hinges = [];
        const faces = [];
        const base = spec.cells.find(cell => cell.id === spec.baseCellId);
        const raycaster = new Raycaster();
        let currentFold = foldTarget.current;
        for (const item of model.current.folds) {
            const cell = model.current.cells.find(candidate => candidate.id === item.id);
            const center = new Group();
            if (!item.parentId)
                root.add(center);
            else {
                const hinge = new Group();
                const [x, z] = hingeOffset(item.hingeEdge);
                hinge.position.set(x, 0, z);
                center.position.set(x, 0, z);
                centers.get(item.parentId).add(hinge);
                hinge.add(center);
                hinges.push({ group: hinge, edge: item.hingeEdge });
            }
            centers.set(item.id, center);
            const color = new Color(colors[faces.length % colors.length]);
            if (cell.color && /^(#[\da-f]{3,8}|[a-z]+)$/iu.test(cell.color))
                color.set(cell.color);
            const material = resources.mat(makeToyMaterial(color.getHex(), { side: DoubleSide }));
            const canvas = document.createElement('canvas');
            canvas.width = canvas.height = 256;
            const context = canvas.getContext('2d');
            if (context) {
                context.fillStyle = '#ffffff';
                context.fillRect(0, 0, 256, 256);
                context.fillStyle = '#292929';
                context.font = '500 100px sans-serif';
                context.textAlign = 'center';
                context.textBaseline = 'middle';
                context.fillText(cell.label ?? cell.id, 128, 128, 230);
                const texture = new CanvasTexture(canvas);
                textures.push(texture);
                material.map = texture;
            }
            const mesh = new Mesh(resources.geo(new BoxGeometry(0.96, 0.035, 0.96)), material);
            mesh.userData = { cubeCellId: cell.id };
            center.add(mesh);
            faces.push({ id: cell.id, mesh, color });
        }
        function applyFold(amount) {
            for (const { group, edge } of hinges) {
                const angle = amount * Math.PI / 2;
                if (edge === 'left' || edge === 'right')
                    group.rotation.z = (edge === 'right' ? 1 : -1) * angle;
                else
                    group.rotation.x = (edge === 'top' ? 1 : -1) * angle;
            }
        }
        if (model.current.conflicts.length) {
            applyFold(1);
            root.updateMatrixWorld(true);
            const normals = new Map();
            for (const face of faces) {
                const normal = new Vector3(0, 1, 0).applyQuaternion(face.mesh.getWorldQuaternion(new Quaternion())).toArray().map(Math.round).join(',');
                const previous = normals.get(normal);
                if (previous)
                    model.current.conflicts.push(previous, face.id);
                normals.set(normal, face.id);
            }
        }
        for (const empty of emptyNeighbors(spec.cells)) {
            if (!completing || (submittedResult && selectedEmptyCell?.row === empty.row && selectedEmptyCell.col === empty.col))
                continue;
            const material = resources.mat(makeToyMaterial(SCENE3D_PALETTE.sky, { transparent: true, opacity: 0.2 }));
            const mesh = new Mesh(resources.geo(new BoxGeometry(0.9, 0.025, 0.9)), material);
            mesh.position.set(empty.col - base.col, -0.03, empty.row - base.row);
            mesh.userData = { emptyRow: empty.row, emptyCol: empty.col };
            root.add(mesh);
        }
        let detach = () => { };
        let stage;
        try {
            const extent = Math.max(4, ...spec.cells.map(cell => Math.max(Math.abs(cell.col - base.col), Math.abs(cell.row - base.row)) + 2));
            stage = mountSceneStage(container.current, {
                scene, camera,
                onFrame: ({ dt, orbit, reducedMotion, width, height }) => {
                    currentFold += (foldTarget.current - currentFold) * (reducedMotion ? 1 : Math.min(1, dt * 9));
                    applyFold(currentFold);
                    const distance = extent * 2.1 * Math.max(1, height / width);
                    camera.position.set(Math.sin(orbit.azimuth + 0.4) * Math.sin(orbit.polar) * distance, Math.cos(orbit.polar) * distance, Math.cos(orbit.azimuth + 0.4) * Math.sin(orbit.polar) * distance);
                    camera.lookAt(0, 0.4, 0);
                    for (const face of faces) {
                        const selected = face.id === latest.current.selectedCellId;
                        const opposite = latest.current.mode === 'demo' && face.id === model.current.oppositeMap[latest.current.selectedCellId ?? ''];
                        const material = face.mesh.material;
                        if (material instanceof MeshStandardMaterial) {
                            material.emissive.setHex(model.current.conflicts.includes(face.id) ? 0xd94c4c : selected ? 0x276bb0 : opposite ? 0x28815b : 0);
                            material.emissiveIntensity = 0.5;
                        }
                    }
                },
                onContextLost: () => latest.current.onContextLost(),
                dispose: () => { detach(); textures.forEach(texture => texture.dispose()); resources.dispose(); },
            });
            const mounted = stage;
            detach = attachOrbitPointer(container.current, stage.orbit, { onTap: (x, y) => {
                    raycaster.setFromCamera(new Vector2(x, y), camera);
                    const hit = raycaster.intersectObjects(root.children, true)[0]?.object.userData;
                    if (typeof hit?.cubeCellId === 'string')
                        latest.current.onSelectCell(hit.cubeCellId);
                    else if (typeof hit?.emptyRow === 'number' && typeof hit.emptyCol === 'number')
                        latest.current.onSelectEmptyCell({ row: hit.emptyRow, col: hit.emptyCol });
                } });
            latest.current.onCaptureSnapshot(() => { const png = mounted.captureSnapshot(); mounted.dispose(); return png; });
        }
        catch {
            stage?.dispose();
            textures.forEach(texture => texture.dispose());
            resources.dispose();
            latest.current.onContextLost();
        }
        return () => { latest.current.onCaptureSnapshot(undefined); stage?.dispose(); };
    }, [active3d, spec, completing, submittedResult, selectedEmptyCell]);
    const positions = [...cells, ...empties];
    const minRow = Math.min(...positions.map(cell => cell.row));
    const minCol = Math.min(...positions.map(cell => cell.col));
    const rows = Math.max(...positions.map(cell => cell.row)) - minRow + 1;
    const cols = Math.max(...positions.map(cell => cell.col)) - minCol + 1;
    return _jsxs("div", { className: css.scene, children: [active3d && _jsx("div", { className: css.stage, ref: container, role: "img", "aria-label": t('lab3dScene') }), _jsxs("div", { className: css.net, role: "group", "aria-label": t('lab3dNet'), style: { gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${rows}, auto)` }, children: [cells.map((cell, index) => _jsxs("button", { type: "button", className: `${css.cell} ${css.face} ${mode === 'demo' && oppositeMap[selectedCellId ?? ''] === cell.id ? css.opposite : ''} ${conflicts.includes(cell.id) ? css.conflict : ''}`, style: { gridColumn: cell.col - minCol + 1, gridRow: cell.row - minRow + 1, '--face-color': `#${colors[index % colors.length].toString(16)}` }, "aria-label": t('lab3dFace').replace('{label}', cell.label ?? cell.id), "aria-pressed": selectedCellId === cell.id, onClick: () => props.onSelectCell(cell.id), children: [cell.label ?? cell.id, cell.id === spec.baseCellId && _jsx("span", { children: t('lab3dBase') })] }, cell.id)), empties.filter(empty => !cells.some(cell => cell.row === empty.row && cell.col === empty.col)).map(empty => _jsx("button", { type: "button", className: `${css.cell} ${css.empty}`, style: { gridColumn: empty.col - minCol + 1, gridRow: empty.row - minRow + 1 }, "aria-label": t('lab3dEmpty').replace('{row}', String(empty.row)).replace('{col}', String(empty.col)), "aria-pressed": selectedEmptyCell?.row === empty.row && selectedEmptyCell.col === empty.col, onClick: () => props.onSelectEmptyCell(empty), children: t('lab3dPlus') }, `${empty.row},${empty.col}`))] }), _jsxs("label", { className: css.slider, children: [t('lab3dFold'), _jsx("input", { type: "range", min: 0, max: allowedFold, step: 0.01, value: foldTarget.current, disabled: foldLocked, onChange: event => setFold(Number(event.target.value)) }), _jsx("output", { children: t('lab3dFoldValue').replace('{n}', String(Math.round(foldTarget.current * 90))) })] }), _jsxs("div", { className: css.toolbar, children: [_jsx(Button, { type: "button", size: "sm", variant: "outline", onClick: () => setFold(0), children: t('lab3dUnfold') }), _jsx(Button, { type: "button", size: "sm", variant: "outline", disabled: allowedFold < 0.5, onClick: () => setFold(0.5), children: t('lab3dHalfFold') }), _jsx(Button, { type: "button", size: "sm", variant: "outline", disabled: allowedFold < 1, onClick: () => setFold(1), children: t('lab3dFullFold') })] }), foldLocked && _jsx("p", { className: css.notice, children: t('lab3dFoldLocked') })] });
}
//# sourceMappingURL=CubeNetScene.js.map