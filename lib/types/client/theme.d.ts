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
/** The bridged palette and scheme for one frame document build. */
export interface ResolvedTheme {
    themeVars: Record<string, string>;
    colorScheme: 'light' | 'dark';
}
/**
 * Resolve the bridged palette and the host color scheme from computed style.
 * @returns the palette map and scheme for {@link buildFrameDoc}.
 */
export declare function resolveTheme(): ResolvedTheme;
//# sourceMappingURL=theme.d.ts.map