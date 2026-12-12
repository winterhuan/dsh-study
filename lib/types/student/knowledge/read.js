import { createHash } from 'node:crypto';
import { lstat } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import { TextbookStore } from "../textbooks/store.js";
import { adjudicationReceiptSchema, TextbookError, textbookId } from "../textbooks/schema.js";
import { knowledgeIndexSchema } from "./schema.js";
const contentHashCache = new Map();
const MAX_CONTENT_HASH_CACHE = 4096;
async function safeFileStat(workspace, relativePath) {
    if (!relativePath || relativePath.startsWith('/') || relativePath.includes('\\'))
        return undefined;
    const parts = relativePath.split('/');
    if (parts.some(part => !part || part === '.' || part === '..'))
        return undefined;
    let current = workspace;
    for (const part of parts) {
        current = join(current, part);
        const info = await lstat(current).catch(() => undefined);
        if (!info || info.isSymbolicLink())
            return undefined;
    }
    const finalInfo = await lstat(current).catch(() => undefined);
    return finalInfo?.isFile() && !finalInfo.isSymbolicLink() ? finalInfo : undefined;
}
async function pageContentSha256(workspace, store, relativePath) {
    const key = `${workspace}\0${relativePath}`;
    const info = await safeFileStat(workspace, relativePath);
    if (info) {
        const hit = contentHashCache.get(key);
        if (hit && hit.ino === info.ino && hit.mtimeMs === info.mtimeMs && hit.ctimeMs === info.ctimeMs && hit.size === info.size)
            return hit.sha256;
    }
    const sha256 = createHash('sha256').update(await store.bytes(relativePath)).digest('hex');
    if (info) {
        contentHashCache.delete(key);
        contentHashCache.set(key, { ino: info.ino, mtimeMs: info.mtimeMs, ctimeMs: info.ctimeMs, size: info.size, sha256 });
        if (contentHashCache.size > MAX_CONTENT_HASH_CACHE) {
            const oldest = contentHashCache.keys().next().value;
            if (oldest !== undefined)
                contentHashCache.delete(oldest);
        }
    }
    return sha256;
}
/** Resolve an explicit lesson against a current reviewed index and confirmed pages.
 * @param books - Independently read catalog.
 * @param selection - Observed book, lesson and index fingerprint.
 * @param options - Allow a supplementary lesson for listening or vocabulary practice.
 * @returns Exact lesson sources; throws when the selection needs refreshing or proofreading.
 */
