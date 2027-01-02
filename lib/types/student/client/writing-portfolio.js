import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** Read-only Chinese writing portfolio displaying draft-to-revision growth without essay grading. */
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { TextDiffView } from "./client-utils.js";
import { diffLearnerText } from "./text-diff.js";
import css from './workbench.module.css';
/** Render first-draft vs latest-revision diffs for Chinese or English writing guidance submissions. */
export function WritingPortfolio({ entries, openSession, subject = 'chinese', t }) {
    if (!entries.length)
        return null;
    return _jsxs("details", { className: css.writingFold, children: [_jsxs("summary", { children: [_jsx("strong", { children: t(subject === 'english' ? 'englishWritingPortfolioTitle' : 'writingPortfolioTitle') }), " \u00B7 ", entries.length] }), _jsxs("div", { className: css.writingFoldBody, children: [_jsx("p", { className: css.muted, children: t(subject === 'english' ? 'englishWritingPortfolioHint' : 'writingPortfolioHint') }), _jsx("div", { className: css.stack, children: entries.map(item => {
                            const revised = item.draftCount > 1 && item.firstDraft !== item.latestDraft;
                            return _jsxs("article", { className: css.card, children: [_jsxs("div", { className: css.between, children: [_jsx("strong", { children: item.title }), _jsxs("small", { className: "study-tabular", children: [t('writingDraftCount').replace('{n}', String(item.draftCount)), item.latestAt ? ` · ${new Date(item.latestAt).toLocaleDateString()}` : ''] })] }), revised ? _jsxs(_Fragment, { children: [_jsx("small", { className: css.muted, children: t('writingRevisionDiff') }), _jsx("p", { "aria-label": t('writingRevisionDiff'), children: _jsx(TextDiffView, { parts: diffLearnerText(item.firstDraft, item.latestDraft) }) })] }) : _jsx("p", { children: item.latestDraft }), _jsx("div", { className: css.filters, children: _jsx(Button, { size: "sm", variant: "ghost", onClick: () => openSession(item.sessionId), children: t('writingOpenSession') }) })] }, item.id);
                        }) })] })] });
}
//# sourceMappingURL=writing-portfolio.js.map