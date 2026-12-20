import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** Physical balance rendering and keyboard-accessible pan controls. */
import { useEffect, useRef, useState } from 'react';
import { BoxGeometry, CanvasTexture, CylinderGeometry, Group, Mesh, PerspectiveCamera, PlaneGeometry, Scene } from 'three';
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { balanceScaleDifference, parseLab3dNumber } from "../../../lab3d-math.js";
import { addToyLighting, createResourceCollector, makeToyMaterial, SCENE3D_PALETTE as palette } from "../scene3d/materials.js";
import { attachOrbitPointer, mountSceneStage, probeWebGLSupport } from "../scene3d/stage.js";
import css from './lab3d.module.css';
/**
 * Render a toy balance with independent 3D and SVG stages and retained, accessible answer controls.
 * @param props - Public equation, pool selection, learner input and shared stage callbacks.
 * @returns An animated scale, finite weight pool and optional symbolic substitution editor.
 */
export function BalanceScaleScene(props) {
    const { spec, mode, active3d, addedIndices, answer, showHints, correct, t } = props;
    const [demoSide, setDemoSide] = useState('right');
    const [cancelled, setCancelled] = useState(false);
    const container = useRef(null);
    const targetSide = spec.challenge?.kind === 'balance-weights' ? spec.challenge.targetSide : demoSide;
    const pool = spec.availableWeights ?? [];
    const solving = spec.challenge?.kind === 'solve-unknown';
    const displayValue = parseLab3dNumber(answer) ?? (mode === 'demo' || !solving ? spec.unknown?.value ?? 0 : 0);
    const difference = balanceScaleDifference({ ...spec, challenge: { kind: 'balance-weights', targetSide } }, addedIndices.map(index => pool[index]), displayValue);
    const angle = Math.max(-0.32, Math.min(0.32, difference / Math.max(10, ...spec.leftWeights, ...spec.rightWeights)));
    const balanced = Math.abs(difference) < 1e-6;
    const matching = new Set();
    const remainingRight = spec.rightWeights.map((weight, index) => ({ weight, index }));
    spec.leftWeights.forEach((weight, index) => {
        const found = remainingRight.findIndex(item => item.weight === weight);
        if (found < 0)
            return;
        matching.add(`left:${index}`);
        matching.add(`right:${remainingRight[found].index}`);
        remainingRight.splice(found, 1);
    });
    const live = useRef({ props, angle, balanced, cancelled, targetSide });
    live.current = { props, angle, balanced, cancelled, targetSide };
    useEffect(() => {
        if (!active3d || !container.current)
            return;
        if (!probeWebGLSupport()) {
            live.current.props.onContextLost();
            return;
        }
        const resources = createResourceCollector();
        const textures = [];
        const scene = new Scene();
        addToyLighting(scene);
        const camera = new PerspectiveCamera(38, 1, 0.1, 100);
        function block(parent, size, position, color) {
            const mesh = new Mesh(resources.geo(new BoxGeometry(...size)), resources.mat(makeToyMaterial(color)));
            mesh.position.set(...position);
            parent.add(mesh);
            return mesh;
        }
        block(scene, [7.4, 0.35, 2.6], [0, -0.1, 0], palette.wood);
        block(scene, [0.38, 3.6, 0.38], [0, 1.8, 0], palette.sand);
        const beam = new Group();
        beam.position.y = 3.6;
        scene.add(beam);
        block(beam, [6.4, 0.18, 0.26], [0, 0, 0], palette.coral);
        const pinMaterial = resources.mat(makeToyMaterial(palette.amber, { emissive: palette.leaf, emissiveIntensity: 0 }));
        const pin = new Mesh(resources.geo(new CylinderGeometry(0.22, 0.22, 0.6, 24)), pinMaterial);
        pin.rotation.x = Math.PI / 2;
        pin.position.set(0, 3.6, 0.1);
        scene.add(pin);
        const pans = { left: new Group(), right: new Group() };
        for (const pan of Object.values(pans)) {
            scene.add(pan);
            const dish = new Mesh(resources.geo(new CylinderGeometry(1.15, 0.85, 0.15, 32)), resources.mat(makeToyMaterial(palette.sky)));
            pan.add(dish);
            for (const z of [-0.7, 0.7])
                block(pan, [0.035, 1.6, 0.035], [0, 0.8, z], palette.stone);
        }
        const items = [];
        function weight(label, side, color, cancel, poolIndex) {
            const group = new Group();
            pans[side].add(group);
            const material = resources.mat(makeToyMaterial(color, { transparent: true }));
            const shape = items.length % 2 ? new BoxGeometry(0.4, 0.4, 0.4) : new CylinderGeometry(0.22, 0.25, 0.4, 20);
            group.add(new Mesh(resources.geo(shape), material));
            const canvas = document.createElement('canvas');
            canvas.width = 192;
            canvas.height = 128;
            const ctx = canvas.getContext('2d');
            if (ctx) {
                ctx.fillStyle = '#fffdf6';
                ctx.fillRect(0, 0, 192, 128);
                ctx.fillStyle = '#302a28';
                ctx.font = '500 54px sans-serif';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(label, 96, 64, 184);
                const texture = new CanvasTexture(canvas);
                textures.push(texture);
                const labelMaterial = resources.mat(makeToyMaterial(palette.white, { transparent: true }));
                labelMaterial.map = texture;
                const plate = new Mesh(resources.geo(new PlaneGeometry(0.4, 0.27)), labelMaterial);
                plate.rotation.x = -Math.PI / 2;
                plate.position.y = 0.206;
                group.add(plate);
            }
            items.push({ group, side, cancel, ...(poolIndex !== undefined ? { poolIndex } : {}) });
        }
        for (const side of ['left', 'right']) {
            const values = side === 'left' ? spec.leftWeights : spec.rightWeights;
            values.forEach((value, index) => weight(String(value), side, [palette.amber, palette.mint, palette.coral][index % 3], matching.has(`${side}:${index}`)));
            if (spec.unknown?.side === side)
                for (let i = 0; i < spec.unknown.count; i++)
                    weight(spec.unknown.symbol, side, palette.lavender, false);
        }
        pool.forEach((value, index) => weight(String(value), 'right', palette.mint, false, index));
        let detach = () => { };
        let stage;
        let tilt = 0;
        let fade = 0;
        const dispose = () => { detach(); textures.forEach(texture => texture.dispose()); resources.dispose(); };
        try {
            stage = mountSceneStage(container.current, {
                scene, camera,
                onFrame: ({ dt, orbit, width, height, reducedMotion }) => {
                    const current = live.current;
                    tilt += (current.angle - tilt) * (reducedMotion ? 1 : 1 - Math.exp(-8 * dt));
                    fade += ((current.cancelled ? 1 : 0) - fade) * (reducedMotion ? 1 : 1 - Math.exp(-7 * dt));
                    // Positive left-minus-right mass lowers the left end; pans remain in world vertical.
                    beam.rotation.z = tilt;
                    pans.left.position.set(-3 * Math.cos(tilt), 2 - 3 * Math.sin(tilt), 0);
                    pans.right.position.set(3 * Math.cos(tilt), 2 + 3 * Math.sin(tilt), 0);
                    pinMaterial.emissiveIntensity = current.balanced ? 0.65 : 0;
                    const counts = { left: 0, right: 0 };
                    for (const item of items) {
                        const selected = item.poolIndex === undefined || current.props.addedIndices.includes(item.poolIndex);
                        item.group.visible = selected;
                        if (!selected)
                            continue;
                        const side = item.poolIndex === undefined ? item.side : current.targetSide;
                        if (item.group.parent !== pans[side])
                            pans[side].add(item.group);
                        const index = counts[side]++;
                        item.group.position.set((index % 3 - 1) * 0.5, 0.3 + Math.floor(index / 9) * 0.45, (Math.floor(index / 3) % 3 - 1) * 0.5);
                        item.group.traverse(object => { if (object instanceof Mesh && !Array.isArray(object.material))
                            object.material.opacity = item.cancel ? 1 - fade * 0.88 : 1; });
                    }
                    const distance = 14 * Math.max(1, height / width);
                    const polar = Math.min(1.12, orbit.polar + 0.48);
                    camera.position.set(Math.sin(orbit.azimuth) * Math.sin(polar) * distance, 2 + Math.cos(polar) * distance, Math.cos(orbit.azimuth) * Math.sin(polar) * distance);
                    camera.lookAt(0, 2, 0);
                },
                onContextLost: () => live.current.props.onContextLost(), dispose,
            });
            detach = attachOrbitPointer(container.current, stage.orbit);
            const mounted = stage;
            live.current.props.onCaptureSnapshot(() => { const png = mounted.captureSnapshot(); mounted.dispose(); return png; });
        }
        catch {
            stage?.dispose();
            dispose();
            live.current.props.onContextLost();
        }
        return () => { live.current.props.onCaptureSnapshot(undefined); stage?.dispose(); };
    }, [active3d, spec]);
    const panLabels = (side) => {
        const fixed = side === 'left' ? spec.leftWeights : spec.rightWeights;
        return _jsxs("div", { className: css.pan, "aria-label": t(side === 'left' ? 'lab3dLeftPan' : 'lab3dRightPan'), children: [_jsx("span", { children: t(side === 'left' ? 'lab3dLeftPan' : 'lab3dRightPan') }), _jsxs("div", { className: css.toolbar, children: [fixed.map((mass, index) => _jsx("span", { className: `${css.mass} ${cancelled && matching.has(`${side}:${index}`) ? css.cancelled : ''}`, children: mass }, `fixed:${index}`)), spec.unknown?.side === side && Array.from({ length: spec.unknown.count }, (_, index) => _jsx("span", { className: css.mass, children: spec.unknown.symbol }, `unknown:${index}`)), side === targetSide && addedIndices.map(index => _jsx("button", { className: css.mass, type: "button", disabled: correct, "aria-label": t('lab3dRemoveWeight').replace('{n}', String(pool[index])).replace('{i}', String(index + 1)), onClick: () => props.onChangeAdded(addedIndices.filter(value => value !== index)), children: pool[index] }, `pool:${index}`))] })] });
    };
    return _jsxs("div", { className: css.scene, children: [active3d ? _jsx("div", { ref: container, className: css.stage, role: "img", "aria-label": t('lab3dScene') }, "balance-webgl")
                : _jsxs("svg", { className: css.flatStage, viewBox: "0 0 440 220", role: "img", "aria-label": t('lab3dBalance'), children: [_jsx("path", { d: "M125 202H315M220 202V55", className: css.apparatus }), _jsx("g", { transform: `translate(220 55) rotate(${-angle * 180 / Math.PI})`, children: _jsx("path", { d: "M-145 0H145", className: css.apparatus }) }), [-1, 1].map(side => {
                            const x = 220 + side * 145 * Math.cos(angle), y = 55 - side * 145 * Math.sin(angle);
                            return _jsx("g", { children: _jsx("path", { d: `M${x} ${y}v95m-48 0h96l-12 13h-72z`, className: css.apparatus }) }, side);
                        }), _jsx("circle", { cx: 220, cy: 55, r: 8, className: balanced ? css.balanceLight : css.balancePin })] }, "balance-flat"), _jsxs("div", { className: css.pans, children: [panLabels('left'), panLabels('right')] }), _jsx("p", { className: css.notice, role: "status", children: t(balanced ? 'lab3dBalanced' : difference > 0 ? 'lab3dLeftHeavy' : 'lab3dRightHeavy') }), mode === 'demo' && !solving && _jsx("div", { className: css.toolbar, role: "group", "aria-label": t('lab3dAddedWeights'), children: ['left', 'right'].map(side => _jsx(Button, { type: "button", size: "sm", variant: "outline", "aria-pressed": demoSide === side, onClick: () => setDemoSide(side), children: t(side === 'left' ? 'lab3dLeftPan' : 'lab3dRightPan') }, side)) }), pool.length > 0 && !solving && _jsx("div", { className: css.toolbar, role: "group", "aria-label": t('lab3dWeightPool'), children: pool.map((mass, index) => _jsx(Button, { type: "button", size: "sm", variant: "outline", disabled: correct || addedIndices.includes(index), "aria-label": t('lab3dAddWeight').replace('{n}', String(mass)).replace('{i}', String(index + 1)), onClick: () => props.onChangeAdded([...addedIndices, index]), children: mass }, index)) }), solving && _jsxs("label", { className: css.answer, children: [t('lab3dUnknownValue').replace('{symbol}', spec.unknown?.symbol ?? 'x'), _jsx("input", { type: "text", inputMode: "decimal", value: answer, disabled: correct, onChange: event => props.onChangeAnswer(event.target.value) })] }), solving && (mode === 'demo' || showHints) && _jsx(Button, { type: "button", size: "sm", variant: "outline", disabled: !matching.size, onClick: () => setCancelled(value => !value), children: t(cancelled ? 'lab3dRestoreConstants' : 'lab3dCancelConstants') })] });
}
//# sourceMappingURL=BalanceScaleScene.js.map