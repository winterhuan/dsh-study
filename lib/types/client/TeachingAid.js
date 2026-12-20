import { jsx as _jsx } from "react/jsx-runtime";
import { lazy, Suspense } from 'react';
import { OpenmaicCard } from "./OpenmaicCard.js";
import { WidgetCard } from "./WidgetCard.js";
import { SlideCard } from "./SlideCard.js";
const LazyPracticePackCard = lazy(() => import("./PracticePackCard.js").then(mod => ({ default: mod.PracticePackCard })));
const LazyExplainerCard = lazy(() => import("./ExplainerCard.js").then(mod => ({ default: mod.ExplainerCard })));
const LazyLab3dCard = lazy(() => import("./Lab3dCard.js").then(mod => ({ default: mod.Lab3dCard })));
/**
 * Render a persisted teaching result without eagerly loading interactive scene engines.
 * @param props - Result identity, locale and optional session-bound practice, speech and tutoring callbacks.
 * @returns The tool's teaching card, or nothing for unsupported tools.
 */
export function TeachingAid(props) {
    switch (props.toolName) {
        case 'openmaic_render': return _jsx(OpenmaicCard, { ...props });
        case 'openmaic_widget': return _jsx(WidgetCard, { ...props });
        case 'openmaic_slide': return _jsx(SlideCard, { ...props });
        case 'study_practice_pack': return _jsx(Suspense, { fallback: null, children: _jsx(LazyPracticePackCard, { ...props }) });
        case 'study_explainer': return _jsx(Suspense, { fallback: null, children: _jsx(LazyExplainerCard, { ...props }) });
        case 'study_3d_lab': return _jsx(Suspense, { fallback: null, children: _jsx(LazyLab3dCard, { ...props }) });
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