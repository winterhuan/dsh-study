import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** Unit-block filling and equal-base/equal-height vessel exploration. */
import { useEffect, useRef, useState } from 'react';
import { BoxGeometry, ConeGeometry, CylinderGeometry, DoubleSide, EdgesGeometry, Group, LineBasicMaterial, LineSegments, Mesh, PerspectiveCamera, Scene, TorusGeometry } from 'three';
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { addToyLighting, createResourceCollector, makeToyMaterial, SCENE3D_PALETTE as palette } from "../scene3d/materials.js";
import { attachOrbitPointer, mountSceneStage, probeWebGLSupport } from "../scene3d/stage.js";
import css from './lab3d.module.css';
const pourKeys = ['lab3dPourFirst', 'lab3dPourSecond', 'lab3dPourThird'];
const blockColors = [palette.sky, palette.coral, palette.mint, palette.amber, palette.lavender];
/**
 * Render volume demonstrations and locked challenges with SVG equivalents of both 3D scenes.
 * @param props - Valid public measurements, retained input, hint state and scene lifecycle callbacks.
 * @returns A box/pouring stage, exploration controls and a numerical answer input in challenge mode.
 */
export function VolumeContainerScene(props) {
    const { spec, mode, active3d, answer, showHints, correct, t } = props;
    const box = spec.variant === 'fill-box';
    const [length, width, height] = spec.dimensions ?? [1, 1, 1];
    const total = length * width * height;
    const [count, setCount] = useState(spec.prefilledCount ?? 0);
    const [pours, setPours] = useState(spec.initialPours ?? 0);
    const container = useRef(null);
    const live = useRef({ props, count, pours });
    live.current = { props, count, pours };
    const demo = mode === 'demo';
    const shownCount = demo || correct ? count : spec.prefilledCount ?? 0;
    const shownPours = demo || correct ? pours : spec.initialPours ?? 0;
    const hintBlock = (index) => showHints && index < length * width && (index < length || index % length === 0);
    useEffect(() => {
        if (!correct)
            return;
        if (box) {
            const timer = window.setInterval(() => setCount(previous => {
                const next = Math.min(total, previous + length);
                if (next === total)
                    window.clearInterval(timer);
                return next;
            }), 180);
            return () => window.clearInterval(timer);
        }
        // Replay all three full cones, independent of the exercise's initial water level.
        setPours(0);
        let step = 0;
        const timer = window.setInterval(() => {
            step += 1;
            setPours(step);
            if (step === 3)
                window.clearInterval(timer);
        }, 900);
        return () => window.clearInterval(timer);
    }, [correct, box, total, length]);
    useEffect(() => {
        if (!active3d || !container.current)
            return;
        if (!probeWebGLSupport()) {
            live.current.props.onContextLost();
            return;
        }
        const resources = createResourceCollector();
        const scene = new Scene();
        addToyLighting(scene);
        const camera = new PerspectiveCamera(38, 1, 0.1, 150);
        const root = new Group();
        scene.add(root);
        const blocks = [];
        let water;
        let cone;
        let coneWater;
        let stream;
        let radius = 1;
        let vesselHeight = 1;
        let span;
        let centerY;
        if (box) {
            const boxGeometry = resources.geo(new BoxGeometry(length, height, width));
            const glass = new Mesh(boxGeometry, resources.mat(makeToyMaterial(palette.sky, { transparent: true, opacity: 0.06, side: DoubleSide })));
            glass.position.y = height / 2;
            const edges = new LineSegments(resources.geo(new EdgesGeometry(boxGeometry)), resources.mat(new LineBasicMaterial({ color: palette.deepSea })));
            glass.add(edges);
            root.add(glass);
            const unitGeometry = resources.geo(new BoxGeometry(0.94, 0.94, 0.94));
            for (let index = 0; index < total; index++) {
                const x = index % length, z = Math.floor(index / length) % width, y = Math.floor(index / (length * width));
                const unit = new Mesh(unitGeometry, resources.mat(makeToyMaterial(blockColors[y % blockColors.length], { transparent: true })));
                unit.position.set(x - length / 2 + 0.5, y + 0.5, z - width / 2 + 0.5);
                root.add(unit);
                blocks.push(unit);
            }
            span = Math.max(length, width, height) + 2;
            centerY = height / 2;
        }
        else {
            radius = spec.radius ?? 1;
            vesselHeight = spec.height ?? 1;
            const glass = resources.mat(makeToyMaterial(palette.sky, { transparent: true, opacity: 0.23, side: DoubleSide }));
            const liquid = resources.mat(makeToyMaterial(palette.water, { transparent: true, opacity: 0.85 }));
            const cylinder = new Mesh(resources.geo(new CylinderGeometry(radius, radius, vesselHeight, 48, 1, true)), glass);
            cylinder.position.set(radius * 1.7, vesselHeight / 2, 0);
            root.add(cylinder);
            const floor = new Mesh(resources.geo(new CylinderGeometry(radius, radius, 0.035, 48)), glass);
            floor.position.set(radius * 1.7, 0, 0);
            root.add(floor);
            water = new Mesh(resources.geo(new CylinderGeometry(radius * 0.97, radius * 0.97, 1, 48)), liquid);
            water.position.x = radius * 1.7;
            root.add(water);
            for (const fraction of [1 / 3, 2 / 3, 1]) {
                const ring = new Mesh(resources.geo(new TorusGeometry(radius, radius * 0.018, 8, 48)), resources.mat(makeToyMaterial(palette.deepSea)));
                ring.rotation.x = Math.PI / 2;
                ring.position.set(radius * 1.7, vesselHeight * fraction, 0);
                root.add(ring);
            }
            cone = new Group();
            cone.position.set(-radius * 1.7, vesselHeight / 2, 0);
            root.add(cone);
            const shell = new Mesh(resources.geo(new ConeGeometry(radius, vesselHeight, 48, 1, true)), glass);
            shell.rotation.z = Math.PI;
            cone.add(shell);
            coneWater = new Mesh(resources.geo(new ConeGeometry(radius * 0.96, vesselHeight * 0.96, 48)), liquid);
            coneWater.rotation.z = Math.PI;
            cone.add(coneWater);
            stream = new Mesh(resources.geo(new CylinderGeometry(radius * 0.055, radius * 0.055, vesselHeight, 12)), liquid);
            stream.position.set(radius * 1.7, vesselHeight * 1.45, 0);
            root.add(stream);
            span = Math.max(radius * 6, vesselHeight * 2.3);
            centerY = vesselHeight * 0.6;
        }
        let detach = () => { };
        let stage;
        let level = spec.initialPours ?? 0;
        let previousPours = level;
        let pourAnimation = 1;
        try {
            stage = mountSceneStage(container.current, {
                scene, camera,
                onFrame: ({ dt, orbit, width: stageWidth, height: stageHeight, reducedMotion }) => {
                    const current = live.current;
                    const explore = current.props.mode === 'demo' || current.props.correct;
                    const visibleCount = explore ? current.count : spec.prefilledCount ?? 0;
                    blocks.forEach((unit, index) => {
                        const hinted = current.props.showHints && index < length * width && (index < length || index % length === 0);
                        unit.visible = index < visibleCount || hinted;
                        if (!Array.isArray(unit.material))
                            unit.material.opacity = index < visibleCount ? 1 : 0.35;
                    });
                    const targetPours = explore ? current.pours : spec.initialPours ?? 0;
                    if (targetPours > previousPours)
                        pourAnimation = 0;
                    previousPours = targetPours;
                    pourAnimation = Math.min(1, pourAnimation + dt / 0.8);
                    level += (targetPours - level) * (reducedMotion ? 1 : 1 - Math.exp(-5 * dt));
                    if (water) {
                        const waterHeight = Math.max(0.001, level / 3 * vesselHeight);
                        water.visible = level > 0.001;
                        water.scale.y = waterHeight;
                        water.position.y = waterHeight / 2;
                    }
                    const pouring = pourAnimation < 1 && targetPours > 0 && !reducedMotion;
                    const tilt = pouring ? Math.sin(pourAnimation * Math.PI) : 0;
                    if (cone) {
                        cone.rotation.z = -tilt * 1.5;
                        cone.position.x = -radius * 1.7 + tilt * radius * 2.9;
                        cone.position.y = vesselHeight / 2 + tilt * vesselHeight * 1.25;
                    }
                    if (coneWater)
                        coneWater.visible = targetPours < 3 || pouring;
                    if (stream)
                        stream.visible = pouring && tilt > 0.8;
                    const distance = span * 2.2 * Math.max(1, stageHeight / stageWidth);
                    const polar = Math.min(1.12, orbit.polar + 0.35);
                    camera.position.set(Math.sin(orbit.azimuth + 0.3) * Math.sin(polar) * distance, centerY + Math.cos(polar) * distance, Math.cos(orbit.azimuth + 0.3) * Math.sin(polar) * distance);
                    camera.lookAt(0, centerY, 0);
                },
                onContextLost: () => live.current.props.onContextLost(),
                dispose: () => { detach(); resources.dispose(); },
            });
            detach = attachOrbitPointer(container.current, stage.orbit);
            const mounted = stage;
            live.current.props.onCaptureSnapshot(() => { const png = mounted.captureSnapshot(); mounted.dispose(); return png; });
        }
        catch {
            stage?.dispose();
            resources.dispose();
            live.current.props.onContextLost();
        }
        return () => { live.current.props.onCaptureSnapshot(undefined); stage?.dispose(); };
    }, [active3d, spec, box, length, width, height, total]);
    function flatBox() {
        const scale = Math.min(330 / (length + width), 175 / (height + (length + width) * 0.4));
        const point = (x, y, z) => [200 + (x - length / 2 - z + width / 2) * scale, 195 - y * scale - (x + z) * scale * 0.4];
        const polygon = (points) => points.map(p => p.join(',')).join(' ');
        const corners = [[0, 0, 0], [length, 0, 0], [length, 0, width], [0, 0, width], [0, height, 0], [length, height, 0], [length, height, width], [0, height, width]];
        return _jsxs("svg", { className: css.flatStage, viewBox: "0 0 400 240", role: "img", "aria-label": t('lab3dBox'), children: [Array.from({ length: total }, (_, index) => {
                    if (index >= shownCount && !hintBlock(index))
                        return null;
                    const x = index % length, z = Math.floor(index / length) % width, y = Math.floor(index / (length * width));
                    return _jsx("g", { "data-block": index, opacity: index < shownCount ? 1 : 0.3, children: [[[x, y, z], [x + 1, y, z], [x + 1, y + 1, z], [x, y + 1, z]], [[x, y, z], [x, y, z + 1], [x, y + 1, z + 1], [x, y + 1, z]], [[x, y + 1, z], [x + 1, y + 1, z], [x + 1, y + 1, z + 1], [x, y + 1, z + 1]]].map((face, faceIndex) => _jsx("polygon", { points: polygon(face.map(p => point(p[0], p[1], p[2]))), fill: `#${blockColors[y % blockColors.length].toString(16)}`, className: css.unitFace }, faceIndex)) }, index);
                }), [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]].map(([a, b]) => {
                    const start = corners[a], end = corners[b];
                    const [x1, y1] = point(start[0], start[1], start[2]), [x2, y2] = point(end[0], end[1], end[2]);
                    return _jsx("line", { x1: x1, y1: y1, x2: x2, y2: y2, className: css.boxEdge }, `${a}:${b}`);
                })] }, "box-flat");
    }
    return _jsxs("div", { className: css.scene, children: [active3d ? _jsx("div", { ref: container, className: css.stage, role: "img", "aria-label": t('lab3dScene') }, "volume-webgl") : box ? flatBox()
                : _jsxs("svg", { className: css.flatStage, viewBox: "0 0 440 250", role: "img", "aria-label": t('lab3dConeCylinder'), children: [_jsx("path", { d: "M45 48L100 208L155 48Z", className: css.water }), _jsx("ellipse", { cx: 100, cy: 48, rx: 55, ry: 13, className: css.boxEdge }), _jsx("rect", { x: 245, y: 208 - shownPours / 3 * 160, width: 110, height: shownPours / 3 * 160, className: css.water, "data-water-level": shownPours }), _jsx("path", { d: "M245 48V208Q300 230 355 208V48", className: css.boxEdge }), _jsx("ellipse", { cx: 300, cy: 48, rx: 55, ry: 13, className: css.boxEdge }), [1, 2, 3].map(n => _jsxs("g", { children: [_jsx("line", { x1: 245, x2: 365, y1: 208 - n / 3 * 160, y2: 208 - n / 3 * 160, className: css.tick }), _jsx("text", { x: 372, y: 213 - n / 3 * 160, children: t('lab3dThirdMark').replace('{n}', String(n)) })] }, n)), _jsx("text", { x: 100, y: 245, textAnchor: "middle", children: t('lab3dCone') }), _jsx("text", { x: 300, y: 245, textAnchor: "middle", children: t('lab3dCylinder') })] }, "cone-flat"), box ? _jsxs(_Fragment, { children: [_jsx("p", { children: t('lab3dDimensions').replace('{l}', String(length)).replace('{w}', String(width)).replace('{h}', String(height)) }), _jsx("p", { className: css.notice, children: t('lab3dUnit').replace('{unit}', spec.unitLabel ?? 'cm³') }), _jsx("output", { "aria-live": "polite", children: t('lab3dCount').replace('{n}', String(shownCount)) }), demo && _jsxs(_Fragment, { children: [_jsxs("label", { className: css.slider, children: [t('lab3dFillProgress'), _jsx("input", { type: "range", min: 0, max: total, step: 1, value: count, onChange: event => setCount(Number(event.target.value)) })] }), _jsxs("div", { className: css.toolbar, children: [_jsx(Button, { type: "button", size: "sm", variant: "outline", onClick: () => setCount(n => Math.min(total, n + length)), children: t('lab3dFillRow') }), _jsx(Button, { type: "button", size: "sm", variant: "outline", onClick: () => setCount(n => Math.min(total, n + length * width)), children: t('lab3dFillLayer') }), _jsx(Button, { type: "button", size: "sm", variant: "outline", onClick: () => setCount(total), children: t('lab3dFillAll') })] })] })] }) : _jsxs(_Fragment, { children: [_jsx("p", { children: t('lab3dSameBaseHeight').replace('{r}', String(spec.radius)).replace('{h}', String(spec.height)) }), _jsx("output", { "aria-live": "polite", children: t('lab3dPours').replace('{n}', String(shownPours)) }), demo && _jsxs("div", { className: css.toolbar, children: [_jsx(Button, { type: "button", size: "sm", variant: "outline", disabled: pours === 3, onClick: () => setPours(n => Math.min(3, n + 1)), children: t(pourKeys[Math.min(2, pours)]) }), _jsx(Button, { type: "button", size: "sm", variant: "outline", onClick: () => setPours(0), children: t('lab3dClear') })] })] }), !demo && _jsxs("label", { className: css.answer, children: [t('lab3dVolumeAnswer'), _jsx("input", { type: "text", inputMode: "decimal", value: answer, disabled: correct, onChange: event => props.onChangeAnswer(event.target.value) })] })] });
}
//# sourceMappingURL=VolumeContainerScene.js.map