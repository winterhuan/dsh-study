import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** Interactive 3D growth diorama with a 2D picture-book and keyboard-accessible fallback. */
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Mesh, PerspectiveCamera, Raycaster, Scene, Vector2, Vector3 } from 'three';
import { rewardArt } from "./reward-art.js";
import { DEFAULT_DIORAMA_SLOTS, DIORAMA_SLOTS, DIORAMA_THEME_ITEMS, buildAgreementBanner, buildDioramaBase, buildDioramaItem, buildDioramaLandmarks, buildRememberStarlight, } from "./scene3d/diorama-models.js";
import { addToyLighting, createResourceCollector } from "./scene3d/materials.js";
import { attachOrbitPointer, createOrbitState, mountSceneStage, probeWebGLSupport } from "./scene3d/stage.js";
import { createCompanionCharacterGroup } from "./companion/avatar-3d-rig.js";
import { companionAudioState, isCompanionExamQuiet, onCompanionInterrupt, subscribeCompanionBus } from "./companion/companion-bus.js";
import { createCompanionSpeechPlayer } from "./companion/speech-player.js";
import { saveDioramaSnapshot } from "./diorama-snapshot.js";
import { useWebGLSlotLease } from "./micro-adventure.js";
import css from './reward-diorama.module.css';
const DIORAMA_LEASE_ID = 'reward-diorama';
const SLOT_COUNT = 8;
const DIORAMA_ART_CHARACTER = {
    shell: 'shell', otter: 'otter', turtle: 'turtle', whale: 'whale',
    sprout: 'sprout', fox: 'fox', pond: 'turtle', newSprout: 'sprout',
    planet: 'planet', rocket: 'rocket', saturn: 'planet', probe: 'rocket',
};
const LANDMARK_BUTTONS = [['math', 'dioramaLandmarkMath'], ['chinese', 'dioramaLandmarkChinese'], ['english', 'dioramaLandmarkEnglish']];
const isValidSlot = (value) => Number.isInteger(value) && value >= 0 && value < SLOT_COUNT;
function applyRigPlacement(rig, theme, placement) {
    const pos = placement ? DIORAMA_SLOTS[theme][placement.slot] : undefined;
    if (!placement || !pos)
        return;
    rig.group.position.set(pos.x, pos.y, pos.z);
    rig.group.rotation.y = placement.facing * Math.PI / 2;
}
function normalizePlacements(theme, unlockedIds, source) {
    const result = {}, used = new Set();
    const assign = (itemId, preferred, facing = 0) => {
        if (result[itemId])
            return;
        const slot = preferred !== undefined && !used.has(preferred) ? preferred : Array.from({ length: SLOT_COUNT }, (_, i) => i).find(i => !used.has(i));
        if (slot === undefined)
            return;
        result[itemId] = { slot, facing };
        used.add(slot);
    };
    for (const itemId of unlockedIds) {
        const candidate = source[itemId];
        if (candidate && isValidSlot(candidate.slot) && !used.has(candidate.slot)) {
            assign(itemId, candidate.slot, Number.isInteger(candidate.facing) && candidate.facing >= 0 && candidate.facing <= 3 ? candidate.facing : 0);
        }
    }
    DEFAULT_DIORAMA_SLOTS[theme].forEach((itemId, slot) => { if (itemId && unlockedIds.includes(itemId))
        assign(itemId, slot); });
    for (const itemId of unlockedIds)
        assign(itemId);
    return result;
}
function findDioramaTag(object, theme) {
    for (let current = object; current; current = current.parent) {
        const data = current.userData;
        const item = DIORAMA_THEME_ITEMS[theme].find(candidate => candidate === data.dioramaItem);
        if (item)
            return { item };
        if (data.dioramaLandmark === 'math' || data.dioramaLandmark === 'chinese' || data.dioramaLandmark === 'english')
            return { landmark: data.dioramaLandmark };
        if (data.dioramaAgreement === true)
            return { agreement: true };
        if (typeof data.dioramaSlot === 'number')
            return { slot: data.dioramaSlot };
    }
    return undefined;
}
/**
 * Render the reward diorama in WebGL when available, falling back to an accessible 2D picture book.
 * @param props - Theme, unlocked items, placements, companion character and localized copy.
 * @returns Interactive diorama stage with item facts, reading controls and placement editing.
 */
