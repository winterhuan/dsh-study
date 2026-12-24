import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** Bilingual toy dioramas with equivalent pointer, keyboard and flat scene controls. */
import { useEffect, useRef } from 'react';
import { Mesh, MeshStandardMaterial, Raycaster, Vector2 } from 'three';
import { Button, IconSpeakerOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { useTextSpeaker } from "../english-speech.js";
import { companionAudioState, onCompanionInterrupt } from "../companion/companion-bus.js";
import { SCENE3D_PALETTE as P } from "../scene3d/materials.js";
import { makeGroup, placeParts, tagTree } from "../scene3d/primitives.js";
import { positionOrbitCamera, useLab3dStage } from "./use-lab3d-stage.js";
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
const HPI = Math.PI / 2;
const legs = (top, w, d) => [-d, d].map(z => ({ geo: ['box', 0.1, top, 0.1], mat: P.wood, pos: [w, top / 2, z], mirrorX: true }));
const BACKDROPS = {
    room: [
        { geo: ['box', 8.8, 0.32, 5.2], mat: P.wood, pos: [0, -0.2, 0] },
        { geo: ['box', 8.8, 1.8, 0.12], mat: P.pearl, pos: [0, 0.7, -2.6] },
        { geo: ['box', 0.12, 1.8, 5.2], mat: P.sky, pos: [-4.4, 0.7, 0] },
        ...[-3, -1.5, 0, 1.5, 3].map((x) => ({ geo: ['box', 0.025, 0.01, 5], mat: P.sand, pos: [x, -0.03, 0] })),
    ],
    park: [
        { geo: ['box', 8.8, 0.32, 5.2], mat: P.mint, pos: [0, -0.2, 0] },
        { geo: ['box', 8.6, 0.02, 0.5], mat: P.sand, pos: [0, -0.02, 0] },
        { geo: ['cyl', 0.3, 0.4, 0.2, 16], mat: P.leaf, pos: [4, 0.05, -2], mirrorX: true },
    ],
    shop: [
        { geo: ['box', 8.8, 0.32, 5.2], mat: P.pearl, pos: [0, -0.2, 0] },
        { geo: ['box', 8.4, 0.75, 0.45], mat: P.wood, pos: [0, 0.35, -2.15] },
        { geo: ['box', 0.1, 2.5, 0.1], mat: P.stone, pos: [4, 1.2, -2.2], mirrorX: true },
        ...Array.from({ length: 12 }, (_, i) => ({
            geo: ['box', 0.7, 0.12, 1], mat: i % 2 ? P.cream : P.coral, pos: [-3.85 + i * 0.7, 2.5, -2.1], rot: [0.18, 0, 0],
        })),
    ],
    'poem-landscape': [
        { geo: ['box', 8.8, 0.32, 5.2], mat: P.mint, pos: [0, -0.2, 0] },
        { geo: ['box', 8.6, 0.02, 0.7], mat: P.water, pos: [0, -0.02, 0] },
        ...[-0.46, 0.46].map((z) => ({ geo: ['box', 8.6, 0.04, 0.18], mat: P.sand, pos: [0, -0.02, z] })),
    ],
};
const PROP_SHAPES = {
    book: [
        { geo: ['box', 1, 0.12, 0.75], mat: P.coral, pos: [0, 0.08, 0] },
        { geo: ['box', 0.92, 0.18, 0.68], mat: P.cream, pos: [0.02, 0.22, 0] },
        { geo: ['box', 1, 0.06, 0.75], mat: P.coral, pos: [0, 0.34, 0] },
    ],
    lamp: [
        { geo: ['cyl', 0.35, 0.42, 0.1, 16], mat: P.stone, pos: [0, 0.05, 0] },
        { geo: ['cyl', 0.05, 0.05, 0.9, 16], mat: P.wood, pos: [0, 0.5, 0] },
        { geo: ['cyl', 0.25, 0.55, 0.55, 16], mat: P.amber, pos: [0, 1.15, 0] },
    ],
    chair: [
        ...legs(0.55, 0.35, 0.3),
        { geo: ['box', 0.9, 0.12, 0.8], mat: P.coral, pos: [0, 0.6, 0] },
        { geo: ['box', 0.9, 0.8, 0.12], mat: P.coral, pos: [0, 0.95, -0.35] },
    ],
    table: [...legs(0.8, 0.55, 0.35), { geo: ['box', 1.4, 0.16, 1], mat: P.sand, pos: [0, 0.88, 0] }],
    apple: [
        { geo: ['sph', 0.43, 12, 8], mat: P.coral, pos: [0.13, 0.43, 0], mirrorX: true },
        { geo: ['cyl', 0.045, 0.045, 0.25, 16], mat: P.wood, pos: [0, 0.93, 0] },
        { geo: ['sph', 0.15, 12, 8], mat: P.leaf, pos: [0.18, 0.95, 0], scale: [1.5, 0.35, 0.7] },
    ],
    cup: [
        { geo: ['cyl', 0.35, 0.28, 0.65, 16], mat: P.sky, pos: [0, 0.35, 0] },
        { geo: ['cyl', 0.29, 0.29, 0.01, 16], mat: P.deepSea, pos: [0, 0.68, 0] },
        { geo: ['tor', 0.24, 0.07, 6, 18], mat: P.sky, pos: [0.4, 0.4, 0] },
    ],
    clock: [
        { geo: ['cyl', 0.55, 0.55, 0.15, 16], mat: P.cream, pos: [0, 0.65, 0], rot: [HPI, 0, 0] },
        { geo: ['tor', 0.55, 0.06, 6, 18], mat: P.coral, pos: [0, 0.65, 0.09] },
        { geo: ['box', 0.055, 0.32, 0.03], mat: P.ink, pos: [0, 0.79, 0.1] },
        { geo: ['box', 0.28, 0.055, 0.03], mat: P.ink, pos: [0.12, 0.65, 0.1] },
        ...legs(0.18, 0.3, 0.03),
    ],
    backpack: [
        { geo: ['box', 0.85, 1, 0.5], mat: P.sky, pos: [0, 0.55, 0] },
        { geo: ['box', 0.65, 0.35, 0.18], mat: P.coral, pos: [0, 0.35, 0.3] },
        { geo: ['tor', 0.18, 0.05, 6, 18], mat: P.wood, pos: [0, 1.12, 0] },
    ],
    tree: [
        { geo: ['cyl', 0.12, 0.18, 0.9, 16], mat: P.wood, pos: [0, 0.45, 0] },
        { geo: ['sph', 0.66, 12, 8], mat: P.leaf, pos: [0, 1.25, 0] },
    ],
    bench: [
        ...legs(0.45, 0.6, 0.22),
        { geo: ['box', 1.6, 0.12, 0.65], mat: P.wood, pos: [0, 0.5, 0] },
        { geo: ['box', 1.6, 0.18, 0.1], mat: P.sand, pos: [0, 0.82, -0.28] },
        { geo: ['box', 1.6, 0.18, 0.1], mat: P.sand, pos: [0, 1.1, -0.28] },
    ],
    bird: [
        { geo: ['sph', 0.38, 12, 8], mat: P.sky, pos: [0, 0.6, 0], scale: [1.35, 1, 0.7] },
        { geo: ['sph', 0.25, 12, 8], mat: P.sky, pos: [0.33, 0.95, 0] },
        { geo: ['cone', 0.12, 0.3, 6], mat: P.amber, pos: [0.62, 0.95, 0], rot: [0, 0, -HPI] },
        { geo: ['sph', 0.035, 12, 8], mat: P.ink, pos: [0.4, 1, 0.2] },
        { geo: ['sph', 0.24, 12, 8], mat: P.deepSea, pos: [-0.12, 0.65, 0.22], scale: [1.4, 0.5, 0.4] },
        ...legs(0.3, 0.15, 0.08),
    ],
    flower: [
        { geo: ['cyl', 0.05, 0.06, 0.9, 16], mat: P.leaf, pos: [0, 0.45, 0] },
        ...Array.from({ length: 6 }, (_, i) => ({
            geo: ['sph', 0.19, 12, 8], mat: P.blush, pos: [Math.cos(i * Math.PI / 3) * 0.29, 1 + Math.sin(i * Math.PI / 3) * 0.29, 0],
        })),
        { geo: ['sph', 0.18, 12, 8], mat: P.amber, pos: [0, 1, 0.12] },
    ],
    cat: [
        { geo: ['sph', 0.4, 12, 8], mat: P.sand, pos: [0, 0.45, 0], scale: [1, 1.2, 1] },
        { geo: ['sph', 0.36, 12, 8], mat: P.sand, pos: [0, 1, 0] },
        { geo: ['cone', 0.16, 0.35, 4], mat: P.coral, pos: [0.24, 1.33, 0], mirrorX: true },
        { geo: ['sph', 0.04, 12, 8], mat: P.ink, pos: [0.13, 1.02, 0.32], mirrorX: true },
        { geo: ['tor', 0.32, 0.08, 6, 18], mat: P.sand, pos: [0.43, 0.4, 0] },
    ],
    ball: [
        { geo: ['sph', 0.5, 12, 8], mat: P.sky, pos: [0, 0.5, 0] },
        { geo: ['tor', 0.5, 0.045, 6, 18], mat: P.coral, pos: [0, 0.5, 0] },
        { geo: ['tor', 0.5, 0.045, 6, 18], mat: P.amber, pos: [0, 0.5, 0], rot: [0, HPI, 0] },
    ],
    moon: [{ geo: ['tor', 0.48, 0.18, 8, 20, Math.PI * 1.45], mat: P.starlight, pos: [0, 0.8, 0], rot: [0, 0, Math.PI / 3] }],
    boat: [
        { geo: ['cyl', 0.6, 0.38, 0.3, 16], mat: P.wood, pos: [0, 0.17, 0], scale: [1.4, 1, 0.65] },
        { geo: ['cyl', 0.035, 0.035, 1.2, 16], mat: P.wood, pos: [0, 0.8, 0] },
        { geo: ['cone', 0.4, 0.85, 3], mat: P.cream, pos: [0.25, 0.95, 0], scale: [1, 1, 0.12] },
    ],
    mountain: [
        { geo: ['cone', 0.75, 1.65, 5], mat: P.leaf, pos: [-0.15, 0.8, 0] },
        { geo: ['cone', 0.45, 1, 5], mat: P.mint, pos: [0.48, 0.5, 0] },
        { geo: ['cone', 0.22, 0.5, 5], mat: P.cream, pos: [-0.15, 1.38, 0] },
    ],
    lantern: [
        { geo: ['sph', 0.46, 12, 8], mat: P.coral, pos: [0, 0.8, 0], scale: [1, 1.2, 1] },
        { geo: ['cyl', 0.22, 0.22, 0.1, 16], mat: P.amber, pos: [0, 0.25, 0] },
        { geo: ['cyl', 0.22, 0.22, 0.1, 16], mat: P.amber, pos: [0, 1.35, 0] },
        { geo: ['tor', 0.18, 0.035, 6, 18], mat: P.amber, pos: [0, 1.55, 0] },
        { geo: ['cyl', 0.025, 0.05, 0.25, 16], mat: P.amber, pos: [0, 0.1, 0] },
    ],
    pavilion: [
        { geo: ['box', 1.35, 0.12, 1.1], mat: P.stone, pos: [0, 0.06, 0] },
        ...legs(1, 0.45, 0.35),
        { geo: ['cone', 1, 0.55, 4], mat: P.deepSea, pos: [0, 1.25, 0], rot: [0, Math.PI / 4, 0] },
    ],
    bridge: Array.from({ length: 9 }, (_, plank) => {
        const x = (plank - 4) * 0.18, y = 0.15 + 0.45 * (1 - (x / 0.85) ** 2);
        return [
            { geo: ['box', 0.2, 0.12, 0.85], mat: P.sand, pos: [x, y, 0] },
            { geo: ['box', 0.05, 0.3, 0.05], mat: P.coral, pos: [x, y + 0.18, -0.4] },
            { geo: ['box', 0.05, 0.3, 0.05], mat: P.coral, pos: [x, y + 0.18, 0.4] },
        ];
    }).flat(),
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
    useLab3dStage({
        container,
        active3d,
        disposeOnSnapshot: false,
        onContextLost: () => live.current.onContextLost(),
        onCaptureSnapshot: capture => live.current.onCaptureSnapshot(capture),
        build: ({ scene, camera, resources }) => {
            placeParts(scene, resources, BACKDROPS[spec.scene]);
            const objects = spec.props.map(prop => {
                const group = makeGroup(scene, [-3.15 + (prop.slot % 4) * 2.1, 0, prop.slot < 4 ? -1.35 : 1.3]);
                placeParts(group, resources, PROP_SHAPES[prop.shape]);
                tagTree(group, { scenePropId: prop.id });
                return { id: prop.id, group };
            });
            const ray = new Raycaster();
            return {
                onFrame: ({ time, reducedMotion, orbit }) => {
                    positionOrbitCamera(camera, orbit, 13.8, 0.35, { cameraYOffset: 0 });
                    for (const object of objects) {
                        const lit = live.current.selectedIds.includes(object.id);
                        object.group.position.y = lit ? 0.1 + (reducedMotion ? 0 : Math.sin(time * 2.5) * 0.055) : 0;
                        object.group.traverse(child => {
                            if (child instanceof Mesh && child.material instanceof MeshStandardMaterial) {
                                child.material.emissive.setHex(P.amber);
                                child.material.emissiveIntensity = lit ? live.current.correct ? 0.55 : 0.28 : 0;
                            }
                        });
                    }
                },
                onTap: (x, y) => {
                    if (live.current.locked)
                        return;
                    ray.setFromCamera(new Vector2(x, y), camera);
                    const hit = ray.intersectObjects(objects.map(item => item.group), true)[0];
                    const id = hit?.object.userData.scenePropId;
                    if (typeof id === 'string')
                        selectRef.current(id);
                },
            };
        },
    }, [spec]);
    const clueIndex = sequence ? Math.min(selectedIds.length, sequence.clues.length - 1) : 0;
    return _jsxs("div", { className: css.scene, children: [_jsx("span", { className: css.badge, children: t(sceneNames[spec.scene]) }), hunt && _jsxs("div", { className: css.toolbar, children: [_jsx("p", { children: hunt.prompt }), _jsxs(Button, { type: "button", size: "sm", variant: "outline", disabled: locked, onClick: () => read('clue', hunt.speakText ?? hunt.prompt, hunt.speakLanguage), children: [_jsx(IconSpeakerOutlineRegular, {}), t('lab3dListenClue')] })] }), sequence && _jsxs("div", { className: css.sceneClue, role: "status", children: [_jsx("p", { children: t('lab3dImageryStep').replace('{n}', String(clueIndex + 1)).replace('{total}', String(sequence.clues.length)) }), _jsx("p", { children: sequence.clues[clueIndex] }), _jsx("span", { children: t('lab3dImageryProgress').replace('{n}', String(selectedIds.length)).replace('{total}', String(sequence.clues.length)) })] }), active3d ? _jsx("div", { className: css.stage, ref: container, role: "img", "aria-label": t('lab3dScene') }, "scene-3d")
                : _jsx("div", { className: css.sceneBackdrop, "data-scene": spec.scene, "aria-label": t('lab3dSceneObjects'), role: "group", children: _jsx("span", { className: css.badge, children: t('lab3dSceneObjects') }) }, "scene-flat"), _jsx("div", { className: css.sceneObjects, role: "group", "aria-label": t('lab3dSceneObjects'), children: spec.props.map(prop => {
                    const step = selectedIds.indexOf(prop.id);
                    const lit = step >= 0;
                    return _jsxs("button", { type: "button", className: css.sceneObject, "aria-label": prop.label, "aria-pressed": lit, disabled: locked || !!sequence && (lit || selectedIds.length >= sequence.clues.length), onClick: () => select(prop.id), children: [_jsx("svg", { viewBox: "0 0 48 48", "aria-hidden": "true", focusable: "false", children: _jsx("path", { d: silhouettes[prop.shape] }) }), _jsx("span", { children: prop.label }), _jsx("span", { className: css.badge, children: lit ? sequence ? t('lab3dImageryLit').replace('{n}', String(step + 1)) : t('lab3dSceneSelected') : t(mode === 'demo' ? 'lab3dSceneRead' : 'lab3dSceneUnselected') })] }, prop.id);
                }) }), sequence && _jsxs("div", { className: css.toolbar, children: [_jsx(Button, { type: "button", size: "sm", variant: "outline", disabled: locked || !selectedIds.length, onClick: () => props.onChangeSelection(selectedIds.slice(0, -1)), children: t('lab3dSceneUndo') }), _jsx(Button, { type: "button", size: "sm", variant: "outline", disabled: locked || !selectedIds.length, onClick: () => props.onChangeSelection([]), children: t('lab3dSceneReset') })] }), correct && _jsx("p", { className: css.sceneCelebration, role: "status", children: t('lab3dSceneCelebration') }), error && _jsx("p", { role: "status", children: t('lab3dSceneSpeechFailed') })] });
}
//# sourceMappingURL=SceneDioramaLab.js.map