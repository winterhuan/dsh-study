/** Zero-LLM deterministic preparation of local practice items, listening audio and recitation segments. */
import { createHash } from 'node:crypto';
import { RemoteError } from '@deepseek-ai/dsh-typert-protocol';
import { workspaceStudyFiles } from "../files/application.js";
import { audioBelongsToLesson } from "../knowledge/audio-schema.js";
import { selectedKnowledgeLesson } from "../knowledge/read.js";
import { knowledgeLinks } from "../knowledge/links.js";
import { mistakeLinkKey, mistakeSchema } from "../mistakes/schema.js";
import { lessonSource } from "../notebooks/sources.js";
import { TextbookStore } from "../textbooks/store.js";
import { splitChinesePassages, splitEnglishPassages } from "../tutoring/recitation.js";
import { buildChineseWordHints, buildEnglishWordHints, buildMathHints, classifyMistakeCheck, } from "./evaluate.js";
import { supportsLocalPractice } from "./schema.js";
export { supportsLocalPractice };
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
    if (selection.kind === 'vocabulary') {
        const { book, lesson } = selectedKnowledgeLesson(books, selection, { allowSupplemental: true });
        if (book.enabled === false)
            throw new RemoteError('gateway/bad-request', '这本课本已停用，请选择当前课本', {});
        const entries = store.vocabulary.byIds(ownerKey, selection.entryIds);
        if (entries.length !== selection.entryIds.length || new Set(selection.entryIds).size !== selection.entryIds.length) {
            throw new RemoteError('gateway/bad-request', '生词已更新，请刷新后重新选择', {});
        }
        if (entries.some(entry => !lessonSource(books, 'english', entry.sources, selection))) {
            throw new RemoteError('gateway/bad-request', '所选生词不属于当前课文', {});
        }
        const items = entries.map(entry => {
            const sentence = lessonSource(books, 'english', entry.sources, selection)?.sentence;
            const { hints, phonics } = buildEnglishWordHints(entry.term, sentence);
            const isSpell = selection.mode === 'spell';
            const maskedSentence = sentence
                ? sentence.replace(new RegExp(entry.term.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&'), 'giu'), '______')
                : undefined;
            return {
                id: `vocab-${entry.id}`,
                targetId: entry.id,
                prompt: isSpell
                    ? (entry.meaning ? `看中文拼写英文：${entry.meaning}` : (maskedSentence ? `根据语境拼写缺少的单词：${maskedSentence}` : '听读音拼写这个英语单词'))
                    : (entry.meaning ? `听音辨词并拼写：${entry.meaning}` : '先听读音，再拼写或认读这个单词'),
                ...(entry.reading ? { subtitle: `[${entry.reading}]` } : {}),
                ...(maskedSentence ? { contextSentence: maskedSentence } : {}),
                speakText: entry.term,
                speakLanguage: 'en',
                checkKind: 'english-spell',
                acceptedAnswers: [entry.term],
                displayAnswer: entry.term + (entry.meaning ? `（${entry.meaning}）` : ''),
                hints,
                ...(phonics.length ? { phonicsHint: phonics } : {}),
                escalationSelection: { ...selection, entryIds: [entry.id] },
            };
        });
        return { kind: 'items', title: `生词复习 · ${lesson.title}`, subject: 'english', selection, ...(learnerGrade ? { learnerGrade } : {}), items };
    }
    if (selection.kind === 'chinese-wordbook') {
        const { book, lesson } = selectedKnowledgeLesson(books, selection, { allowSupplemental: true });
        if (book.enabled === false)
            throw new RemoteError('gateway/bad-request', '这本课本已停用，请选择当前课本', {});
        if (book.subject !== 'chinese')
            throw new RemoteError('gateway/bad-request', '语文字词复习仅支持语文课本', {});
        const entries = store.chineseWordbook.byIds(ownerKey, selection.entryIds);
        if (entries.length !== selection.entryIds.length || new Set(selection.entryIds).size !== selection.entryIds.length) {
            throw new RemoteError('gateway/bad-request', '语文字词已更新，请刷新后重新选择', {});
        }
        if (entries.some(entry => !lessonSource(books, 'chinese', entry.sources, selection))) {
            throw new RemoteError('gateway/bad-request', '所选字词不属于当前课文', {});
        }
        const categoryNames = { 'char-read': '会认字', 'char-write': '会写字', word: '词语', polyphone: '多音字', sentence: '好句名言' };
        const items = entries.map(entry => {
            const sentence = lessonSource(books, 'chinese', entry.sources, selection)?.sentence;
            const hints = buildChineseWordHints(entry.term, entry.pinyin, entry.meaning, sentence);
            const isDictate = selection.mode === 'dictate';
            const maskedSentence = sentence
                ? sentence.replace(new RegExp(entry.term.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&'), 'gu'), '（　）'.repeat(Math.min(4, Math.max(1, entry.term.length))))
                : undefined;
            return {
                id: `zhword-${entry.id}`,
                targetId: entry.id,
                prompt: isDictate
                    ? (maskedSentence ? `听写词语（语境：${maskedSentence}）` : (entry.meaning ? `听写词语（释义：${entry.meaning}）` : `听语音写下这个${categoryNames[entry.category]}`))
                    : `认读与辨析 [${categoryNames[entry.category]}]：${entry.term}`,
                ...(entry.pinyin && !isDictate ? { subtitle: entry.pinyin } : {}),
                ...(maskedSentence && isDictate ? { contextSentence: maskedSentence } : sentence && !isDictate ? { contextSentence: sentence } : {}),
                speakText: sentence ? `${entry.term}。${sentence}` : entry.term,
                speakLanguage: 'zh',
                checkKind: isDictate ? 'chinese-dictate' : 'self-check',
                ...(isDictate ? { acceptedAnswers: [entry.term] } : {}),
                displayAnswer: [entry.term, entry.pinyin ? `（${entry.pinyin}）` : '', entry.meaning ? `：${entry.meaning}` : ''].join(''),
                hints,
                typingNotice: isDictate,
                escalationSelection: { ...selection, entryIds: [entry.id] },
            };
        });
        return { kind: 'items', title: `语文字词复习 · ${lesson.title}`, subject: 'chinese', selection, ...(learnerGrade ? { learnerGrade } : {}), items };
    }
    if (selection.kind === 'math-notebook') {
        const { book, lesson } = selectedKnowledgeLesson(books, selection, { allowSupplemental: true });
        if (book.enabled === false)
            throw new RemoteError('gateway/bad-request', '这本课本已停用，请选择当前课本', {});
        if (book.subject !== 'math')
            throw new RemoteError('gateway/bad-request', '数学公式与方法本复习仅支持数学课本', {});
        const entries = store.mathNotebook.byIds(ownerKey, selection.entryIds);
        if (entries.length !== selection.entryIds.length || new Set(selection.entryIds).size !== selection.entryIds.length) {
            throw new RemoteError('gateway/bad-request', '数学条目已更新，请刷新后重新选择', {});
        }
        if (entries.some(entry => !lessonSource(books, 'math', entry.sources, selection))) {
            throw new RemoteError('gateway/bad-request', '所选数学条目不属于当前课文', {});
        }
        const categoryNames = { formula: '公式与运算律', unit: '单位与进率', method: '算理与解题模型', pitfall: '易错提醒' };
        const items = entries.map(entry => {
            const excerpt = lessonSource(books, 'math', entry.sources, selection)?.excerpt;
            const hints = buildMathHints(entry.title, {
                ...(entry.note ? { note: entry.note } : {}),
                ...(excerpt ? { excerpt } : {}),
                ...(entry.expression ? { expression: entry.expression } : {}),
            });
            const canExprCheck = Boolean(entry.expression.trim() && entry.expression.length <= 48 && !/\n/u.test(entry.expression) && /^[0-9A-Za-z+\-*/=×÷（）()\s./:：]+$/u.test(entry.expression.trim()));
            return {
                id: `mathnote-${entry.id}`,
                targetId: entry.id,
                prompt: `[${categoryNames[entry.category]}] 遮结论自测：${entry.title}`,
                ...(entry.example ? { subtitle: `例题参考：${entry.example}` } : {}),
                ...(excerpt ? { contextSentence: excerpt } : {}),
                checkKind: canExprCheck ? 'math-expr' : 'self-check',
                ...(canExprCheck ? { acceptedAnswers: [entry.expression.trim()] } : {}),
                displayAnswer: [entry.expression, entry.note ? `（${entry.note}）` : ''].filter(Boolean).join(' '),
                hints,
                escalationSelection: { ...selection, entryIds: [entry.id] },
            };
        });
        return { kind: 'items', title: `数学方法本复习 · ${lesson.title}`, subject: 'math', selection, ...(learnerGrade ? { learnerGrade } : {}), items };
    }
    if (selection.kind === 'mistake' || selection.kind === 'mistakes') {
        const entries = selection.kind === 'mistake'
            ? [{ mistakeId: selection.mistakeId, revision: selection.revision }]
            : selection.questions;
        if (new Set(entries.map(item => item.mistakeId)).size !== entries.length) {
            throw new RemoteError('gateway/bad-request', '请选择不同的错题', {});
        }
        const links = selection.kind === 'mistakes' ? knowledgeLinks(books.filter(book => book.book.enabled !== false)) : [];
        let detectedSubject = 'other';
        const items = [];
        for (const entry of entries) {
            const row = store.mistakes.row('question/' + entry.mistakeId);
            if (!row || row.revision !== entry.revision)
                throw new RemoteError('gateway/bad-request', '错题已更新，请刷新后重新选择', {});
            const question = mistakeSchema.parse(row.value);
            if (!question.confirmed)
                throw new RemoteError('gateway/bad-request', '请先核对原题再开始练习', {});
            if (selection.kind === 'mistakes' && !question.links.some(link => link.bookId === selection.group.bookId && link.lessonId === selection.group.lessonId && (!selection.group.conceptId || link.conceptId === selection.group.conceptId) && links.some(current => mistakeLinkKey(current) === mistakeLinkKey(link)))) {
                throw new RemoteError('gateway/bad-request', '教材关联已变化，请重新核对后练习', {});
            }
            const batch = store.mistakes.batch(question.batchId);
            const subject = batch.subject === 'chinese' || batch.subject === 'math' || batch.subject === 'english' ? batch.subject : 'other';
            if (detectedSubject === 'other')
                detectedSubject = subject;
            const { checkKind, acceptedAnswers } = classifyMistakeCheck(question.reference, subject);
            const hints = subject === 'math'
                ? buildMathHints(question.stem, { ...(question.note ? { note: question.note } : {}) })
                : question.note.trim() ? [`复习提示：${question.note.trim().slice(0, 140)}`] : [];
            if (!hints.length && question.errorTags.length) {
                hints.push(`回顾上次易错点：重点检查 ${question.errorTags.join('、')}。`);
            }
            const conceptId = selection.kind === 'mistakes' ? selection.group.conceptId : question.links[0]?.conceptId;
            items.push({
                id: `mistake-${question.id}`,
                targetId: question.id,
                ...(conceptId ? { conceptId } : {}),
                prompt: question.stem,
                subtitle: `${batch.title} · ${question.number || '错题'}`,
                checkKind,
                ...(acceptedAnswers.length ? { acceptedAnswers } : {}),
                ...(question.reference.trim() ? { displayAnswer: question.reference.trim() } : {}),
                hints,
                ...(question.errorTags.length ? { errorTags: question.errorTags } : {}),
                mistakeSource: {
                    batchId: batch.id,
                    mistakeId: question.id,
                    revision: row.revision,
                    regions: question.regions,
                    linkedSummary: question.links.map(link => link.label).join(' · '),
                },
                escalationSelection: { kind: 'mistake', mistakeId: question.id, revision: row.revision },
            });
        }
        const title = selection.kind === 'mistake'
            ? (items[0]?.prompt.slice(0, 80) || '错题重做')
            : `错题专项 · ${items.length} 题`;
        return { kind: 'items', title, subject: detectedSubject, selection, ...(learnerGrade ? { learnerGrade } : {}), items };
    }
    if (selection.kind === 'recitation') {
        const { book, lesson, pages } = selectedKnowledgeLesson(books, selection, { allowSupplemental: false });
        if (book.subject !== 'chinese' && book.subject !== 'english')
            throw new RemoteError('gateway/bad-request', '朗读与背诵卡片仅支持语文和英语课本', {});
        if (book.enabled === false)
            throw new RemoteError('gateway/bad-request', '这本课本已停用，请选择当前课本', {});
        const files = workspaceStudyFiles(exec);
        const textbooks = new TextbookStore(store.workspace, store.files(files));
        const pageTexts = [];
        for (const expected of pages) {
            const page = await textbooks.page(book.id, expected.id);
            if (page.status !== 'confirmed' || page.content?.path !== expected.contentPath || page.sha256 !== expected.sha256) {
                throw new RemoteError('gateway/bad-request', '课文已更新，请刷新后重新选择', {});
            }
            const bytes = await files.read(expected.contentPath, exec.signal, 49152);
            if (createHash('sha256').update(bytes).digest('hex') !== expected.contentSha256) {
                throw new RemoteError('gateway/bad-request', '课文已更新，请刷新后重新选择', {});
            }
            pageTexts.push(Buffer.from(bytes).toString('utf8'));
        }
        const segments = book.subject === 'english' ? splitEnglishPassages(pageTexts) : splitChinesePassages(pageTexts);
        if (!segments.length)
            throw new RemoteError('gateway/bad-request', book.subject === 'english' ? '本课暂无可切分的英语正文句子' : '本课暂无可切分的中文正文段落', {});
        const contentSha256 = createHash('sha256').update(JSON.stringify(pages.map(item => item.contentSha256))).digest('hex');
        if (selection.resumeContentSha256 && selection.resumeContentSha256 !== contentSha256) {
            throw new RemoteError('gateway/bad-request', '背诵内容已更新，请重新选择课文', {});
        }
        return {
            kind: 'recitation',
            title: `朗读与背诵 · ${lesson.title}`,
            subject: book.subject,
            selection,
            ...(learnerGrade ? { learnerGrade } : {}),
            recitation: {
                bookId: book.id,
                lessonId: lesson.id,
                indexSha256: selection.indexSha256,
                contentSha256,
                title: `${book.title} · ${lesson.title}`,
                subject: book.subject,
                segments,
            },
        };
    }
    if (selection.kind === 'audio') {
        const { book, lesson, pages } = selectedKnowledgeLesson(books, selection, { allowSupplemental: true });
        if (book.enabled === false)
            throw new RemoteError('gateway/bad-request', '这本课本已停用，请选择当前课本', {});
        const audio = store.audio.list(book.id).find(item => item.id === selection.audioId && item.sha256 === selection.sha256 && audioBelongsToLesson(item, lesson));
        if (!audio)
            throw new RemoteError('gateway/bad-request', '音频已更新或移除，请刷新后重新选择', {});
        const transcript = store.audio.transcript(audio.id, audio.sha256) ?? null;
        if (selection.resumeRevision !== undefined && selection.resumeRevision !== (transcript?.revision ?? 0)) {
            throw new RemoteError('gateway/bad-request', '分句已更新，请重新选择听读材料', {});
        }
        const bytes = store.audio.bytes(audio);
        const firstPage = pages[0];
        return {
            kind: 'audio',
            title: `${book.title} · ${lesson.title} · ${audio.title}`,
            subject: book.subject === 'chinese' || book.subject === 'math' || book.subject === 'english' ? book.subject : 'other',
            selection,
            ...(learnerGrade ? { learnerGrade } : {}),
            audio: {
                bookId: book.id,
                lessonId: lesson.id,
                indexSha256: selection.indexSha256,
                audioId: audio.id,
                sha256: audio.sha256,
                data: bytes.toString('base64'),
                mediaType: audio.mediaType,
                transcript,
                ...(firstPage ? { lessonPageId: firstPage.id, lessonPageContentSha256: firstPage.contentSha256 } : {}),
            },
        };
    }
    throw new RemoteError('gateway/bad-request', '该学习模式需要通过对话辅导进行', {});
}
//# sourceMappingURL=prepare.js.map