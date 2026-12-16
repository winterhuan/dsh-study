import DOMPurify from 'dompurify';
const styleProperties = new Set([
    'background-color', 'border-bottom-color', 'border-bottom-style', 'border-bottom-width',
    'color', 'font-family', 'font-size', 'font-style', 'font-weight', 'height', 'line-height',
    'margin-left', 'margin-right', 'max-width', 'min-width', 'padding-left', 'padding-right',
    'text-align', 'text-decoration', 'vertical-align', 'white-space', 'width',
]);
const safeMediaDataUrl = /^data:(?:image\/(?:avif|bmp|gif|jpeg|png|webp)|audio\/(?:aac|mpeg|ogg|wav|webm)|video\/(?:mp4|ogg|webm));base64,[a-z0-9+/]+={0,2}$/iu;
const safeBlobUrl = /^blob:[^\s"'()<>\\]+$/iu;
function isSafeMediaSource(value) {
    if (typeof value !== 'string')
        return false;
    if (safeMediaDataUrl.test(value))
        return true;
    if (!safeBlobUrl.test(value))
        return false;
    try {
        return new URL(value).protocol === 'blob:';
    }
    catch {
        return false;
    }
}
function safeColor(value) {
    return /^(?:#[\da-f]{3,8}|(?:rgb|hsl)a?\([\d\s,.%+deg-]+\)|[a-z]{1,24})$/iu.test(value);
}
function safeLength(value, limits, negative = false) {
    const match = /^(-?\d+(?:\.\d+)?)(px|pt|em|rem|%)$/iu.exec(value);
    if (!match)
        return false;
    const amount = Number(match[1]);
    const unit = match[2];
    return (negative || amount >= 0) && Math.abs(amount) <= limits[unit];
}
function safeStyleValue(property, value) {
    switch (property) {
        case 'background-color':
        case 'border-bottom-color':
        case 'color':
            return safeColor(value);
        case 'border-bottom-style':
            return /^(?:none|solid|dashed|dotted|double)$/iu.test(value);
        case 'border-bottom-width':
            return safeLength(value, { px: 8, pt: 6, em: 0.5, rem: 0.5, '%': 0 });
        case 'font-family':
            return /^[\w\s,'"-]{1,128}$/u.test(value);
        case 'font-size':
            return safeLength(value, { px: 128, pt: 96, em: 8, rem: 8, '%': 200 });
        case 'font-style':
            return /^(?:normal|italic|oblique)$/iu.test(value);
        case 'font-weight':
            return /^(?:normal|bold|bolder|lighter|[1-9]00)$/iu.test(value);
        case 'height':
        case 'max-width':
        case 'min-width':
        case 'width':
            return safeLength(value, { px: 1024, pt: 768, em: 48, rem: 48, '%': 100 });
        case 'line-height': {
            if (value === 'normal')
                return true;
            const unitless = Number(value);
            return Number.isFinite(unitless) && unitless >= 0.5 && unitless <= 3
                || safeLength(value, { px: 128, pt: 96, em: 4, rem: 4, '%': 300 });
        }
        case 'margin-left':
        case 'margin-right':
            return safeLength(value, { px: 64, pt: 48, em: 4, rem: 4, '%': 0 }, true);
        case 'padding-left':
        case 'padding-right':
            return safeLength(value, { px: 64, pt: 48, em: 4, rem: 4, '%': 0 });
        case 'text-align':
            return /^(?:left|right|center|justify|start|end)$/iu.test(value);
        case 'text-decoration':
            return /^(?:none|underline|overline|line-through)$/iu.test(value);
        case 'vertical-align':
            return /^(?:baseline|sub|super|top|text-top|middle|bottom|text-bottom)$/iu.test(value)
                || safeLength(value, { px: 32, pt: 24, em: 2, rem: 2, '%': 0 }, true);
        case 'white-space':
            return /^(?:normal|nowrap|pre|pre-wrap|pre-line|break-spaces)$/iu.test(value);
        default:
            return false;
    }
}
function sanitizeHtml(value) {
    const clean = DOMPurify.sanitize(value, {
        FORBID_TAGS: ['audio', 'embed', 'iframe', 'img', 'link', 'object', 'source', 'style', 'svg', 'track', 'video'],
        FORBID_ATTR: ['action', 'formaction', 'href', 'poster', 'src', 'srcdoc', 'srcset', 'xlink:href'],
    });
    const template = document.createElement('template');
    template.innerHTML = clean;
    for (const element of template.content.querySelectorAll('[style]')) {
        for (let index = element.style.length - 1; index >= 0; index--) {
            const property = element.style.item(index);
            const value = element.style.getPropertyValue(property).trim();
            if (!styleProperties.has(property) || element.style.getPropertyPriority(property) || !safeStyleValue(property, value)) {
                element.style.removeProperty(property);
            }
        }
        if (element.style.length === 0)
            element.removeAttribute('style');
    }
    return template.innerHTML;
}
function sanitizeBackground(background) {
    if (!background)
        return background;
    if (background.type === 'image' && background.image && !isSafeMediaSource(background.image.src)) {
        return { ...background, image: { ...background.image, src: '' } };
    }
    if (background.type === 'gradient' && background.gradient) {
        const safeColors = background.gradient.colors.every(item => safeColor(item.color.trim()) && Number.isFinite(item.pos));
        if (!safeColors || !Number.isFinite(background.gradient.rotate)) {
            return { type: 'solid', color: '#fff' };
        }
    }
    return background;
}
/** Keep slide markup and media local and inert in the host document. */
export function sanitizeSlideForRendering(slide) {
    const background = sanitizeBackground(slide.background);
    return {
        ...slide,
        ...(background !== undefined ? { background } : {}),
        elements: slide.elements.map(element => {
            switch (element.type) {
                case 'text':
                    return { ...element, content: sanitizeHtml(element.content) };
                case 'image':
                    return isSafeMediaSource(element.src) ? element : { ...element, src: '' };
                case 'shape': {
                    const { pattern, ...shape } = element;
                    return {
                        ...shape,
                        ...(isSafeMediaSource(pattern) ? { pattern } : {}),
                        ...(element.text ? { text: { ...element.text, content: sanitizeHtml(element.text.content) } } : {}),
                    };
                }
                case 'table':
                    return { ...element, data: element.data.map(row => row.map(cell => ({ ...cell, text: sanitizeHtml(cell.text) }))) };
                case 'video': {
                    const { src, mediaRef, poster, ...video } = element;
                    return {
                        ...video,
                        ...(isSafeMediaSource(src) ? { src } : {}),
                        ...(isSafeMediaSource(mediaRef) ? { mediaRef } : {}),
                        ...(isSafeMediaSource(poster) ? { poster } : {}),
                    };
                }
                case 'audio':
                    return isSafeMediaSource(element.src) ? element : { ...element, src: '' };
                case 'latex':
                    return typeof element.html === 'string' ? { ...element, html: sanitizeHtml(element.html) } : element;
                default:
                    return element;
            }
        }),
    };
}
//# sourceMappingURL=slide-security.js.map