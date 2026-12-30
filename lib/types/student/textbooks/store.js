/** Durable Markdown revisions, original photos and compare-and-swap page records. */
import { createHash, randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { lstat, mkdir, open, realpath, link, unlink, rename } from 'node:fs/promises';
import { z } from 'zod';
import { dirname, join, relative, sep } from 'node:path';
import sharp from 'sharp';
import { fromMarkdown } from 'mdast-util-from-markdown';
import { bookSchema, pageSchema, processingSchema, textbookId, TextbookError } from "./schema.js";
import { organizationKey, organizedPages, validateOrganization } from "./organization.js";
const root = '.study/textbooks';
const maxPhotoBytes = 20 * 1024 * 1024;
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const bookPath = (id) => `${root}/${textbookId.parse(id)}`;
const pagePath = (bookId, pageId) => `${bookPath(bookId)}/pages/${textbookId.parse(pageId)}`;
const replacements = new Set();
/** A workspace-bound store. Metadata writes use the existing DSH filesystem CAS. */
export class TextbookStore {
    workspace;
    files;
    defaultSignal;
    replacing = false;
    constructor(workspace, files, defaultSignal) {
        this.workspace = workspace;
        this.files = files;
        this.defaultSignal = defaultSignal;
    }
    opSignal() { return this.defaultSignal ?? new AbortController().signal; }
    /** Read contained processing metadata together with its CAS observation. */
    async record(path, parse) {
        if (!/^\.study\/textbooks\/[a-zA-Z0-9_./-]+$/u.test(path) || path.split('/').includes('..'))
            throw new TextbookError('invalid', '非法课本记录路径');
        const observed = await this.files.stat(path, this.opSignal());
        return { observed, value: observed ? parse(JSON.parse(Buffer.from(await this.files.read(path, this.opSignal(), 2 * 1024 * 1024)).toString('utf8'))) : undefined };
    }
    /** Publish processing metadata against the exact observed file; stale writers must reread. */
    async saveRecord(path, value, observed) {
        if (!/^\.study\/textbooks\/[a-zA-Z0-9_./-]+$/u.test(path) || path.split('/').includes('..'))
            throw new TextbookError('invalid', '非法课本记录路径');
        if (!this.files.write)
            throw new TextbookError('unavailable', '课本工作区不可写');
        // The review cache trims against compact JSON bytes, not pretty-printed bytes.
        const text = JSON.stringify(value, null, path === '.study/textbooks/.review/ledger.json' ? 0 : 2) + '\n';
        if (Buffer.byteLength(text) > 2 * 1024 * 1024)
            throw new TextbookError('invalid', '课本记录超过 2 MB');
        await this.files.write(path, text, observed ? { kind: 'replaceIfVersion', version: observed.version } : { kind: 'createIfAbsent' }, this.opSignal());
    }
    /** Current processing task, including failures retained across restarts. */
    async processing(bookId) {
        return (await this.record(`${bookPath(bookId)}/processing.json`, processingSchema.parse)).value;
    }
    /** A replaced task cannot publish progress or overwrite its successor. */
    async saveProcessing(job) {
        const path = `${bookPath(job.bookId)}/processing.json`;
        const prior = await this.record(path, processingSchema.parse);
        if (prior.value?.id !== job.id)
            throw new TextbookError('conflict', '课本处理任务已改变');
        await this.saveRecord(path, processingSchema.parse({ ...job, updatedAt: Date.now() }), prior.observed);
    }
    async load(path, parse) {
        const observed = await this.files.stat(path, this.opSignal());
        if (!observed)
            return undefined;
        const bytes = await this.files.read(path, this.opSignal(), 2 * 1024 * 1024);
        return { value: parse(JSON.parse(Buffer.from(bytes).toString('utf8'))), version: observed.version };
    }
    async write(path, value, version) {
        if (!this.files.write)
            throw new TextbookError('unavailable', '课本工作区不可写。');
        try {
            await this.files.write(path, JSON.stringify(value, null, 2) + '\n', version ? { kind: 'replaceIfVersion', version: version.version } : { kind: 'createIfAbsent' }, this.opSignal());
        }
        catch (error) {
            if (error instanceof Error && 'code' in error && ['FS_STALE_VERSION', 'FS_NOT_OBSERVED'].includes(String(error.code)))
                throw new TextbookError('conflict', '内容已更新，请刷新后重试。');
            throw error;
        }
    }
    async updateBook(book, expected) {
        const path = `${bookPath(book.id)}/book.json`;
        const observed = await this.files.stat(path, this.opSignal());
        const current = await this.book(book.id);
        if (!observed || current.revision !== expected)
            throw new TextbookError('conflict', '课本信息已更新，请刷新。');
        await this.write(path, { ...book, revision: expected + 1 }, observed);
        return this.book(book.id);
    }
    /** Read a book without modifying its metadata. */
    async book(id) {
        const record = await this.load(`${bookPath(id)}/book.json`, bookSchema.parse);
        if (!record || record.value.id !== id)
            throw new TextbookError('missing', '课本不存在。');
        return record.value;
    }
    /** Validate page-owned material and recover an interrupted Markdown publish when requested. */
    async validatePage(page, path) {
        const owned = `${pagePath(page.bookId, page.id)}/`;
        for (const material of [...(page.original ? [page.original] : []), ...[page.content, page.candidate].flatMap(content => content ? [content.path, ...content.assets.map(asset => asset.path)] : [])])
            if (!material.startsWith(owned) || material.split('/').includes('..'))
                throw new TextbookError('invalid', '页面引用了不属于它的文件。');
        if (!this.replacing && page.content)
            await this.recover(page.content.path, path);
        return page;
    }
    /** Read a page, verifying its stored ownership matches the requested path. */
    async page(bookId, pageId) {
        const path = `${pagePath(bookId, pageId)}/page.json`;
        const record = await this.load(path, pageSchema.parse);
        if (!record || record.value.id !== pageId || record.value.bookId !== bookId)
            throw new TextbookError('missing', '课本页面不存在。');
        return this.validatePage(record.value, path);
    }
    /** List committed books; temporary/orphaned files are not records. */
    async books() {
        const entries = await this.files.list(root, this.opSignal());
        const books = [];
        for (const entry of entries)
            if (entry.type === 'directory' && textbookId.safeParse(entry.name).success) {
                const record = await this.load(`${bookPath(entry.name)}/book.json`, bookSchema.parse);
                if (record) {
                    if (record.value.id !== entry.name)
                        throw new TextbookError('missing', '课本不存在。');
                    books.push(record.value);
                }
            }
        return books.sort((a, b) => a.title.localeCompare(b.title));
    }
    /** List committed pages in capture order; unnumbered pages have their own positions. */
    async pages(bookId) {
        await this.book(bookId);
        const entries = await this.files.list(`${bookPath(bookId)}/pages`, this.opSignal());
        const pages = await Promise.all(entries.filter(entry => entry.type === 'directory' && textbookId.safeParse(entry.name).success).map(async (entry) => {
            const path = `${pagePath(bookId, entry.name)}/page.json`;
            const record = await this.load(path, pageSchema.parse);
            if (!record)
                return undefined;
            if (record.value.id !== entry.name || record.value.bookId !== bookId)
                throw new TextbookError('missing', '课本页面不存在。');
            return this.validatePage(record.value, path);
        }));
        return pages.filter((page) => !!page).sort((a, b) => a.position - b.position || a.id.localeCompare(b.id));
    }
    /** Resolve only generated textbook paths; reject symlinks before opening binary files. */
    async binaryPath(path, create) {
        if (!path.startsWith(`${root}/`) || path.split('/').some(part => !/^[a-zA-Z0-9_.-]+$/u.test(part) || part === '..' || part === '.'))
            throw new TextbookError('invalid', '非法课本文件路径。');
        const cwd = await realpath(this.workspace);
        const parts = path.split('/');
        let parent = cwd;
        for (const part of parts.slice(0, -1)) {
            parent = join(parent, part);
            if (create) {
                try {
                    await mkdir(parent);
                }
                catch (error) {
                    if (!(error instanceof Error && 'code' in error && error.code === 'EEXIST'))
                        throw error;
                }
            }
            const info = await lstat(parent);
            if (!info.isDirectory() || info.isSymbolicLink())
                throw new TextbookError('invalid', '课本目录不能是符号链接。');
        }
        const local = relative(cwd, await realpath(parent));
        if (local === '..' || local.startsWith(`..${sep}`))
            throw new TextbookError('invalid', '文件超出学习工作区。');
        return join(parent, parts.at(-1));
    }
    /** Publish immutable bytes before updating the metadata pointer; failed writes leave no accepted page. */
    async put(path, bytes) {
        if (bytes.byteLength > maxPhotoBytes)
            throw new TextbookError('invalid', '课本文件不能超过 20 MB，请缩小插图区域后重试。');
        const target = await this.binaryPath(path, true);
        const temp = join(dirname(target), `pending-${randomUUID()}`);
        const file = await open(temp, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600);
        try {
            await file.writeFile(bytes);
            await file.sync();
        }
        finally {
            await file.close();
        }
        try {
            try {
                await link(temp, target);
            }
            catch (error) {
                if (!(error instanceof Error && 'code' in error && error.code === 'EEXIST'))
                    throw error;
                if (hash(await this.bytes(path)) !== hash(bytes))
                    throw new TextbookError('conflict', '文件标识已被不同内容使用。');
            }
        }
        finally {
            await unlink(temp);
        }
    }
    /** Read a bounded original/asset/revision selected from a validated page record. */
    async bytes(path) {
        const file = await open(await this.binaryPath(path, false), constants.O_RDONLY | constants.O_NOFOLLOW);
        try {
            const stat = await file.stat();
            if (!stat.isFile() || stat.size > maxPhotoBytes)
                throw new TextbookError('invalid', '课本文件类型或大小不合法。');
            return await file.readFile();
        }
        finally {
            await file.close();
        }
    }
    /** Update one record with a caller-observed revision and filesystem version. */
    async savePage(page, expected) {
        const path = `${pagePath(page.bookId, page.id)}/page.json`;
        const observed = await this.files.stat(path, this.opSignal());
        const current = await this.page(page.bookId, page.id);
        if (!observed || current.revision !== expected)
            throw new TextbookError('conflict', '页面已有新修订，手机上的修改已保留，请核对后再保存。');
        const next = pageSchema.parse({ ...page, revision: expected + 1, updatedAt: Date.now() });
        await this.write(path, next, observed);
        return next;
    }
    /** Persist bounded organization retries without changing page data. */
    async saveOrganization(book, organization) {
        return this.updateBook({ ...book, organization }, book.revision);
    }
    /** Commit the whole selection atomically; concurrent uploads or edits invalidate the plan. */
    async organize(input, value) {
        if (!this.files.writeBatch)
            throw new TextbookError('unavailable', '自动整理需要支持事务的 Student 记录库');
        const plan = validateOrganization(value, input), current = { book: await this.book(input.book.id), pages: await this.pages(input.book.id) };
        if (current.book.revision !== input.book.revision || organizationKey(current) !== organizationKey(input) || current.pages.some(page => input.pages.find(old => old.id === page.id)?.revision !== page.revision))
            throw new TextbookError('conflict', '整理期间照片或校对内容已改变，将按新内容重新整理');
        const pages = organizedPages(input, plan), retained = pages.filter(page => !page.excluded).length;
        const removed = input.pages.filter(page => !page.excluded).length - retained;
        const issues = [...plan.issues, ...plan.pages.filter(page => page.action === 'uncertain').map(page => page.reason)];
        const organization = { ...input.book.organization, key: organizationKey({ book: input.book, pages }), state: issues.length ? 'needs-correction' : 'ready', message: `已整理 ${retained} 页，排除 ${removed} 张；原图可恢复${issues.length ? `。${issues.join('；')}` : ''}`.slice(0, 2000), retryAt: undefined };
        const book = bookSchema.parse({ ...input.book, confirmedAt: undefined, expectedPages: input.book.expectedPages === input.pages.filter(page => !page.excluded).length ? retained : input.book.expectedPages, revision: input.book.revision + 1, organization });
        const values = [{ path: `${bookPath(book.id)}/book.json`, value: book }, ...pages.map(page => ({ path: `${pagePath(book.id, page.id)}/page.json`, value: pageSchema.parse({ ...page, revision: page.revision + 1, updatedAt: Date.now() }) }))];
        const changes = [];
        for (const item of values) {
            const observed = await this.files.stat(item.path, this.opSignal());
            if (!observed)
                throw new TextbookError('conflict', '整理期间课本记录已改变');
            const latest = item.path.endsWith('/book.json') ? await this.book(book.id) : await this.page(book.id, item.value.id);
            if (latest.revision !== item.value.revision - 1)
                throw new TextbookError('conflict', '整理期间课本记录已改变');
            changes.push({ path: item.path, body: JSON.stringify(item.value), expected: String(observed.version) });
        }
        await this.files.writeBatch(changes, this.opSignal());
    }
    /** Receive original bytes idempotently; decoding precedes durable acceptance. */
    async upload(request, bytes, model) {
        if (request.requestId && !model)
            throw new TextbookError('unavailable', '请先在学习会话中选择支持图片的主模型');
        const book = await this.book(request.bookId);
        if (!bytes.length || bytes.length > maxPhotoBytes)
            throw new TextbookError('invalid', '照片须为 1 字节至 20 MB。');
        const path = pagePath(request.bookId, request.pageId);
        const existing = await this.load(`${path}/page.json`, pageSchema.parse);
        if (existing) {
            if (existing.value.sha256 !== hash(bytes))
                throw new TextbookError('conflict', '页面 ID 已用于其他照片。');
            if (request.requestId && existing.value.status === 'received' && !existing.value.excluded)
                return (await this.command({ action: 'queue', bookId: request.bookId, pageId: request.pageId, revision: existing.value.revision, requestId: request.requestId }, model)).page;
            return existing.value;
        }
        const meta = await sharp(bytes, { limitInputPixels: 60_000_000, failOn: 'error' }).metadata();
        if (!meta.width || !meta.height || !['jpeg', 'png', 'webp'].includes(meta.format ?? '') || (meta.pages ?? 1) !== 1)
            throw new TextbookError('invalid', '只接受单张 JPEG、PNG 或 WebP 照片。');
        const normalized = await sharp(bytes, { limitInputPixels: 60_000_000 }).rotate().png().toBuffer({ resolveWithObject: true });
        const original = `${path}/original.${meta.format === 'jpeg' ? 'jpg' : meta.format}`;
        await this.put(original, bytes);
        const page = { format: 1, id: request.pageId, bookId: request.bookId, position: request.position, printedPage: request.printedPage, sha256: hash(bytes), original, mediaType: `image/${meta.format}`, width: normalized.info.width, height: normalized.info.height, revision: 1, status: request.requestId ? 'queued' : 'received', ...(request.requestId ? { job: { id: request.requestId, model: model } } : {}), updatedAt: Date.now() };
        if (book.confirmedAt !== undefined)
            await this.updateBook({ ...book, confirmedAt: undefined }, book.revision);
        await this.write(`${path}/page.json`, page);
        return this.page(request.bookId, request.pageId);
    }
    /** Save cropped illustrations and a Markdown revision without replacing an existing human edit. */
    async parsed(page, markdown, issues, crops) {
        const current = await this.page(page.bookId, page.id);
        if (current.job?.id !== page.job?.id || current.status !== 'parsing' || current.excluded)
            throw new TextbookError('conflict', '解析任务已被替换。');
        const base = pagePath(page.bookId, page.id);
        const id = randomUUID();
        const normalized = await sharp(await this.bytes(page.original), { limitInputPixels: 60_000_000 }).rotate().png().toBuffer();
        const assets = [];
        for (const [i, crop] of crops.entries()) {
            if (crop.left + crop.width > page.width || crop.top + crop.height > page.height)
                throw new TextbookError('invalid', '插图区域超出页面。');
            const path = `${base}/assets/${id}-${i + 1}.png`;
            await this.put(path, await sharp(normalized).extract(crop).png().toBuffer());
            assets.push({ path, ...crop });
        }
        markdown = markdown.replace(/asset:(\d+)\b/gu, (reference, number) => assets[Number(number) - 1] ? `../assets/${id}-${number}.png` : reference);
        this.validateMarkdown(markdown, assets);
        const correction = !!current.job?.correction && current.content?.source === 'agent' && !current.candidate;
        const content = { path: correction ? current.content.path : current.content ? `${base}/pending/${id}.md` : `${base}/content/current.md`, assets, issues, source: 'agent' };
        if (correction) {
            await this.put(`${base}/content/revision-${current.revision}.md`, await this.bytes(current.content.path));
            return (await this.replacePage(current, { ...current, content, status: 'review', error: undefined }, markdown)).page;
        }
        if (!current.content) {
            try {
                await unlink(await this.binaryPath(content.path, true));
            }
            catch (error) {
                if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT'))
                    throw error;
            }
        }
        await this.put(content.path, Buffer.from(markdown));
        return this.savePage({ ...current, status: 'review', error: undefined, ...(current.content && !correction ? { candidate: content } : { content }) }, current.revision);
    }
    validateMarkdown(markdown, assets) {
        if (!markdown.trim() || Buffer.byteLength(markdown) > 262144)
            throw new TextbookError('invalid', '正文不能为空或超过 256 KB。');
        const allowed = new Set(assets.map(asset => `../assets/${asset.path.split('/').at(-1)}`));
        function validate(node) {
            if (node.type === 'html' || node.type === 'imageReference' || node.type === 'image' && !allowed.has(node.url))
                throw new TextbookError('invalid', '请使用本页已保存的配图，正文不接受 HTML 或外部图片。');
            if ((node.type === 'link' || node.type === 'definition') && !/^https?:\/\//u.test(node.url) && !allowed.has(node.url))
                throw new TextbookError('invalid', '链接只能使用 http(s) 地址或本页配图。');
            if ('children' in node)
                for (const child of node.children)
                    validate(child);
        }
        for (const node of fromMarkdown(markdown).children)
            validate(node);
    }
    /** Apply a bounded user command; provider failures do not block photo admission. */
    async command(command, model) {
        if (command.action === 'list')
            return { books: await this.books() };
        if (command.action === 'create') {
            const path = `${bookPath(command.id)}/book.json`;
            const existing = await this.load(path, bookSchema.parse);
            if (existing) {
                if (existing.value.title !== command.title || existing.value.subject !== command.subject || existing.value.expectedPages !== command.expectedPages || existing.value.grade !== command.grade || existing.value.semester !== command.semester)
                    throw new TextbookError('conflict', '课本 ID 已存在。');
                return { book: existing.value };
            }
            const book = { format: 1, id: command.id, title: command.title, subject: command.subject, ...(command.grade && { grade: command.grade }), ...(command.semester && { semester: command.semester }), expectedPages: command.expectedPages, revision: 1 };
            await this.write(path, book);
            return { book };
        }
        const book = await this.book(command.bookId);
        if (command.action === 'book') {
            const processing = await this.processing(book.id);
            return { book, pages: await this.pages(book.id), ...(processing ? { processing } : {}) };
        }
        if (command.action === 'set-enabled')
            return { book: await this.updateBook({ ...book, enabled: command.enabled }, command.revision) };
        if (command.action === 'process') {
            const path = `${bookPath(book.id)}/processing.json`;
            const prior = await this.record(path, processingSchema.parse);
            if (prior.value?.id === command.requestId)
                return { book, processing: prior.value };
            if (book.organization && ['failed', 'needs-correction'].includes(book.organization.state))
                await this.updateBook({ ...book, organization: undefined }, book.revision);
            const processing = { format: 1, id: command.requestId, bookId: book.id, model, state: 'queued', updatedAt: Date.now(), completedPages: 0, totalPages: 0, retryUncertain: command.retryUncertain };
            await this.saveRecord(path, processing, prior.observed);
            return { book, processing };
        }
        if (command.action === 'configure')
            return { book: await this.updateBook({ ...book, title: command.title, grade: command.grade === undefined ? book.grade : command.grade ?? undefined, semester: command.semester === undefined ? book.semester : command.semester ?? undefined, subject: command.subject ?? book.subject, expectedPages: command.expectedPages, confirmedAt: command.expectedPages === book.expectedPages ? book.confirmedAt : undefined }, command.revision) };
        if (command.action === 'complete') {
            const pages = (await this.pages(book.id)).filter(page => !page.excluded);
            const originals = pages.filter(page => !page.duplicateOf);
            const duplicatesValid = new Set(originals.map(page => page.sha256)).size === originals.length && pages.every(page => !page.duplicateOf || originals.some(original => original.id === page.duplicateOf && original.sha256 === page.sha256));
            if (!book.expectedPages || pages.length !== book.expectedPages || pages.some((page, index) => page.position !== index + 1 || page.status !== 'confirmed' || page.candidate) || !duplicatesValid)
                throw new TextbookError('invalid', '请先确认总页数、补齐缺页、处理重复照片并逐页校对。');
            return { book: await this.updateBook({ ...book, confirmedAt: Date.now() }, command.revision) };
        }
        const page = await this.page(book.id, command.pageId);
        if (command.action === 'page')
            return { page, ...(page.content ? { markdown: (await this.bytes(page.content.path)).toString('utf8') } : {}), ...(page.candidate ? { candidateMarkdown: (await this.bytes(page.candidate.path)).toString('utf8') } : {}) };
        if (command.action === 'queue' && command.requestId && page.job?.id === command.requestId)
            return { page };
        if (command.revision !== page.revision)
            throw new TextbookError('conflict', '页面已更新，请先同步并核对修订。');
        if (book.confirmedAt !== undefined)
            await this.updateBook({ ...book, confirmedAt: undefined }, book.revision);
        if (command.action === 'exclude')
            return { page: await this.savePage({ ...page, excluded: command.excluded, selection: { source: 'manual', reason: command.excluded ? '手动排除' : '手动保留' }, status: page.status === 'parsing' || page.status === 'queued' ? 'received' : page.status }, page.revision) };
        if (command.action === 'duplicate') {
            if (command.duplicateOf) {
                const original = await this.page(book.id, command.duplicateOf);
                if (original.id === page.id || original.excluded || original.duplicateOf || original.sha256 !== page.sha256)
                    throw new TextbookError('invalid', '请选择同一本书中未排除的相同原图页面');
            }
            return { page: await this.savePage({ ...page, duplicateOf: command.duplicateOf ?? undefined, selection: { source: 'manual', reason: '手动指定页面重复关系' } }, page.revision) };
        }
        if (command.action === 'queue') {
            if (page.excluded)
                throw new TextbookError('invalid', '请先恢复此页面，再重新解析。');
            if (page.status === 'queued' || page.status === 'parsing')
                return { page };
            return { page: await this.savePage({ ...page, status: 'queued', job: { id: command.requestId ?? randomUUID(), model }, error: undefined }, page.revision) };
        }
        const previous = command.useCandidate ? page.candidate : page.content;
        if (!previous || !page.content)
            throw new TextbookError('invalid', '页面尚无可校对的解析结果。');
        this.validateMarkdown(command.markdown, previous.assets);
        const content = { ...previous, path: page.content.path, source: 'manual', issues: command.confirm ? [] : previous.issues };
        const next = { ...page, content, candidate: undefined, position: command.position, printedPage: command.printedPage, status: command.confirm ? 'confirmed' : 'review', error: undefined };
        return this.replacePage(page, next, command.markdown);
    }
    async replacePage(page, next, markdown) {
        const content = next.content;
        const target = await this.binaryPath(content.path, true), journal = `${target}.recovery.json`, previousPath = `${target}.previous`, pendingPath = `${target}.pending`;
        if (replacements.has(target))
            throw new TextbookError('conflict', '页面正在保存，请稍后重试。');
        replacements.add(target);
        this.replacing = true;
        try {
            await this.put(`${content.path}.previous`, await this.bytes(content.path));
            const file = await open(pendingPath, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600);
            try {
                await file.writeFile(markdown);
                await file.sync();
            }
            finally {
                await file.close();
            }
            const receipt = await open(journal, 'wx', 0o600);
            try {
                await receipt.writeFile(JSON.stringify({ revision: page.revision + 1, sha256: hash(markdown), previousSha256: hash(await this.bytes(content.path)), content, status: next.status, position: next.position, printedPage: next.printedPage }));
                await receipt.sync();
            }
            finally {
                await receipt.close();
            }
            await rename(pendingPath, target);
            await this.syncDirectory(dirname(target));
            const saved = await this.savePage(next, page.revision);
            return { page: saved, markdown: markdown };
        }
        finally {
            this.replacing = false;
            replacements.delete(target);
            await this.page(page.bookId, page.id).catch(() => undefined);
            for (const path of [previousPath, pendingPath])
                await unlink(path).catch(() => undefined);
        }
    }
    async syncDirectory(path) {
        if (process.platform === 'win32')
            return;
        const directory = await open(path, constants.O_RDONLY);
        try {
            await directory.sync();
        }
        finally {
            await directory.close();
        }
    }
    async recover(relativePath, recordPath) {
        let target;
        try {
            target = await this.binaryPath(relativePath, false);
        }
        catch (error) {
            if (error instanceof Error && 'code' in error && error.code === 'ENOENT')
                return;
            throw error;
        }
        if (replacements.has(target))
            throw new TextbookError('conflict', '页面正在保存，请稍后重试。');
        const journal = `${target}.recovery.json`;
        try {
            await lstat(journal);
        }
        catch (error) {
            if (error instanceof Error && 'code' in error && error.code === 'ENOENT')
                return;
            throw error;
        }
        let bytes;
        try {
            bytes = (await this.bytes(`${relativePath}.recovery.json`)).toString('utf8');
        }
        catch (error) {
            if (error instanceof Error && 'code' in error && error.code === 'ENOENT')
                return;
            throw error;
        }
        const receipt = z.object({ revision: z.number(), sha256: z.string(), previousSha256: z.string().optional(), content: pageSchema.shape.content.unwrap(), status: z.string(), position: z.number(), printedPage: z.string() }).parse(JSON.parse(bytes));
        const record = await this.load(recordPath, pageSchema.parse);
        const committed = record && record.value.revision >= receipt.revision && JSON.stringify(record.value.content) === JSON.stringify(receipt.content) && hash(await this.bytes(relativePath)) === receipt.sha256;
        if (!committed) {
            if (record && record.value.revision >= receipt.revision)
                throw new TextbookError('conflict', '正文恢复与已保存记录不一致，请保留恢复文件并核对。');
            try {
                await this.bytes(`${relativePath}.previous`);
                await rename(`${target}.previous`, target);
            }
            catch (error) {
                if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT') || !receipt.previousSha256 || hash(await this.bytes(relativePath)) !== receipt.previousSha256)
                    throw error;
            }
        }
        else
            await unlink(`${target}.previous`).catch(error => { if (error.code !== 'ENOENT')
                throw error; });
        await this.syncDirectory(dirname(target));
        await unlink(journal);
        await this.syncDirectory(dirname(target));
    }
}
//# sourceMappingURL=store.js.map