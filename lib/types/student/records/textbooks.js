import { closeSync, fsyncSync, linkSync, lstatSync, openSync, readFileSync, realpathSync, unlinkSync } from 'node:fs';
import { lstat, readFile, realpath } from 'node:fs/promises';
import { dirname, join, relative, isAbsolute } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { bookSchema, pageSchema, processingSchema } from "../textbooks/schema.js";
import { knowledgeIndexSchema } from "../knowledge/schema.js";
import { registerFileMetadata } from "../knowledge/audio-tables.js";
import { writeMaterialFile } from "./course-files.js";
import { ensureTextbookMetadata, readBook, readTextbookPage, saveOrganization, savePageMetadata } from "./textbook-metadata.js";
import { clearPublishedCandidates, ensureDirectories, readDirectory, writeDirectory } from "./directory.js";
import { activeIndex, artifactPurpose, ensureTextbookJobs } from "./textbook-jobs.js";
import { ensureReviewLedger, readReviewLedger, REVIEW_LEDGER_PATH, writeReviewLedger } from "./review-ledger.js";
const artifactPath = /^\.study\/textbooks\/([a-zA-Z0-9_-]+)\/(processing\/([a-zA-Z0-9_-]+)|reviews)\/[a-zA-Z0-9_.-]+\.json$/u;
const hash = (value) => createHash('sha256').update(value).digest('hex');
const splitMaterialPath = (path) => {
    const parts = path.split('/');
    if (isAbsolute(path) || parts.some(part => !part || part === '..' || part === '.') || path.includes('\\'))
        throw new Error('Invalid material path.');
    return parts;
};
const assertContainedFile = (root, realTarget, stat) => {
    const local = relative(root, realTarget);
    if (local.startsWith('..') || isAbsolute(local))
        throw new Error('Material is outside the workspace.');
    if (!stat.isFile() || stat.size > 20 * 1024 * 1024)
        throw new Error('Invalid or oversized material file.');
};
/** Read a registered file without following symlinks outside the owning workspace. */
export function materialBytes(workspace, path) {
    const parts = splitMaterialPath(path), root = realpathSync(workspace);
    let target = root;
    for (const part of parts) {
        target = join(target, part);
        if (lstatSync(target).isSymbolicLink())
            throw new Error('Material paths cannot contain symbolic links.');
    }
    assertContainedFile(root, realpathSync(target), lstatSync(target));
    return readFileSync(target);
}
/** Asynchronously read a registered file without blocking the event loop or following symlinks.
 * @param workspace - Owning workspace directory.
 * @param path - Workspace-relative material file path.
 * @returns Contained file bytes up to 20 MB.
 */
