/**
 * Host-theme resolution for the teaching card: reads the DSH `--dsw-alias-*`
 * design tokens (whale-blue brand accent included) off `document.body` and
 * derives the host color scheme. The body is the read point because DSH mounts
 * the token definitions there; missing tokens resolve to empty strings the
 * shell drops, so the frame stylesheet's `light-dark()` fallbacks apply
 * outside DSH.
 *
 * @module @openmaic/dsh-openmaic/theme
 */
/** Host design token → frame variable bridge (values resolved per render). */
const TOKEN_BRIDGE = [
    ['foreground', '--dsw-alias-label-primary'],
    ['card', '--dsw-alias-bg-layer-1'],
    ['muted-foreground', '--dsw-alias-label-caption'],
    ['border', '--dsw-alias-border-l2'],
    ['primary', '--dsw-alias-brand-primary-new-colorprimary-new-color'],
    ['primary-foreground', '--dsw-alias-label-primary-inverted'],
];
/**
 * Resolve the bridged palette and the host color scheme from computed style.
 * @returns the palette map and scheme for {@link buildFrameDoc}.
 */
export function resolveTheme() {
    const computed = getComputedStyle(document.body);
    const themeVars = {};
    for (const [frameName, hostToken] of TOKEN_BRIDGE) {
        themeVars[frameName] = computed.getPropertyValue(hostToken);
    }
    const scheme = computed.colorScheme;
    const colorScheme = scheme.includes('dark') && !scheme.includes('light')
        ? 'dark'
        : scheme.includes('light') && !scheme.includes('dark')
            ? 'light'
            : document.body.hasAttribute('data-ds-dark-theme')
                ? 'dark'
                : matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    return { themeVars, colorScheme };
}
//# sourceMappingURL=theme.js.map