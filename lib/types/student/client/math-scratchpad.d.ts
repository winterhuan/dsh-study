/** Validated image attachment returned for one tutoring submission. */
export interface WorkImageAttachment {
    mediaType: 'image/png' | 'image/jpeg' | 'image/webp';
    data: string;
    label?: string;
}
/** Read a user-selected image file into a validated base64 attachment (max 6 MB, PNG/JPEG/WebP). */
export declare function readWorkImageFile(file: File): Promise<WorkImageAttachment>;
/** Optional scratchpad canvas and local image upload; buffers clear on unmount and never persist to storage. */
export declare function MathWorkAttachment({ value, onChange, onError, disabled, labels, }: {
    value: WorkImageAttachment | undefined;
    onChange(next: WorkImageAttachment | undefined): void;
    onError(message: string): void;
    disabled?: boolean;
    labels: {
        openScratchpad: string;
        closeScratchpad: string;
        uploadPhoto: string;
        clearCanvas: string;
        useDrawing: string;
        discardImage: string;
        previewAlt: string;
        canvasTitle: string;
    };
}): import("react").JSX.Element;
//# sourceMappingURL=math-scratchpad.d.ts.map