/**
 * dsh-openmaic, browser half: registers the settled teaching card under the
 * `openmaic_render` key of the atomic toolview hole. Clients without this half
 * degrade to the tool's generic result text by the documented toolview
 * fallback, so TUI and headless surfaces keep working.
 *
 * @module @openmaic/dsh-openmaic/client
 */
import type { Context } from '@deepseek-ai/cordis';
import '../student/client/plugin.css';
export declare const name = "dsh-study";
export declare const inject: string[];
/**
 * Register the keyed toolviews and the streaming dock preview. Waiting on the
 * holes' declarations mirrors the official registrants: entry application
 * order is loader-driven, and a direct register racing the declaration fails
 * boot.
 * @param ctx - client root context.
 */
export declare function apply(ctx: Context): void;
//# sourceMappingURL=index.d.ts.map