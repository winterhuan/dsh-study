import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { workspaceStudyFiles } from "../files/application.js";
import { audioBelongsToLesson } from "../knowledge/audio-schema.js";
import { selectedKnowledgeLesson } from "../knowledge/read.js";
import { mistakeSchema } from "../mistakes/schema.js";
import { TextbookStore } from "../textbooks/store.js";
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
const chapterLimit = 16000;
const excerpt = (text) => text.length <= chapterLimit ? text : text.slice(0, chapterLimit) + '\n（后续内容省略，请在需要时请学习者提供）';
/** Read the selected revision and supply its source as one native tutoring prompt. */
export async function tutoringMaterial(exec, store, attachments, selection, books) {
    const { signal } = exec;
    const limits = attachments.imageLimits;
    const images = [];
    let imageBytes = 0;
    let omittedImages = false;
    async function addImage(name, source) {
        signal.throwIfAborted();
        if (images.length >= Math.min(8, limits.maxImagesPerMessage)) {
            omittedImages = true;
            return;
        }
        const edge = Math.min(1600, limits.maxImageDimension, Math.floor(Math.sqrt(limits.maxImagePixels)));
        const bytes = await source.resize({ width: edge, height: edge, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 82 }).toBuffer();
        if (bytes.length > limits.maxImageBytes || imageBytes + bytes.length > limits.maxMessageImageBytes) {
            omittedImages = true;
            return;
        }
        imageBytes += bytes.length;
        images.push({ type: 'image', mediaType: 'image/jpeg', data: bytes.toString('base64'), name });
    }
    const text = (body) => ({
        type: 'text',
        text: '请加载 openmaic-teach，在当前对话中辅导我。将附带材料作为参考内容。每次问一个小问题。' +
            (omittedImages ? '部分原图超出附件限制，需要时请我补充。' : '') + '\n\n' + body,
    });
    if (selection.kind === 'mistake') {
        const row = store.mistakes.row('question/' + selection.mistakeId);
        if (row?.revision !== selection.revision)
            throw new Error('原题已更新，请刷新后重新选择');
        const question = mistakeSchema.parse(row.value);
        if (!question.confirmed)
            throw new Error('请先核对原题再开始练习');
        const batch = store.mistakes.batch(question.batchId);
        for (const [index, region] of question.regions.entries()) {
            if (images.length >= Math.min(8, limits.maxImagesPerMessage)) {
                omittedImages = true;
                break;
            }
            const photo = store.mistakes.image(batch.id, region.pageId);
            const page = batch.pages.find(item => item.id === region.pageId);
            const left = Math.min(page.width - 1, Math.floor(region.x * page.width));
            const top = Math.min(page.height - 1, Math.floor(region.y * page.height));
            const right = Math.min(page.width, Math.ceil((region.x + region.width) * page.width));
            const bottom = Math.min(page.height, Math.ceil((region.y + region.height) * page.height));
            const crop = sharp(photo.bytes, { limitInputPixels: 60_000_000 }).rotate()
                .extract({ left, top, width: Math.max(1, right - left), height: Math.max(1, bottom - top) });
            await addImage(`question-${index + 1}.jpg`, crop);
        }
        if (store.mistakes.row(row.key)?.revision !== row.revision)
            throw new Error('原题已更新，请刷新后重新选择');
        const files = workspaceStudyFiles(exec);
        const textbooks = new TextbookStore(store.workspace, store.files(files));
        const linked = [];
        for (const link of question.links.slice(0, 3)) {
            const page = await textbooks.page(link.bookId, link.pageId).catch(() => undefined);
            if (page?.status !== 'confirmed' || !page.content) {
                linked.push(`${link.label}：关联课页不可用，请先核对`);
                continue;
            }
            const bytes = await files.read(page.content.path, signal, 49152);
            if (digest(bytes) !== link.contentSha256) {
                linked.push(`${link.label}：关联正文已更新，请先核对`);
                continue;
            }
            linked.push(`### ${link.label}\n\n${Buffer.from(bytes).toString('utf8')}`);
        }
        return [text(`请带我完成独立重做 → 最小提示 → 课页补讲 → 同类题尝试。首轮用 openmaic_render 展示核对后的题干和可提交的作答控件，需要时按附图重现题图；等我提交真实回答后再提示或解释。一次只问一题，不提前给解答。照片可能带有原作答和批改，请省略这些内容。补讲后出一道同类题，等我再次作答后再反馈；不能仅凭讲解宣称已掌握。\n\n来源：${batch.title} · ${question.number || '选中的题目'}\n\n${question.stem}\n\n补讲参考（等作答后使用）：\n${linked.length ? excerpt(linked.join('\n\n')) : '未关联课页。可说明通用解法，但不要声称来自课本。'}`), ...images];
    }
    const { book, lesson, pages } = selectedKnowledgeLesson(books, selection);
    if (book.enabled === false)
        throw new Error('这本课本已停用，请选择当前课本');
    if (pages.length > 20)
        throw new Error('一次学习最多使用 20 页，请选择更短的课文');
    const files = workspaceStudyFiles(exec);
    const textbooks = new TextbookStore(store.workspace, store.files(files));
    const markdown = [];
    for (const expected of pages) {
        const page = await textbooks.page(book.id, expected.id);
        if (page.status !== 'confirmed' || page.content?.path !== expected.contentPath || page.sha256 !== expected.sha256)
            throw new Error('课文已更新，请刷新后重新选择');
        const bytes = await files.read(expected.contentPath, signal, 49152);
        if (digest(bytes) !== expected.contentSha256)
            throw new Error('课文已更新，请刷新后重新选择');
        markdown.push(`### 第 ${page.printedPage || page.position} 页\n\n${Buffer.from(bytes).toString('utf8')}`);
        if (selection.kind === 'passage' && page.content.assets.length) {
            const original = await files.read(page.original, signal, 20 * 1024 * 1024);
            if (digest(original) !== page.sha256)
                throw new Error('课文原图已更新，请刷新后重新选择');
            await addImage(`page-${page.position}.jpg`, sharp(original, { limitInputPixels: 60_000_000 }).rotate());
        }
    }
    const body = `# ${book.title} · ${lesson.title}\n\n${excerpt(markdown.join('\n\n'))}`;
    if (selection.kind === 'passage')
        return [text(`请带我学这篇课文。首轮用 openmaic_render 给出一个基于原文的小问题和可提交的作答控件，等我回答后再继续，不先讲完全文。\n\n${body}`), ...images];
    const audio = store.audio.list(book.id).find(item => item.id === selection.audioId && item.sha256 === selection.sha256 && audioBelongsToLesson(item, lesson));
    if (!audio)
        throw new Error('音频已更新或移除，请刷新后重新选择');
    const transcript = store.audio.transcript(audio.id, audio.sha256);
    const sentences = transcript?.state === 'reviewed'
        ? excerpt(transcript.segments.map(segment => `${segment.start}–${segment.end}s ${segment.text}`).join('\n'))
        : '';
    const original = await attachments.saveFile({ data: store.audio.bytes(audio), name: audio.filename });
    return [text(`请用这份示范录音带我听读。首轮引导我打开消息上的听读练习，先听一句并填写听到的内容，再跟读录音、回放对照并提交；等实际作答后再反馈和进入下一句。时间只引用下方已经核对的句子，没有时先听整段，不猜测时间。只有能实际读取跟读附件时才评价语音，否则说明限制并让我自听对照，不虚构发音分数。\n\n示范录音：${audio.title}（${audio.duration.toFixed(1)} 秒）\n${audio.description}${sentences ? '\n\n已核对的录音文本与时间\n' + sentences : ''}\n\n${body}`), { type: 'file', attachment: original }];
}
//# sourceMappingURL=material.js.map