import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import { lstat, readFile, realpath } from 'node:fs/promises';
import { join, relative, isAbsolute } from 'node:path';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { bookSchema, pageSchema, processingSchema } from "../textbooks/schema.js";
import { knowledgeIndexSchema } from "../knowledge/schema.js";
const json = JSON.stringify;
const hash = (value) => createHash('sha256').update(value).digest('hex');
const object = (value) => z.record(z.string(), z.json()).parse(JSON.parse(String(value ?? '{}')));
/** Read a registered file without following symlinks outside the owning workspace. */
export function materialBytes(workspace, path) {
    if (isAbsolute(path) || path.split('/').some(part => !part || part === '..' || part === '.') || path.includes('\\'))
        throw new Error('Invalid material path.');
    const root = realpathSync(workspace);
    let target = root;
    for (const part of path.split('/')) {
        target = join(target, part);
        if (lstatSync(target).isSymbolicLink())
            throw new Error('Material paths cannot contain symbolic links.');
    }
    const local = relative(root, realpathSync(target));
    if (local.startsWith('..') || isAbsolute(local))
        throw new Error('Material is outside the workspace.');
    const stat = lstatSync(target);
    if (!stat.isFile() || stat.size > 20 * 1024 * 1024)
        throw new Error('Invalid or oversized material file.');
    return readFileSync(target);
}
/** Asynchronously read a registered file without blocking the event loop or following symlinks.
 * @param workspace - Owning workspace directory.
 * @param path - Workspace-relative material file path.
 * @returns Contained file bytes up to 20 MB.
 */
