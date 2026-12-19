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
    story: 'genreStory',
    science: 'genreScience',
    fable: 'genreFable',
    poem: 'genrePoem',
    info: 'genreInfo',
};
function todayDateKey() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
/** Main extracurricular Chinese reading library tab inside the Knowledge Library. */
export function ReadingLibrary(props) {
    const t = props.t;
    const { sessionId, active = true, learnerGrade, chineseSummary, readingActions, synthesizeSpeech, draftTutoring, notify } = props;
    const [subTab, setSubTab] = useState('shelf');
    const [data, setData] = useState();
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [status, setStatus] = useState('');
    // Add physical book form
    const [bookTitle, setBookTitle] = useState('');
    const [bookAuthor, setBookAuthor] = useState('');
    const [bookGenre, setBookGenre] = useState('story');
    const [bookTotalPages, setBookTotalPages] = useState('100');
    const [bookCurrentPage, setBookCurrentPage] = useState('0');
    const [pageDrafts, setPageDrafts] = useState({});
    // Batch import & paste form
    const [importGenre, setImportGenre] = useState('story');
    const [pasteTitle, setPasteTitle] = useState('');
    const [pasteContent, setPasteContent] = useState('');
    const fileInputRef = useRef(null);
    // Passage filters & immersive reader
    const [sourceFilter, setSourceFilter] = useState('all');
    const [genreFilter, setGenreFilter] = useState('all');
    const [reader, setReader] = useState(null);
    const [showPinyin, setShowPinyin] = useState(true);
    const [selectedPhrase, setSelectedPhrase] = useState('');
    const speaker = useTextSpeaker(synthesizeSpeech ? (req, signal) => synthesizeSpeech(sessionId, req, signal) : undefined);
    async function loadList() {
        setError('');
        try {
            const reply = await readingActions.command(sessionId, { action: 'list' });
            setData(reply);
        }
        catch (reason) {
            setError(reason instanceof Error ? reason.message : t('failed'));
        }
        finally {
            setLoading(false);
        }
    }
    useEffect(() => {
        if (!active)
            return;
        void loadList();
    }, [sessionId, active]);
    useEffect(() => {
        if (!reader)
            speaker.stop();
    }, [reader]);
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
    const books = data?.books ?? [];
    const privatePassages = data?.passages ?? [];
    const recommendations = data?.recommendations ?? [];
    const shelfCatalogIds = useMemo(() => new Set(books.map(b => b.catalogId).filter(Boolean)), [books]);
    const shelfTitles = useMemo(() => new Set(books.map(b => b.title.trim().toLowerCase())), [books]);
    // Combine private imported passages + workbook reading passages
    const combinedPassages = useMemo(() => {
        const priv = privatePassages.map((p) => ({
            kind: 'private',
            id: p.id,
            title: p.title,
            genre: p.genre,
            chars: p.chars,
            sourceLabel: p.sourceLabel || t('filterSourcePrivate'),
            content: p.content,
            readCount: p.readCount,
        }));
        const wb = (chineseSummary?.recommendedPassages ?? []).map(p => ({
            kind: 'workbook',
            id: p.sourceKey,
            title: p.title,
            genre: categoryToGenre('workbook', p.title),
            chars: p.chars,
            sourceLabel: `${p.lessonTitle} · P.${p.pageNumber}`,
            content: p.content,
            readCount: 0,
            workbookPassage: p,
        }));
        return [...priv, ...wb];
    }, [privatePassages, chineseSummary?.recommendedPassages, t]);
    const filteredPassages = useMemo(() => combinedPassages.filter(item => {
        if (sourceFilter !== 'all' && item.kind !== sourceFilter)
            return false;
        if (genreFilter !== 'all' && item.genre !== genreFilter)
            return false;
        return true;
    }), [combinedPassages, sourceFilter, genreFilter]);
    const genreCounts = chineseSummary?.genreCounts ?? { story: 0, science: 0, fable: 0, poem: 0, info: 0 };
    const leastGenre = chineseSummary?.leastReadGenre ?? 'science';
    const maxGenreCount = Math.max(1, ...READING_GENRES.map(g => genreCounts[g] ?? 0));
    const booksReadingCount = books.filter(b => b.status === 'reading').length;
    const booksFinishedCount = books.filter(b => b.status === 'finished').length;
    async function handleAddBook() {
        const title = bookTitle.trim();
        const totalPages = Math.max(1, Math.min(5000, Number(bookTotalPages) || 100));
        const currentPage = Math.max(0, Math.min(totalPages, Number(bookCurrentPage) || 0));
        if (!title)
            return;
        await run(async () => {
            const reply = await readingActions.command(sessionId, {
                action: 'add-book',
                title,
                ...(bookAuthor.trim() ? { author: bookAuthor.trim() } : {}),
                genre: bookGenre,
                totalPages,
                currentPage,
            });
            setData(reply);
            setBookTitle('');
            setBookAuthor('');
            setBookCurrentPage('0');
            return t('bookAdded');
        });
    }
    async function handleAddCatalogBook(book) {
        await run(async () => {
            const reply = await readingActions.command(sessionId, {
                action: 'add-book',
                title: book.title,
                author: book.author,
                genre: book.genre,
                totalPages: book.estimatedPages,
                currentPage: 0,
                catalogId: book.catalogId,
            });
            setData(reply);
            setSubTab('shelf');
            return t('bookAdded');
        });
    }
    async function handleUpdateProgress(book, nextPage) {
        const clamped = Math.max(0, Math.min(book.totalPages, Math.round(nextPage)));
        await run(async () => {
            const reply = await readingActions.command(sessionId, {
                action: 'update-book-progress',
                id: book.id,
                currentPage: clamped,
                date: todayDateKey(),
            });
            setData(reply);
            setPageDrafts(prev => ({ ...prev, [book.id]: String(clamped) }));
            return t('bookUpdated');
        });
    }
    async function handleRemoveBook(id) {
        await run(async () => {
            const reply = await readingActions.command(sessionId, { action: 'remove-book', id });
            setData(reply);
            return t('bookRemoved');
        });
    }
    async function handleFilesSelected(event) {
        const list = event.target.files;
        if (!list?.length)
            return;
        const selectedFiles = Array.from(list).slice(0, 30);
        event.target.value = '';
        await run(async () => {
            const payload = await Promise.all(selectedFiles.map(async (file) => ({
                filename: file.name,
                content: (await file.text()).slice(0, 200_000),
            })));
            const valid = payload.filter(f => f.content.trim().length > 0);
            if (!valid.length)
                return t('importEmpty');
            const reply = await readingActions.command(sessionId, {
                action: 'import-passages',
                genre: importGenre,
                files: valid,
            });
            setData(reply);
            const count = reply.importedCount ?? 0;
            return count > 0 ? t('importSuccess').replace('{n}', String(count)) : t('importEmpty');
        });
    }
    async function handlePasteSave() {
        const title = pasteTitle.trim();
        const content = pasteContent.trim();
        if (!title || !content)
            return;
        await run(async () => {
            const reply = await readingActions.command(sessionId, {
                action: 'import-passages',
                genre: importGenre,
                files: [{ filename: `${title}.md`, content: `# ${title}\n\n${content}` }],
            });
            setData(reply);
            setPasteTitle('');
            setPasteContent('');
            const count = reply.importedCount ?? 0;
            return count > 0 ? t('importSuccess').replace('{n}', String(count)) : t('importEmpty');
        });
    }
    async function handleMarkReaderRead(item) {
        await run(async () => {
            if (item.kind === 'private') {
                const reply = await readingActions.command(sessionId, {
                    action: 'mark-passage-read',
                    id: item.id,
                    date: todayDateKey(),
                });
                setData(reply);
                setReader(prev => prev && prev.id === item.id ? { ...prev, readCount: prev.readCount + 1 } : prev);
            }
            else if (item.workbookPassage && readingActions.logWorkbookPassage) {
                await readingActions.logWorkbookPassage(sessionId, item.workbookPassage, todayDateKey());
                setReader(prev => prev && prev.id === item.id ? { ...prev, readCount: prev.readCount + 1 } : prev);
            }
            return t('readerMarked');
        });
    }
    async function handleRemovePassage(id) {
        await run(async () => {
            const reply = await readingActions.command(sessionId, { action: 'remove-passage', id });
            setData(reply);
            if (reader?.id === id)
                setReader(null);
            return t('passageRemoved');
        });
    }
    function handleReaderMouseUp() {
        const raw = window.getSelection()?.toString().trim() ?? '';
        const cleaned = raw.replace(/\s+/gu, '').slice(0, 40);
        if (cleaned && validChineseTerm(cleaned)) {
            setSelectedPhrase(cleaned);
        }
        else {
            setSelectedPhrase('');
        }
    }
    async function handleSaveSelectedPhrase() {
        const term = selectedPhrase.trim();
        if (!term)
            return;
        await run(async () => {
            const reply = await readingActions.command(sessionId, {
                action: 'capture-word',
                term,
                category: inferChineseWordCategory(term),
                ...(reader ? { passageTitle: reader.title } : {}),
            });
            setData(reply);
            setSelectedPhrase('');
            window.getSelection()?.removeAllRanges();
            return t('readerSavedWord').replace('{term}', term);
        });
    }
    if (loading && !data) {
        return _jsx("div", { className: css.empty, "aria-busy": "true", children: t('loading') });
    }
    // Immersive Reader view when a passage is opened
    if (reader) {
        const hasPinyin = hasConfirmedChinesePinyin(reader.content);
        const spokenText = stripConfirmedChinesePinyin(reader.content).slice(0, 1800);
        const speaking = speaker.playingKey === reader.id;
        return _jsxs("section", { className: css.reader, "aria-label": reader.title, children: [_jsxs("div", { className: css.readerTop, children: [_jsx(Button, { size: "sm", variant: "ghost", onClick: () => { speaker.stop(); setSelectedPhrase(''); setReader(null); }, children: t('readerBack') }), _jsxs("div", { className: css.filters, children: [hasPinyin && _jsx(Button, { size: "sm", variant: "outline", onClick: () => setShowPinyin(v => !v), children: showPinyin ? t('readerHidePinyin') : t('readerShowPinyin') }), _jsx(Button, { size: "sm", variant: "outline", onClick: () => void speaker.speak(reader.id, spokenText, { language: 'zh' }), children: speaking ? t('readerStopSpeak') : t('readerSpeak') }), _jsx(Button, { size: "sm", variant: "primary", disabled: busy, onClick: () => void handleMarkReaderRead(reader), children: t('readerMarkRead') }), draftTutoring && _jsx(Button, { size: "sm", variant: "outline", onClick: () => draftTutoring(sessionId, buildBookChatPrompt(reader.title, reader.genre, learnerGrade)), children: t('readerChat') })] })] }), _jsxs("div", { children: [_jsx("h2", { className: css.readerTitle, children: reader.title }), _jsxs("div", { className: css.cardMeta, children: [t(GENRE_KEYS[reader.genre]), " \u00B7 ", t('passageChars').replace('{n}', String(reader.chars)), " \u00B7 ", reader.sourceLabel] })] }), error && _jsx("div", { className: css.notice, role: "alert", children: error }), status && _jsx("div", { className: css.notice, role: "status", children: status }), _jsxs("div", { className: css.readerHint, children: [_jsx("span", { children: t('readerSelectHint') }), selectedPhrase && _jsx(Button, { size: "sm", variant: "primary", disabled: busy, onClick: () => void handleSaveSelectedPhrase(), children: t('readerSaveSelection').replace('{term}', selectedPhrase) })] }), _jsx("article", { className: css.readerBody, onMouseUp: handleReaderMouseUp, onTouchEnd: handleReaderMouseUp, children: _jsx(ChineseRubyText, { text: reader.content, showPinyin: showPinyin }) })] });
    }
    return _jsxs("section", { className: css.root, "aria-label": t('title'), children: [_jsxs("header", { className: css.header, children: [_jsxs("div", { children: [_jsx("h2", { children: t('title') }), _jsx("p", { children: t('subtitle') })] }), _jsxs("div", { className: css.statsRow, children: [_jsx("span", { className: css.statChip, children: t('statBooksReading').replace('{n}', String(booksReadingCount)) }), _jsx("span", { className: css.statChip, children: t('statBooksFinished').replace('{n}', String(booksFinishedCount)) }), _jsx("span", { className: css.statChip, children: t('statPassages').replace('{priv}', String(privatePassages.length)).replace('{wb}', String(chineseSummary?.workbookPassageTotal ?? 0)) }), chineseSummary && _jsx("span", { className: css.statChip, children: t('statMonthChars').replace('{chars}', String(chineseSummary.monthChars)).replace('{count}', String(chineseSummary.monthCount)) })] })] }), _jsxs("article", { className: css.genreCard, "aria-label": t('genreTitle'), children: [_jsxs("div", { className: css.genreHead, children: [_jsxs("div", { children: [_jsx("strong", { children: t('genreTitle') }), _jsx("div", { children: _jsx("small", { children: t('genreLeastHint').replace('{genre}', t(GENRE_KEYS[leastGenre])) }) })] }), draftTutoring && _jsx(Button, { size: "sm", variant: "outline", onClick: () => draftTutoring(sessionId, buildGenreReadingPrompt(leastGenre, learnerGrade)), children: t('genreGenerateMissing').replace('{genre}', t(GENRE_KEYS[leastGenre])) })] }), _jsx("div", { className: css.genreBars, children: READING_GENRES.map(genre => {
                            const count = genreCounts[genre] ?? 0;
                            const pct = count > 0 ? Math.max(12, Math.round((count / maxGenreCount) * 100)) : 0;
                            return _jsxs("div", { className: css.genreCell, "data-least": genre === leastGenre ? 'true' : 'false', children: [_jsxs("div", { className: css.genreCellHead, children: [_jsx("span", { children: t(GENRE_KEYS[genre]) }), _jsx("strong", { children: count })] }), _jsx("div", { className: css.genreTrack, children: _jsx("span", { style: { width: `${pct}%` } }) })] }, genre);
                        }) })] }), error && _jsxs("div", { className: css.notice, role: "alert", children: [_jsx("span", { children: error }), _jsx(Button, { size: "sm", variant: "outline", onClick: () => void loadList(), children: t('retry') })] }), status && _jsx("div", { className: css.notice, role: "status", children: status }), _jsx("div", { className: css.toolbar, children: _jsx(SegmentedControl, { id: "reading-subtabs", label: t('title'), value: subTab, onChange: next => setSubTab(next), options: [
                        { value: 'shelf', label: t('tabBookshelf') },
                        { value: 'passages', label: t('tabPassages') },
                        { value: 'catalog', label: t('tabCatalog') },
                    ] }) }), subTab === 'shelf' && _jsxs(_Fragment, { children: [_jsxs("details", { className: css.fold, children: [_jsx("summary", { children: t('bookAddSummary') }), _jsxs("div", { className: css.form, children: [_jsxs("div", { className: css.formRow, children: [_jsxs("label", { className: css.field, children: [t('bookTitleLabel'), _jsx("input", { className: css.input, maxLength: 200, placeholder: t('bookTitlePh'), value: bookTitle, onChange: e => setBookTitle(e.target.value) })] }), _jsxs("label", { className: css.field, children: [t('bookAuthorLabel'), _jsx("input", { className: css.input, maxLength: 120, placeholder: t('bookAuthorPh'), value: bookAuthor, onChange: e => setBookAuthor(e.target.value) })] }), _jsxs("label", { className: css.field, children: [t('bookGenreLabel'), _jsx("select", { className: css.select, value: bookGenre, onChange: e => setBookGenre(e.target.value), children: READING_GENRES.map(g => _jsx("option", { value: g, children: t(GENRE_KEYS[g]) }, g)) })] })] }), _jsxs("div", { className: css.formRow, children: [_jsxs("label", { className: css.field, children: [t('bookTotalPagesLabel'), _jsx("input", { className: css.input, type: "number", min: 1, max: 5000, value: bookTotalPages, onChange: e => setBookTotalPages(e.target.value) })] }), _jsxs("label", { className: css.field, children: [t('bookCurrentPageLabel'), _jsx("input", { className: css.input, type: "number", min: 0, max: 5000, value: bookCurrentPage, onChange: e => setBookCurrentPage(e.target.value) })] })] }), _jsx("div", { children: _jsx(Button, { size: "sm", variant: "primary", disabled: busy || !bookTitle.trim(), onClick: () => void handleAddBook(), children: t('bookAddBtn') }) })] })] }), !books.length
                        ? _jsx("div", { className: css.empty, children: t('bookEmpty') })
                        : _jsx("div", { className: css.grid, children: books.map(book => {
                                const pct = Math.min(100, Math.round((book.currentPage / Math.max(1, book.totalPages)) * 100));
                                const draft = pageDrafts[book.id] ?? String(book.currentPage);
                                return _jsxs("article", { className: css.card, children: [_jsxs("div", { className: css.cardHead, children: [_jsxs("div", { children: [_jsx("h3", { children: book.title }), _jsx("div", { className: css.cardMeta, children: [book.author, t(GENRE_KEYS[book.genre])].filter(Boolean).join(' · ') })] }), _jsx("span", { className: `${css.badge} ${book.status === 'finished' ? css.badgeDone : ''}`, children: t(book.status === 'finished' ? 'bookStatusFinished' : 'bookStatusReading') })] }), _jsx("div", { className: css.cardMeta, children: t('bookProgress').replace('{cur}', String(book.currentPage)).replace('{total}', String(book.totalPages)).replace('{pct}', String(pct)) }), _jsx("div", { className: css.progressTrack, role: "progressbar", "aria-label": book.title, "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": pct, children: _jsx("span", { style: { width: `${pct}%` } }) }), _jsxs("div", { className: css.pageInputRow, children: [_jsx(Button, { size: "sm", variant: "outline", disabled: busy || book.currentPage >= book.totalPages, onClick: () => void handleUpdateProgress(book, book.currentPage + 5), children: t('bookPlus5') }), _jsx(Button, { size: "sm", variant: "outline", disabled: busy || book.currentPage >= book.totalPages, onClick: () => void handleUpdateProgress(book, book.currentPage + 10), children: t('bookPlus10') }), _jsx("input", { className: css.pageInput, type: "number", min: 0, max: book.totalPages, "aria-label": t('bookCurrentPageLabel'), value: draft, onChange: e => setPageDrafts(prev => ({ ...prev, [book.id]: e.target.value })) }), _jsx(Button, { size: "sm", variant: "primary", disabled: busy, onClick: () => void handleUpdateProgress(book, Number(draft)), children: t('bookSavePage') })] }), _jsxs("div", { className: css.filters, children: [draftTutoring && _jsx(Button, { size: "sm", variant: "outline", onClick: () => draftTutoring(sessionId, buildBookChatPrompt(book.title, book.genre, learnerGrade, { currentPage: book.currentPage, totalPages: book.totalPages })), children: t('bookChat') }), _jsx(Button, { size: "sm", variant: "ghost", disabled: busy, onClick: () => void handleRemoveBook(book.id), children: t('bookRemove') })] })] }, book.id);
                            }) })] }), subTab === 'passages' && _jsxs(_Fragment, { children: [_jsxs("div", { className: css.importBox, children: [_jsxs("div", { children: [_jsx("strong", { children: t('importTitle') }), _jsx("div", { children: _jsx("small", { children: t('importHelp') }) })] }), _jsxs("div", { className: css.filters, children: [_jsxs("label", { className: css.filters, children: [_jsx("small", { children: t('importGenre') }), _jsx("select", { className: css.select, style: { width: 'auto' }, value: importGenre, onChange: e => setImportGenre(e.target.value), children: READING_GENRES.map(g => _jsx("option", { value: g, children: t(GENRE_KEYS[g]) }, g)) })] }), _jsx("input", { ref: fileInputRef, className: css.fileInput, type: "file", multiple: true, accept: ".md,.markdown,.txt,text/plain,text/markdown", onChange: e => void handleFilesSelected(e) }), _jsx(Button, { size: "sm", variant: "primary", disabled: busy, onClick: () => fileInputRef.current?.click(), children: busy ? t('importImporting') : t('importPickFiles') })] }), _jsxs("details", { className: css.fold, children: [_jsx("summary", { children: t('pasteSummary') }), _jsxs("div", { className: css.form, children: [_jsxs("label", { className: css.field, children: [t('pasteTitle'), _jsx("input", { className: css.input, maxLength: 200, placeholder: t('pasteTitlePh'), value: pasteTitle, onChange: e => setPasteTitle(e.target.value) })] }), _jsxs("label", { className: css.field, children: [t('pasteContent'), _jsx("textarea", { className: css.textarea, maxLength: 20000, placeholder: t('pasteContentPh'), value: pasteContent, onChange: e => setPasteContent(e.target.value) })] }), _jsx("div", { children: _jsx(Button, { size: "sm", variant: "primary", disabled: busy || !pasteTitle.trim() || !pasteContent.trim(), onClick: () => void handlePasteSave(), children: t('pasteSave') }) })] })] })] }), _jsxs("div", { className: css.toolbar, children: [_jsx("div", { className: css.filters, children: ['all', 'private', 'workbook'].map(src => (_jsx(Button, { size: "sm", variant: sourceFilter === src ? 'primary' : 'outline', onClick: () => setSourceFilter(src), children: t(src === 'all' ? 'filterSourceAll' : src === 'private' ? 'filterSourcePrivate' : 'filterSourceWorkbook') }, src))) }), _jsxs("div", { className: css.filters, children: [_jsx(Button, { size: "sm", variant: genreFilter === 'all' ? 'primary' : 'ghost', onClick: () => setGenreFilter('all'), children: t('filterAll') }), READING_GENRES.map(g => (_jsx(Button, { size: "sm", variant: genreFilter === g ? 'primary' : 'ghost', onClick: () => setGenreFilter(g), children: t(GENRE_KEYS[g]) }, g)))] })] }), !filteredPassages.length
                        ? _jsx("div", { className: css.empty, children: t('passagesEmpty') })
                        : _jsx("div", { className: css.grid, children: filteredPassages.map(item => _jsxs("article", { className: css.card, children: [_jsxs("div", { className: css.cardHead, children: [_jsx("h3", { children: item.title }), _jsx("span", { className: `${css.badge} ${item.readCount > 0 ? css.badgeDone : ''}`, children: item.readCount > 0 ? t('passageReadCount').replace('{n}', String(item.readCount)) : t('passageUnread') })] }), _jsxs("div", { className: css.cardMeta, children: [t(GENRE_KEYS[item.genre]), " \u00B7 ", t('passageChars').replace('{n}', String(item.chars)), " \u00B7 ", item.sourceLabel] }), _jsx("p", { className: css.cardExcerpt, children: stripConfirmedChinesePinyin(item.content).replace(/\s+/gu, ' ').slice(0, 90) }), _jsxs("div", { className: css.filters, children: [_jsx(Button, { size: "sm", variant: "primary", onClick: () => { setSelectedPhrase(''); setStatus(''); setError(''); setReader(item); }, children: t('passageOpen') }), item.kind === 'private' && _jsx(Button, { size: "sm", variant: "ghost", disabled: busy, onClick: () => void handleRemovePassage(item.id), children: t('passageRemove') })] })] }, `${item.kind}:${item.id}`)) })] }), subTab === 'catalog' && _jsxs(_Fragment, { children: [_jsxs("div", { children: [_jsx("strong", { children: t('catalogTitle') }), _jsx("div", { className: css.cardMeta, children: t('catalogHelp') })] }), _jsx("div", { className: css.grid, children: recommendations.map(rec => {
                            const added = shelfCatalogIds.has(rec.catalogId) || shelfTitles.has(rec.title.trim().toLowerCase());
                            return _jsxs("article", { className: css.card, children: [_jsxs("div", { className: css.cardHead, children: [_jsxs("div", { children: [_jsx("h3", { children: rec.title }), _jsxs("div", { className: css.cardMeta, children: [rec.author, " \u00B7 ", rec.series] })] }), _jsx("span", { className: css.badge, children: t(GENRE_KEYS[rec.genre]) })] }), _jsx("p", { className: css.cardExcerpt, children: rec.blurb }), _jsxs("div", { className: css.toolbar, children: [_jsx("span", { className: css.cardMeta, children: t('catalogPages').replace('{n}', String(rec.estimatedPages)) }), _jsx(Button, { size: "sm", variant: added ? 'outline' : 'primary', disabled: busy || added, onClick: () => void handleAddCatalogBook(rec), children: added ? t('catalogOnShelf') : t('catalogAdd') })] })] }, rec.catalogId);
                        }) })] })] });
}
//# sourceMappingURL=reading-library.js.map