export async function materialBytesAsync(workspace, path) {
    const parts = splitMaterialPath(path), root = await realpath(workspace);
    let target = root;
    for (const part of parts) {
        target = join(target, part);
        if ((await lstat(target)).isSymbolicLink())
            throw new Error('Material paths cannot contain symbolic links.');
    }
    assertContainedFile(root, await realpath(target), await lstat(target));
    return readFile(target);
}
/** Publish without overwriting a file that a committed checkpoint may still reference. */
function publishArtifact(workspace, path, bytes) {
    const temporary = `${path}.${randomUUID()}.tmp`;
    writeMaterialFile(workspace, temporary, bytes);
    try {
        const fd = openSync(join(workspace, temporary), 'r+');
        try {
            if (!readFileSync(fd).equals(bytes))
                throw new Error('Incomplete textbook artifact.');
            fsyncSync(fd);
        }
        finally {
            closeSync(fd);
        }
        try {
            linkSync(join(workspace, temporary), join(workspace, path));
        }
        catch (error) {
            if (!(error instanceof Error && 'code' in error && error.code === 'EEXIST'))
                throw error;
            if (!materialBytes(workspace, path).equals(bytes))
                throw new Error('Conflicting textbook artifact.');
        }
    }
    finally {
        unlinkSync(join(workspace, temporary));
    }
    if (process.platform !== 'win32') {
        const directory = openSync(dirname(join(workspace, path)), 'r');
        try {
            fsyncSync(directory);
        }
        finally {
            closeSync(directory);
        }
    }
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
        ensureDirectories(db);
        ensureTextbookMetadata(db);
        ensureTextbookJobs(db, (job, book, path, value) => this.saveArtifact(job, book, path, value));
        ensureReviewLedger(db, () => {
            try {
                return JSON.parse(materialBytes(workspace, REVIEW_LEDGER_PATH).toString('utf8'));
            }
            catch (error) {
                if (error instanceof Error && 'code' in error && error.code === 'ENOENT')
                    return undefined;
                throw error;
            }
        });
    }
    saveArtifact(job, book, path, value) {
        if (artifactPath.exec(path)?.[1] !== book)
            throw new Error('Textbook artifact belongs to another book.');
        const bytes = Buffer.from(JSON.stringify(value)), sha256 = hash(bytes);
        const file = `.study/textbooks/${book}/.artifacts/${sha256}.json`;
        publishArtifact(this.workspace, file, bytes);
        const id = registerFileMetadata(this.db, { path: file, sha256, byteLength: bytes.length, mediaType: 'application/json', createdAt: Date.now() });
        const registered = this.db.prepare(`SELECT 1 FROM files WHERE file_id=? AND relative_path=? AND sha256=?
      AND byte_length=? AND media_type='application/json'`).get(id, file, sha256, bytes.length);
        if (!registered)
            throw new Error('Conflicting textbook artifact metadata.');
        this.db.prepare(`INSERT INTO textbook_job_artifacts(job_id,purpose,path,file_id) VALUES(?,?,?,?)
      ON CONFLICT(job_id,path) DO UPDATE SET purpose=excluded.purpose,file_id=excluded.file_id`).run(job, artifactPurpose(path), path, id);
        this.artifacts.delete(path);
    }
    read(path) {
        if (path === REVIEW_LEDGER_PATH)
            return readReviewLedger(this.db);
        const artifact = artifactPath.exec(path);
        if (artifact) {
            if (this.artifacts.has(path))
                return this.artifacts.get(path);
            const row = this.db.prepare(`SELECT f.relative_path,f.sha256,f.byte_length FROM textbook_job_artifacts a
        JOIN textbook_jobs j USING(job_id) JOIN files f USING(file_id) WHERE a.path=? AND j.book_id=?
        ORDER BY j.created_at DESC,j.rowid DESC LIMIT 1`).get(path, artifact[1]);
            if (!row)
                return undefined;
            const bytes = materialBytes(this.workspace, String(row.relative_path));
            if (bytes.length !== row.byte_length || hash(bytes) !== row.sha256)
                throw new Error('Textbook artifact checksum differs.');
            const value = JSON.parse(bytes.toString('utf8'));
            this.artifacts.set(path, value);
            return value;
        }
        const match = /^\.study\/textbooks\/([^/]+)\/(book|knowledge|processing)\.json$/u.exec(path);
        if (match) {
            if (match[2] === 'book')
                return readBook(this.db, match[1]);
            const book = this.db.prepare('SELECT directory_hash FROM textbooks WHERE book_id=?').get(match[1]);
            if (!book)
                return undefined;
            if (match[2] === 'knowledge')
                return book.directory_hash ? readDirectory(this.db, match[1]) : undefined;
            const job = this.db.prepare(`SELECT request_key,book_id,provider,model,state,session_id,page_position,completed_pages,total_pages,
        source_key,attempts,retry_at,automatic,retry_uncertain,message,updated_at
        FROM textbook_jobs WHERE book_id=? AND kind='index' ORDER BY created_at DESC, rowid DESC LIMIT 1`).get(match[1]);
            if (!job)
                return undefined;
            return processingSchema.parse({
                format: 1, id: String(job.request_key), bookId: String(job.book_id),
                model: { provider: String(job.provider), model: String(job.model) },
                state: job.state, updatedAt: Number(job.updated_at),
                completedPages: Number(job.completed_pages), totalPages: Number(job.total_pages),
                retryUncertain: Boolean(job.retry_uncertain),
                ...(job.session_id !== null ? { sessionId: String(job.session_id) } : {}),
                ...(job.page_position !== null ? { pagePosition: Number(job.page_position) } : {}),
                ...(job.source_key !== null ? { sourceKey: String(job.source_key) } : {}),
                ...(job.message !== null ? { message: String(job.message) } : {}),
                ...(job.automatic !== null ? { automatic: Boolean(job.automatic) } : {}),
                ...(job.attempts !== null ? { attempts: Number(job.attempts) } : {}),
                ...(job.retry_at !== null ? { retryAt: Number(job.retry_at) } : {}),
            });
        }
        const page = /^\.study\/textbooks\/([^/]+)\/pages\/([^/]+)\/page\.json$/u.exec(path);
        if (!page)
            return undefined;
        return readTextbookPage(this.db, page[1], page[2]);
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
        if (path === REVIEW_LEDGER_PATH) {
            writeReviewLedger(this.db, raw);
            return;
        }
        const artifact = artifactPath.exec(path);
        if (artifact) {
            const bookId = artifact[1];
            const job = this.db.prepare(`SELECT job_id,request_key FROM textbook_jobs WHERE book_id=? AND kind='index'
        ORDER BY created_at DESC,rowid DESC LIMIT 1`).get(bookId);
            if (!job || (artifact[3] && job.request_key !== artifact[3]))
                throw new Error('Unknown textbook processing task.');
            this.saveArtifact(String(job.job_id), bookId, path, raw);
            return;
        }
        if (path.endsWith('/book.json')) {
            const book = bookSchema.parse(raw);
            if (path !== `.study/textbooks/${book.id}/book.json`)
                throw new Error('Textbook path and identity differ.');
            const { id, title, subject, expectedPages, revision, enabled, confirmedAt } = book;
            this.db.prepare(`INSERT INTO textbooks(book_id,title,subject_id,expected_pages,row_revision,created_at,enabled,confirmed_at,grade,semester) VALUES(?,?,?,?,?,?,?,?,?,?)
        ON CONFLICT(book_id) DO UPDATE SET title=excluded.title,subject_id=excluded.subject_id,expected_pages=excluded.expected_pages,grade=excluded.grade,semester=excluded.semester,
        row_revision=excluded.row_revision,enabled=excluded.enabled,confirmed_at=excluded.confirmed_at`)
                .run(id, title, subject, expectedPages, revision, Date.now(), enabled === undefined ? null : Number(enabled), confirmedAt ?? null, book.grade ?? null, book.semester ?? null);
            saveOrganization(this.db, book);
            return;
        }
        if (path.endsWith('/page.json')) {
            const page = pageSchema.parse(raw);
            const directory = `.study/textbooks/${page.bookId}/pages/${page.id}/`;
            if (path !== `${directory}page.json`)
                throw new Error('Page path and identity differ.');
            const materials = [...(page.original ? [page.original] : []), ...[page.content, page.candidate].flatMap(content => content ? [content.path, ...content.assets.map(asset => asset.path)] : [])];
            if (materials.some(path => !path.startsWith(directory) || !/^[a-zA-Z0-9_./-]+$/u.test(path) || path.split('/').some(part => !part || part === '.' || part === '..')))
                throw new Error('Page material must belong to its page.');
            const archived = this.db.prepare('SELECT 1 FROM textbook_page_originals WHERE page_id=?').get(page.id);
            if (page.original && !archived && hash(materialBytes(this.workspace, page.original)) !== page.sha256)
                throw new Error('Original photo hash differs.');
            const current = page.content ? this.register(page.content.path, 'text/markdown') : null;
            const confirmed = page.status === 'confirmed' ? page.updatedAt : null;
            const { id, bookId, position, printedPage, revision, excluded, duplicateOf } = page;
            this.db.prepare(`INSERT INTO pages(page_id,book_id,position,printed_page,excluded,duplicate_of,markdown_file_id,confirmed_at,row_revision,created_at,status,updated_at,error)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(page_id) DO UPDATE SET position=excluded.position,printed_page=excluded.printed_page,
        excluded=excluded.excluded,duplicate_of=excluded.duplicate_of,markdown_file_id=excluded.markdown_file_id,confirmed_at=excluded.confirmed_at,
        row_revision=excluded.row_revision,status=excluded.status,updated_at=excluded.updated_at,error=excluded.error`)
                .run(id, bookId, position, printedPage, excluded ? 1 : 0, duplicateOf ?? null, current, confirmed, revision, page.updatedAt, page.status, page.updatedAt, page.error ?? null);
            for (const asset of page.content?.assets ?? [])
                this.register(asset.path, 'image/png');
            savePageMetadata(this.db, page);
            if (page.job && page.sha256) {
                const state = page.excluded || page.status === 'received' ? 'cancelled' : page.status === 'queued' ? 'queued' : page.status === 'parsing' ? 'running' : page.status === 'failed' ? 'failed' : 'succeeded';
                const saved = this.db.prepare(`INSERT INTO textbook_jobs(job_id,book_id,page_id,kind,request_key,input_hash,base_revision,provider,model,state,created_at,updated_at)
          VALUES(?,?,?,'parse',?,?,?,?,?,?,?,?)
          ON CONFLICT(job_id) DO UPDATE SET provider=excluded.provider,model=excluded.model,state=excluded.state,updated_at=max(textbook_jobs.updated_at,excluded.updated_at)
          WHERE textbook_jobs.kind='parse' AND textbook_jobs.page_id=excluded.page_id AND textbook_jobs.input_hash=excluded.input_hash`)
                    .run(`${bookId}:${page.job.id}`, bookId, id, page.job.id, page.sha256, revision, page.job.model.provider, page.job.model.model, state, page.updatedAt, page.updatedAt);
                if (!saved.changes)
                    throw new Error('Textbook request key belongs to another task.');
            }
            return;
        }
        if (path.endsWith('/processing.json')) {
            const job = processingSchema.parse(raw), book = this.db.prepare('SELECT row_revision FROM textbooks WHERE book_id=?').get(job.bookId);
            if (!book || path !== `.study/textbooks/${job.bookId}/processing.json`)
                throw new Error('Unknown processing book.');
            const jobId = `${job.bookId}:${job.id}`;
            const latest = this.db.prepare(`SELECT job_id,created_at FROM textbook_jobs WHERE book_id=? AND kind='index'
        ORDER BY created_at DESC,rowid DESC LIMIT 1`).get(job.bookId);
            if (latest?.job_id !== jobId) {
                if (this.db.prepare('SELECT 1 FROM textbook_jobs WHERE job_id=?').get(jobId))
                    throw new Error('Textbook request key belongs to a different or superseded task.');
                this.db.prepare(`UPDATE textbook_jobs SET state='stale' WHERE book_id=? AND ${activeIndex}`).run(job.bookId);
            }
            const timestamp = Math.max(Number(latest?.created_at ?? 0), job.updatedAt);
            this.db.prepare(`INSERT INTO textbook_jobs(job_id,book_id,kind,request_key,input_hash,base_revision,provider,model,state,
        session_id,page_position,completed_pages,total_pages,source_key,attempts,retry_at,automatic,retry_uncertain,message,created_at,updated_at)
        VALUES(?,?,'index',?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
        ON CONFLICT(job_id) DO UPDATE SET provider=excluded.provider,model=excluded.model,state=excluded.state,
          session_id=excluded.session_id,page_position=excluded.page_position,completed_pages=excluded.completed_pages,
          total_pages=excluded.total_pages,source_key=excluded.source_key,attempts=excluded.attempts,retry_at=excluded.retry_at,
          automatic=excluded.automatic,retry_uncertain=excluded.retry_uncertain,message=excluded.message,updated_at=max(textbook_jobs.updated_at,excluded.updated_at)`)
                .run(jobId, job.bookId, job.id, hash(job.sourceKey ?? job.id), book.row_revision, job.model.provider, job.model.model, job.state, job.sessionId ?? null, job.pagePosition ?? null, job.completedPages, job.totalPages, job.sourceKey ?? null, job.attempts ?? null, job.retryAt ?? null, job.automatic === undefined ? null : Number(job.automatic), Number(job.retryUncertain), job.message ?? null, timestamp, timestamp);
            if (job.state === 'ready' || job.state === 'queued') {
                clearPublishedCandidates(this.db, job.bookId);
                this.clearReadCache();
            }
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
        writeDirectory(this.db, index);
        this.db.prepare('UPDATE textbooks SET directory_revision=directory_revision+1,directory_hash=? WHERE book_id=?').run(index.review.candidateSha256, index.bookId);
    }
}
//# sourceMappingURL=textbooks.js.map