import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useMemo } from 'react';
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { skillHint } from "../knowledge/skills.js";
import { linkCandidates } from "../mistakes/suggestions.js";
import css from './mistakes.module.css';
const reasons = {
    zh: { noCatalog: '暂无可用教材目录', noCandidate: '未检索到对应知识点', extension: '可能为拓展题，教材暂无匹配', omitted: '模型未返回该题', invalidConcept: '返回的知识点不在该题候选中', insufficient: '模型未选出有依据的知识点', pendingCheck: '待归因', possibleConcept: '可核对' },
    en: { noCatalog: 'No current textbook catalog', noCandidate: 'No matching skill found', extension: 'Possible extension task, no textbook match', omitted: 'Model omitted this question', invalidConcept: 'Concept outside this question’s candidates', insufficient: 'No supported match selected', pendingCheck: 'Pending attribution', possibleConcept: 'Review candidate' },
};
export function WorkbookPoints({ q }) {
    return q.workbookSource?.points ? _jsx("span", { children: q.workbookSource.points.map(point => point.name).join(' · ') }) : null;
}
function ReviewRow({ q, revision, subject, stale, books, t, job, disabled, apply }) {
    const labels = reasons[t('reviewLocale') === 'en' ? 'en' : 'zh'];
    const hint = useMemo(() => skillHint(subject, q.stem, q.reference), [subject, q.stem, q.reference]);
    const candidate = useMemo(() => hint && linkCandidates(books, subject, q.stem, q.reference, q.links, true)[0], [books, subject, q, revision, hint]);
    const last = job?.misses?.find(m => m.mistakeId === q.id && m.revision === revision);
    const active = books.some(b => b.book.subject === subject && b.book.enabled !== false && b.indexState === 'current');
    const reason = !active ? 'noCatalog' : candidate ? 'possibleConcept' : hint ? hint.extension ? 'extension' : 'noCandidate' : last?.reason ?? 'pendingCheck';
    return _jsxs("p", { className: css.notice, children: [_jsx(WorkbookPoints, { q: q }), q.workbookSource?.points && ' · ', q.number, " \u00B7 ", q.stem.trim().slice(-48), " \u00B7 ", labels[reason], candidate ? ` · ${candidate.label}` : hint ? ` · ${hint.name}` : '', last && last.reason !== reason && !['noCandidate', 'noCatalog', 'extension'].includes(last.reason) && ` · ${labels[last.reason]}`, candidate && _jsx(Button, { size: "sm", variant: "outline", disabled: disabled || q.links.length >= 20 || stale, onClick: () => apply({ mistakeId: q.id, revision, links: [candidate], errorTags: [], diagnosis: '' }), children: t('applyBatchDiagnosis') })] });
}
/** Re-evaluate against the current catalog locally, without a paid model request. */
export default function ConceptCheck({ rows, ...props }) {
    return _jsxs("details", { children: [_jsxs("summary", { children: [props.t('conceptCheck'), " \u00B7 ", rows.length] }), rows.map(row => _jsx(ReviewRow, { ...row, ...props }, row.q.id))] });
}
//# sourceMappingURL=concept-check.js.map