/**
 * Keyed toolview for `openmaic_slide`: renders one OpenMAIC slide with
 * `@openmaic/renderer`'s SlideCanvas and an expandable modal view.
 * @module @openmaic/dsh-openmaic/client/SlideCard
 */
import type { ToolCallViewProps } from '@deepseek-ai/dsh-client-ui-tool/client';
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots';
import type { NS } from '../student/client/locales.ts';
/**
 * Keyed toolview for the `openmaic_slide` tool.
 * @param props - Tool block state and locale translator.
 * @returns The slide canvas card or a single-line status/error header.
 */
export declare function SlideCard({ block, t }: Pick<ToolCallViewProps, 'block'> & PropsLocale<typeof NS>): import("react").JSX.Element;
//# sourceMappingURL=SlideCard.d.ts.map