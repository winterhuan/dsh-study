import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** Read-only Chinese writing portfolio displaying draft-to-revision growth without essay grading. */
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { diffLearnerText } from "./text-diff.js";
import css from './workbench.module.css';
/** Render first-draft vs latest-revision diffs for Chinese or English writing guidance submissions. */
export function WritingPortfolio({ entries, openSession, subject = 'chinese', t, }) {
    if (!entries.length)
        return null;
    const titleKey = subject === 'english' ? 'englishWritingPortfolioTitle' : 'writingPortfolioTitle';
    const hintKey = subject === 'english' ? 'englishWritingPortfolioHint' : 'writingPortfolioHint';
    return _jsxs("details", { className: css.section, children: [_jsxs("summary", { children: [_jsx("strong", { children: t(titleKey) }), " \u00B7 ", entries.length] }), _jsx("p", { className: css.muted, children: t(hintKey) }), _jsx("div", { className: css.stack, children: entries.map(item => {
                    const revised = item.draftCount > 1 && item.firstDraft !== item.latestDraft;
                    return _jsxs("article", { className: css.card, children: [_jsxs("div", { className: css.between, children: [_jsx("strong", { children: item.title }), _jsxs("small", { children: [t('writingDraftCount').replace('{n}', String(item.draftCount)), item.latestAt ? ` · ${new Date(item.latestAt).toLocaleDateString()}` : ''] })] }), revised ? _jsxs(_Fragment, { children: [_jsx("small", { className: css.muted, children: t('writingRevisionDiff') }), _jsx("p", { "aria-label": t('writingRevisionDiff'), children: diffLearnerText(item.firstDraft, item.latestDraft).map((part, idx) => part.added ? _jsx("ins", { children: part.value }, idx) : part.removed ? _jsx("del", { children: part.value }, idx) : _jsx("span", { children: part.value }, idx)) })] }) : _jsx("p", { children: item.latestDraft }), _jsx("div", { className: css.filters, children: _jsx(Button, { size: "sm", variant: "ghost", onClick: () => openSession(item.sessionId), children: t('writingOpenSession') }) })] }, item.id);
                }) })] });
}
//# sourceMappingURL=writing-portfolio.js.map