import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** Lightweight canvas scratchpad and local work-photo picker for submitting math solution steps. */
import { useEffect, useRef, useState } from 'react';
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client';
const MAX_WORK_IMAGE_BYTES = 6 * 1024 * 1024;
const ALLOWED_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
/** Read a user-selected image file into a validated base64 attachment (max 6 MB, PNG/JPEG/WebP). */
export async function readWorkImageFile(file) {
    if (!ALLOWED_TYPES.has(file.type)) {
        throw new Error('仅支持 PNG、JPEG 或 WebP 格式的演算照片');
    }
    if (file.size === 0 || file.size > MAX_WORK_IMAGE_BYTES) {
        throw new Error('演算过程图须小于 6 MB');
    }
    const buffer = await file.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    if (bytes.byteLength === 0 || bytes.byteLength > MAX_WORK_IMAGE_BYTES) {
        throw new Error('演算过程图须小于 6 MB');
    }
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
        binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
    }
    return {
        mediaType: file.type,
        data: btoa(binary),
        label: 'paper-work',
    };
}
/** Optional scratchpad canvas and local image upload; buffers clear on unmount and never persist to storage. */
export function MathWorkAttachment({ value, onChange, onError, disabled = false, labels, }) {
    const [drawOpen, setDrawOpen] = useState(false);
    const [hasStroke, setHasStroke] = useState(false);
    const canvasRef = useRef(null);
    const fileRef = useRef(null);
    const drawing = useRef(false);
    const lastPoint = useRef(null);
    useEffect(() => {
        const canvas = canvasRef.current;
        if (drawOpen && canvas) {
            const ctx = canvas.getContext('2d');
            if (ctx) {
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(0, 0, canvas.width, canvas.height);
                ctx.strokeStyle = '#1f2937';
                ctx.lineWidth = 2.5;
                ctx.lineCap = 'round';
                ctx.lineJoin = 'round';
            }
        }
        return () => {
            if (canvas) {
                const ctx = canvas.getContext('2d');
                ctx?.clearRect(0, 0, canvas.width, canvas.height);
                canvas.width = 0;
                canvas.height = 0;
            }
        };
    }, [drawOpen]);
    function canvasPoint(event) {
        const canvas = canvasRef.current;
        const rect = canvas.getBoundingClientRect();
        const scaleX = rect.width ? canvas.width / rect.width : 1;
        const scaleY = rect.height ? canvas.height / rect.height : 1;
        return { x: (event.clientX - rect.left) * scaleX, y: (event.clientY - rect.top) * scaleY };
    }
    function startStroke(event) {
        if (disabled || !canvasRef.current)
            return;
        event.currentTarget.setPointerCapture?.(event.pointerId);
        drawing.current = true;
        lastPoint.current = canvasPoint(event);
    }
    function moveStroke(event) {
        if (!drawing.current || !lastPoint.current || !canvasRef.current)
            return;
        const ctx = canvasRef.current.getContext('2d');
        if (!ctx)
            return;
        const next = canvasPoint(event);
        ctx.beginPath();
        ctx.moveTo(lastPoint.current.x, lastPoint.current.y);
        ctx.lineTo(next.x, next.y);
        ctx.stroke();
        lastPoint.current = next;
        setHasStroke(true);
    }
    function endStroke() {
        drawing.current = false;
        lastPoint.current = null;
    }
    function clearCanvas() {
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext('2d');
        if (canvas && ctx) {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
        }
        setHasStroke(false);
    }
    function captureCanvas() {
        const canvas = canvasRef.current;
        if (!canvas || !hasStroke)
            return;
        try {
            const dataUrl = canvas.toDataURL('image/png');
            const base64 = dataUrl.replace(/^data:image\/png;base64,/u, '');
            if (!base64)
                throw new Error('草稿导出失败');
            onChange({ mediaType: 'image/png', data: base64, label: 'scratchpad' });
            setDrawOpen(false);
            setHasStroke(false);
        }
        catch (reason) {
            onError(reason instanceof Error ? reason.message : '草稿导出失败');
        }
    }
    return (_jsxs("div", { style: { display: 'flex', flexDirection: 'column', gap: 6 }, children: [_jsxs("div", { style: { display: 'flex', flexWrap: 'wrap', gap: 6 }, children: [_jsx(Button, { type: "button", size: "sm", variant: "outline", disabled: disabled, onClick: () => setDrawOpen(v => !v), children: drawOpen ? labels.closeScratchpad : labels.openScratchpad }), _jsx(Button, { type: "button", size: "sm", variant: "outline", disabled: disabled, onClick: () => fileRef.current?.click(), children: labels.uploadPhoto }), _jsx("input", { ref: fileRef, type: "file", accept: "image/png,image/jpeg,image/webp", hidden: true, disabled: disabled, onChange: event => {
                            const file = event.currentTarget.files?.[0];
                            event.currentTarget.value = '';
                            if (!file)
                                return;
                            void readWorkImageFile(file).then(img => { onError(''); onChange(img); }).catch(reason => onError(reason instanceof Error ? reason.message : '无法读取图片'));
                        } })] }), drawOpen && (_jsxs("div", { style: { display: 'flex', flexDirection: 'column', gap: 6 }, children: [_jsx("canvas", { ref: canvasRef, width: 560, height: 240, "aria-label": labels.canvasTitle, style: { width: '100%', maxWidth: 560, height: 180, border: '1px solid var(--dsw-alias-border-primary, #cbd5e1)', borderRadius: 6, background: '#ffffff', touchAction: 'none', cursor: 'crosshair' }, onPointerDown: startStroke, onPointerMove: moveStroke, onPointerUp: endStroke, onPointerCancel: endStroke }), _jsxs("div", { style: { display: 'flex', gap: 6 }, children: [_jsx(Button, { type: "button", size: "sm", variant: "primary", disabled: disabled || !hasStroke, onClick: captureCanvas, children: labels.useDrawing }), _jsx(Button, { type: "button", size: "sm", variant: "ghost", disabled: disabled, onClick: clearCanvas, children: labels.clearCanvas })] })] })), value && (_jsxs("div", { style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }, children: [_jsx("img", { src: `data:${value.mediaType};base64,${value.data}`, alt: labels.previewAlt, style: { maxWidth: 180, maxHeight: 120, borderRadius: 6, border: '1px solid var(--dsw-alias-border-primary, #cbd5e1)' } }), _jsx(Button, { type: "button", size: "sm", variant: "ghost", disabled: disabled, onClick: () => onChange(undefined), children: labels.discardImage })] }))] }));
}
//# sourceMappingURL=math-scratchpad.js.map