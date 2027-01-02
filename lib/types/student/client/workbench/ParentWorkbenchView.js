import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** Separated Parent perspective container wrapping session summary, exam todos, and LearningProfile. */
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { LearningProfile } from "../learning-profile.js";
import { requestKnowledgeSection } from "../knowledge-intent.js";
import { Badge } from "../design-system/components/Badge.js";
import css from '../workbench.module.css';
/** Parent-mode dossier surface with warm amber visual separation and quick review queues. */
export function ParentWorkbenchView({ sessionId, nav, profile, profileAvailable, topicId, evidenceCourseId, evidenceId, profileActions, openKnowledge, openKnowledgeLesson, openExams, openExamAttempt, openMistakes, openManageBooks, synthesizeSpeech, exportExplainerMp4, practice, showCourse, notify, dispatch, t, }) {
    const summary = profile?.sessionSummary;
    const awaitingExams = profile?.examSummary?.awaitingReview ?? [];
    return (_jsxs("div", { className: css.stack, "data-study-parent-view": "", children: [_jsx("p", { className: css.parentBanner, children: t('wbParentBanner') }), summary && summary.total > 0 && (_jsxs("article", { className: css.card, "aria-label": t('wbSessionSummaryTitle'), children: [_jsxs("div", { className: css.between, children: [_jsx("strong", { children: t('wbSessionSummaryTitle') }), _jsx(Button, { size: "sm", variant: "ghost", onClick: () => dispatch({ type: 'ENTER_PARENT', scope: null, focusRecords: true }), children: t('wbRecords') })] }), _jsx("small", { className: "study-tabular", children: t('wbSessionSummaryStats')
                            .replace('{total}', String(summary.total))
                            .replace('{ind}', String(summary.independent))
                            .replace('{ast}', String(summary.assisted))
                            .replace('{weak}', String(summary.incorrect))
                            .replace('{pending}', String(summary.pending)) })] })), awaitingExams.length > 0 && (_jsxs("section", { className: css.section, "aria-label": t('wbExamTodoTitle'), children: [_jsxs("header", { className: css.between, children: [_jsx("h3", { children: t('wbExamTodoTitle') }), openExams && (_jsx(Button, { size: "sm", variant: "ghost", onClick: () => openExams(), children: t('wbExams') }))] }), awaitingExams.slice(0, 2).map(item => (_jsxs("article", { className: css.card, children: [_jsxs("div", { className: css.between, children: [_jsx("strong", { children: item.title }), _jsx(Badge, { tone: item.state === 'awaiting-pages' ? 'warn' : 'parent', size: "sm", children: t(item.state === 'awaiting-pages' ? 'wbExamAwaitingPages' : 'wbExamReview') })] }), openExamAttempt && (_jsx(Button, { size: "sm", variant: "outline", onClick: () => openExamAttempt(item.sourceSessionId, item.attemptId), children: t(item.state === 'awaiting-pages' ? 'wbExamAwaitingPages' : 'wbExamReview') }))] }, item.attemptId)))] })), _jsx(LearningProfile, { sessionId: sessionId, recordsEntry: nav.recordsEntry, setFilters: filters => dispatch({ type: 'SET_EVIDENCE_FILTERS', filters }), data: profile, available: profileAvailable, actions: profileActions, topicId: topicId, courseId: evidenceCourseId, evidenceId: evidenceId, selectTopic: id => dispatch({ type: 'SET_EVIDENCE_SCOPE', scope: id ? { kind: 'topic', id } : null }), page: nav.evidencePage, setPage: nextPage => dispatch({ type: 'SET_EVIDENCE_PAGE', page: nextPage }), openBank: target => {
                    requestKnowledgeSection('bank', { sessionId, ...target });
                    openKnowledge();
                }, practice: practice, openCourse: showCourse, ...(openExams ? { openExams } : {}), ...(openExamAttempt ? { openExamAttempt } : {}), openMistakes: openMistakes, openManageBooks: openManageBooks, ...(openKnowledgeLesson ? { openKnowledgeLesson } : {}), openRewards: () => dispatch({ type: 'SWITCH_LEARNER_TAB', tab: 'rewards' }), synthesizeSpeech: synthesizeSpeech, exportExplainerMp4: exportExplainerMp4, notify: notify, t: t })] }));
}
//# sourceMappingURL=ParentWorkbenchView.js.map