/**
 * dsh-openmaic, browser half: registers the settled teaching card under the
 * `openmaic_render` key of the atomic toolview hole. Clients without this half
 * degrade to the tool's generic result text by the documented toolview
 * fallback, so TUI and headless surfaces keep working.
 *
 * @module @openmaic/dsh-openmaic/client
 */
import { NS } from "../student/client/locales.js";
import * as StudyClient from "../student/client/sidebar.js";
import '../student/client/plugin.css';
import { OpenmaicCard } from "./OpenmaicCard.js";
import { WidgetCard } from "./WidgetCard.js";
import { SlideCard } from "./SlideCard.js";
import { StreamingWidgetPreview } from "./StreamingWidgetPreview.js";
export const name = 'dsh-study';
export const inject = ['slots'];
/**
 * Register the keyed toolviews and the streaming dock preview. Waiting on the
 * holes' declarations mirrors the official registrants: entry application
 * order is loader-driven, and a direct register racing the declaration fails
 * boot.
 * @param ctx - client root context.
 */
export function apply(ctx) {
    ctx.plugin(StudyClient);
    ctx.slots.inject('tool.call.toolview', () => ctx.slots.register({ name: 'tool.call.toolview', key: 'openmaic_render', locale: NS }, OpenmaicCard));
    ctx.slots.inject('tool.call.toolview', () => ctx.slots.register({ name: 'tool.call.toolview', key: 'openmaic_widget', locale: NS }, WidgetCard));
    ctx.slots.inject('tool.call.toolview', () => ctx.slots.register({ name: 'tool.call.toolview', key: 'openmaic_slide', locale: NS }, SlideCard));
    ctx.slots.inject('conversation.input.dock', () => ctx.slots.register({ name: 'conversation.input.dock', id: 'openmaic-widget-stream', order: 30, locale: NS }, StreamingWidgetPreview));
}
//# sourceMappingURL=index.js.map