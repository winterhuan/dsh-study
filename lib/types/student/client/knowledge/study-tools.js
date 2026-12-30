import { jsx as _jsx } from "react/jsx-runtime";
import { graphReplySchema } from "../../knowledge/graph-schema.js";
import { bankReplySchema } from "../../bank/schema.js";
import { requestKnowledgeLesson, requestKnowledgeSection } from "../knowledge-intent.js";
import { KnowledgeGraph } from "./graph.js";
import { Bank } from "./bank.js";
/** Tie navigation to the active workspace. Each route validates its own reply in the on-demand module. */
export function StudyTools({ sessionId, actions, section, zh, target }) {
    const onMistake = (mistakeId) => requestKnowledgeSection('mistakes', { sessionId, mistakeId });
    return section === 'graph' ? _jsx(KnowledgeGraph, { zh: zh, notify: actions.notify, pointId: target?.pointId, mistakeId: target?.mistakeId, request: async (command) => graphReplySchema.parse(await actions.graph(sessionId, command)), onMistake: onMistake, onPractice: questionIds => requestKnowledgeSection('bank', { sessionId, questionIds, practice: true }), onLesson: lesson => requestKnowledgeLesson(sessionId, lesson.bookId, lesson.lessonId.slice(lesson.bookId.length + 1)) })
        : _jsx(Bank, { zh: zh, target: target, read: (pageId, photoId, signal) => actions.workbookImage(sessionId, pageId, photoId, signal), request: async (command) => bankReplySchema.parse(await actions.bank(sessionId, command)), openVersion: id => actions.openExamVersion(sessionId, id), onMistake: onMistake, onPoint: pointId => requestKnowledgeSection('graph', { sessionId, pointId }) });
}
//# sourceMappingURL=study-tools.js.map