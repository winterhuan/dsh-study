import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** Workbench vocabulary notebook; review material reaches the tutor only through a real answer. */
import { useEffect, useMemo, useState } from 'react';
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { englishGradeDefaults } from "../vocabulary/grade-band.js";
import { phonicsFamilyKeys } from "../vocabulary/phonics.js";
import { selectDailyReviewBatch } from "../vocabulary/review-state.js";
import { useEnglishSpeaker } from "./english-speech.js";
import { PhonicsChips } from "./phonics-chips.js";
import { useProgressiveList } from "./use-progressive-list.js";
import { NOTEBOOK_STATUS_BADGES, notebookBadgeTone, useNotebookPanel } from "./use-notebook-panel.js";
import { NotebookBookLessonFilters, NotebookImporter, NotebookRemoveButton, ProgressiveListFooter } from "./notebook-importer.js";
import css from './workbench.module.css';
/** List, edit and review captured terms; only an actual tutor answer becomes evidence. */
export function VocabularyPanel({ useResource, sessionId, visible, active, actions, startTutoring, openKnowledgeLesson, notify, t, synthesizeSpeech, states = {}, learnerGrade }) {
    const gradeDefaults = englishGradeDefaults(learnerGrade);
    const speech = useEnglishSpeaker(synthesizeSpeech ? (request, signal) => synthesizeSpeech(sessionId, request, signal) : undefined);
    useEffect(() => { if (!visible || !active)
        speech.stop(); }, [visible, active, sessionId]);
    const [statusFilter, setStatusFilter] = useState('all');
    const [reviewMode, setReviewMode] = useState(gradeDefaults.defaultWordReviewMode);
    useEffect(() => { setReviewMode(gradeDefaults.defaultWordReviewMode); }, [gradeDefaults.band]);
    const [meaning, setMeaning] = useState(''), [reading, setReading] = useState(''), [note, setNote] = useState('');
    const { entries, shown, setRefresh, query, setQuery, bookFilter, setBookFilter, lessonFilter, setLessonFilter, selected, setSelected, toggleSelected, canCheck, editing, setEditing, removing, setRemoving, busy, error, books, sourceIndexSha, isCurrentSource, sourceOf, bookOptions, lessonOptions, chosen, group, sameGroup, save, remove, practiceSelection, } = useNotebookPanel({
        subject: 'english', useResource, sessionId, visible, active, emptyFallbackKey: 'wordsEmpty',
        searchText: entry => `${entry.term} ${entry.meaning} ${entry.reading} ${entry.note}`,
        extraFilter: entry => {
            const status = states[entry.id] ?? 'unknown';
            return statusFilter === 'all' || (statusFilter === 'focus' ? ['weak', 'assisted', 'review', 'uncertain'].includes(status) : statusFilter === 'unpracticed' ? status === 'unknown' : status === 'stable' || status === 'progress');
        },
        listEntries: async () => (await actions.command(sessionId, { action: 'list' })).entries ?? [],
        updateEntry: async (entry, reqId) => (await actions.command(sessionId, { action: 'update', requestId: reqId, id: entry.id, revision: entry.revision, meaning, reading, note })).entry,
        removeEntry: async (entry, reqId) => { await actions.command(sessionId, { action: 'remove', requestId: reqId, id: entry.id, revision: entry.revision }); },
        startTutoring, notify, t,
    });
    const daily = selectDailyReviewBatch(entries, states, sourceIndexSha);
    const phonicsIndex = useMemo(() => {
        const index = new Map();
        for (const candidate of entries) {
            const keys = phonicsFamilyKeys(candidate.term);
            if (!keys.length)
                continue;
            const currentLessons = new Set(candidate.sources.filter(isCurrentSource).map(s => `${s.bookId}\0${s.lessonId}`));
            for (const lessonKey of currentLessons) {
                for (const k of keys) {
                    const bucketKey = `${lessonKey}\0${k}`, list = index.get(bucketKey);
                    if (list)
                        list.push({ id: candidate.id, term: candidate.term });
                    else
                        index.set(bucketKey, [{ id: candidate.id, term: candidate.term }]);
                }
            }
        }
        return index;
    }, [entries, books]);
    function sameLessonPhonicsPeers(entry, source) {
        const keys = phonicsFamilyKeys(entry.term), seen = new Set([entry.id]), peers = [];
        for (const k of keys) {
            for (const c of phonicsIndex.get(`${source.bookId}\0${source.lessonId}\0${k}`) ?? []) {
                if (seen.has(c.id))
                    continue;
                seen.add(c.id);
                peers.push(c.term);
                if (peers.length >= 4)
                    return peers;
            }
        }
        return peers;
    }
    const practiceWords = (recommended = false) => {
        if (recommended ? !daily : !group || !sameGroup || !group.current || !group.source.indexSha256)
            return;
        return practiceSelection(recommended ? { kind: 'vocabulary', ...daily, mode: reviewMode } : { kind: 'vocabulary', bookId: group.source.bookId, lessonId: group.source.lessonId, indexSha256: group.source.indexSha256, entryIds: selected, mode: reviewMode });
    };
    const paged = useProgressiveList(shown, [query, bookFilter, lessonFilter, statusFilter], 30);
    return _jsxs("div", { className: css.stack, children: [_jsxs("div", { className: css.between, children: [_jsx("h2", { children: t('wordsTitle') }), _jsxs("div", { className: css.filters, children: [_jsx("small", { children: t('wordsCount').replace('{n}', String(entries.length)) }), _jsx(Button, { size: "sm", variant: "ghost", disabled: busy, onClick: () => setRefresh(v => v + 1), children: t('wbRefresh') })] })] }), _jsx("p", { className: css.muted, children: t('wordsHint') }), _jsxs("section", { className: css.card, "aria-label": t('wordsDaily'), children: [_jsx("h3", { children: t('wordsDaily') }), _jsx("p", { children: t('wordsDailyHelp') }), _jsx("div", { className: css.filters, role: "group", "aria-label": t('wordsReviewMode'), children: [['listen-phonics', 'wordsModePhonics'], ['spell', 'wordsModeSpell'], ['context', 'wordsModeContext']].map(([mode, label]) => _jsx(Button, { size: "sm", variant: reviewMode === mode ? 'primary' : 'outline', "aria-pressed": reviewMode === mode, onClick: () => setReviewMode(mode), children: t(label) }, mode)) }), daily ? _jsxs(_Fragment, { children: [_jsxs("p", { children: [t('wordsDaily'), ": ", daily.entryIds.map(id => entries.find(e => e.id === id).term).join(' · ')] }), _jsxs(Button, { disabled: busy || !startTutoring, onClick: () => void practiceWords(true), children: [t('wordsDailyStart'), " \u00B7 ", daily.entryIds.length] })] }) : _jsx("p", { children: t('wordsNoSource') })] }), _jsx(NotebookImporter, { books: books, subject: "english", busy: busy, shell: "details", requireBookChoice: true, keyOf: item => item.term, extract: async (bookId, lessonId) => (await actions.command(sessionId, { action: 'extract', bookId, ...(lessonId ? { lessonId } : {}) })).candidates ?? [], save: async (items, requestId) => { await actions.command(sessionId, { action: 'add-batch', requestId, items: items.map(({ term, reading: r, meaning: m, source }) => ({ term, ...(r !== undefined ? { reading: r } : {}), ...(m !== undefined ? { meaning: m } : {}), source })) }); }, onImported: () => setRefresh(v => v + 1), labels: { title: t('wordsImport'), help: t('wordsImportHelp'), bookLabel: t('wordsImportBook'), extract: t('wordsExtract'), empty: t('wordsCandidatesEmpty'), importSelected: t('wordsImportSelected') }, t: t, renderCandidate: (item, { checked, disabled, toggle, update }) => _jsxs("div", { className: css.card, children: [_jsxs("label", { children: [_jsx("input", { type: "checkbox", checked: checked, disabled: disabled, onChange: e => toggle(e.target.checked) }), " ", _jsx("strong", { children: item.term }), " ", item.alreadySaved && _jsx("small", { className: css.badge, children: t('wordsAlreadySaved') })] }), _jsxs("label", { children: [t('wordsMeaning'), " \u00B7 ", item.term, _jsx("input", { className: css.input, maxLength: 1000, value: item.meaning ?? '', onChange: e => update({ meaning: e.target.value }) })] }), _jsxs("label", { children: [t('wordsReading'), " \u00B7 ", item.term, _jsx("input", { className: css.input, maxLength: 120, value: item.reading ?? '', onChange: e => update({ reading: e.target.value }) })] }), item.source.sentence && _jsx("small", { className: css.muted, children: item.source.sentence })] }) }, sessionId), speech.error && _jsx("p", { role: "alert", children: t('speechFailed') }), error && _jsx("p", { role: "alert", className: css.notice, children: error }), _jsx("input", { className: css.input, type: "search", "aria-label": t('wordsSearch'), placeholder: t('wordsSearch'), value: query, onChange: e => setQuery(e.target.value) }), _jsxs("div", { className: css.filters, children: [_jsx(NotebookBookLessonFilters, { bookOptions: bookOptions, lessonOptions: lessonOptions, bookFilter: bookFilter, lessonFilter: lessonFilter, onBookChange: v => { setBookFilter(v); setLessonFilter('all'); }, onLessonChange: setLessonFilter, t: t }), entries.length > 0 && _jsx("select", { "aria-label": t('wordsStatusFilter'), value: statusFilter, onChange: e => setStatusFilter(e.target.value), children: [['all', 'wordsStatusAll'], ['focus', 'wordsStatusFocus'], ['unpracticed', 'wordsStatusUnpracticed'], ['stable', 'wordsStatusStable']].map(([v, k]) => _jsx("option", { value: v, children: t(k) }, v)) })] }), chosen.length > 0 && _jsxs("section", { className: css.card, "aria-label": t('wordsPractice'), children: [_jsx("p", { children: t('wordsPracticeHelp') }), group && sameGroup && _jsx("small", { className: css.muted, children: t('wordsSameLessonOnly').replace('{lesson}', group.label) }), !sameGroup || !group?.current || !group.source.indexSha256 ? _jsx("p", { role: "status", children: t('wordsMixed') }) : null, _jsxs("div", { className: css.between, children: [_jsxs(Button, { disabled: busy || !startTutoring || !sameGroup || !group?.current || !group.source.indexSha256, onClick: () => void practiceWords(), children: [t('wordsPractice'), " \u00B7 ", selected.length] }), _jsx(Button, { size: "sm", variant: "ghost", disabled: busy, onClick: () => setSelected([]), children: t('wordsClearSelection') })] })] }), busy && !entries.length && _jsx("div", { className: css.loading, "aria-busy": "true", "aria-label": t('wordsTitle'), children: _jsx("span", {}) }), !entries.length && !busy && _jsx("p", { className: css.notice, children: t('wordsEmpty') }), paged.visible.map(entry => {
                const source = sourceOf(entry), status = states[entry.id] ?? 'unknown', peers = sameLessonPhonicsPeers(entry, source.source);
                return _jsxs("article", { className: css.card, children: [_jsxs("div", { className: css.between, children: [_jsx("span", { className: `${css.badge} ${notebookBadgeTone(status)}`, "data-status": status, children: t(NOTEBOOK_STATUS_BADGES[status]) }), _jsx("small", { children: source.label })] }), _jsxs("label", { children: [_jsx("input", { type: "checkbox", "aria-label": t('wordsSelect'), checked: selected.includes(entry.id), disabled: busy || !canCheck(entry, source), onChange: e => toggleSelected(entry.id, e.target.checked) }), " ", _jsx("strong", { children: entry.term }), entry.reading && _jsxs("small", { children: [" /", entry.reading, "/"] })] }), _jsx(PhonicsChips, { term: entry.term, t: t }), peers.length > 0 && _jsxs("small", { className: css.muted, children: [t('wordsPhonicsFamily'), ": ", peers.join(' · ')] }), _jsx("div", { className: css.filters, children: [{ key: entry.id, text: entry.term, slow: false, label: 'speechRead' }, { key: entry.id + ':slow', text: entry.term, slow: true, label: 'speechSlow' }, ...(source.current && source.source.sentence ? [{ key: entry.id + ':example', text: source.source.sentence, slow: false, label: 'speechExample' }] : [])].map(item => _jsx(Button, { size: "sm", variant: "outline", "aria-pressed": speech.playingKey === item.key, onClick: () => void speech.speak(item.key, item.text, { slow: item.slow }), children: t(speech.playingKey === item.key ? 'speechStop' : item.label) }, item.key)) }), editing === entry.id ? _jsxs("form", { className: css.form, onSubmit: e => { e.preventDefault(); void save(entry); }, children: [_jsxs("label", { children: [t('wordsMeaning'), _jsx("textarea", { rows: 3, maxLength: 1000, value: meaning, disabled: busy, onChange: e => setMeaning(e.target.value) })] }), _jsxs("label", { children: [t('wordsReading'), _jsx("input", { maxLength: 120, value: reading, disabled: busy, onChange: e => setReading(e.target.value) })] }), _jsxs("label", { children: [t('wordsNote'), _jsx("input", { maxLength: 1000, value: note, disabled: busy, onChange: e => setNote(e.target.value) })] }), _jsxs("div", { className: css.between, children: [_jsx(Button, { size: "sm", type: "submit", disabled: busy, children: t('wordsSave') }), _jsx(Button, { size: "sm", variant: "ghost", disabled: busy, onClick: () => setEditing(undefined), children: t('wordsCancel') })] })] }) : _jsxs(_Fragment, { children: [_jsx("p", { children: entry.meaning || t('wordsMeaningEmpty') }), source.current && source.source.sentence && _jsxs("small", { children: [t('wordsSentence'), ": ", source.source.sentence] }), _jsxs("small", { className: css.muted, children: [t('wordsCapturedAt'), " \u00B7 ", new Date(entry.createdAt).toLocaleString()] }), entry.note && _jsx("small", { children: entry.note }), !source.current && _jsx("p", { role: "status", className: css.notice, children: t('wordsStale') }), _jsxs("div", { className: css.filters, children: [startTutoring && source.current && source.source.indexSha256 && _jsx(Button, { size: "sm", variant: "primary", disabled: busy, onClick: () => void practiceSelection({ kind: 'vocabulary', bookId: source.source.bookId, lessonId: source.source.lessonId, indexSha256: source.source.indexSha256, entryIds: [entry.id], mode: reviewMode }), children: t('practiceOne') }), _jsx(Button, { size: "sm", variant: "outline", disabled: busy, onClick: () => { setEditing(entry.id); setMeaning(entry.meaning); setReading(entry.reading); setNote(entry.note); }, children: t('wordsEdit') }), openKnowledgeLesson && _jsx(Button, { size: "sm", variant: "ghost", onClick: () => openKnowledgeLesson(sessionId, source.source.bookId, source.source.lessonId), children: t('wordsSource') }), _jsx(NotebookRemoveButton, { confirming: removing === entry.id, busy: busy, confirmVariant: "outline", onRequest: () => setRemoving(entry.id), onConfirm: () => void remove(entry), onCancel: () => setRemoving(undefined), t: t })] })] })] }, entry.id);
            }), _jsx(ProgressiveListFooter, { paged: paged, t: t })] });
}
//# sourceMappingURL=vocabulary-panel.js.map