import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** Five-minute micro adventure banner with a lazy 3D vehicle stage and an accessible 2D fallback. */
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { PerspectiveCamera, Scene } from 'three';
import { buildAdventureVehicle } from "./scene3d/diorama-models.js";
import { addToyLighting, createResourceCollector } from "./scene3d/materials.js";
import { webglSlots } from "./scene3d/slot-manager.js";
import { mountSceneStage, probeWebGLSupport } from "./scene3d/stage.js";
import { isCompanionExamQuiet, subscribeCompanionBus } from "./companion/companion-bus.js";
import css from './micro-adventure.module.css';
const ADVENTURE_MODE_KEY = 'study-practice-adventure-mode:v1';
const MICRO_ADVENTURE_LEASE_ID = 'micro-adventure';
const THEME_HEADING_KEYS = { ocean: 'adventureOceanTitle', forest: 'adventureForestTitle', space: 'adventureSpaceTitle' };
/** Acquire and release a shared WebGL slot lease, disposing the mounted stage cleanly on eviction or unmount. */
export function useWebGLSlotLease(channel, id, active, stageRef, onEvict) {
    useEffect(() => {
        if (!active)
            return;
        webglSlots.acquire(channel, {
            id, channel,
            onEvict: () => {
                const stage = stageRef.current;
                const snapshot = stage?.captureSnapshot();
                stageRef.current = undefined;
                stage?.dispose();
                onEvict();
                return snapshot;
            },
        });
        return () => {
            const stage = stageRef.current;
            if (stage) {
                stageRef.current = undefined;
                stage.dispose();
            }
            webglSlots.release(channel, id);
        };
    }, [channel, id, active]);
}
const clampStep = (value, min, max) => Number.isFinite(value) ? Math.min(max, Math.max(min, Math.round(value))) : min;
function AdventureFallbackSvg({ theme, total, done, label }) {
    const slots = Array.from({ length: total }, (_, index) => index);
    const allDone = done >= total;
    if (theme === 'ocean') {
        return _jsxs("svg", { viewBox: "0 0 240 120", role: "img", "aria-label": label, children: [_jsx("ellipse", { cx: "112", cy: "70", rx: "58", ry: "24", className: css.svgHull }), _jsx("rect", { x: "104", y: "42", width: "26", height: "18", rx: "6", className: css.svgHull }), _jsx("rect", { x: "116", y: "28", width: "3", height: "14", rx: "1.5", className: css.svgHull }), _jsx("rect", { x: "172", y: "54", width: "6", height: "32", rx: "3", className: css.svgHull }), [84, 106, 128].map(cx => _jsx("circle", { cx: cx, cy: "70", r: "6", className: css.svgWindow }, cx)), slots.map(index => _jsx("rect", { x: total === 1 ? 107 : 62 + (index / (total - 1)) * 90, y: "16", width: "11", height: "9", rx: "2.5", className: index < done ? css.svgSolid : css.svgGhost }, index))] });
    }
    if (theme === 'forest') {
        const spacing = 140 / total, width = Math.max(6, spacing * 0.72);
        return _jsxs("svg", { viewBox: "0 0 240 120", role: "img", "aria-label": label, children: [_jsx("rect", { x: "18", y: "42", width: "30", height: "42", rx: "6", className: css.svgBank }), _jsx("rect", { x: "192", y: "42", width: "30", height: "42", rx: "6", className: css.svgBank }), _jsx("rect", { x: "48", y: "48", width: "144", height: "30", rx: "12", className: css.svgWater }), [42, 198].map(cx => _jsx("circle", { cx: cx, cy: "34", r: "5", className: allDone ? css.svgLit : css.svgGhost }, cx)), slots.map(index => _jsx("rect", { x: 50 + index * spacing, y: 62 - Math.sin(((index + 0.5) / total) * Math.PI) * 8, width: width, height: "10", rx: "2", className: index < done ? css.svgSolid : css.svgGhost }, index))] });
    }
    return _jsxs("svg", { viewBox: "0 0 240 120", role: "img", "aria-label": label, children: [_jsx("rect", { x: "104", y: "30", width: "32", height: "60", rx: "15", className: css.svgHull }), _jsx("path", { d: "M104 32 L120 10 L136 32 Z", className: css.svgAccent }), _jsx("circle", { cx: "120", cy: "54", r: "7", className: css.svgWindow }), _jsx("path", { d: "M104 84 L120 112 L136 84 Z", className: allDone ? css.svgFlame : css.svgGhost }), slots.map(index => _jsx("rect", { x: index % 2 === 0 ? 68 : 148, y: 42 + Math.floor(index / 2) * 16, width: "24", height: "9", rx: "3", className: index < done ? css.svgSolid : css.svgGhost }, index))] });
}
/**
 * Render the mode switch and, in adventure mode, the gentle vehicle assembly stage.
 * The stage uses a lazily owned WebGL `aid` slot with a fixed-height container and falls back to SVG.
 * @param props - Theme, progress counts, mode preference callbacks, wrap-up actions and translator.
 * @returns The micro adventure banner, or null while a formal exam keeps the companion quiet.
 */
