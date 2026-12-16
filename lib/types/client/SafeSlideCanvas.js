import { jsx as _jsx } from "react/jsx-runtime";
import { lazy, useMemo } from 'react';
import { sanitizeSlideForRendering } from "./slide-security.js";
const SlideCanvas = lazy(() => import('@openmaic/renderer').then(mod => ({ default: mod.SlideCanvas })));
export default function SafeSlideCanvas({ slide }) {
    const safeSlide = useMemo(() => sanitizeSlideForRendering(slide), [slide]);
    return _jsx(SlideCanvas, { slide: safeSlide });
}
//# sourceMappingURL=SafeSlideCanvas.js.map