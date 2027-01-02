/** Small className join helper for design-system primitives. */
export function cx(...parts) {
    return parts.filter((part) => typeof part === 'string' && part.length > 0).join(' ');
}
//# sourceMappingURL=cx.js.map