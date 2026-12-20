import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** Bilingual toy dioramas with equivalent pointer, keyboard and flat scene controls. */
import { useEffect, useRef } from 'react';
import { BoxGeometry, ConeGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, PerspectiveCamera, Raycaster, Scene, SphereGeometry, TorusGeometry, Vector2 } from 'three';
import { Button, IconSpeakerOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { useTextSpeaker } from "../english-speech.js";
import { companionAudioState, onCompanionInterrupt } from "../companion/companion-bus.js";
import { addToyLighting, createResourceCollector, makeToyMaterial, SCENE3D_PALETTE as palette } from "../scene3d/materials.js";
import { attachOrbitPointer, mountSceneStage, probeWebGLSupport } from "../scene3d/stage.js";
import css from './lab3d.module.css';
const sceneNames = { room: 'lab3dRoom', park: 'lab3dPark', shop: 'lab3dShop', 'poem-landscape': 'lab3dPoemLandscape' };
const silhouettes = {
    book: 'M7 8H20L24 11L28 8H41V37H28L24 40L20 37H7ZM24 11V40',
    lamp: 'M16 6H32L39 22H9ZM24 22V40M15 41H33',
    chair: 'M12 6H36V25H12ZM10 25H38V30H10ZM13 30V43M35 30V43',
    table: 'M5 17H43V24H5ZM10 24V42M38 24V42',
    apple: 'M24 14C4 4 3 35 19 41L24 39L29 41C45 35 44 4 24 14ZM24 14V5L33 3',
    cup: 'M10 10H32V34Q32 41 21 41Q10 41 10 34ZM32 14H40Q47 28 32 31',
    clock: 'M24 4A20 20 0 1 0 24 44A20 20 0 1 0 24 4ZM24 10V25L34 30',
    backpack: 'M17 12V6H31V12M9 17Q9 11 16 11H32Q39 11 39 17V43H9ZM15 27H33V37H15Z',
    tree: 'M21 29H27V44H21ZM24 3L42 32H6Z',
    bench: 'M5 9H43V23H5ZM3 27H45V33H3ZM9 33V43M39 33V43',
    bird: 'M10 30Q0 12 19 14Q26 1 34 14L45 21L35 23Q29 40 10 30ZM15 20L25 27L13 29',
    flower: 'M24 24V45M24 37L12 30M24 40L37 31M24 5Q34 0 32 13Q46 9 43 22Q43 31 31 27Q33 40 24 35Q15 40 17 27Q3 31 5 20Q2 10 16 13Q14 0 24 5Z',
    cat: 'M12 20L8 4L23 12L38 4L36 22Q44 43 24 43Q4 43 12 20ZM17 21H19M29 21H31M21 29L24 32L27 29',
    ball: 'M24 4A20 20 0 1 0 24 44A20 20 0 1 0 24 4ZM7 14L41 34M7 34L41 14M24 4V44',
    moon: 'M35 5A21 21 0 1 0 40 37A19 19 0 0 1 35 5Z',
    boat: 'M3 29H45L36 40H12ZM24 29V3L40 25H24',
    mountain: 'M2 42L19 7L29 25L35 15L47 42ZM12 21L19 7L26 21',
    lantern: 'M17 4H31V10H17ZM12 11Q3 24 12 36H36Q45 24 36 11ZM17 37H31V41H17ZM24 41V47M18 12V35M30 12V35',
    pavilion: 'M2 17L24 4L46 17ZM9 19H39V23H9ZM12 23V39M36 23V39M5 40H43V44H5Z',
    bridge: 'M2 34Q24 12 46 34V42Q24 23 2 42ZM6 30V17M16 23V10M32 23V10M42 30V17M6 17Q24 3 42 17',
};
/**
 * Render a procedural scene with public clues and cancellable, priority-aware read-aloud.
 * @param props - Public scene, retained selection, speech callback and shared stage lifecycle.
 * @returns A toy scene and equivalent accessible object buttons; never computes correctness locally.
 */
export function SceneDioramaLab(props) {
    const { spec, mode, active3d, selectedIds, locked, correct, t } = props;
    const container = useRef(null);
    const { speak, stop, playingKey, error } = useTextSpeaker(props.synthesizeSpeech);
    const startingSpeech = useRef(false);
    const live = useRef(props);
    live.current = props;
    const sequence = mode === 'challenge' && spec.challenge?.kind === 'light-imagery' ? spec.challenge : undefined;
    const hunt = mode === 'challenge' && spec.challenge?.kind === 'find-item' ? spec.challenge : undefined;
    useEffect(() => onCompanionInterrupt(() => { if (!startingSpeech.current)
        stop(); }), [stop]);
    function read(key, text, language) {
        if (playingKey)
            stop();
        if (companionAudioState() !== 'free')
            return;
        startingSpeech.current = true;
        void speak(key, text, { language: language ?? 'auto' });
        startingSpeech.current = false;
    }
    function select(id) {
        const current = live.current;
        if (current.locked)
            return;
        const prop = current.spec.props.find(item => item.id === id);
        if (!prop)
            return;
        if (current.mode === 'demo') {
            current.onChangeSelection([id]);
            read(id, prop.speakText ?? prop.label, prop.speakLanguage);
        }
        else if (current.spec.challenge?.kind === 'light-imagery') {
            if (!current.selectedIds.includes(id) && current.selectedIds.length < current.spec.challenge.clues.length)
                current.onChangeSelection([...current.selectedIds, id]);
        }
        else
            current.onChangeSelection([id]);
    }
    const selectRef = useRef(select);
    selectRef.current = select;
    useEffect(() => {
        if (!active3d || !container.current)
            return;
        if (!probeWebGLSupport()) {
            live.current.onContextLost();
            return;
        }
        const resources = createResourceCollector();
        const scene = new Scene();
        addToyLighting(scene);
        const camera = new PerspectiveCamera(38, 1, 0.1, 100);
        function mesh(parent, geometry, color, x = 0, y = 0, z = 0) {
            const item = new Mesh(resources.geo(geometry), resources.mat(makeToyMaterial(color)));
            item.position.set(x, y, z);
            parent.add(item);
            return item;
        }
        function box(parent, size, color, x = 0, y = 0, z = 0) {
            return mesh(parent, new BoxGeometry(...size), color, x, y, z);
        }
        function sphere(parent, radius, color, x, y, z = 0) {
            return mesh(parent, new SphereGeometry(radius, 12, 8), color, x, y, z);
        }
        function cylinder(parent, top, bottom, height, color, x = 0, y = 0, z = 0) {
            return mesh(parent, new CylinderGeometry(top, bottom, height, 16), color, x, y, z);
        }
        function ring(parent, radius, tube, color, x, y, z = 0) {
            return mesh(parent, new TorusGeometry(radius, tube, 6, 18), color, x, y, z);
        }
        function legs(parent, top, width, depth) {
            for (const x of [-width, width])
                for (const z of [-depth, depth])
                    box(parent, [0.1, top, 0.1], palette.wood, x, top / 2, z);
        }
        const floor = spec.scene === 'room' ? palette.wood : spec.scene === 'park' ? palette.mint : spec.scene === 'shop' ? palette.pearl : palette.mint;
        box(scene, [8.8, 0.32, 5.2], floor, 0, -0.2);
        if (spec.scene === 'room') {
            box(scene, [8.8, 1.8, 0.12], palette.pearl, 0, 0.7, -2.6);
            box(scene, [0.12, 1.8, 5.2], palette.sky, -4.4, 0.7);
            for (const x of [-3, -1.5, 0, 1.5, 3])
                box(scene, [0.025, 0.01, 5], palette.sand, x, -0.03);
        }
        else if (spec.scene === 'park') {
            box(scene, [8.6, 0.02, 0.5], palette.sand, 0, -0.02);
            for (const x of [-4, 4])
                cylinder(scene, 0.3, 0.4, 0.2, palette.leaf, x, 0.05, -2);
        }
        else if (spec.scene === 'shop') {
            box(scene, [8.4, 0.75, 0.45], palette.wood, 0, 0.35, -2.15);
            for (const x of [-4, 4])
                box(scene, [0.1, 2.5, 0.1], palette.stone, x, 1.2, -2.2);
            for (let index = 0; index < 12; index++) {
                const stripe = box(scene, [0.7, 0.12, 1], index % 2 ? palette.cream : palette.coral, -3.85 + index * 0.7, 2.5, -2.1);
                stripe.rotation.x = 0.18;
            }
        }
        else {
            box(scene, [8.6, 0.02, 0.7], palette.water, 0, -0.02);
            for (const z of [-0.46, 0.46])
                box(scene, [8.6, 0.04, 0.18], palette.sand, 0, -0.02, z);
        }
        const objects = spec.props.map(prop => {
            const group = new Group();
            group.position.set(-3.15 + (prop.slot % 4) * 2.1, 0, prop.slot < 4 ? -1.35 : 1.3);
            scene.add(group);
            switch (prop.shape) {
                case 'book':
                    box(group, [1, 0.12, 0.75], palette.coral, 0, 0.08);
                    box(group, [0.92, 0.18, 0.68], palette.cream, 0.02, 0.22);
                    box(group, [1, 0.06, 0.75], palette.coral, 0, 0.34);
                    break;
                case 'lamp':
                    cylinder(group, 0.35, 0.42, 0.1, palette.stone, 0, 0.05);
                    cylinder(group, 0.05, 0.05, 0.9, palette.wood, 0, 0.5);
                    cylinder(group, 0.25, 0.55, 0.55, palette.amber, 0, 1.15);
                    break;
                case 'chair':
                    legs(group, 0.55, 0.35, 0.3);
                    box(group, [0.9, 0.12, 0.8], palette.coral, 0, 0.6);
                    box(group, [0.9, 0.8, 0.12], palette.coral, 0, 0.95, -0.35);
                    break;
                case 'table':
                    legs(group, 0.8, 0.55, 0.35);
                    box(group, [1.4, 0.16, 1], palette.sand, 0, 0.88);
                    break;
                case 'apple':
                    sphere(group, 0.43, palette.coral, -0.13, 0.43);
                    sphere(group, 0.43, palette.coral, 0.13, 0.43);
                    cylinder(group, 0.045, 0.045, 0.25, palette.wood, 0, 0.93);
                    sphere(group, 0.15, palette.leaf, 0.18, 0.95).scale.set(1.5, 0.35, 0.7);
                    break;
                case 'cup':
                    cylinder(group, 0.35, 0.28, 0.65, palette.sky, 0, 0.35);
                    cylinder(group, 0.29, 0.29, 0.01, palette.deepSea, 0, 0.68);
                    ring(group, 0.24, 0.07, palette.sky, 0.4, 0.4);
                    break;
                case 'clock': {
                    const face = cylinder(group, 0.55, 0.55, 0.15, palette.cream, 0, 0.65);
                    face.rotation.x = Math.PI / 2;
                    ring(group, 0.55, 0.06, palette.coral, 0, 0.65, 0.09);
                    box(group, [0.055, 0.32, 0.03], palette.ink, 0, 0.79, 0.1);
                    box(group, [0.28, 0.055, 0.03], palette.ink, 0.12, 0.65, 0.1);
                    legs(group, 0.18, 0.3, 0.03);
                    break;
                }
                case 'backpack':
                    box(group, [0.85, 1, 0.5], palette.sky, 0, 0.55);
                    box(group, [0.65, 0.35, 0.18], palette.coral, 0, 0.35, 0.3);
                    ring(group, 0.18, 0.05, palette.wood, 0, 1.12);
                    break;
                case 'tree':
                    cylinder(group, 0.12, 0.18, 0.9, palette.wood, 0, 0.45);
                    sphere(group, 0.66, palette.leaf, 0, 1.25);
                    break;
                case 'bench':
                    legs(group, 0.45, 0.6, 0.22);
                    box(group, [1.6, 0.12, 0.65], palette.wood, 0, 0.5);
                    for (const y of [0.82, 1.1])
                        box(group, [1.6, 0.18, 0.1], palette.sand, 0, y, -0.28);
                    break;
                case 'bird':
                    sphere(group, 0.38, palette.sky, 0, 0.6).scale.set(1.35, 1, 0.7);
                    sphere(group, 0.25, palette.sky, 0.33, 0.95);
                    mesh(group, new ConeGeometry(0.12, 0.3, 6), palette.amber, 0.62, 0.95).rotation.z = -Math.PI / 2;
                    sphere(group, 0.035, palette.ink, 0.4, 1, 0.2);
                    sphere(group, 0.24, palette.deepSea, -0.12, 0.65, 0.22).scale.set(1.4, 0.5, 0.4);
                    legs(group, 0.3, 0.15, 0.08);
                    break;
                case 'flower':
                    cylinder(group, 0.05, 0.06, 0.9, palette.leaf, 0, 0.45);
                    for (let petal = 0; petal < 6; petal++)
                        sphere(group, 0.19, palette.blush, Math.cos(petal * Math.PI / 3) * 0.29, 1 + Math.sin(petal * Math.PI / 3) * 0.29);
                    sphere(group, 0.18, palette.amber, 0, 1, 0.12);
                    break;
                case 'cat':
                    sphere(group, 0.4, palette.sand, 0, 0.45).scale.y = 1.2;
                    sphere(group, 0.36, palette.sand, 0, 1);
                    for (const x of [-0.24, 0.24])
                        mesh(group, new ConeGeometry(0.16, 0.35, 4), palette.coral, x, 1.33);
                    for (const x of [-0.13, 0.13])
                        sphere(group, 0.04, palette.ink, x, 1.02, 0.32);
                    ring(group, 0.32, 0.08, palette.sand, 0.43, 0.4);
                    break;
                case 'ball':
                    sphere(group, 0.5, palette.sky, 0, 0.5);
                    ring(group, 0.5, 0.045, palette.coral, 0, 0.5);
                    ring(group, 0.5, 0.045, palette.amber, 0, 0.5).rotation.y = Math.PI / 2;
                    break;
                case 'moon':
                    mesh(group, new TorusGeometry(0.48, 0.18, 8, 20, Math.PI * 1.45), palette.starlight, 0, 0.8).rotation.z = Math.PI / 3;
                    break;
                case 'boat':
                    cylinder(group, 0.6, 0.38, 0.3, palette.wood, 0, 0.17).scale.set(1.4, 1, 0.65);
                    cylinder(group, 0.035, 0.035, 1.2, palette.wood, 0, 0.8);
                    mesh(group, new ConeGeometry(0.4, 0.85, 3), palette.cream, 0.25, 0.95).scale.z = 0.12;
                    break;
                case 'mountain':
                    mesh(group, new ConeGeometry(0.75, 1.65, 5), palette.leaf, -0.15, 0.8);
                    mesh(group, new ConeGeometry(0.45, 1, 5), palette.mint, 0.48, 0.5);
                    mesh(group, new ConeGeometry(0.22, 0.5, 5), palette.cream, -0.15, 1.38);
                    break;
                case 'lantern':
                    sphere(group, 0.46, palette.coral, 0, 0.8).scale.y = 1.2;
                    for (const y of [0.25, 1.35])
                        cylinder(group, 0.22, 0.22, 0.1, palette.amber, 0, y);
                    ring(group, 0.18, 0.035, palette.amber, 0, 1.55);
                    cylinder(group, 0.025, 0.05, 0.25, palette.amber, 0, 0.1);
                    break;
                case 'pavilion':
                    box(group, [1.35, 0.12, 1.1], palette.stone, 0, 0.06);
                    legs(group, 1, 0.45, 0.35);
                    mesh(group, new ConeGeometry(1, 0.55, 4), palette.deepSea, 0, 1.25).rotation.y = Math.PI / 4;
                    break;
                case 'bridge':
                    for (let plank = 0; plank < 9; plank++) {
                        const x = (plank - 4) * 0.18, y = 0.15 + 0.45 * (1 - (x / 0.85) ** 2);
                        box(group, [0.2, 0.12, 0.85], palette.sand, x, y);
                        for (const z of [-0.4, 0.4])
                            box(group, [0.05, 0.3, 0.05], palette.coral, x, y + 0.18, z);
                    }
                    break;
            }
            group.traverse(object => { object.userData = { scenePropId: prop.id }; });
            return { id: prop.id, group };
        });
        const ray = new Raycaster();
        let stage;
        let detach;
        try {
            stage = mountSceneStage(container.current, {
                scene, camera, onContextLost: () => live.current.onContextLost(), dispose: () => resources.dispose(),
                onFrame: ({ time, reducedMotion, orbit }) => {
                    const radius = 13.8;
                    camera.position.set(Math.sin(orbit.azimuth) * Math.sin(orbit.polar) * radius, Math.cos(orbit.polar) * radius, Math.cos(orbit.azimuth) * Math.sin(orbit.polar) * radius);
                    camera.lookAt(0, 0.35, 0);
                    for (const object of objects) {
                        const lit = live.current.selectedIds.includes(object.id);
                        object.group.position.y = lit ? 0.1 + (reducedMotion ? 0 : Math.sin(time * 2.5) * 0.055) : 0;
                        object.group.traverse(child => {
                            if (child instanceof Mesh && child.material instanceof MeshStandardMaterial) {
                                child.material.emissive.setHex(palette.amber);
                                child.material.emissiveIntensity = lit ? live.current.correct ? 0.55 : 0.28 : 0;
                            }
                        });
                    }
                },
            });
            const currentStage = stage;
            detach = attachOrbitPointer(stage.canvas, stage.orbit, { onTap: (x, y) => {
                    if (live.current.locked)
                        return;
                    ray.setFromCamera(new Vector2(x, y), camera);
                    const hit = ray.intersectObjects(objects.map(item => item.group), true)[0];
                    const id = hit?.object.userData.scenePropId;
                    if (typeof id === 'string')
                        selectRef.current(id);
                } });
            live.current.onCaptureSnapshot(() => currentStage.captureSnapshot());
        }
        catch {
            detach?.();
            stage?.dispose();
            resources.dispose();
            live.current.onContextLost();
            return;
        }
        return () => { live.current.onCaptureSnapshot(undefined); detach?.(); stage?.dispose(); };
    }, [active3d, spec]);
    const clueIndex = sequence ? Math.min(selectedIds.length, sequence.clues.length - 1) : 0;
    return _jsxs("div", { className: css.scene, children: [_jsx("span", { className: css.badge, children: t(sceneNames[spec.scene]) }), hunt && _jsxs("div", { className: css.toolbar, children: [_jsx("p", { children: hunt.prompt }), _jsxs(Button, { type: "button", size: "sm", variant: "outline", disabled: locked, onClick: () => read('clue', hunt.speakText ?? hunt.prompt, hunt.speakLanguage), children: [_jsx(IconSpeakerOutlineRegular, {}), t('lab3dListenClue')] })] }), sequence && _jsxs("div", { className: css.sceneClue, role: "status", children: [_jsx("p", { children: t('lab3dImageryStep').replace('{n}', String(clueIndex + 1)).replace('{total}', String(sequence.clues.length)) }), _jsx("p", { children: sequence.clues[clueIndex] }), _jsx("span", { children: t('lab3dImageryProgress').replace('{n}', String(selectedIds.length)).replace('{total}', String(sequence.clues.length)) })] }), active3d ? _jsx("div", { className: css.stage, ref: container, role: "img", "aria-label": t('lab3dScene') }, "scene-3d")
                : _jsx("div", { className: css.sceneBackdrop, "data-scene": spec.scene, "aria-label": t('lab3dSceneObjects'), role: "group", children: _jsx("span", { className: css.badge, children: t('lab3dSceneObjects') }) }, "scene-flat"), _jsx("div", { className: css.sceneObjects, role: "group", "aria-label": t('lab3dSceneObjects'), children: spec.props.map(prop => {
                    const step = selectedIds.indexOf(prop.id);
                    const lit = step >= 0;
                    return _jsxs("button", { type: "button", className: css.sceneObject, "aria-label": prop.label, "aria-pressed": lit, disabled: locked || !!sequence && (lit || selectedIds.length >= sequence.clues.length), onClick: () => select(prop.id), children: [_jsx("svg", { viewBox: "0 0 48 48", "aria-hidden": "true", focusable: "false", children: _jsx("path", { d: silhouettes[prop.shape] }) }), _jsx("span", { children: prop.label }), _jsx("span", { className: css.badge, children: lit ? sequence ? t('lab3dImageryLit').replace('{n}', String(step + 1)) : t('lab3dSceneSelected') : t(mode === 'demo' ? 'lab3dSceneRead' : 'lab3dSceneUnselected') })] }, prop.id);
                }) }), sequence && _jsxs("div", { className: css.toolbar, children: [_jsx(Button, { type: "button", size: "sm", variant: "outline", disabled: locked || !selectedIds.length, onClick: () => props.onChangeSelection(selectedIds.slice(0, -1)), children: t('lab3dSceneUndo') }), _jsx(Button, { type: "button", size: "sm", variant: "outline", disabled: locked || !selectedIds.length, onClick: () => props.onChangeSelection([]), children: t('lab3dSceneReset') })] }), correct && _jsx("p", { className: css.sceneCelebration, role: "status", children: t('lab3dSceneCelebration') }), error && _jsx("p", { role: "status", children: t('lab3dSceneSpeechFailed') })] });
}
//# sourceMappingURL=SceneDioramaLab.js.map