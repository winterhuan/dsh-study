import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** The existing sidebar owns the album; all awards come from the host's source-backed ledger. */
import { lazy, Suspense, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Button, SegmentedControl } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { REWARD_THEME_ITEM_IDS } from "../rewards/schema.js";
import { rewardArt } from "./reward-art.js";
import { readCompanionPrefs, subscribeCompanionBus } from "./companion/companion-bus.js";
import css from './rewards.module.css';
import wb from './workbench.module.css';
const LazyRewardDiorama = lazy(() => import("./reward-diorama.js").then(mod => ({ default: mod.RewardDiorama })));
function companionForTheme(theme) {
    if (theme === 'ocean')
        return 'otter';
    if (theme === 'forest')
        return 'fox';
    return 'astronaut';
}
const themes = {
    ocean: { name: 'rwOcean', line: 'rwOceanLine', cards: [['shell', 'rwShell', 'rwShellFact'], ['otter', 'rwOtter', 'rwOtterFact'], ['turtle', 'rwTurtle', 'rwTurtleFact'], ['whale', 'rwWhale', 'rwWhaleFact']] },
    forest: { name: 'rwForest', line: 'rwForestLine', cards: [['sprout', 'rwSprout', 'rwSproutFact'], ['fox', 'rwFox', 'rwFoxFact'], ['turtle', 'rwPond', 'rwPondFact'], ['sprout', 'rwNewSprout', 'rwNewSproutFact']] },
    space: { name: 'rwSpace', line: 'rwSpaceLine', cards: [['planet', 'rwPlanet', 'rwPlanetFact'], ['rocket', 'rwRocket', 'rwRocketFact'], ['planet', 'rwSaturn', 'rwSaturnFact'], ['rocket', 'rwProbe', 'rwProbeFact']] },
};
const kindCopy = { try: ['rwTry', 'rwTryDetail'], progress: ['rwProgress', 'rwProgressDetail'], remember: ['rwRemember', 'rwRememberDetail'] };
function Art({ theme, character = '', scene = true }) {
    return _jsx("img", { className: css.art, src: 'data:image/svg+xml,' + encodeURIComponent(rewardArt(theme, character, scene)), alt: "", "aria-hidden": "true" });
}
function Marks({ count, t }) {
    return _jsx("div", { className: css.marks, role: "img", "aria-label": t('rwStep').replace('{n}', String(count)), children: [0, 1, 2, 3, 4].map(index => _jsx("span", { className: css.mark + (index < count ? ' ' + css.filled : '') }, index)) });
}
/** Compact entry preserves the three learning paths below it. */
export function RewardEntry({ data, open, t }) {
    const theme = data.settings.theme;
    return _jsxs("button", { className: css.entry, onClick: open, "aria-label": t('rwTitle'), children: [_jsxs("span", { children: [_jsx("small", { children: t('rwTitle') }), _jsx("strong", { children: t(theme ? themes[theme].name : 'rwChoose') }), _jsx("small", { children: t(!theme ? 'rwWelcome' : data.count >= 15 ? 'rwComplete' : 'rwNext').replace('{n}', String(5 - data.count % 5)) }), data.pendingTotal > 0 && _jsx("small", { className: css.entryBadge, children: t('rwPending').replace('{n}', String(data.pendingTotal)) })] }), _jsx(Art, { theme: theme ?? 'ocean', scene: false })] });
}
/** Drafts survive navigation; failed mutations retain the reviewed answer and request identity. */
export function LearningRewards({ entry = 0, data, available, command, evidence, home, refresh, page, setPage, notify, t, visible = true, synthesizeSpeech, onLaunchSubject }) {
    const [navigation, setNavigation] = useState({ entry, view: 'album' }), [tab, setTab] = useState('collection');
    const [cardIndex, setCardIndex] = useState(0), [answer, setAnswer] = useState(undefined);
    const [receipt, setReceipt] = useState(undefined), [busy, setBusy] = useState(false), lock = useRef(false);
    const [draft, setDraft] = useState(undefined);
    const [dioramaCelebrating, setDioramaCelebrating] = useState(false);
    const companionPrefs = useSyncExternalStore(subscribeCompanionBus, readCompanionPrefs);
    useEffect(() => {
        if (!dioramaCelebrating)
            return;
        const timer = window.setTimeout(() => setDioramaCelebrating(false), 3200);
        return () => window.clearTimeout(timer);
    }, [dioramaCelebrating]);
    if (!data)
        return _jsx("div", { className: wb.loading, "aria-busy": "true", "aria-label": t('rwTitle'), children: _jsx("span", {}) });
    const settings = data.settings, theme = settings.theme ?? 'ocean', cards = themes[theme].cards;
    const current = Math.min(3, Math.floor(data.count / 5)), steps = data.count >= 15 ? 5 : data.count % 5;
    const activeView = !settings.theme ? 'themes' : navigation.entry === entry ? navigation.view : 'album';
    const conflict = draft && draft.revision !== settings.revision;
    const unlockedIds = REWARD_THEME_ITEM_IDS[theme].slice(0, current + 1);
    const savedPlacements = settings.diorama?.[theme] ?? {};
    const itemMeta = {
        shell: { name: t('rwShell'), fact: t('rwShellFact') },
        otter: { name: t('rwOtter'), fact: t('rwOtterFact') },
        turtle: { name: t('rwTurtle'), fact: t('rwTurtleFact') },
        whale: { name: t('rwWhale'), fact: t('rwWhaleFact') },
        sprout: { name: t('rwSprout'), fact: t('rwSproutFact') },
        fox: { name: t('rwFox'), fact: t('rwFoxFact') },
        pond: { name: t('rwPond'), fact: t('rwPondFact') },
        newSprout: { name: t('rwNewSprout'), fact: t('rwNewSproutFact') },
        planet: { name: t('rwPlanet'), fact: t('rwPlanetFact') },
        rocket: { name: t('rwRocket'), fact: t('rwRocketFact') },
        saturn: { name: t('rwSaturn'), fact: t('rwSaturnFact') },
        probe: { name: t('rwProbe'), fact: t('rwProbeFact') },
    };
    const companionCharacter = companionPrefs.character ?? companionForTheme(theme);
    const hasRemember = data.receipts.some(row => row.kind === 'remember');
    async function run(input, success) {
        if (lock.current || !available)
            return false;
        lock.current = true;
        setBusy(true);
        try {
            const result = await command(input);
            success(result);
            refresh();
            return true;
        }
        catch (error) {
            notify(error instanceof Error ? error.message : t('rwFailed'), false);
            refresh();
            return false;
        }
        finally {
            lock.current = false;
            setBusy(false);
        }
    }
    const chooseView = (next) => { setNavigation({ entry, view: next }); };
    function encouragement(kind) { return _jsxs(_Fragment, { children: [_jsx("h2", { children: t(kindCopy[kind][0]) }), _jsx("p", { children: t(kindCopy[kind][1]) })] }); }
    return _jsxs("div", { className: wb.stack + ' ' + css.panel, children: [_jsxs("div", { className: wb.between, children: [_jsx("h2", { children: t('rwTitle') }), activeView !== 'album' && settings.theme && _jsx(Button, { variant: "ghost", size: "sm", onClick: () => chooseView('album'), children: t('wbBack') })] }), activeView === 'themes' && _jsxs(_Fragment, { children: [_jsx("p", { children: t('rwChoose') }), Object.keys(themes).map(id => _jsxs("button", { className: css.theme, "aria-pressed": settings.theme === id, disabled: busy || !available, onClick: () => void run({ action: 'theme', revision: settings.revision, theme: id }, () => { chooseView('album'); notify(t('rwSaved'), true); }), children: [_jsx(Art, { theme: id }), _jsxs("span", { children: [_jsx("strong", { children: t(themes[id].name) }), _jsx("small", { children: t(themes[id].line) })] })] }, id)), _jsx("p", { className: wb.muted, children: t(settings.theme ? 'rwKeep' : 'rwOld') })] }), activeView === 'album' && _jsxs(_Fragment, { children: [_jsxs("div", { className: wb.between, children: [_jsx("h3", { children: t(themes[theme].name) }), _jsx(Button, { variant: "ghost", size: "sm", onClick: () => chooseView('themes'), children: t('rwSwitch') })] }), _jsx(Suspense, { fallback: _jsx("div", { className: css.scene, children: _jsx(Art, { theme: theme }) }), children: _jsx(LazyRewardDiorama, { theme: theme, unlockedIds: unlockedIds, hasRemember: hasRemember, placements: savedPlacements, companionCharacter: companionCharacter, celebrating: dioramaCelebrating, visible: visible, available: available, busy: busy, revision: settings.revision, showItemPicker: false, agreement: settings.agreement, agreementProgress: data.agreementProgress, onOpenAgreement: () => chooseView('family'), ...(onLaunchSubject ? { onLaunchSubject } : {}), onSavePlacements: async (next) => {
                                const saved = await run({ action: 'diorama', revision: settings.revision, theme, placements: next }, () => notify(t('dioramaSaved'), true));
                                if (!saved)
                                    throw new Error(t('rwFailed'));
                            }, ...(synthesizeSpeech ? { synthesizeSpeech } : {}), itemMeta: itemMeta, t: t }) }), _jsxs("section", { children: [_jsx("h3", { children: data.count >= 15 ? t('rwComplete') : t('rwNext').replace('{n}', String(5 - steps)) }), _jsx(Marks, { count: steps, t: t }), _jsx("small", { children: t(data.count >= 15 ? 'rwAll' : 'rwRest') })] }), data.pendingTotal > 0 && _jsxs("section", { className: wb.section, children: [_jsx("h3", { children: t('rwPending').replace('{n}', String(data.pendingTotal)) }), data.pending.map(row => _jsxs(Button, { variant: "outline", className: wb.choice, onClick: () => { setAnswer(row); chooseView('answer'); }, children: [_jsx("strong", { children: row.question }), _jsx("small", { children: t('rwReview') })] }, row.id))] }), _jsx(SegmentedControl, { id: "reward-tabs", label: t('rwTitle'), value: tab, onChange: setTab, options: [{ value: 'collection', label: t('rwCollection') }, { value: 'memories', label: t('rwMemories') }] }), tab === 'collection' ? _jsx("div", { className: css.grid, children: cards.map((card, index) => _jsxs("button", { className: css.tile + (index > current ? ' ' + css.locked : ''), onClick: () => { setCardIndex(index); chooseView('card'); }, children: [_jsx(Art, { theme: theme, character: card[0], scene: false }), _jsx("strong", { children: t(card[1]) }), _jsx("small", { children: t(index === 0 ? 'rwSouvenir' : index <= current ? 'rwUnlocked' : 'rwLocked').replace('{n}', String(index * 5 - data.count)) })] }, card[1])) }) : _jsxs("section", { className: wb.section, children: [!data.receipts.length && _jsx("p", { children: t('rwEmpty') }), data.receipts.map(row => _jsxs("article", { className: wb.card, children: [_jsx("small", { children: new Date(row.at).toLocaleString() }), _jsx("h3", { children: t(kindCopy[row.kind][0]) }), row.question && _jsx("p", { children: row.question }), _jsx(Button, { variant: "ghost", size: "sm", onClick: () => evidence(row.evidenceId), children: t('rwEvidence') })] }, row.evidenceId)), _jsxs("div", { className: wb.between, children: [_jsx(Button, { variant: "ghost", size: "sm", disabled: !available || !page, onClick: () => setPage(page - 1), children: t('wbPrevious') }), _jsx("small", { children: t('wbPage').replace('{n}', String(page + 1)) }), _jsx(Button, { variant: "ghost", size: "sm", disabled: !available || (page + 1) * 20 >= data.total, onClick: () => setPage(page + 1), children: t('wbNext') })] })] }), _jsxs("div", { className: wb.section, children: [_jsx(Button, { variant: "ghost", size: "sm", onClick: () => chooseView('guide'), children: t('rwGuide') }), _jsx(Button, { variant: "ghost", size: "sm", onClick: () => chooseView('family'), children: t('rwFamily') })] })] }), activeView === 'guide' && _jsxs(_Fragment, { children: [_jsx("p", { children: t('rwRules') }), ['try', 'progress', 'remember'].map(kind => _jsx("article", { className: wb.card, children: encouragement(kind) }, kind)), _jsx("p", { className: wb.muted, children: t('rwNoLoss') })] }), activeView === 'card' && _jsxs("div", { className: css.celebration, children: [_jsx(Art, { theme: theme, character: cards[cardIndex][0] }), _jsx("h2", { children: t(cards[cardIndex][1]) }), _jsx("p", { children: cardIndex <= current ? t(cards[cardIndex][2]) : t('rwLocked').replace('{n}', String(cardIndex * 5 - data.count)) }), _jsx(Button, { variant: "primary", onClick: () => chooseView('album'), children: t('rwAlbum') }), _jsx(Button, { variant: "ghost", onClick: home, children: t('wbHome') })] }), activeView === 'answer' && answer && _jsxs("section", { className: wb.stack, children: [_jsx("small", { children: t(answer.source === 'classroom' ? 'wbOfficial' : 'wbInteractive') }), _jsx("h3", { children: answer.question }), _jsxs("p", { children: [t('contentAnswer'), ": ", answer.answer] }), answer.recording && _jsx("small", { children: t('recentRecording') }), _jsx("small", { children: t(answer.hint === 'independent' ? 'wbIndependent' : answer.hint === 'assisted' ? 'wbHelped' : 'wbHintUnknown') }), _jsx("p", { children: answer.feedback }), _jsx(Button, { variant: "ghost", onClick: () => evidence(answer.id), children: t('rwEvidence') }), _jsx(Button, { variant: "primary", disabled: busy || !available, onClick: () => void run({ action: 'claim', evidenceId: answer.id }, result => {
                            if (result.added && result.receipt) {
                                setReceipt(result.receipt);
                                setDioramaCelebrating(true);
                                chooseView('celebration');
                            }
                            else {
                                notify(t('rwDuplicate'), true);
                                chooseView('album');
                            }
                        }), children: t('rwFinish') })] }), activeView === 'celebration' && receipt && _jsxs("div", { className: css.celebration, role: "status", children: [_jsx("small", { children: t('rwEarned') }), _jsx(Art, { theme: theme, character: receipt.step <= 15 && receipt.step % 5 === 0 ? cards[Math.floor(receipt.step / 5)][0] : '' }), encouragement(receipt.kind), receipt.step <= 15 && receipt.step % 5 === 0 && _jsx("h3", { children: t(cards[Math.floor(receipt.step / 5)][1]) }), _jsx(Button, { variant: "primary", onClick: () => chooseView('album'), children: t('rwAlbum') }), _jsx(Button, { variant: "ghost", onClick: home, children: t('rwToday') }), _jsx("small", { children: t('rwRestDone') })] }), activeView === 'family' && _jsxs(_Fragment, { children: [_jsx("small", { children: t('rwFamilyIntro') }), _jsx("h2", { children: t('rwFamilyTitle') }), settings.agreement && _jsxs("article", { className: wb.card, children: [_jsx("small", { children: t(settings.agreement.fulfilledAt !== null ? 'rwFamilyDone' : data.agreementProgress >= 5 ? 'rwFamilyReady' : 'rwFamilyWaiting') }), _jsx("h3", { children: settings.agreement.title }), _jsx(Marks, { count: data.agreementProgress, t: t }), data.agreementProgress >= 5 && settings.agreement.fulfilledAt === null && _jsx(Button, { variant: "primary", disabled: busy || !available, onClick: () => void run({ action: 'fulfill', revision: settings.revision }, () => notify(t('rwSaved'), true)), children: t('rwFamilyMark') })] }), _jsxs("form", { className: wb.form, onSubmit: event => { event.preventDefault(); void run({ action: 'agreement', revision: draft?.revision ?? settings.revision, title: draft?.title ?? '' }, () => { setDraft(undefined); notify(t('rwSaved'), true); }); }, children: [_jsxs("label", { children: [t('rwFamilyLabel'), _jsx("textarea", { value: draft?.title ?? '', required: true, maxLength: 80, disabled: busy, onChange: event => setDraft({ title: event.target.value, revision: draft?.revision ?? settings.revision }) })] }), _jsx("p", { className: wb.muted, children: t('rwFamilyHelp') }), settings.agreement && _jsx("p", { className: wb.notice, children: t('rwFamilyReplaceHelp') }), conflict && _jsxs("div", { role: "alert", children: [_jsx("p", { children: t('rwConflict') }), _jsx(Button, { variant: "ghost", onClick: () => setDraft({ title: draft.title, revision: settings.revision }), children: t('rwRebase') })] }), _jsx(Button, { variant: "primary", type: "submit", disabled: busy || !available || !!conflict || !draft?.title.trim(), children: t(settings.agreement ? 'rwFamilyReplace' : 'rwFamilySave') })] })] })] });
}
//# sourceMappingURL=learning-rewards.js.map