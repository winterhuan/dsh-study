import { createIntentChannel } from "../../client-utils.js";
import { clearKnowledgeIntent, clearKnowledgeSectionIntent, readKnowledgeIntent, readKnowledgeSectionIntent, requestKnowledgeLesson, requestKnowledgeSection, subscribeKnowledgeIntent, } from "../../knowledge-intent.js";
import { clearWorkbenchRouteIntent, readWorkbenchRouteIntent, requestWorkbenchPractice, requestWorkbenchRoute, subscribeWorkbenchRouteIntent, } from "../../workbench-intent.js";
const examChannel = createIntentChannel();
/** Publish a one-shot exam navigation intent (attemptId or versionId). */
export function requestExamNavigation(target) {
    return examChannel.publish(target);
}
/** Read the pending exam navigation intent, if any. */
export function readExamNavigation() {
    return examChannel.read();
}
/** Consume a handled exam navigation intent. */
export function clearExamNavigation(intent) {
    examChannel.consume(intent.sequence);
}
/** Subscribe to cross-panel exam navigation intents. */
export function subscribeExamNavigation(listener) {
    return examChannel.subscribe(listener);
}
/**
 * Create a unified `StudyNavigator` bridging DSH layout panel switching with one-shot
 * workbench, knowledge-library, and exam routing intents.
 */
export function createStudyNavigator(hooks = {}) {
    return {
        async openWorkbenchRoute(route, options) {
            if (options?.sessionId && hooks.openSession) {
                await hooks.openSession(options.sessionId);
            }
            requestWorkbenchRoute(route);
            hooks.openWorkbenchTab?.();
        },
        async openWorkbenchPractice(selection, options) {
            if (options?.sessionId && hooks.openSession) {
                await hooks.openSession(options.sessionId);
            }
            hooks.openWorkbenchTab?.();
            requestWorkbenchPractice(selection);
        },
        openKnowledgeSection(section, target) {
            requestKnowledgeSection(section, target);
            hooks.selectKnowledgePanel?.();
        },
        openKnowledgeLesson(sessionId, bookId, lessonId, options) {
            requestKnowledgeLesson(sessionId, bookId, lessonId, options?.audioId, options?.workbook ?? false);
            hooks.selectKnowledgePanel?.();
        },
        openExam(target) {
            if (target)
                requestExamNavigation(target);
            hooks.selectExamsPanel?.();
        },
        openExamAttempt(sessionId, attemptId) {
            requestExamNavigation({ sessionId, attemptId });
            hooks.selectExamsPanel?.();
        },
        openExamVersion(sessionId, versionId) {
            requestExamNavigation({ sessionId, versionId });
            hooks.selectExamsPanel?.();
        },
        readWorkbenchIntent: readWorkbenchRouteIntent,
        consumeWorkbenchIntent: clearWorkbenchRouteIntent,
        subscribeWorkbenchIntent: subscribeWorkbenchRouteIntent,
        readKnowledgeLessonIntent: readKnowledgeIntent,
        consumeKnowledgeLessonIntent: clearKnowledgeIntent,
        readKnowledgeSectionIntent: readKnowledgeSectionIntent,
        consumeKnowledgeSectionIntent: clearKnowledgeSectionIntent,
        subscribeKnowledgeIntent,
        readExamIntent: readExamNavigation,
        consumeExamIntent: clearExamNavigation,
        subscribeExamIntent: subscribeExamNavigation,
    };
}
//# sourceMappingURL=navigator.js.map