export function RewardDiorama({ theme, unlockedIds, hasRemember, placements, companionCharacter, celebrating, visible, available, busy, revision, onSavePlacements, synthesizeSpeech, itemMeta, showItemPicker = true, agreement, agreementProgress, onLaunchSubject, onOpenAgreement, t, }) {
    const [mode, setMode] = useState('3d');
    const [webglSupported] = useState(() => probeWebGLSupport());
    const [contextLost, setContextLost] = useState(false), [slotLost, setSlotLost] = useState(false);
    const [editing, setEditing] = useState(false), [draft, setDraft] = useState({}), [draftBaseRevision, setDraftBaseRevision] = useState(revision);
    const [selectedItem, setSelectedItem] = useState(undefined), [notice, setNotice] = useState(''), [reading, setReading] = useState(false), [saving, setSaving] = useState(false);
    const examQuiet = useSyncExternalStore(subscribeCompanionBus, isCompanionExamQuiet);
    const audioState = useSyncExternalStore(subscribeCompanionBus, companionAudioState);
    const unlockedKey = unlockedIds.join(',');
    const normalizedPlacements = normalizePlacements(theme, unlockedIds, placements);
    const activePlacements = editing ? normalizePlacements(theme, unlockedIds, draft) : normalizedPlacements;
    const activePlacementsKey = JSON.stringify(activePlacements);
    const agreementKey = agreement ? `${agreement.title}\u0000${agreement.fulfilledAt ?? 'null'}\u0000${agreementProgress ?? 0}` : '';
    const conflict = editing && draftBaseRevision !== revision;
    const selectedMeta = selectedItem ? itemMeta[selectedItem] : undefined;
    const use3d = visible && mode === '3d' && !examQuiet && webglSupported && !contextLost && !slotLost;
    const containerRef = useRef(null), stageRef = useRef(undefined), orbitRef = useRef(undefined);
    const itemRigsRef = useRef(new Map()), slotRingsRef = useRef(new Map()), playerRef = useRef(undefined);
    function saveStageSnapshot() {
        try {
            const dataUrl = stageRef.current?.captureSnapshot();
            if (dataUrl)
                saveDioramaSnapshot({ theme, dataUrl, capturedAt: Date.now(), unlockedCount: unlockedIds.length });
        }
        catch { /* Snapshot capture is best-effort and must not affect diorama interaction. */ }
    }
    function selectItem(itemId) {
        if (!unlockedIds.includes(itemId))
            return;
        setSelectedItem(itemId);
        setNotice('');
    }
    function moveSelectedToSlot(slot) {
        if (!isValidSlot(slot))
            return;
        if (!selectedItem) {
            setNotice(t('dioramaSelectItem'));
            return;
        }
        const current = normalizePlacements(theme, unlockedIds, draft);
        if (Object.entries(current).some(([id, placement]) => id !== selectedItem && placement.slot === slot)) {
            setNotice(t('dioramaSlotOccupied'));
            return;
        }
        setDraft({ ...current, [selectedItem]: { slot, facing: current[selectedItem]?.facing ?? 0 } });
        setNotice('');
    }
    function rotateSelected() {
        if (!selectedItem)
            return;
        const current = normalizePlacements(theme, unlockedIds, draft);
        const placement = current[selectedItem] ?? { slot: 0, facing: 0 };
        setDraft({ ...current, [selectedItem]: { slot: placement.slot, facing: (placement.facing + 1) % 4 } });
        setNotice('');
    }
    const latestRef = useRef({ synthesizeSpeech, editing, selectedItem, celebrating: celebrating === true, activePlacements, onLaunchSubject, onOpenAgreement, selectItem, moveSelectedToSlot });
    latestRef.current = { synthesizeSpeech, editing, selectedItem, celebrating: celebrating === true, activePlacements, onLaunchSubject, onOpenAgreement, selectItem, moveSelectedToSlot };
    useEffect(() => {
        const player = createCompanionSpeechPlayer({
            synthesize: (request, signal) => latestRef.current.synthesizeSpeech ? latestRef.current.synthesizeSpeech(request, signal) : Promise.resolve({ mode: 'browser' }),
            onMouth: () => { }, onPlaying: setReading,
        });
        playerRef.current = player;
        const unsubscribe = onCompanionInterrupt(() => player.stop());
        return () => { unsubscribe(); player.dispose(); playerRef.current = undefined; };
    }, []);
    useEffect(() => { if (!visible || examQuiet)
        playerRef.current?.stop(); }, [visible, examQuiet, theme]);
    useEffect(() => { if (audioState !== 'free')
        playerRef.current?.stop(); }, [audioState]);
    useEffect(() => { setEditing(false); setDraft({}); setNotice(''); setSelectedItem(undefined); setContextLost(false); setSlotLost(false); }, [theme]);
    useEffect(() => { if (selectedItem !== undefined && !unlockedIds.includes(selectedItem))
        setSelectedItem(undefined); }, [unlockedKey]);
    useWebGLSlotLease('companion', DIORAMA_LEASE_ID, use3d, stageRef, () => setSlotLost(true));
    useEffect(() => {
        if (!use3d || !containerRef.current)
            return;
        const container = containerRef.current;
        const collector = createResourceCollector(), scene = new Scene(), camera = new PerspectiveCamera(38, 1, 0.1, 30);
        addToyLighting(scene);
        const orbit = orbitRef.current ?? (orbitRef.current = createOrbitState({ polar: 0.94, azimuth: 0.28 }));
        const base = buildDioramaBase(theme, collector);
        scene.add(base);
        const landmarks = buildDioramaLandmarks(theme, collector);
        scene.add(landmarks.group);
        const banner = agreement ? buildAgreementBanner(theme, agreementProgress ?? 0, agreement.fulfilledAt !== null, collector) : undefined;
        if (banner)
            scene.add(banner.group);
        const rings = new Map();
        base.traverse(object => {
            if (object instanceof Mesh && typeof object.userData.dioramaSlot === 'number') {
                rings.set(object.userData.dioramaSlot, object);
                object.visible = latestRef.current.editing;
            }
        });
        slotRingsRef.current = rings;
        const rigs = new Map();
        for (const itemId of unlockedIds) {
            const rig = buildDioramaItem(itemId, collector);
            applyRigPlacement(rig, theme, latestRef.current.activePlacements[itemId]);
            scene.add(rig.group);
            rigs.set(itemId, rig);
        }
        itemRigsRef.current = rigs;
        const companion = createCompanionCharacterGroup(companionCharacter, collector);
        companion.group.position.set(0, DIORAMA_SLOTS[theme][0]?.y ?? 0.13, 0);
        companion.group.scale.setScalar(0.42);
        scene.add(companion.group);
        const starlight = hasRemember ? buildRememberStarlight(theme, collector) : undefined;
        if (starlight)
            scene.add(starlight.group);
        const raycaster = new Raycaster(), pointer = new Vector2(), cameraTarget = new Vector3(0, 0.28, 0), cameraRadius = 5.1;
        const handleTap = (ndcX, ndcY) => {
            pointer.set(ndcX, ndcY);
            raycaster.setFromCamera(pointer, camera);
            const itemRoots = [...rigs.values()].map(rig => rig.group);
            const targets = latestRef.current.editing ? [...itemRoots, ...rings.values()] : [...itemRoots, landmarks.group, ...(banner ? [banner.group] : [])];
            for (const hit of raycaster.intersectObjects(targets, true)) {
                const tag = findDioramaTag(hit.object, theme);
                if (!tag)
                    continue;
                if (tag.landmark) {
                    latestRef.current.onLaunchSubject?.(tag.landmark);
                    return;
                }
                if (tag.agreement) {
                    latestRef.current.onOpenAgreement?.();
                    return;
                }
                if (tag.item) {
                    latestRef.current.selectItem(tag.item);
                    return;
                }
                if (tag.slot !== undefined && latestRef.current.editing) {
                    latestRef.current.moveSelectedToSlot(tag.slot);
                    return;
                }
            }
        };
        let detachPointer, stage;
        stage = mountSceneStage(container, {
            scene, camera, orbit,
            onFrame: frame => {
                const sinPolar = Math.sin(frame.orbit.polar);
                camera.position.set(cameraTarget.x + cameraRadius * sinPolar * Math.sin(frame.orbit.azimuth), cameraTarget.y + cameraRadius * Math.cos(frame.orbit.polar), cameraTarget.z + cameraRadius * sinPolar * Math.cos(frame.orbit.azimuth));
                camera.lookAt(cameraTarget);
                for (const [itemId, rig] of rigs)
                    rig.update(frame.time, itemId === latestRef.current.selectedItem);
                landmarks.update(frame.time, frame.reducedMotion);
                banner?.update(frame.time, frame.reducedMotion);
                companion.update(frame.time, frame.dt, { celebrating: latestRef.current.celebrating, reducedMotion: frame.reducedMotion });
                starlight?.update(frame.time, frame.reducedMotion);
            },
            onContextLost: () => setContextLost(true),
            dispose: () => {
                detachPointer?.();
                collector.dispose();
                if (stageRef.current === stage)
                    stageRef.current = undefined;
                if (itemRigsRef.current === rigs)
                    itemRigsRef.current = new Map();
                if (slotRingsRef.current === rings)
                    slotRingsRef.current = new Map();
            },
        });
        stageRef.current = stage;
        detachPointer = attachOrbitPointer(container, orbit, { onTap: handleTap });
        const snapshotFrame = typeof requestAnimationFrame === 'function' ? requestAnimationFrame(() => { if (stageRef.current === stage)
            saveStageSnapshot(); }) : undefined;
        return () => {
            if (snapshotFrame !== undefined && typeof cancelAnimationFrame === 'function')
                cancelAnimationFrame(snapshotFrame);
            detachPointer?.();
            stage?.dispose();
            if (stageRef.current === stage)
                stageRef.current = undefined;
        };
    }, [use3d, theme, unlockedKey, hasRemember, companionCharacter, agreementKey]);
    useEffect(() => {
        if (!use3d)
            return;
        for (const [itemId, rig] of itemRigsRef.current)
            applyRigPlacement(rig, theme, activePlacements[itemId]);
    }, [use3d, theme, activePlacementsKey]);
    useEffect(() => { for (const ring of slotRingsRef.current.values())
        ring.visible = editing; }, [editing, use3d]);
    function startEditing() {
        if (busy || !available)
            return;
        setDraft(normalizePlacements(theme, unlockedIds, normalizedPlacements));
        setDraftBaseRevision(revision);
        setEditing(true);
        setNotice('');
        if (!selectedItem || !unlockedIds.includes(selectedItem)) {
            if (unlockedIds[0])
                setSelectedItem(unlockedIds[0]);
        }
    }
    async function saveDraft() {
        if (saving || busy || !available || conflict)
            return;
        setSaving(true);
        try {
            await onSavePlacements(normalizePlacements(theme, unlockedIds, draft));
            setEditing(false);
            setDraft({});
            setNotice('');
            saveStageSnapshot();
        }
        catch { /* The parent already reports the failure; keep the draft for another attempt. */ }
        finally {
            setSaving(false);
        }
    }
    function toggleRead() {
        if (!selectedItem || !selectedMeta)
            return;
        if (reading) {
            playerRef.current?.stop();
            setReading(false);
            return;
        }
        if (examQuiet)
            return;
        if (companionAudioState() !== 'free') {
            setNotice(t('dioramaAudioBusy'));
            return;
        }
        setNotice('');
        void playerRef.current?.play(selectedMeta.fact, 1);
    }
    return _jsxs("section", { className: css.diorama, "aria-label": t('dioramaStageLabel'), "data-diorama-mode": mode, "data-diorama-3d": use3d ? 'true' : 'false', children: [_jsxs("div", { className: css.toolbar, children: [_jsx("div", { className: css.modeSwitch, children: ['3d', '2d'].map(next => _jsx("button", { type: "button", className: css.modeButton, "aria-pressed": mode === next, onClick: () => { if (next === '3d') {
                                setContextLost(false);
                                setSlotLost(false);
                            } setMode(next); }, children: t(next === '3d' ? 'dioramaMode3d' : 'dioramaMode2d') }, next)) }), !editing && _jsx("button", { type: "button", className: css.action, disabled: busy || !available, onClick: startEditing, children: t('dioramaEdit') })] }), examQuiet && _jsx("p", { className: css.notice, role: "status", children: t('dioramaExamQuiet') }), visible && !examQuiet && mode === '3d' && !use3d && _jsx("p", { className: css.notice, role: "status", children: t('dioramaFallback') }), use3d
                ? _jsx("div", { ref: containerRef, className: css.stage }, "diorama-3d")
                : _jsx("div", { className: css.stage, children: _jsx("img", { className: css.art, src: 'data:image/svg+xml,' + encodeURIComponent(rewardArt(theme, selectedItem ? DIORAMA_ART_CHARACTER[selectedItem] : '', true)), alt: "", "aria-hidden": "true" }) }, "diorama-2d"), !editing && (onLaunchSubject || agreement) && _jsxs("div", { className: css.shortcuts, children: [onLaunchSubject && _jsx("div", { className: css.landmarks, role: "group", "aria-label": t('dioramaLandmarksLabel'), children: LANDMARK_BUTTONS.map(([subject, key]) => _jsx("button", { type: "button", className: css.landmarkButton, onClick: () => onLaunchSubject(subject), children: t(key) }, subject)) }), agreement && _jsxs("button", { type: "button", className: css.agreementBadge, "aria-label": t('dioramaAgreementBadge').replace('{title}', agreement.title), disabled: !onOpenAgreement, onClick: () => onOpenAgreement?.(), children: [_jsx("small", { children: t(agreement.fulfilledAt !== null ? 'rwFamilyDone' : (agreementProgress ?? 0) >= 5 ? 'rwFamilyReady' : 'rwFamilyWaiting') }), _jsx("strong", { children: agreement.title })] })] }), (editing || showItemPicker) && _jsx("div", { className: css.items, role: "group", "aria-label": t('dioramaSelectItem'), children: unlockedIds.map(itemId => _jsx("button", { type: "button", className: css.itemButton + (selectedItem === itemId ? ' ' + css.itemSelected : ''), "aria-pressed": selectedItem === itemId, onClick: () => selectItem(itemId), children: itemMeta[itemId].name }, itemId)) }), selectedMeta && _jsxs("div", { className: css.fact, children: [_jsx("strong", { children: selectedMeta.name }), _jsx("p", { children: selectedMeta.fact }), _jsx("button", { type: "button", className: css.action, disabled: examQuiet, onClick: toggleRead, children: t(reading ? 'dioramaStopRead' : 'dioramaReadFact') })] }), notice && _jsx("p", { className: css.alert, role: "alert", children: notice }), editing && _jsxs("div", { className: css.editPanel, children: [_jsx("p", { className: css.hint, children: t('dioramaEditHelp') }), _jsx("p", { className: css.hint, children: t('dioramaMoveHint') }), _jsx("div", { className: css.slotGrid, children: Array.from({ length: SLOT_COUNT }, (_, slot) => {
                            const occupantId = Object.entries(activePlacements).find(([, placement]) => placement.slot === slot)?.[0];
                            const occupant = occupantId && unlockedIds.includes(occupantId) ? occupantId : undefined;
                            const slotName = t('dioramaSlotLabel').replace('{n}', String(slot + 1));
                            return _jsxs("button", { type: "button", className: css.slotButton + (occupant ? ' ' + css.slotOccupied : ''), "aria-label": slotName, onClick: () => moveSelectedToSlot(slot), children: [_jsx("span", { children: slotName }), occupant && _jsx("small", { children: itemMeta[occupant].name })] }, slot);
                        }) }), _jsxs("div", { className: css.editActions, children: [_jsx("button", { type: "button", className: css.action, disabled: !selectedItem, onClick: rotateSelected, children: t('dioramaRotate') }), _jsx("button", { type: "button", className: css.action + ' ' + css.primary, disabled: busy || saving || !available || conflict, onClick: () => void saveDraft(), children: t('dioramaSave') }), _jsx("button", { type: "button", className: css.action, disabled: saving, onClick: () => { setEditing(false); setDraft({}); setNotice(''); }, children: t('dioramaCancel') })] }), conflict && _jsxs("div", { className: css.alert, role: "alert", children: [_jsx("p", { children: t('dioramaConflict') }), _jsx("button", { type: "button", className: css.action, onClick: () => setDraftBaseRevision(revision), children: t('dioramaRebase') })] })] })] });
}
//# sourceMappingURL=reward-diorama.js.map