import { useLayoutEffect, useState } from 'react';
/** Try the dragged location, then the nearest clear edge before giving up space. */
export function safeDock(width, height, viewport, preferred, obstacles) {
    const left = viewport.left + 12, top = viewport.top + 12;
    const right = viewport.right - width - 12, bottom = viewport.bottom - height - 12;
    if (left > right || top > bottom)
        return;
    const x = Math.min(right, Math.max(left, preferred.x));
    const y = Math.min(bottom, Math.max(top, preferred.y));
    const positions = [...new Set([y, bottom, top, ...obstacles.flatMap(r => [r.top - height - 8, r.bottom + 8])])]
        .filter(value => value >= top && value <= bottom).sort((a, b) => Math.abs(y - a) - Math.abs(y - b));
    const columns = new Set([x, left, right, ...obstacles.flatMap(r => [r.left - width - 8, r.right + 8])]);
    for (const xx of [...columns].filter(value => value >= left && value <= right).sort((a, b) => Math.abs(x - a) - Math.abs(x - b))) {
        for (const yy of positions) {
            if (!obstacles.some(r => xx < r.right + 6 && xx + width > r.left - 6 && yy < r.bottom + 6 && yy + height > r.top - 6)) {
                return { x: xx, y: yy };
            }
        }
    }
}
const protectedControls = 'textarea,input,select,button,[contenteditable=true],audio[controls],iframe,[data-study-practice],[data-study-home] p';
/** Keep the dock inside the visual viewport without writing temporary offsets to preferences. */
export function useCompanionDock(ref, floating, left, compact, offset) {
    const [blocked, setBlocked] = useState(false);
    const [slot, setSlot] = useState(null);
    useLayoutEffect(() => {
        const node = ref.current;
        if (!floating || !node)
            return;
        let frame = 0;
        const viewport = window.visualViewport;
        function position() {
            frame = 0;
            if (!node)
                return;
            const rect = node.getBoundingClientRect();
            const x = viewport?.offsetLeft ?? 0, y = viewport?.offsetTop ?? 0;
            const bounds = { left: x, top: y, right: x + (viewport?.width ?? innerWidth), bottom: y + (viewport?.height ?? innerHeight) };
            const preferred = { x: (left ? x + 16 : bounds.right - rect.width - 16) + offset.x, y: bounds.bottom - rect.height - 16 + offset.y };
            const controls = Array.from(document.querySelectorAll(protectedControls))
                .filter(el => !node.contains(el) && !el.closest('[role=dialog],[data-companion-slot]'))
                .map(el => el.getBoundingClientRect())
                .filter(r => r.width && r.height && r.bottom > y && r.top < bounds.bottom && r.right > x && r.left < bounds.right);
            const next = safeDock(rect.width, rect.height, bounds, preferred, controls);
            if (!next && !compact)
                setBlocked(true);
            const fits = next ?? safeDock(48, 48, bounds, preferred, controls);
            setSlot(fits ? null : document.querySelector('[data-companion-slot]'));
            node.style.visibility = fits ? '' : 'hidden';
            if (fits) {
                node.style.left = fits.x + 'px';
                node.style.top = fits.y + 'px';
            }
        }
        function schedule() { if (!frame)
            frame = requestAnimationFrame(position); }
        function resize() { setBlocked(false); schedule(); }
        position();
        const changes = new MutationObserver(records => {
            if (records.some(record => !node?.contains(record.target)))
                schedule();
        });
        changes.observe(document.body, { subtree: true, childList: true });
        const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(schedule);
        observer?.observe(node);
        window.addEventListener('resize', resize);
        viewport?.addEventListener('resize', resize);
        viewport?.addEventListener('scroll', schedule);
        document.addEventListener('scroll', schedule, true);
        return () => {
            observer?.disconnect();
            changes.disconnect();
            if (frame)
                cancelAnimationFrame(frame);
            window.removeEventListener('resize', resize);
            viewport?.removeEventListener('resize', resize);
            viewport?.removeEventListener('scroll', schedule);
            document.removeEventListener('scroll', schedule, true);
        };
    }, [ref, floating, left, compact, offset.x, offset.y]);
    return { blocked, slot };
}
//# sourceMappingURL=companion-dock.js.map