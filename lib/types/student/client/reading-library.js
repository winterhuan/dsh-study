import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** Extracurricular Chinese reading shelf, private imported passage library, ruby/TTS reader, and 5-genre balance panel. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button, SegmentedControl } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { READING_GENRES } from "../reading/schema.js";
import { buildBookChatPrompt, buildGenreReadingPrompt, categoryToGenre } from "../reading/parse.js";
import { inferChineseWordCategory, validChineseTerm } from "../chinese-wordbook/schema.js";
import { ChineseRubyText, hasConfirmedChinesePinyin, stripConfirmedChinesePinyin } from "./knowledge/chinese-ruby.js";
import { useTextSpeaker } from "./english-speech.js";
import css from './reading-library.module.css';
const GENRE_KEYS = {
    story: 'genreStory', science: 'genreScience', fable: 'genreFable', poem: 'genrePoem', info: 'genreInfo',
};
function todayDateKey() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function GenreSelect({ value, onChange, style, t }) {
    return _jsx("select", { className: css.select, style: style, value: value, onChange: e => onChange(e.target.value), children: READING_GENRES.map(g => _jsx("option", { value: g, children: t(GENRE_KEYS[g]) }, g)) });
}
/** Main extracurricular Chinese reading library tab inside the Knowledge Library. */
export function ReadingLibrary(props) {
    const t = props.t;
    const { sessionId, active = true, learnerGrade, chineseSummary, readingActions, synthesizeSpeech, draftTutoring, notify } = props;
    const [subTab, setSubTab] = useState('shelf'), [data, setData] = useState();
    const [loading, setLoading] = useState(true), [busy, setBusy] = useState(false), [error, setError] = useState(''), [status, setStatus] = useState('');
    const [bookTitle, setBookTitle] = useState(''), [bookAuthor, setBookAuthor] = useState(''), [bookGenre, setBookGenre] = useState('story');
    const [bookTotalPages, setBookTotalPages] = useState('100'), [bookCurrentPage, setBookCurrentPage] = useState('0');
    const [pageDrafts, setPageDrafts] = useState({});
    const [importGenre, setImportGenre] = useState('story'), [pasteTitle, setPasteTitle] = useState(''), [pasteContent, setPasteContent] = useState('');
    const fileInputRef = useRef(null);
    const [sourceFilter, setSourceFilter] = useState('all'), [genreFilter, setGenreFilter] = useState('all');
    const [reader, setReader] = useState(null), [showPinyin, setShowPinyin] = useState(true), [selectedPhrase, setSelectedPhrase] = useState('');
    const speaker = useTextSpeaker(synthesizeSpeech ? (req, signal) => synthesizeSpeech(sessionId, req, signal) : undefined);
    async function loadList() {
        setError('');
        try {
            setData(await readingActions.command(sessionId, { action: 'list' }));
        }
        catch (reason) {
            setError(reason instanceof Error ? reason.message : t('failed'));
        }
        finally {
            setLoading(false);
        }
    }
    useEffect(() => { if (active)
        void loadList(); }, [sessionId, active]);
    useEffect(() => { if (!reader)
        speaker.stop(); }, [reader]);
    async function run(action) {
        if (busy)
            return;
        setBusy(true);
        setError('');
        setStatus('');
        try {
            const msg = await action();
            if (msg) {
                if (notify)
                    notify(msg, true);
                else
                    setStatus(msg);
            }
        }
        catch (reason) {
            const msg = reason instanceof Error ? reason.message : t('failed');
            setError(msg);
            notify?.(msg, false);
        }
        finally {
            setBusy(false);
        }
    }
    function runCommand(request, msg, after) {
        return run(async () => {
            const reply = await readingActions.command(sessionId, request);
            setData(reply);
            after?.(reply);
            return typeof msg === 'function' ? msg(reply) : msg;
        });
    }
    const importResultMessage = (reply) => (reply.importedCount ?? 0) > 0 ? t('importSuccess').replace('{n}', String(reply.importedCount)) : t('importEmpty');
    const books = data?.books ?? [], privatePassages = data?.passages ?? [], recommendations = data?.recommendations ?? [];
    const shelfCatalogIds = useMemo(() => new Set(books.map(b => b.catalogId).filter(Boolean)), [books]);
    const shelfTitles = useMemo(() => new Set(books.map(b => b.title.trim().toLowerCase())), [books]);
    const combinedPassages = useMemo(() => [
        ...privatePassages.map((p) => ({ kind: 'private', id: p.id, title: p.title, genre: p.genre, chars: p.chars, sourceLabel: p.sourceLabel || t('filterSourcePrivate'), content: p.content, readCount: p.readCount })),
        ...(chineseSummary?.recommendedPassages ?? []).map((p) => ({ kind: 'workbook', id: p.sourceKey, title: p.title, genre: categoryToGenre('workbook', p.title), chars: p.chars, sourceLabel: `${p.lessonTitle} · P.${p.pageNumber}`, content: p.content, readCount: 0, workbookPassage: p })),
    ], [privatePassages, chineseSummary?.recommendedPassages, t]);
    const filteredPassages = useMemo(() => combinedPassages.filter(item => (sourceFilter === 'all' || item.kind === sourceFilter) && (genreFilter === 'all' || item.genre === genreFilter)), [combinedPassages, sourceFilter, genreFilter]);
    const genreCounts = chineseSummary?.genreCounts ?? { story: 0, science: 0, fable: 0, poem: 0, info: 0 };
    const leastGenre = chineseSummary?.leastReadGenre ?? 'science';
    const maxGenreCount = Math.max(1, ...READING_GENRES.map(g => genreCounts[g] ?? 0));
    const booksReadingCount = books.filter(b => b.status === 'reading').length;
    const booksFinishedCount = books.filter(b => b.status === 'finished').length;
    function handleAddBook() {
        const title = bookTitle.trim();
        if (!title)
            return;
        const totalPages = Math.max(1, Math.min(5000, Number(bookTotalPages) || 100));
        const currentPage = Math.max(0, Math.min(totalPages, Number(bookCurrentPage) || 0));
        void runCommand({ action: 'add-book', title, ...(bookAuthor.trim() ? { author: bookAuthor.trim() } : {}), genre: bookGenre, totalPages, currentPage }, t('bookAdded'), () => { setBookTitle(''); setBookAuthor(''); setBookCurrentPage('0'); });
    }
    function handleUpdateProgress(book, nextPage) {
        const clamped = Math.max(0, Math.min(book.totalPages, Math.round(nextPage)));
        void runCommand({ action: 'update-book-progress', id: book.id, currentPage: clamped, date: todayDateKey() }, t('bookUpdated'), () => setPageDrafts(prev => ({ ...prev, [book.id]: String(clamped) })));
    }
    async function handleFilesSelected(event) {
        const list = event.target.files;
        if (!list?.length)
            return;
        const selectedFiles = Array.from(list).slice(0, 30);
        event.target.value = '';
        await run(async () => {
            const valid = (await Promise.all(selectedFiles.map(async (file) => ({ filename: file.name, content: (await file.text()).slice(0, 200_000) })))).filter(f => f.content.trim().length > 0);
            if (!valid.length)
                return t('importEmpty');
            const reply = await readingActions.command(sessionId, { action: 'import-passages', genre: importGenre, files: valid });
            setData(reply);
            return importResultMessage(reply);
        });
    }
    function handleMarkReaderRead(item) {
        const bump = () => setReader(prev => prev && prev.id === item.id ? { ...prev, readCount: prev.readCount + 1 } : prev);
        if (item.kind === 'private') {
            void runCommand({ action: 'mark-passage-read', id: item.id, date: todayDateKey() }, t('readerMarked'), bump);
            return;
        }
        void run(async () => {
            if (item.workbookPassage && readingActions.logWorkbookPassage) {
                await readingActions.logWorkbookPassage(sessionId, item.workbookPassage, todayDateKey());
                bump();
            }
            return t('readerMarked');
        });
    }
    function handleReaderMouseUp() {
        const cleaned = (window.getSelection()?.toString().trim() ?? '').replace(/\s+/gu, '').slice(0, 40);
        setSelectedPhrase(cleaned && validChineseTerm(cleaned) ? cleaned : '');
    }
    if (loading && !data)
        return _jsx("div", { className: css.empty, "aria-busy": "true", children: t('loading') });
    if (reader) {
        const hasPinyin = hasConfirmedChinesePinyin(reader.content);
        const spokenText = stripConfirmedChinesePinyin(reader.content).slice(0, 1800);
        const speaking = speaker.playingKey === reader.id;
        return _jsxs("section", { className: `${css.reader} study-surface`, "aria-label": reader.title, children: [_jsxs("div", { className: css.readerTop, children: [_jsx(Button, { size: "sm", variant: "ghost", onClick: () => { speaker.stop(); setSelectedPhrase(''); setReader(null); }, children: t('readerBack') }), _jsxs("div", { className: css.filters, children: [hasPinyin && _jsx(Button, { size: "sm", variant: "outline", onClick: () => setShowPinyin(v => !v), children: t(showPinyin ? 'readerHidePinyin' : 'readerShowPinyin') }), _jsx(Button, { size: "sm", variant: "outline", onClick: () => void speaker.speak(reader.id, spokenText, { language: 'zh' }), children: t(speaking ? 'readerStopSpeak' : 'readerSpeak') }), _jsx(Button, { size: "sm", variant: "primary", disabled: busy, onClick: () => handleMarkReaderRead(reader), children: t('readerMarkRead') }), draftTutoring && _jsx(Button, { size: "sm", variant: "outline", onClick: () => draftTutoring(sessionId, buildBookChatPrompt(reader.title, reader.genre, learnerGrade)), children: t('readerChat') })] })] }), _jsxs("div", { children: [_jsx("h2", { className: css.readerTitle, children: reader.title }), _jsxs("div", { className: css.cardMeta, children: [t(GENRE_KEYS[reader.genre]), " \u00B7 ", t('passageChars').replace('{n}', String(reader.chars)), " \u00B7 ", reader.sourceLabel] })] }), error && _jsx("div", { className: css.notice, role: "alert", children: error }), status && _jsx("div", { className: css.notice, role: "status", children: status }), _jsxs("div", { className: css.readerHint, children: [_jsx("span", { children: t('readerSelectHint') }), selectedPhrase && _jsx(Button, { size: "sm", variant: "primary", disabled: busy, onClick: () => {
                                const term = selectedPhrase.trim();
                                if (term)
                                    void runCommand({ action: 'capture-word', term, category: inferChineseWordCategory(term), passageTitle: reader.title }, t('readerSavedWord').replace('{term}', term), () => { setSelectedPhrase(''); window.getSelection()?.removeAllRanges(); });
                            }, children: t('readerSaveSelection').replace('{term}', selectedPhrase) })] }), _jsx("article", { className: css.readerBody, onMouseUp: handleReaderMouseUp, onTouchEnd: handleReaderMouseUp, children: _jsx(ChineseRubyText, { text: reader.content, showPinyin: showPinyin }) })] });
    }
    return _jsxs("section", { className: `${css.root} study-surface`, "aria-label": t('title'), children: [_jsxs("header", { className: css.header, children: [_jsxs("div", { children: [_jsx("h2", { children: t('title') }), _jsx("p", { children: t('subtitle') })] }), _jsxs("div", { className: css.statsRow, children: [_jsx("span", { className: css.statChip, children: t('statBooksReading').replace('{n}', String(booksReadingCount)) }), _jsx("span", { className: css.statChip, children: t('statBooksFinished').replace('{n}', String(booksFinishedCount)) }), _jsx("span", { className: css.statChip, children: t('statPassages').replace('{priv}', String(privatePassages.length)).replace('{wb}', String(chineseSummary?.workbookPassageTotal ?? 0)) }), chineseSummary && _jsx("span", { className: css.statChip, children: t('statMonthChars').replace('{chars}', String(chineseSummary.monthChars)).replace('{count}', String(chineseSummary.monthCount)) })] })] }), _jsxs("article", { className: css.genreCard, "aria-label": t('genreTitle'), children: [_jsxs("div", { className: css.genreHead, children: [_jsxs("div", { children: [_jsx("strong", { children: t('genreTitle') }), _jsx("div", { children: _jsx("small", { children: t('genreLeastHint').replace('{genre}', t(GENRE_KEYS[leastGenre])) }) })] }), draftTutoring && _jsx(Button, { size: "sm", variant: "outline", onClick: () => draftTutoring(sessionId, buildGenreReadingPrompt(leastGenre, learnerGrade)), children: t('genreGenerateMissing').replace('{genre}', t(GENRE_KEYS[leastGenre])) })] }), _jsx("div", { className: css.genreBars, children: READING_GENRES.map(genre => {
                            const count = genreCounts[genre] ?? 0;
                            const pct = count > 0 ? Math.max(12, Math.round((count / maxGenreCount) * 100)) : 0;
                            return _jsxs("div", { className: css.genreCell, "data-least": genre === leastGenre ? 'true' : 'false', children: [_jsxs("div", { className: css.genreCellHead, children: [_jsx("span", { children: t(GENRE_KEYS[genre]) }), _jsx("strong", { children: count })] }), _jsx("div", { className: css.genreTrack, children: _jsx("span", { style: { width: `${pct}%` } }) })] }, genre);
                        }) })] }), error && _jsxs("div", { className: css.notice, role: "alert", children: [_jsx("span", { children: error }), _jsx(Button, { size: "sm", variant: "outline", onClick: () => void loadList(), children: t('retry') })] }), status && _jsx("div", { className: css.notice, role: "status", children: status }), _jsx("div", { className: css.toolbar, children: _jsx(SegmentedControl, { id: "reading-subtabs", label: t('title'), value: subTab, onChange: setSubTab, options: [{ value: 'shelf', label: t('tabBookshelf') }, { value: 'passages', label: t('tabPassages') }, { value: 'catalog', label: t('tabCatalog') }] }) }), subTab === 'shelf' && _jsxs(_Fragment, { children: [_jsxs("details", { className: css.fold, children: [_jsx("summary", { children: t('bookAddSummary') }), _jsxs("div", { className: css.form, children: [_jsxs("div", { className: css.formRow, children: [_jsxs("label", { className: css.field, children: [t('bookTitleLabel'), _jsx("input", { className: css.input, maxLength: 200, placeholder: t('bookTitlePh'), value: bookTitle, onChange: e => setBookTitle(e.target.value) })] }), _jsxs("label", { className: css.field, children: [t('bookAuthorLabel'), _jsx("input", { className: css.input, maxLength: 120, placeholder: t('bookAuthorPh'), value: bookAuthor, onChange: e => setBookAuthor(e.target.value) })] }), _jsxs("label", { className: css.field, children: [t('bookGenreLabel'), _jsx(GenreSelect, { value: bookGenre, onChange: setBookGenre, t: t })] })] }), _jsxs("div", { className: css.formRow, children: [_jsxs("label", { className: css.field, children: [t('bookTotalPagesLabel'), _jsx("input", { className: css.input, type: "number", min: 1, max: 5000, value: bookTotalPages, onChange: e => setBookTotalPages(e.target.value) })] }), _jsxs("label", { className: css.field, children: [t('bookCurrentPageLabel'), _jsx("input", { className: css.input, type: "number", min: 0, max: 5000, value: bookCurrentPage, onChange: e => setBookCurrentPage(e.target.value) })] })] }), _jsx("div", { children: _jsx(Button, { size: "sm", variant: "primary", disabled: busy || !bookTitle.trim(), onClick: handleAddBook, children: t('bookAddBtn') }) })] })] }), !books.length ? _jsx("div", { className: css.empty, children: t('bookEmpty') }) : _jsx("div", { className: css.grid, children: books.map(book => {
                            const pct = Math.min(100, Math.round((book.currentPage / Math.max(1, book.totalPages)) * 100));
                            const draft = pageDrafts[book.id] ?? String(book.currentPage);
                            return _jsxs("article", { className: css.card, children: [_jsxs("div", { className: css.cardHead, children: [_jsxs("div", { children: [_jsx("h3", { children: book.title }), _jsx("div", { className: css.cardMeta, children: [book.author, t(GENRE_KEYS[book.genre])].filter(Boolean).join(' · ') })] }), _jsx("span", { className: `${css.badge} ${book.status === 'finished' ? css.badgeDone : ''}`, children: t(book.status === 'finished' ? 'bookStatusFinished' : 'bookStatusReading') })] }), _jsx("div", { className: css.cardMeta, children: t('bookProgress').replace('{cur}', String(book.currentPage)).replace('{total}', String(book.totalPages)).replace('{pct}', String(pct)) }), _jsx("div", { className: css.progressTrack, role: "progressbar", "aria-label": book.title, "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": pct, children: _jsx("span", { style: { width: `${pct}%` } }) }), _jsxs("div", { className: css.pageInputRow, children: [_jsx(Button, { size: "sm", variant: "outline", disabled: busy || book.currentPage >= book.totalPages, onClick: () => handleUpdateProgress(book, book.currentPage + 5), children: t('bookPlus5') }), _jsx(Button, { size: "sm", variant: "outline", disabled: busy || book.currentPage >= book.totalPages, onClick: () => handleUpdateProgress(book, book.currentPage + 10), children: t('bookPlus10') }), _jsx("input", { className: css.pageInput, type: "number", min: 0, max: book.totalPages, "aria-label": t('bookCurrentPageLabel'), value: draft, onChange: e => setPageDrafts(prev => ({ ...prev, [book.id]: e.target.value })) }), _jsx(Button, { size: "sm", variant: "primary", disabled: busy, onClick: () => handleUpdateProgress(book, Number(draft)), children: t('bookSavePage') })] }), _jsxs("div", { className: css.filters, children: [draftTutoring && _jsx(Button, { size: "sm", variant: "outline", onClick: () => draftTutoring(sessionId, buildBookChatPrompt(book.title, book.genre, learnerGrade, { currentPage: book.currentPage, totalPages: book.totalPages })), children: t('bookChat') }), _jsx(Button, { size: "sm", variant: "ghost", disabled: busy, onClick: () => void runCommand({ action: 'remove-book', id: book.id }, t('bookRemoved')), children: t('bookRemove') })] })] }, book.id);
                        }) })] }), subTab === 'passages' && _jsxs(_Fragment, { children: [_jsxs("div", { className: css.importBox, children: [_jsxs("div", { children: [_jsx("strong", { children: t('importTitle') }), _jsx("div", { children: _jsx("small", { children: t('importHelp') }) })] }), _jsxs("div", { className: css.filters, children: [_jsxs("label", { className: css.filters, children: [_jsx("small", { children: t('importGenre') }), _jsx(GenreSelect, { value: importGenre, onChange: setImportGenre, style: { width: 'auto' }, t: t })] }), _jsx("input", { ref: fileInputRef, className: css.fileInput, type: "file", multiple: true, accept: ".md,.markdown,.txt,text/plain,text/markdown", onChange: e => void handleFilesSelected(e) }), _jsx(Button, { size: "sm", variant: "primary", disabled: busy, onClick: () => fileInputRef.current?.click(), children: t(busy ? 'importImporting' : 'importPickFiles') })] }), _jsxs("details", { className: css.fold, children: [_jsx("summary", { children: t('pasteSummary') }), _jsxs("div", { className: css.form, children: [_jsxs("label", { className: css.field, children: [t('pasteTitle'), _jsx("input", { className: css.input, maxLength: 200, placeholder: t('pasteTitlePh'), value: pasteTitle, onChange: e => setPasteTitle(e.target.value) })] }), _jsxs("label", { className: css.field, children: [t('pasteContent'), _jsx("textarea", { className: css.textarea, maxLength: 20000, placeholder: t('pasteContentPh'), value: pasteContent, onChange: e => setPasteContent(e.target.value) })] }), _jsx("div", { children: _jsx(Button, { size: "sm", variant: "primary", disabled: busy || !pasteTitle.trim() || !pasteContent.trim(), onClick: () => {
                                                        const title = pasteTitle.trim(), content = pasteContent.trim();
                                                        if (title && content)
                                                            void runCommand({ action: 'import-passages', genre: importGenre, files: [{ filename: `${title}.md`, content: `# ${title}\n\n${content}` }] }, importResultMessage, () => { setPasteTitle(''); setPasteContent(''); });
                                                    }, children: t('pasteSave') }) })] })] })] }), _jsxs("div", { className: css.toolbar, children: [_jsx("div", { className: css.filters, children: ['all', 'private', 'workbook'].map(src => _jsx(Button, { size: "sm", variant: sourceFilter === src ? 'primary' : 'outline', onClick: () => setSourceFilter(src), children: t(src === 'all' ? 'filterSourceAll' : src === 'private' ? 'filterSourcePrivate' : 'filterSourceWorkbook') }, src)) }), _jsxs("div", { className: css.filters, children: [_jsx(Button, { size: "sm", variant: genreFilter === 'all' ? 'primary' : 'ghost', onClick: () => setGenreFilter('all'), children: t('filterAll') }), READING_GENRES.map(g => _jsx(Button, { size: "sm", variant: genreFilter === g ? 'primary' : 'ghost', onClick: () => setGenreFilter(g), children: t(GENRE_KEYS[g]) }, g))] })] }), !filteredPassages.length ? _jsx("div", { className: css.empty, children: t('passagesEmpty') }) : _jsx("div", { className: css.grid, children: filteredPassages.map(item => _jsxs("article", { className: css.card, children: [_jsxs("div", { className: css.cardHead, children: [_jsx("h3", { children: item.title }), _jsx("span", { className: `${css.badge} ${item.readCount > 0 ? css.badgeDone : ''}`, children: item.readCount > 0 ? t('passageReadCount').replace('{n}', String(item.readCount)) : t('passageUnread') })] }), _jsxs("div", { className: css.cardMeta, children: [t(GENRE_KEYS[item.genre]), " \u00B7 ", t('passageChars').replace('{n}', String(item.chars)), " \u00B7 ", item.sourceLabel] }), _jsx("p", { className: css.cardExcerpt, children: stripConfirmedChinesePinyin(item.content).replace(/\s+/gu, ' ').slice(0, 90) }), _jsxs("div", { className: css.filters, children: [_jsx(Button, { size: "sm", variant: "primary", onClick: () => { setSelectedPhrase(''); setStatus(''); setError(''); setReader(item); }, children: t('passageOpen') }), item.kind === 'private' && _jsx(Button, { size: "sm", variant: "ghost", disabled: busy, onClick: () => void runCommand({ action: 'remove-passage', id: item.id }, t('passageRemoved'), () => setReader(prev => prev?.id === item.id ? null : prev)), children: t('passageRemove') })] })] }, `${item.kind}:${item.id}`)) })] }), subTab === 'catalog' && _jsxs(_Fragment, { children: [_jsxs("div", { children: [_jsx("strong", { children: t('catalogTitle') }), _jsx("div", { className: css.cardMeta, children: t('catalogHelp') })] }), _jsx("div", { className: css.grid, children: recommendations.map(rec => {
                            const added = shelfCatalogIds.has(rec.catalogId) || shelfTitles.has(rec.title.trim().toLowerCase());
                            return _jsxs("article", { className: css.card, children: [_jsxs("div", { className: css.cardHead, children: [_jsxs("div", { children: [_jsx("h3", { children: rec.title }), _jsxs("div", { className: css.cardMeta, children: [rec.author, " \u00B7 ", rec.series] })] }), _jsx("span", { className: css.badge, children: t(GENRE_KEYS[rec.genre]) })] }), _jsx("p", { className: css.cardExcerpt, children: rec.blurb }), _jsxs("div", { className: css.toolbar, children: [_jsx("span", { className: css.cardMeta, children: t('catalogPages').replace('{n}', String(rec.estimatedPages)) }), _jsx(Button, { size: "sm", variant: added ? 'outline' : 'primary', disabled: busy || added, onClick: () => void runCommand({ action: 'add-book', title: rec.title, author: rec.author, genre: rec.genre, totalPages: rec.estimatedPages, currentPage: 0, catalogId: rec.catalogId }, t('bookAdded'), () => setSubTab('shelf')), children: t(added ? 'catalogOnShelf' : 'catalogAdd') })] })] }, rec.catalogId);
                        }) })] })] });
}
//# sourceMappingURL=reading-library.js.map