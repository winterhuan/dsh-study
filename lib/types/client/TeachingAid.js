import { jsx as _jsx } from "react/jsx-runtime";
import { lazy, Suspense } from 'react';
import { OpenmaicCard } from "./OpenmaicCard.js";
import { WidgetCard } from "./WidgetCard.js";
import { SlideCard } from "./SlideCard.js";
const LazyPracticePackCard = lazy(() => import("./PracticePackCard.js").then(mod => ({ default: mod.PracticePackCard })));
const LazyExplainerCard = lazy(() => import("./ExplainerCard.js").then(mod => ({ default: mod.ExplainerCard })));
/** Render the persisted teaching result in either the transcript or the Student reply. */
export function TeachingAid(props) {
    switch (props.toolName) {
        case 'openmaic_render': return _jsx(OpenmaicCard, { ...props });
        case 'openmaic_widget': return _jsx(WidgetCard, { ...props });
        case 'openmaic_slide': return _jsx(SlideCard, { ...props });
        case 'study_practice_pack': return _jsx(Suspense, { fallback: null, children: _jsx(LazyPracticePackCard, { ...props }) });
        case 'study_explainer': return _jsx(Suspense, { fallback: null, children: _jsx(LazyExplainerCard, { ...props }) });
        default: return null;
    }
}
/** Keep a single interactive instance beneath Student replies; other presets retain their toolviews. */
export function TeachingAidToolView(props) {
    const preset = props.useSessions(state => state.byId[props.sessionId]?.projectionValues?.agentPreset);
    if (preset === 'student' && 'kind' in props.block && !props.block.isError)
        return _jsx("p", { children: props.t('teachingAidBelow') });
    return _jsx(TeachingAid, { ...props });
}
//# sourceMappingURL=TeachingAid.js.map