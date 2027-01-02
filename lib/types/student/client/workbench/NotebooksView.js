import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** Unified subject notebooks container inside the right-hand Study Workbench. */
import { lazy, Suspense } from 'react';
import { SegmentedControl } from '@deepseek-ai/dsh-client-ui-primitives/client';
import css from '../workbench.module.css';
const LazyVocabularyPanel = lazy(() => import("../vocabulary-panel.js").then(mod => ({ default: mod.VocabularyPanel })));
const LazyChineseWordbookPanel = lazy(() => import("../chinese-wordbook-panel.js").then(mod => ({ default: mod.ChineseWordbookPanel })));
const LazyMathNotebookPanel = lazy(() => import("../math-notebook-panel.js").then(mod => ({ default: mod.MathNotebookPanel })));
/** Lazy-loaded English, Chinese, and Math subject notebook tabs. */
export function NotebooksView({ sessionId, visible, isNotebooks, useResource, wordbookTab, onSelectWordbookTab, profile, vocabulary, chineseWordbook, mathNotebook, canStartTutoring, launchSelection, openKnowledgeLesson, openExams, synthesizeSpeech, loadingFallback, notify, t, }) {
    const tabs = [
        ...(vocabulary ? [{ value: 'english', label: t('wordbookTabEnglish') }] : []),
        ...(chineseWordbook ? [{ value: 'chinese', label: t('wordbookTabChinese') }] : []),
        ...(mathNotebook ? [{ value: 'math', label: t('wordbookTabMath') }] : []),
    ];
    const activeTab = tabs.some(item => item.value === wordbookTab) ? wordbookTab : tabs[0].value;
    const commonNotebookProps = {
        useResource,
        sessionId,
        visible,
        notify,
        t,
        ...(canStartTutoring ? { startTutoring: launchSelection } : {}),
        ...(openKnowledgeLesson ? { openKnowledgeLesson } : {}),
    };
    return (_jsxs("div", { hidden: !isNotebooks, className: css.stack, children: [tabs.length > 1 && (_jsx(SegmentedControl, { id: "workbench-wordbook-tabs", label: t('wordbookUnifiedTitle'), value: activeTab, onChange: onSelectWordbookTab, options: tabs })), vocabulary && activeTab === 'english' && (_jsx(Suspense, { fallback: loadingFallback, children: _jsx(LazyVocabularyPanel, { ...commonNotebookProps, states: profile?.english?.vocabularyStates, learnerGrade: profile?.profile.fields.grade, synthesizeSpeech: synthesizeSpeech, active: isNotebooks && activeTab === 'english', actions: vocabulary }) })), chineseWordbook && activeTab === 'chinese' && (_jsx(Suspense, { fallback: loadingFallback, children: _jsx(LazyChineseWordbookPanel, { ...commonNotebookProps, states: profile?.chinese?.wordbookStates, learnerGrade: profile?.profile.fields.grade, synthesizeSpeech: synthesizeSpeech, active: isNotebooks && activeTab === 'chinese', actions: chineseWordbook, ...(openExams ? { openExams } : {}) }) })), mathNotebook && activeTab === 'math' && (_jsx(Suspense, { fallback: loadingFallback, children: _jsx(LazyMathNotebookPanel, { ...commonNotebookProps, states: profile?.math?.notebookStates, active: isNotebooks && activeTab === 'math', actions: mathNotebook }) }))] }));
}
//# sourceMappingURL=NotebooksView.js.map