import { type RefObject } from 'react';
type Rect = Pick<DOMRect, 'top' | 'bottom' | 'left' | 'right'>;
type Offset = {
    x: number;
    y: number;
};
/** Try the dragged location, then the nearest clear edge before giving up space. */
export declare function safeDock(width: number, height: number, viewport: Rect, preferred: Offset, obstacles: Rect[]): {
    x: number;
    y: number;
} | undefined;
/** Keep the dock inside the visual viewport without writing temporary offsets to preferences. */
export declare function useCompanionDock(ref: RefObject<HTMLElement | null>, floating: boolean, left: boolean, compact: boolean, offset: Offset): {
    blocked: boolean;
    slot: Element | null;
};
export {};
//# sourceMappingURL=companion-dock.d.ts.map