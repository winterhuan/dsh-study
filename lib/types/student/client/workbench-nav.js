/** Derive a deterministic key for a tutoring selection so identical practice entries resume cleanly. */
export function practiceSelectionKey(selection) {
    return JSON.stringify(selection);
}
/** Construct the initial navigation state for a newly mounted learner session. */
export function createInitialWorkbenchNavState(initialWordbookTab) {
    return {
        mode: 'learner',
        learnerTab: 'today',
        stack: [],
        parentReturnSnapshot: null,
        wordbookTab: initialWordbookTab,
        cadencePeriod: undefined,
        rewardEntry: 0,
        recordsEntry: 0,
        evidenceScope: null,
        evidenceFilters: {},
        evidencePage: 0,
        rewardPage: 0,
        activePractice: null,
        pendingPracticeSwitch: null,
    };
}
/** Read the top pushed overlay frame, or undefined when at a root tab. */
export function currentOverlayFrame(state) {
    return state.stack.at(-1);
}
/** True only when the 3D growth diorama view is the active visible surface (never on Today or parent mode). */
export function isRewardsSurfaceActive(state) {
    return state.mode === 'learner' && state.learnerTab === 'rewards' && state.stack.length === 0;
}
/** Map legacy external `WorkbenchRouteIntent` values into pure navigation actions. */
export function mapRouteIntentToAction(intent) {
    if (intent.route === 'practice')
        return { type: 'OPEN_PRACTICE', selection: intent.selection };
    if (intent.route === 'home')
        return { type: 'GO_TODAY' };
    if (intent.route === 'words')
        return { type: 'SWITCH_LEARNER_TAB', tab: 'notebooks' };
    if (intent.route === 'rewards')
        return { type: 'SWITCH_LEARNER_TAB', tab: 'rewards' };
    if (intent.route === 'cadence')
        return { type: 'PUSH_OVERLAY', frame: { kind: 'cadence' } };
    if (intent.route === 'courses')
        return { type: 'PUSH_OVERLAY', frame: { kind: 'courses' } };
    if (intent.route === 'library')
        return { type: 'PUSH_OVERLAY', frame: { kind: 'library' } };
    return { type: 'ENTER_PARENT', scope: null };
}
function pushFrame(stack, frame) {
    const top = stack.at(-1);
    if (top && JSON.stringify(top) === JSON.stringify(frame))
        return stack;
    return [...stack, frame];
}
/** Pure reducer governing learner tabs, parent mode boundary, back stack, and practice draft lifecycle. */
export function workbenchNavReducer(state, action) {
    switch (action.type) {
        case 'GO_TODAY':
            return {
                ...state,
                mode: 'learner',
                learnerTab: 'today',
                stack: [],
                parentReturnSnapshot: null,
                evidenceScope: null,
                pendingPracticeSwitch: null,
            };
        case 'SWITCH_LEARNER_TAB':
            return {
                ...state,
                mode: 'learner',
                learnerTab: action.tab,
                stack: [],
                parentReturnSnapshot: null,
                evidenceScope: null,
                pendingPracticeSwitch: null,
                wordbookTab: action.wordbookTab ?? state.wordbookTab,
                rewardEntry: action.tab === 'rewards' ? state.rewardEntry + 1 : state.rewardEntry,
            };
        case 'PUSH_OVERLAY': {
            const nextPeriod = action.frame.kind === 'cadence' && action.frame.period !== undefined
                ? action.frame.period
                : state.cadencePeriod;
            return {
                ...state,
                mode: 'learner',
                parentReturnSnapshot: null,
                pendingPracticeSwitch: null,
                cadencePeriod: nextPeriod,
                stack: pushFrame(state.stack, action.frame),
            };
        }
        case 'OPEN_PRACTICE': {
            const selectionKey = practiceSelectionKey(action.selection);
            if (state.activePractice && state.activePractice.selectionKey === selectionKey) {
                return {
                    ...state,
                    mode: 'learner',
                    pendingPracticeSwitch: null,
                    stack: pushFrame(state.stack, { kind: 'practice', selectionKey }),
                };
            }
            if (state.activePractice && !action.force) {
                return {
                    ...state,
                    pendingPracticeSwitch: { selectionKey, selection: action.selection },
                };
            }
            const nextStack = currentOverlayFrame(state)?.kind === 'practice'
                ? [...state.stack.slice(0, -1), { kind: 'practice', selectionKey }]
                : pushFrame(state.stack, { kind: 'practice', selectionKey });
            return {
                ...state,
                mode: 'learner',
                activePractice: { selectionKey, selection: action.selection },
                pendingPracticeSwitch: null,
                stack: nextStack,
            };
        }
        case 'CONFIRM_PRACTICE_SWITCH': {
            if (!state.pendingPracticeSwitch)
                return state;
            if (action.choice === 'cancel')
                return { ...state, pendingPracticeSwitch: null };
            if (action.choice === 'keep') {
                if (!state.activePractice)
                    return { ...state, pendingPracticeSwitch: null };
                return {
                    ...state,
                    mode: 'learner',
                    pendingPracticeSwitch: null,
                    stack: pushFrame(state.stack, { kind: 'practice', selectionKey: state.activePractice.selectionKey }),
                };
            }
            const target = state.pendingPracticeSwitch;
            const nextStack = currentOverlayFrame(state)?.kind === 'practice'
                ? [...state.stack.slice(0, -1), { kind: 'practice', selectionKey: target.selectionKey }]
                : pushFrame(state.stack, { kind: 'practice', selectionKey: target.selectionKey });
            return {
                ...state,
                mode: 'learner',
                activePractice: { selectionKey: target.selectionKey, selection: target.selection },
                pendingPracticeSwitch: null,
                stack: nextStack,
            };
        }
        case 'RESUME_PRACTICE': {
            if (!state.activePractice)
                return state;
            return {
                ...state,
                mode: 'learner',
                pendingPracticeSwitch: null,
                stack: pushFrame(state.stack, { kind: 'practice', selectionKey: state.activePractice.selectionKey }),
            };
        }
        case 'FINISH_PRACTICE': {
            const nextStack = currentOverlayFrame(state)?.kind === 'practice' ? state.stack.slice(0, -1) : state.stack;
            return {
                ...state,
                activePractice: null,
                pendingPracticeSwitch: null,
                stack: nextStack,
            };
        }
        case 'ENTER_PARENT': {
            const snapshot = state.mode === 'learner'
                ? { learnerTab: state.learnerTab, stack: state.stack }
                : state.parentReturnSnapshot;
            return {
                ...state,
                mode: 'parent',
                stack: [],
                parentReturnSnapshot: snapshot,
                evidenceScope: action.scope ?? null,
                evidencePage: 0,
                evidenceFilters: action.focusRecords ? {} : state.evidenceFilters,
                recordsEntry: action.focusRecords ? state.recordsEntry + 1 : state.recordsEntry,
                pendingPracticeSwitch: null,
            };
        }
        case 'EXIT_PARENT': {
            const snap = state.parentReturnSnapshot;
            return {
                ...state,
                mode: 'learner',
                learnerTab: snap ? snap.learnerTab : state.learnerTab,
                stack: snap ? snap.stack : [],
                parentReturnSnapshot: null,
                evidenceScope: null,
                pendingPracticeSwitch: null,
            };
        }
        case 'POP_BACK': {
            if (state.pendingPracticeSwitch)
                return { ...state, pendingPracticeSwitch: null };
            if (state.mode === 'parent') {
                if (state.evidenceScope !== null) {
                    return { ...state, evidenceScope: null, evidencePage: 0 };
                }
                return workbenchNavReducer(state, { type: 'EXIT_PARENT' });
            }
            if (state.stack.length > 0) {
                return { ...state, stack: state.stack.slice(0, -1) };
            }
            return state;
        }
        case 'SET_WORDBOOK_TAB':
            return { ...state, wordbookTab: action.tab };
        case 'SET_CADENCE_PERIOD':
            return { ...state, cadencePeriod: action.period };
        case 'SET_EVIDENCE_SCOPE':
            return { ...state, evidenceScope: action.scope, evidencePage: 0 };
        case 'SET_EVIDENCE_FILTERS':
            return { ...state, evidenceFilters: action.filters, evidencePage: 0 };
        case 'SET_EVIDENCE_PAGE':
            return { ...state, evidencePage: action.page };
        case 'SET_REWARD_PAGE':
            return { ...state, rewardPage: action.page };
    }
}
//# sourceMappingURL=workbench-nav.js.map