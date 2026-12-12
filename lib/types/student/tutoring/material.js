import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { workspaceStudyFiles } from "../files/application.js";
import { audioBelongsToLesson } from "../knowledge/audio-schema.js";
import { selectedKnowledgeLesson } from "../knowledge/read.js";
import { knowledgeLinks } from "../knowledge/links.js";
import { mistakeSchema, mistakeLinkKey } from "../mistakes/schema.js";
import { TextbookStore } from "../textbooks/store.js";
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
const chapterLimit = 16000;
const excerpt = (text) => text.length <= chapterLimit ? text : text.slice(0, chapterLimit) + '\n（后续内容省略，请在需要时请学习者提供）';
/** Read the selected revision and supply its source as one native tutoring prompt. */
export async function tutoringMaterial(exec, store, attachments, selection, books) {
    if (selection.kind === 'mistakes') {
        if (new Set(selection.questions.map(row => row.mistakeId)).size !== selection.questions.length)
            throw new Error('请选择不同的错题');
        const links = knowledgeLinks(books.filter(book => book.book.enabled !== false));
        const parts = [{ type: 'text', text: '请加载 openmaic-teach，按下列顺序练习同组错题。一次只展示一道，等我提交实际回答后再提示、补讲和进入下一题。原照片中的答案不是本次作答。全部选题尝试后可给一道同类变式题并等待回答，不提前公布答案，不宣称已掌握。' }];
        for (const [index, item] of selection.questions.entries()) {
            const row = store.mistakes.row('question/' + item.mistakeId);
            if (row?.revision !== item.revision)
                throw new Error('错题已更新，请重新选择');
            const question = mistakeSchema.parse(row.value);
            if (!question.links.some(link => link.bookId === selection.group.bookId && link.lessonId === selection.group.lessonId && (!selection.group.conceptId || link.conceptId === selection.group.conceptId) && links.some(current => mistakeLinkKey(current) === mistakeLinkKey(link))))
                throw new Error('教材关联已变化，请重新核对后练习');
            parts.push({ type: 'text', text: '选题 ' + (index + 1) + ' / ' + selection.questions.length }, ...await tutoringMaterial(exec, store, attachments, { kind: 'mistake', ...item }, books));
        }
        if (selection.questions.some(item => store.mistakes.row('question/' + item.mistakeId)?.revision !== item.revision))
            throw new Error('错题已更新，请重新选择');
        const images = parts.filter(part => part.type === 'image');
        if (images.length > attachments.imageLimits.maxImagesPerMessage || images.reduce((bytes, part) => bytes + (part.type === 'image' && 'data' in part ? Buffer.byteLength(part.data, 'base64') : 0), 0) > attachments.imageLimits.maxMessageImageBytes)
            throw new Error('选题原图超出单次附件限制，请减少题目后重试');
        return parts;
    }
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
    if (selection.kind === 'vocabulary') {
        const { book, lesson } = selectedKnowledgeLesson(books, selection, { allowSupplemental: true });
        if (book.enabled === false)
            throw new Error('这本课本已停用，请选择当前课本');
        const entries = store.vocabulary.byIds(JSON.stringify(store.courseOwner()), selection.entryIds);
        if (entries.length !== selection.entryIds.length || new Set(selection.entryIds).size !== selection.entryIds.length)
            throw new Error('生词已更新，请刷新后重新选择');
        if (entries.some(entry => !entry.sources.some(source => source.bookId === book.id && source.lessonId === lesson.id)))
            throw new Error('所选生词不属于当前课文');
        const lines = entries.map(entry => `- ${entry.term}${entry.reading ? ` [${entry.reading}]` : ''}${entry.meaning ? `：${entry.meaning}` : '：释义待补充；请先让我回忆或猜测，不要直接给出答案'}`);
        return [text(`请用以下生词带我复习。一次只问一个词，先听音或看义，等我实际回答后再给最小提示或讲解；最后换一个词检验。不要一次列出全部答案，不宣称已掌握。\n\n来源：${book.title} · ${lesson.title}\n\n${lines.join('\n')}`)];
    }
    const { book, lesson, pages } = selectedKnowledgeLesson(books, selection, { allowSupplemental: selection.kind !== 'passage' && selection.kind !== 'roleplay' });
    if (book.enabled === false)
        throw new Error('这本课本已停用，请选择当前课本');
    if (selection.kind === 'roleplay' && book.subject !== 'english')
        throw new Error('英语角色对话仅支持英语课本');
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
        if ((selection.kind === 'passage' || selection.kind === 'roleplay') && page.content.assets.length) {
            const original = await files.read(page.original, signal, 20 * 1024 * 1024);
            if (digest(original) !== page.sha256)
                throw new Error('课文原图已更新，请刷新后重新选择');
            await addImage(`page-${page.position}.jpg`, sharp(original, { limitInputPixels: 60_000_000 }).rotate());
        }
    }
    const body = `# ${book.title} · ${lesson.title}\n\n${excerpt(markdown.join('\n\n'))}`;
    if (selection.kind === 'passage' && selection.practice) {
        const concept = books.find(item => item.book.id === book.id).index.concepts.find(item => item.id === selection.practice.conceptId && item.sources.some(source => source.lessonId === lesson.id));
        if (selection.practice.conceptId && !concept)
            throw new Error('知识点已变化，请刷新学习档案');
        return [text('请根据以下材料给我一道新的独立练习，先不提示答案，等我实际作答后再反馈。不要把阅读或讲解当成掌握。' + (concept ? '\n本次目标：' + concept.name + '（' + concept.id + '）' : '') + '\n\n' + body), ...images];
    }
    if (selection.kind === 'passage')
        return [text(`请带我学这篇课文。首轮用 openmaic_render 给出一个基于原文的小问题和可提交的作答控件，等我回答后再继续，不先讲完全文。\n\n${body}`), ...images];
    if (selection.kind === 'roleplay')
        return [text('请加载 openmaic-teach，围绕本课对话（Talking time / Story time 或课文句型）与孩子进行英语角色对话（Role-Play）。伴学伙伴扮演角色 A，每次只说一句简短英文台词，引导孩子朗读或输入角色 B 的回应。每轮配合 openmaic_render 展示角色对话卡片，提供显示/隐藏原文提示控件，并鼓励录音或文字作答。等孩子实际提交回应后再温和反馈并进入下一轮。' + (selection.mode === 'script' ? '看原文模式：每轮可提供简短参考句或关键词提示。' : '隐藏原文模式：先不直接展示参考台词，鼓励凭记忆回应；卡住时再给最小提示。') + '只有孩子实际提交的回答才计为练习证据，不把阅读或讲解计为掌握，绝不虚构发音评分。\n\n' + body), ...images];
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