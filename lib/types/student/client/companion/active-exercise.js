import { useEffect, useRef, useState } from 'react';
import { setCompanionExercise } from "./companion-bus.js";
/** A mounted history card is not the current exercise until the learner interacts with it. */
export function useActiveExercise(sessionId, enabled, hint, ask) {
    const [active, setActive] = useState(false);
    const owner = useRef(null);
    const request = useRef(ask);
    request.current = ask;
    const canAsk = !!ask;
    useEffect(() => {
        if (!sessionId || !active || !enabled)
            return;
        setCompanionExercise(sessionId, owner, hint ? { hint } : canAsk ? { ask: () => request.current?.() } : {});
        function leave(event) {
            const node = event.target;
            if (node instanceof Element && !owner.current?.contains(node) &&
                !node.closest('[data-companion-placement],[data-companion-slot],[data-companion-stage],[role=dialog]'))
                setActive(false);
        }
        document.addEventListener('pointerdown', leave, true);
        document.addEventListener('focusin', leave, true);
        return () => {
            document.removeEventListener('pointerdown', leave, true);
            document.removeEventListener('focusin', leave, true);
            setCompanionExercise(sessionId, owner);
        };
    }, [active, enabled, sessionId, hint, canAsk]);
    function activate(event) {
        owner.current = event.currentTarget;
        setActive(true);
    }
    return { onPointerDownCapture: activate, onFocusCapture: activate };
}
//# sourceMappingURL=active-exercise.js.map