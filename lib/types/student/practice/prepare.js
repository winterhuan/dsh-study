import { RemoteError } from '@deepseek-ai/dsh-typert-protocol';
import { audioBelongsToLesson } from "../knowledge/audio-schema.js";
import { selectedKnowledgeLesson } from "../knowledge/read.js";
import { knowledgeLinks } from "../knowledge/links.js";
import { mistakeLinkKey, mistakeSchema } from "../mistakes/schema.js";
import { lessonSource } from "../notebooks/sources.js";
import { loadRecitationLessonPayload, resolveNotebookEntries } from "../tutoring/material.js";
import { buildChineseWordHints, buildEnglishWordHints, buildMathHints, classifyMistakeCheck } from "./evaluate.js";
import { supportsLocalPractice } from "./schema.js";
export { supportsLocalPractice };
const badRequest = (message) => new RemoteError('gateway/bad-request', message, {});
const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
/** Deterministically validate sources and build a zero-wait local practice payload.
 * @param exec - Authorized agent and cancellation signal.
 * @param store - Workspace SQLite store.
 * @param selection - Validated material selection.
 * @param books - Current knowledge catalog.
 * @returns Prepared local practice items, audio or recitation segments.
 */
export async function prepareLocalPractice(exec, store, selection, books) {
    const ownerKey = JSON.stringify(store.courseOwner());
    const learnerGrade = store.learningProfile.read(ownerKey).fields.grade || undefined;
    const gradeProp = learnerGrade ? { learnerGrade } : {};
    if (selection.kind === 'vocabulary') {
        const { lesson, entries } = resolveNotebookEntries(books, selection, {
            subject: 'english', staleMessage: '生词已更新，请刷新后重新选择', mismatchMessage: '所选生词不属于当前课文',
            loadByIds: ids => store.vocabulary.byIds(ownerKey, ids), makeError: badRequest,
        });
        const items = entries.map(entry => {
            const sentence = lessonSource(books, 'english', entry.sources, selection)?.sentence;
            const { hints, phonics } = buildEnglishWordHints(entry.term, sentence);
            const maskedSentence = sentence?.replace(new RegExp(escapeRegex(entry.term), 'giu'), '______');
            return {
                id: `vocab-${entry.id}`, targetId: entry.id,
                prompt: selection.mode === 'spell'
                    ? (entry.meaning ? `看中文拼写英文：${entry.meaning}` : maskedSentence ? `根据语境拼写缺少的单词：${maskedSentence}` : '听读音拼写这个英语单词')
                    : (entry.meaning ? `听音辨词并拼写：${entry.meaning}` : '先听读音，再拼写或认读这个单词'),
                ...(entry.reading ? { subtitle: `[${entry.reading}]` } : {}),
                ...(maskedSentence ? { contextSentence: maskedSentence } : {}),
                speakText: entry.term, speakLanguage: 'en', checkKind: 'english-spell', acceptedAnswers: [entry.term],
                displayAnswer: entry.term + (entry.meaning ? `（${entry.meaning}）` : ''), hints,
                ...(phonics.length ? { phonicsHint: phonics } : {}),
                escalationSelection: { ...selection, entryIds: [entry.id] },
            };
        });
        return { kind: 'items', title: `生词复习 · ${lesson.title}`, subject: 'english', selection, ...gradeProp, items };
    }
    if (selection.kind === 'chinese-wordbook') {
        const { lesson, entries } = resolveNotebookEntries(books, selection, {
            subject: 'chinese', requireSubjectMessage: '语文字词复习仅支持语文课本',
            staleMessage: '语文字词已更新，请刷新后重新选择', mismatchMessage: '所选字词不属于当前课文',
            loadByIds: ids => store.chineseWordbook.byIds(ownerKey, ids), makeError: badRequest,
        });
        const categoryNames = { 'char-read': '会认字', 'char-write': '会写字', word: '词语', polyphone: '多音字', sentence: '好句名言' };
        const items = entries.map(entry => {
            const sentence = lessonSource(books, 'chinese', entry.sources, selection)?.sentence;
            const isDictate = selection.mode === 'dictate';
            const maskedSentence = sentence?.replace(new RegExp(escapeRegex(entry.term), 'gu'), '（　）'.repeat(Math.min(4, Math.max(1, entry.term.length))));
            return {
                id: `zhword-${entry.id}`, targetId: entry.id,
                prompt: isDictate
                    ? (maskedSentence ? `听写词语（语境：${maskedSentence}）` : entry.meaning ? `听写词语（释义：${entry.meaning}）` : `听语音写下这个${categoryNames[entry.category]}`)
                    : `认读与辨析 [${categoryNames[entry.category]}]：${entry.term}`,
                ...(entry.pinyin && !isDictate ? { subtitle: entry.pinyin } : {}),
                ...(maskedSentence && isDictate ? { contextSentence: maskedSentence } : sentence && !isDictate ? { contextSentence: sentence } : {}),
                speakText: sentence ? `${entry.term}。${sentence}` : entry.term, speakLanguage: 'zh',
                checkKind: isDictate ? 'chinese-dictate' : 'self-check', ...(isDictate ? { acceptedAnswers: [entry.term] } : {}),
                displayAnswer: [entry.term, entry.pinyin ? `（${entry.pinyin}）` : '', entry.meaning ? `：${entry.meaning}` : ''].join(''),
                hints: buildChineseWordHints(entry.term, entry.pinyin, entry.meaning, sentence), typingNotice: isDictate,
                escalationSelection: { ...selection, entryIds: [entry.id] },
            };
        });
        return { kind: 'items', title: `语文字词复习 · ${lesson.title}`, subject: 'chinese', selection, ...gradeProp, items };
    }
    if (selection.kind === 'math-notebook') {
        const { lesson, entries } = resolveNotebookEntries(books, selection, {
            subject: 'math', requireSubjectMessage: '数学公式与方法本复习仅支持数学课本',
            staleMessage: '数学条目已更新，请刷新后重新选择', mismatchMessage: '所选数学条目不属于当前课文',
            loadByIds: ids => store.mathNotebook.byIds(ownerKey, ids), makeError: badRequest,
        });
        const categoryNames = { formula: '公式与运算律', unit: '单位与进率', method: '算理与解题模型', pitfall: '易错提醒' };
        const items = entries.map(entry => {
            const excerpt = lessonSource(books, 'math', entry.sources, selection)?.excerpt;
            const canExprCheck = Boolean(entry.expression.trim() && entry.expression.length <= 48 && !/\n/u.test(entry.expression) && /^[0-9A-Za-z+\-*/=×÷（）()\s./:：]+$/u.test(entry.expression.trim()));
            return {
                id: `mathnote-${entry.id}`, targetId: entry.id,
                prompt: `[${categoryNames[entry.category]}] 遮结论自测：${entry.title}`,
                ...(entry.example ? { subtitle: `例题参考：${entry.example}` } : {}),
                ...(excerpt ? { contextSentence: excerpt } : {}),
                checkKind: canExprCheck ? 'math-expr' : 'self-check', ...(canExprCheck ? { acceptedAnswers: [entry.expression.trim()] } : {}),
                displayAnswer: [entry.expression, entry.note ? `（${entry.note}）` : ''].filter(Boolean).join(' '),
                hints: buildMathHints(entry.title, { ...(entry.note ? { note: entry.note } : {}), ...(excerpt ? { excerpt } : {}), ...(entry.expression ? { expression: entry.expression } : {}) }),
                escalationSelection: { ...selection, entryIds: [entry.id] },
            };
        });
        return { kind: 'items', title: `数学方法本复习 · ${lesson.title}`, subject: 'math', selection, ...gradeProp, items };
    }
    if (selection.kind === 'mistake' || selection.kind === 'mistakes') {
        const entries = selection.kind === 'mistake' ? [{ mistakeId: selection.mistakeId, revision: selection.revision }] : selection.questions;
        if (new Set(entries.map(item => item.mistakeId)).size !== entries.length)
            throw badRequest('请选择不同的错题');
        const links = selection.kind === 'mistakes' ? knowledgeLinks(books.filter(book => book.book.enabled !== false)) : [];
        let detectedSubject = 'other';
        const items = [];
        for (const entry of entries) {
            const row = store.mistakes.row('question/' + entry.mistakeId);
            if (!row || row.revision !== entry.revision)
                throw badRequest('错题已更新，请刷新后重新选择');
            const question = mistakeSchema.parse(row.value);
            if (!question.confirmed)
                throw badRequest('请先核对原题再开始练习');
            if (selection.kind === 'mistakes' && !question.links.some(link => link.bookId === selection.group.bookId && link.lessonId === selection.group.lessonId && (!selection.group.conceptId || link.conceptId === selection.group.conceptId) && links.some(current => mistakeLinkKey(current) === mistakeLinkKey(link)))) {
                throw badRequest('教材关联已变化，请重新核对后练习');
            }
            const batch = store.mistakes.batch(question.batchId);
            const subject = batch.subject === 'chinese' || batch.subject === 'math' || batch.subject === 'english' ? batch.subject : 'other';
            if (detectedSubject === 'other')
                detectedSubject = subject;
            const { checkKind, acceptedAnswers } = classifyMistakeCheck(question.reference, subject);
            const hints = subject === 'math'
                ? buildMathHints(question.stem, { ...(question.note ? { note: question.note } : {}) })
                : question.note.trim() ? [`复习提示：${question.note.trim().slice(0, 140)}`] : [];
            if (!hints.length && question.errorTags.length)
                hints.push(`回顾上次易错点：重点检查 ${question.errorTags.join('、')}。`);
            const conceptId = selection.kind === 'mistakes' ? selection.group.conceptId : question.links.find(link => link.conceptId)?.conceptId;
            items.push({
                id: `mistake-${question.id}`, targetId: question.id, ...(conceptId ? { conceptId } : {}),
                prompt: question.stem, subtitle: `${batch.title} · ${question.number || '错题'}`, checkKind,
                ...(acceptedAnswers.length ? { acceptedAnswers } : {}),
                ...(question.reference.trim() ? { displayAnswer: question.reference.trim() } : {}),
                hints, ...(question.errorTags.length ? { errorTags: question.errorTags } : {}),
                mistakeSource: { batchId: batch.id, mistakeId: question.id, revision: row.revision, regions: question.regions, linkedSummary: question.links.map(link => link.label).join(' · ') },
                escalationSelection: { kind: 'mistake', mistakeId: question.id, revision: row.revision },
            });
        }
        const title = selection.kind === 'mistake' ? (items[0]?.prompt.slice(0, 80) || '错题重做') : `错题专项 · ${items.length} 题`;
        return { kind: 'items', title, subject: detectedSubject, selection, ...gradeProp, items };
    }
    if (selection.kind === 'recitation') {
        const { lessonTitle, ...recitation } = await loadRecitationLessonPayload(exec, store, selection, books, badRequest);
        return { kind: 'recitation', title: `朗读与背诵 · ${lessonTitle}`, subject: recitation.subject, selection, ...gradeProp, recitation };
    }
    if (selection.kind === 'audio') {
        const { book, lesson, pages } = selectedKnowledgeLesson(books, selection, { allowSupplemental: true });
        if (book.enabled === false)
            throw badRequest('这本课本已停用，请选择当前课本');
        const audio = store.audio.list(book.id).find(item => item.id === selection.audioId && item.sha256 === selection.sha256 && audioBelongsToLesson(item, lesson));
        if (!audio)
            throw badRequest('音频已更新或移除，请刷新后重新选择');
        const transcript = store.audio.transcript(audio.id, audio.sha256) ?? null;
        if (selection.resumeRevision !== undefined && selection.resumeRevision !== (transcript?.revision ?? 0))
            throw badRequest('分句已更新，请重新选择听读材料');
        const firstPage = pages[0];
        return {
            kind: 'audio', title: `${book.title} · ${lesson.title} · ${audio.title}`,
            subject: book.subject === 'chinese' || book.subject === 'math' || book.subject === 'english' ? book.subject : 'other',
            selection, ...gradeProp,
            audio: {
                bookId: book.id, lessonId: lesson.id, indexSha256: selection.indexSha256, audioId: audio.id, sha256: audio.sha256,
                data: store.audio.bytes(audio).toString('base64'), mediaType: audio.mediaType, transcript,
                ...(firstPage ? { lessonPageId: firstPage.id, lessonPageContentSha256: firstPage.contentSha256 } : {}),
            },
        };
    }
    throw badRequest('该学习模式需要通过对话辅导进行');
}
//# sourceMappingURL=prepare.js.map