export async function materialBytesAsync(workspace, path) {
    if (isAbsolute(path) || path.split('/').some(part => !part || part === '..' || part === '.') || path.includes('\\'))
        throw new Error('Invalid material path.');
    const root = await realpath(workspace);
    let target = root;
    for (const part of path.split('/')) {
        target = join(target, part);
        if ((await lstat(target)).isSymbolicLink())
            throw new Error('Material paths cannot contain symbolic links.');
    }
    const local = relative(root, await realpath(target));
    if (local.startsWith('..') || isAbsolute(local))
        throw new Error('Material is outside the workspace.');
    const stat = await lstat(target);
    if (!stat.isFile() || stat.size > 20 * 1024 * 1024)
        throw new Error('Invalid or oversized material file.');
    return readFile(target);
}
/** Project existing textbook transport shapes from their entity tables. */
export class TextbookRecords {
    db;
    workspace;
    artifacts = new Map();
    /** Discard decoded artifacts after the owning database connection observes a change. */
    clearReadCache() { this.artifacts.clear(); }
    constructor(db, workspace) {
        this.db = db;
        this.workspace = workspace;
        db.exec('CREATE TABLE IF NOT EXISTS textbook_review_ledger (singleton INTEGER PRIMARY KEY CHECK(singleton = 1), body TEXT NOT NULL CHECK(json_valid(body))) STRICT');
    }
    read(path) {
        if (path === '.study/textbooks/.review/ledger.json') {
            const row = this.db.prepare('SELECT body FROM textbook_review_ledger WHERE singleton=1').get();
            if (row)
                return JSON.parse(String(row.body));
            // Seamlessly inherit a pre-migration workspace ledger once so prior workspace spend is never lost.
            try {
                return JSON.parse(materialBytes(this.workspace, path).toString('utf8'));
            }
            catch {
                return undefined;
            }
        }
        const artifact = /^\.study\/textbooks\/([^/]+)\/(?:processing|reviews)\/.+\.json$/u.exec(path);
        if (artifact) {
            const bookId = artifact[1];
            let entries = this.artifacts.get(bookId);
            if (!entries) {
                entries = new Map();
                for (const row of this.db.prepare("SELECT artifacts_json FROM textbook_jobs WHERE book_id=? AND artifacts_json<>'{}' ORDER BY created_at DESC").all(bookId)) {
                    for (const [key, value] of Object.entries(JSON.parse(String(row.artifacts_json))))
                        if (!entries.has(key))
                            entries.set(key, value);
                }
                this.artifacts.set(bookId, entries);
            }
            return entries.get(path);
        }
        const match = /^\.study\/textbooks\/([^/]+)\/(book|knowledge|processing)\.json$/u.exec(path);
        if (match) {
            const book = this.db.prepare('SELECT * FROM books WHERE book_id=?').get(match[1]);
            if (!book)
                return undefined;
            if (match[2] === 'book')
                return bookSchema.parse({ ...object(book.metadata_json), format: 1, id: book.book_id, title: book.title, subject: book.subject, expectedPages: book.expected_pages, revision: book.row_revision });
            if (match[2] === 'knowledge')
                return book.index_json ? knowledgeIndexSchema.parse(JSON.parse(String(book.index_json))) : undefined;
            const job = this.db.prepare("SELECT checkpoint_json FROM textbook_jobs WHERE book_id=? AND kind='index' ORDER BY created_at DESC, rowid DESC LIMIT 1").get(match[1]);
            return job ? processingSchema.parse(JSON.parse(String(job.checkpoint_json))) : undefined;
        }
        const page = /^\.study\/textbooks\/([^/]+)\/pages\/([^/]+)\/page\.json$/u.exec(path);
        if (!page)
            return undefined;
        const row = this.db.prepare('SELECT * FROM pages WHERE book_id=? AND page_id=?').get(page[1], page[2]);
        if (!row)
            return undefined;
        const original = this.db.prepare('SELECT * FROM files WHERE file_id=?').get(row.original_file_id);
        return pageSchema.parse({ ...object(row.metadata_json), format: 1, id: row.page_id, bookId: row.book_id, position: row.position, printedPage: row.printed_page, original: original.relative_path, sha256: original.sha256, mediaType: original.media_type, revision: row.row_revision, excluded: !!row.excluded, ...(row.duplicate_of ? { duplicateOf: row.duplicate_of } : {}) });
    }
    register(path, mediaType) {
        const bytes = materialBytes(this.workspace, path), digest = hash(bytes), id = hash(path);
        const prior = this.db.prepare('SELECT * FROM files WHERE file_id=?').get(id);
        if (!prior)
            this.db.prepare('INSERT INTO files VALUES(?,?,?,?,?,?)').run(id, path, digest, bytes.length, mediaType, Date.now());
        else if (prior.sha256 !== digest || prior.byte_length !== bytes.length)
            this.db.prepare('UPDATE files SET sha256=?,byte_length=? WHERE file_id=?').run(digest, bytes.length, id);
        return id;
    }
    write(path, raw) {
        if (path === '.study/textbooks/.review/ledger.json') {
            this.db.prepare('INSERT INTO textbook_review_ledger(singleton,body) VALUES(1,?) ON CONFLICT(singleton) DO UPDATE SET body=excluded.body').run(json(raw));
            return;
        }
        const artifact = /^\.study\/textbooks\/([a-zA-Z0-9_-]+)\/(processing\/([a-zA-Z0-9_-]+)|reviews)\/[a-zA-Z0-9_.-]+\.json$/u.exec(path);
        if (artifact) {
            const job = artifact[3] ? `${artifact[1]}:${artifact[3]}` : this.db.prepare("SELECT job_id FROM textbook_jobs WHERE book_id=? AND kind='index' ORDER BY created_at DESC,rowid DESC LIMIT 1").get(artifact[1])?.job_id;
            if (!job || !this.db.prepare('UPDATE textbook_jobs SET artifacts_json=json_set(artifacts_json,?,json(?)) WHERE job_id=? AND book_id=?').run(`$."${path}"`, json(raw), job, artifact[1]).changes)
                throw new Error('Unknown textbook processing task.');
            return;
        }
        if (path.endsWith('/book.json')) {
            const book = bookSchema.parse(raw);
            if (path !== `.study/textbooks/${book.id}/book.json`)
                throw new Error('Textbook path and identity differ.');
            const { id, title, subject, expectedPages, revision, format: _format, ...metadata } = book;
            this.db.prepare('INSERT INTO books(book_id,title,subject,expected_pages,row_revision,created_at,metadata_json) VALUES(?,?,?,?,?,?,?) ON CONFLICT(book_id) DO UPDATE SET title=excluded.title,subject=excluded.subject,expected_pages=excluded.expected_pages,row_revision=excluded.row_revision,metadata_json=excluded.metadata_json').run(id, title, subject, expectedPages, revision, Date.now(), json(metadata));
            return;
        }
        if (path.endsWith('/page.json')) {
            const page = pageSchema.parse(raw);
            const directory = `.study/textbooks/${page.bookId}/pages/${page.id}/`;
            if (path !== `${directory}page.json`)
                throw new Error('Page path and identity differ.');
            const materials = [page.original, ...[page.content, page.candidate].flatMap(content => content ? [content.path, ...content.assets.map(asset => asset.path)] : [])];
            if (materials.some(path => !path.startsWith(directory) || !/^[a-zA-Z0-9_./-]+$/u.test(path) || path.split('/').some(part => !part || part === '.' || part === '..')))
                throw new Error('Page material must belong to its page.');
            const original = this.register(page.original, page.mediaType);
            if (this.db.prepare('SELECT sha256 FROM files WHERE file_id=?').get(original)?.sha256 !== page.sha256)
                throw new Error('Original photo hash differs.');
            const current = page.content ? this.register(page.content.path, 'text/markdown') : null;
            const confirmed = page.status === 'confirmed' ? page.updatedAt : null;
            const { id, bookId, position, printedPage, original: _original, sha256: _sha, mediaType: _media, revision, excluded, duplicateOf, format: _format, ...metadata } = page;
            this.db.prepare('INSERT INTO pages(page_id,book_id,position,printed_page,original_file_id,excluded,duplicate_of,markdown_file_id,confirmed_at,row_revision,created_at,metadata_json) VALUES(?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(page_id) DO UPDATE SET position=excluded.position,printed_page=excluded.printed_page,excluded=excluded.excluded,duplicate_of=excluded.duplicate_of,markdown_file_id=excluded.markdown_file_id,confirmed_at=excluded.confirmed_at,row_revision=excluded.row_revision,metadata_json=excluded.metadata_json').run(id, bookId, position, printedPage, original, excluded ? 1 : 0, duplicateOf ?? null, current, confirmed, revision, page.updatedAt, json(metadata));
            this.db.prepare('DELETE FROM page_assets WHERE page_id=?').run(id);
            for (const [index, asset] of (page.content?.assets ?? []).entries())
                this.db.prepare('INSERT INTO page_assets VALUES(?,?,?,?)').run(id, index + 1, this.register(asset.path, 'image/png'), json(asset));
            if (page.job) {
                const state = page.excluded || page.status === 'received' ? 'cancelled' : page.status === 'queued' ? 'queued' : page.status === 'parsing' ? 'running' : page.status === 'failed' ? 'failed' : 'succeeded';
                this.db.prepare('INSERT INTO textbook_jobs(job_id,book_id,page_id,kind,request_key,input_hash,base_revision,model_json,state,created_at,updated_at) VALUES(?,?,?,\'parse\',?,?,?,?,?,?,?) ON CONFLICT(job_id) DO UPDATE SET state=excluded.state,updated_at=excluded.updated_at').run(`${bookId}:${page.job.id}`, bookId, id, page.job.id, page.sha256, revision, json(page.job.model), state, page.updatedAt, page.updatedAt);
            }
            return;
        }
        if (path.endsWith('/processing.json')) {
            const job = processingSchema.parse(raw), book = this.db.prepare('SELECT row_revision FROM books WHERE book_id=?').get(job.bookId);
            if (!book || path !== `.study/textbooks/${job.bookId}/processing.json`)
                throw new Error('Unknown processing book.');
            const state = job.state === 'queued' ? 'queued' : ['reviewing', 'generating', 'checking'].includes(job.state) ? 'running' : job.state === 'ready' ? 'succeeded' : job.state === 'uncertain' ? 'uncertain' : 'failed';
            this.db.prepare("UPDATE textbook_jobs SET state='failed' WHERE book_id=? AND kind='index' AND job_id<>? AND state IN ('queued','running')").run(job.bookId, `${job.bookId}:${job.id}`);
            this.db.prepare("INSERT INTO textbook_jobs(job_id,book_id,kind,request_key,input_hash,base_revision,model_json,state,checkpoint_json,created_at,updated_at) VALUES(?,?,'index',?,?,?,?,?,?,?,?) ON CONFLICT(job_id) DO UPDATE SET state=excluded.state,checkpoint_json=excluded.checkpoint_json,updated_at=excluded.updated_at").run(`${job.bookId}:${job.id}`, job.bookId, job.id, hash(job.sourceKey ?? job.id), book.row_revision, json(job.model), state, json(job), job.updatedAt, job.updatedAt);
            return;
        }
        const index = knowledgeIndexSchema.parse(raw);
        if (path !== `.study/textbooks/${index.bookId}/knowledge.json`)
            throw new Error('Unknown directory book.');
        for (const page of index.pages) {
            const stored = this.db.prepare('SELECT files.sha256 FROM pages JOIN files ON files.file_id=pages.markdown_file_id WHERE book_id=? AND page_id=? AND excluded=0').get(index.bookId, page.id);
            if (stored?.sha256 !== page.contentSha256 || hash(materialBytes(this.workspace, page.contentPath)) !== page.contentSha256)
                throw new Error('Directory requires current confirmed Markdown.');
        }
        this.db.prepare('DELETE FROM chapter_pages WHERE book_id=?').run(index.bookId);
        this.db.prepare('UPDATE chapters SET retired_at=? WHERE book_id=?').run(Date.now(), index.bookId);
        for (const [position, chapter] of index.lessons.entries()) {
            const id = `${index.bookId}:${chapter.id}`;
            this.db.prepare('INSERT INTO chapters VALUES(?,?,?,?,?,?,NULL) ON CONFLICT(chapter_id) DO UPDATE SET title=excluded.title,unit_title=excluded.unit_title,position=excluded.position,supplemental=excluded.supplemental,retired_at=NULL').run(id, index.bookId, chapter.title, chapter.unit, position + 1, chapter.supplemental ? 1 : 0);
            for (const [pagePosition, page] of chapter.pageIds.entries())
                this.db.prepare('INSERT INTO chapter_pages VALUES(?,?,?,?)').run(index.bookId, id, page, pagePosition + 1);
        }
        this.db.prepare('UPDATE books SET directory_revision=directory_revision+1,directory_hash=?,index_json=? WHERE book_id=?').run(index.review.candidateSha256, json(index), index.bookId);
    }
}
//# sourceMappingURL=textbooks.js.map