export function selectedKnowledgeLesson(books, selection, options = {}) {
    const { book, lessons } = selectedGenerationScope(books, { ...selection, target: { lessonId: selection.lessonId } }, options);
    const lesson = lessons[0];
    if (lesson.pageIds.some(id => !book.pages.some(page => page.id === id && page.status === 'confirmed' && page.hasContent)))
        throw new TextbookError('conflict', '本课还有待校对页面，请先核对原页');
    return { book: book.book, lesson, indexSha256: selection.indexSha256, pages: lesson.pageIds.map(id => book.index.pages.find(page => page.id === id)), concepts: book.index.concepts.filter(concept => concept.sources.some(source => source.lessonId === lesson.id)) };
}
/** Resolve the selected chapter or unit against the exact directory shown by the library. */
export function selectedGenerationScope(books, selection, options = {}) {
    const book = books.find(item => item.book.id === selection.bookId);
    const { target } = selection;
    const lessons = book?.index?.lessons.filter(item => (options.allowSupplemental === true || !item.supplemental) && ('unit' in target ? item.unit === target.unit : item.id === target.lessonId));
    if (!book || book.indexState !== 'current' || book.index?.review.candidateSha256 !== selection.indexSha256 || !lessons?.length)
        throw new TextbookError('conflict', '课文目录已改变或尚未审核，请刷新后重新选择');
    if (!selection.pageIds)
        return { book, lessons };
    const selected = new Set(selection.pageIds);
    if (selected.size !== selection.pageIds.length || selection.pageIds.some(id => !lessons.some(lesson => lesson.pageIds.includes(id))))
        throw new TextbookError('conflict', '所选页不属于当前教材范围');
    return { book, lessons: lessons.map(lesson => ({ ...lesson, pageIds: lesson.pageIds.filter(id => selected.has(id)) })).filter(lesson => lesson.pageIds.length) };
}
/** Read navigation or one exact page revision without activating a tutor or changing records. */
export async function readKnowledge(workspace, files, request, signal) {
    if (request.kind === 'audio')
        throw new TextbookError('unavailable', '请通过知识库读取已收录音频');
    const store = new TextbookStore(workspace, files, signal);
    signal.throwIfAborted();
    if (request.kind === 'catalog') {
        const books = await Promise.all((await store.books()).map(async (book) => {
            signal.throwIfAborted();
            const pages = (await store.pages(book.id)).filter(page => !page.excluded);
            const entry = { book, pages: pages.map(page => ({ id: page.id, position: page.position, printedPage: page.printedPage, revision: page.revision, status: page.status, hasContent: !!page.content })), index: null, indexState: 'missing' };
            const path = `.study/textbooks/${book.id}/knowledge.json`;
            try {
                await Promise.all(pages.map(async (page) => {
                    if (page.content)
                        entry.pages.find(item => item.id === page.id).contentSha256 = await pageContentSha256(workspace, store, page.content.path);
                }));
                if (await files.stat(path, signal)) {
                    const index = knowledgeIndexSchema.parse(JSON.parse(Buffer.from(await files.read(path, signal, 2 * 1024 * 1024)).toString('utf8')));
                    if (index.bookId !== book.id)
                        throw new TextbookError('invalid', '知识目录不属于当前课本');
                    const hash = (text) => createHash('sha256').update(text).digest('hex');
                    if (index.review.candidateSha256 !== hash(JSON.stringify({ bookId: index.bookId, pages: index.pages, lessons: index.lessons, concepts: index.concepts })))
                        throw new TextbookError('invalid', '知识目录与审核记录不一致，请重新审核');
                    const pagesById = new Map(pages.map(page => [page.id, page]));
                    const catalogPages = new Map(entry.pages.map(page => [page.id, page]));
                    const current = index.pages.length === pages.length && index.pages.every(source => {
                        const page = pagesById.get(source.id);
                        return !!page && page.sha256 === source.sha256 && (page.content?.path ?? '') === source.contentPath && page.position === source.position && (catalogPages.get(source.id)?.contentSha256 ?? hash('')) === source.contentSha256;
                    });
                    entry.index = index;
                    for (const id of current ? index.review.adjudications ?? [] : []) {
                        const saved = await store.record(`.study/textbooks/${book.id}/reviews/${id}.independent.json`, value => z.object({ receipt: adjudicationReceiptSchema }).parse(value).receipt);
                        const receipt = saved.value, source = index.pages.find(page => page.id === receipt?.pageId);
                        if (!receipt || receipt.id !== id || !index.review.requests.includes(receipt.requestId) || source?.sha256 !== receipt.photoSha256 || source.contentSha256 !== receipt.contentSha256 || receipt.result.checks.some(item => item.verdict !== 'accepted'))
                            throw new TextbookError('invalid', '独立复核证据缺失或与当前来源不符，请重新审核');
                    }
                    entry.indexState = current ? (index.review.uncontestedMinimumScore ?? index.review.minimumScore) >= index.review.threshold ? 'current' : 'unreviewed' : 'stale';
                }
            }
            catch (error) {
                signal.throwIfAborted();
                entry.indexState = 'invalid';
                entry.error = error instanceof TextbookError ? error.message : '知识目录无法读取，请重新生成目录';
            }
            return entry;
        }));
        return { kind: 'catalog', books };
    }
    const page = await store.page(textbookId.parse(request.bookId), textbookId.parse(request.pageId));
    if (page.excluded || page.revision !== request.revision)
        throw new TextbookError('conflict', '课页已更新，请刷新知识库');
    if (request.kind === 'page')
        return { kind: 'page', page, markdown: page.content ? (await store.bytes(page.content.path)).toString('utf8') : '' };
    const path = request.image === 'original' ? page.original : page.content?.assets[request.index]?.path;
    if (!path || !Number.isSafeInteger(request.index) || request.index < 0)
        throw new TextbookError('missing', '课页图片不存在');
    const bytes = await store.bytes(path);
    if (request.image === 'original' && createHash('sha256').update(bytes).digest('hex') !== page.sha256)
        throw new TextbookError('conflict', '原页图片与课本记录不一致，请重新导入并审核');
    return { kind: 'image', data: bytes.toString('base64'), mediaType: request.image === 'original' ? page.mediaType : 'image/png' };
}
//# sourceMappingURL=read.js.map