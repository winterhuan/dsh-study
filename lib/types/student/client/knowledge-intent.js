/** Cross-panel navigation intents for opening a specific library section, lesson or pending audio transcript. */
import { createIntentChannel } from "./client-utils.js";
const lessonChannel = createIntentChannel();
const sectionChannel = createIntentChannel();
/** Request opening a specific textbook lesson (and optionally focusing one audio transcript editor). */
export function requestKnowledgeLesson(sessionId, bookId, lessonId, audioId, workbook = false) {
    lessonChannel.publish({ sessionId, bookId, lessonId, ...(audioId ? { audioId } : {}), ...(workbook ? { workbook } : {}) });
    sectionChannel.publish({ section: 'shelf' });
}
/** Request switching to one of the top-level knowledge library tabs. */
export function requestKnowledgeSection(section, target) { sectionChannel.publish({ section, ...(target && { target }) }); }
/** Read the pending lesson navigation intent, if any. */
export function readKnowledgeIntent() { return lessonChannel.read(); }
/** Clear a consumed lesson navigation intent. */
export function clearKnowledgeIntent(value) { lessonChannel.consume(value.sequence); }
/** Read the pending top-level section navigation intent, if any. */
export function readKnowledgeSectionIntent() { return sectionChannel.read(); }
/** Clear a consumed section navigation intent. */
export function clearKnowledgeSectionIntent(value) { sectionChannel.consume(value.sequence); }
/** Subscribe to cross-panel knowledge navigation intents. */
export function subscribeKnowledgeIntent(listener) { return sectionChannel.subscribe(listener); }
//# sourceMappingURL=knowledge-intent.js.map