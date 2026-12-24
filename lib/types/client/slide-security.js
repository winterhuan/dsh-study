import DOMPurify from 'dompurify';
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
const safeColor = (value) => /^(?:#[\da-f]{3,8}|(?:rgb|hsl)a?\([\d\s,.%+deg-]+\)|[a-z]{1,24})$/iu.test(value);
function lengthRule(px, pt, em, rem, pct, negative = false) {
    const limits = { px, pt, em, rem, '%': pct };
    return (value) => {
        const match = /^(-?\d+(?:\.\d+)?)(px|pt|em|rem|%)$/iu.exec(value);
        if (!match)
            return false;
        const amount = Number(match[1]);
        return (negative || amount >= 0) && Math.abs(amount) <= limits[match[2]];
    };
}
const boxLength = lengthRule(1024, 768, 48, 48, 100);
const marginLength = lengthRule(64, 48, 4, 4, 0, true);
const paddingLength = lengthRule(64, 48, 4, 4, 0);
const lineHeightLength = lengthRule(128, 96, 4, 4, 300);
const verticalAlignLength = lengthRule(32, 24, 2, 2, 0, true);
const STYLE_RULES = {
    'background-color': safeColor,
    'border-bottom-color': safeColor,
    'border-bottom-style': v => /^(?:none|solid|dashed|dotted|double)$/iu.test(v),
    'border-bottom-width': lengthRule(8, 6, 0.5, 0.5, 0),
    color: safeColor,
    'font-family': v => /^[\w\s,'"-]{1,128}$/u.test(v),
    'font-size': lengthRule(128, 96, 8, 8, 200),
    'font-style': v => /^(?:normal|italic|oblique)$/iu.test(v),
    'font-weight': v => /^(?:normal|bold|bolder|lighter|[1-9]00)$/iu.test(v),
    height: boxLength,
    'line-height': v => v === 'normal' || (Number.isFinite(Number(v)) && Number(v) >= 0.5 && Number(v) <= 3) || lineHeightLength(v),
    'margin-left': marginLength,
    'margin-right': marginLength,
    'max-width': boxLength,
    'min-width': boxLength,
    'padding-left': paddingLength,
    'padding-right': paddingLength,
    'text-align': v => /^(?:left|right|center|justify|start|end)$/iu.test(v),
    'text-decoration': v => /^(?:none|underline|overline|line-through)$/iu.test(v),
    'vertical-align': v => /^(?:baseline|sub|super|top|text-top|middle|bottom|text-bottom)$/iu.test(v) || verticalAlignLength(v),
    'white-space': v => /^(?:normal|nowrap|pre|pre-wrap|pre-line|break-spaces)$/iu.test(v),
    width: boxLength,
};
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
            const rule = Object.hasOwn(STYLE_RULES, property) ? STYLE_RULES[property] : undefined;
            if (!rule || element.style.getPropertyPriority(property) || !rule(value))
                element.style.removeProperty(property);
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
        if (!safeColors || !Number.isFinite(background.gradient.rotate))
            return { type: 'solid', color: '#fff' };
    }
    return background;
}
/**
 * Keep slide markup and media local and inert in the host document.
 * @param slide - Slide payload to sanitize before rendering.
 * @returns Sanitized slide safe to mount in the host DOM.
 */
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
                case 'audio':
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
                case 'latex':
                    return typeof element.html === 'string' ? { ...element, html: sanitizeHtml(element.html) } : element;
                default:
                    return element;
            }
        }),
    };
}
//# sourceMappingURL=slide-security.js.map