export function MicroAdventureBanner({ theme, totalSteps, completedSteps, finished, mode, onModeChange, onOpenRewards, onRest, t }) {
    const examQuiet = useSyncExternalStore(subscribeCompanionBus, isCompanionExamQuiet);
    const [webglSupported] = useState(() => probeWebGLSupport());
    const [contextLost, setContextLost] = useState(false), [slotLost, setSlotLost] = useState(false);
    const containerRef = useRef(null), stageRef = useRef(undefined), vehicleRef = useRef(undefined);
    const total = clampStep(totalSteps, 1, 10), done = clampStep(completedSteps, 0, total);
    const active = !examQuiet && mode === 'adventure';
    const use3d = active && webglSupported && !contextLost && !slotLost;
    const doneRef = useRef(done);
    doneRef.current = done;
    useWebGLSlotLease('aid', MICRO_ADVENTURE_LEASE_ID, use3d, stageRef, () => setSlotLost(true));
    useEffect(() => {
        if (!use3d || !containerRef.current)
            return;
        const collector = createResourceCollector(), scene = new Scene(), camera = new PerspectiveCamera(38, 1, 0.1, 30);
        addToyLighting(scene);
        const vehicle = buildAdventureVehicle(theme, total, collector);
        vehicle.setCompleted(doneRef.current);
        scene.add(vehicle.group);
        vehicleRef.current = vehicle;
        let stage;
        stage = mountSceneStage(containerRef.current, {
            scene, camera,
            onFrame: frame => {
                const azimuth = 0.35 + (frame.reducedMotion ? 0 : Math.sin(frame.time * 0.22) * 0.2);
                camera.position.set(Math.sin(azimuth) * 2.9, 1.35, Math.cos(azimuth) * 2.9);
                camera.lookAt(0, 0.35, 0);
                vehicle.update(frame.time, frame.reducedMotion);
            },
            onContextLost: () => setContextLost(true),
            dispose: () => {
                collector.dispose();
                if (vehicleRef.current === vehicle)
                    vehicleRef.current = undefined;
                if (stageRef.current === stage)
                    stageRef.current = undefined;
            },
        });
        stageRef.current = stage;
        return () => { stage?.dispose(); if (stageRef.current === stage)
            stageRef.current = undefined; };
    }, [use3d, theme, total]);
    useEffect(() => { if (use3d)
        vehicleRef.current?.setCompleted(done); }, [use3d, theme, total, done]);
    function changeMode(next) {
        try {
            if (typeof window !== 'undefined')
                window.localStorage.setItem(ADVENTURE_MODE_KEY, next);
        }
        catch { /* Local preference storage is best-effort. */ }
        onModeChange(next);
    }
    if (examQuiet)
        return null;
    return _jsxs("section", { className: css.banner, "aria-label": t('adventureModeGroup'), "data-adventure-mode": mode, "data-adventure-3d": use3d ? 'true' : 'false', children: [_jsx("div", { className: css.modeBar, role: "group", "aria-label": t('adventureModeGroup'), children: ['standard', 'adventure'].map(value => _jsx("button", { type: "button", className: css.modeButton, "aria-pressed": mode === value, onClick: () => changeMode(value), children: t(value === 'standard' ? 'adventureModeStandard' : 'adventureModeAdventure') }, value)) }), active && _jsxs(_Fragment, { children: [_jsxs("div", { className: css.heading, children: [_jsx("strong", { children: t(THEME_HEADING_KEYS[theme]).replace('{n}', String(total)) }), _jsx("small", { className: css.progress, role: "status", children: t('adventureProgress').replace('{done}', String(done)).replace('{total}', String(total)) })] }), use3d
                        ? _jsx("div", { ref: containerRef, className: css.stage, role: "img", "aria-label": t('adventureStageLabel') }, "adventure-3d")
                        : _jsx("div", { className: css.stage, children: _jsx(AdventureFallbackSvg, { theme: theme, total: total, done: done, label: t('adventureFallback2d') }) }, "adventure-2d"), finished && _jsxs("div", { className: css.done, role: "status", children: [_jsx("p", { children: t('adventureDoneTitle') }), _jsxs("div", { className: css.actions, children: [onOpenRewards && _jsx("button", { type: "button", className: css.primaryAction, onClick: onOpenRewards, children: t('adventureOpenRewards') }), onRest && _jsx("button", { type: "button", className: css.action, onClick: onRest, children: t('adventureRest') })] })] })] })] });
}
//# sourceMappingURL=micro-adventure.js.map