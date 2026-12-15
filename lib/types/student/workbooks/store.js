/** Workbook writes use the same SQLite connection and mistake clock as the knowledge library. */
import { createHash, randomUUID } from 'node:crypto';
import { SessionId } from '@deepseek-ai/dsh-session';
import { captureSchema, mistakeSchema } from "../mistakes/schema.js";
import { workbookPhotoPath } from "../mistakes/store.js";
import { materialBytesAsync } from "../records/textbooks.js";
import { workbookSchema, commandSchema, pageSchema, settled } from "./schema.js";
const hash = (v) => createHash('sha256').update(v).digest('hex');
const stale = () => new Error('练习页已更新，请刷新后重试');
const changed = () => new Error('教材目录已变化，请重新核对课本关联');
function pageLinks(book, page) {
    if (!book.index || page.indexHash !== book.index.review.candidateSha256 || !page.lessons.length || new Set(page.lessons).size !== page.lessons.length)
        throw changed();
    return page.lessons.map(id => {
        const lesson = book.index.lessons.find(l => !l.supplemental && l.id === id);
        const p = lesson && book.pages.find(v => lesson.pageIds.includes(v.id) && v.hasContent && v.status === 'confirmed');
        if (!p?.contentSha256 || !lesson)
            throw changed();
        return { bookId: book.book.id, pageId: p.id, lessonId: id, label: `${book.book.title} · ${p.printedPage || p.position} · ${lesson.title}`.slice(0, 300), contentSha256: p.contentSha256, indexSha256: page.indexHash };
    });
}
function summary(p) {
    const { id, workbookId, number, title, revision, state, lessons, indexHash } = p;
    return { id, workbookId, number, title, revision, state, lessons, indexHash, total: p.questions.length,
        done: settled(p).size, wrong: p.results.filter(r => r.round === p.round && r.question.status === 'wrong').length,
        marked: p.questions.some(q => q.teacher !== 'none'), written: p.questions.filter(q => q.response.trim()).length };
}
/** One store per workspace. Owner keys include both learner and term. */
export class WorkbookStore {
    db;
    mistakes;
    constructor(db, mistakes) {
        this.db = db;
        this.mistakes = mistakes;
        db.exec(`CREATE TABLE IF NOT EXISTS workbooks(id TEXT PRIMARY KEY,owner TEXT NOT NULL,body TEXT NOT NULL CHECK(json_valid(body))) STRICT;
      CREATE TABLE IF NOT EXISTS workbook_pages(id TEXT PRIMARY KEY,workbook TEXT NOT NULL REFERENCES workbooks(id),num INTEGER NOT NULL,rev INTEGER NOT NULL,body TEXT NOT NULL CHECK(json_valid(body)),UNIQUE(workbook,num)) STRICT;`);
    }
    book(owner, id) {
        const row = this.db.prepare('SELECT body FROM workbooks WHERE id=? AND owner=?').get(id, owner);
        if (!row)
            throw new Error('找不到这本练习册');
        return workbookSchema.parse(JSON.parse(String(row.body)));
    }
    pages(owner) {
        return this.db.prepare('SELECT p.body FROM workbook_pages p JOIN workbooks w ON p.workbook=w.id WHERE w.owner=? ORDER BY p.num').all(owner).map(row => pageSchema.parse(JSON.parse(String(row.body))));
    }
    /** Resolve a page only through its owning collection. */
    page(owner, id) {
        const row = this.db.prepare('SELECT p.body FROM workbook_pages p JOIN workbooks w ON p.workbook=w.id WHERE w.owner=? AND p.id=?').get(owner, id);
        if (!row)
            throw new Error('找不到这张练习页');
        return pageSchema.parse(JSON.parse(String(row.body)));
    }
    /** Verify retained originals before display, recognition or mistake publication. */
    async image(page, id) {
        const photo = page.photos.find(p => p.id === id);
        if (!photo)
            throw new Error('这张照片不属于当前练习页');
        const bytes = await materialBytesAsync(this.mistakes.workspace, workbookPhotoPath(id));
        if (hash(bytes) !== photo.sha256)
            throw new Error('练习册照片已变化，请重新拍摄');
        return { bytes, mediaType: photo.mediaType };
    }
    /** Only human-confirmed responses contribute evidence. Unknown dates remain unknown. */
    evidence(owner) {
        return this.pages(owner).flatMap(p => p.results.map((r) => {
            const ref = r.links[0];
            return { id: 'workbook/' + p.id + '/' + r.round + '/' + r.index, sessionId: SessionId(r.sessionId), at: r.at, source: 'workbook',
                title: ref.label, question: r.question.prompt, answer: r.question.response, feedback: r.question.reference,
                hint: 'unknown', assessed: true, outcome: r.question.status === 'correct' ? 'correct' : 'incorrect', recording: false,
                selection: { kind: 'passage', bookId: ref.bookId, lessonId: ref.lessonId, indexSha256: ref.indexSha256 } };
        }));
    }
    save(page, revision) {
        const next = pageSchema.parse({ ...page, revision: revision + 1 });
        const row = this.db.prepare('SELECT id FROM workbook_pages WHERE workbook=? AND num=?').get(next.workbookId, next.number);
        if (row && row.id !== next.id)
            throw new Error('页码已存在，请在原页补拍或更换页码');
        if (!revision)
            this.db.prepare('INSERT INTO workbook_pages VALUES(?,?,?,?,?)').run(next.id, next.workbookId, next.number, 1, JSON.stringify(next));
        else if (!this.db.prepare('UPDATE workbook_pages SET num=?,rev=?,body=? WHERE id=? AND rev=?').run(next.number, next.revision, JSON.stringify(next), next.id, revision).changes)
            throw stale();
        return { page: next };
    }
    /** Late model output must still name the exact unedited source revision. */
    candidate(owner, id, revision, patch) {
        const page = this.page(owner, id);
        if (page.revision !== revision || page.state !== 'photo' || this.book(owner, page.workbookId).archived)
            throw stale();
        const done = settled(page);
        if (page.questions.length) {
            if (page.questions.length !== patch.questions.length || page.questions.some((q, i) => q.number !== patch.questions[i].number))
                throw new Error('题号与原页不符，请核对照片或手动录入');
            patch.questions = page.questions.map((q, i) => done.has(i) ? q : { ...patch.questions[i], prompt: q.prompt, reference: q.reference || patch.questions[i].reference });
            patch.lessons = page.lessons;
            patch.indexHash = page.indexHash;
            patch.title = page.title;
        }
        return this.save({ ...page, ...patch, state: 'edit' }, revision);
    }
    /** Serialize through StudentRecords.run. Recognition runs outside the workspace queue. */
    async command(owner, session, input, books) {
        const c = commandSchema.parse(input);
        if (c.action === 'list')
            return { books: this.db.prepare('SELECT body FROM workbooks WHERE owner=? ORDER BY rowid').all(owner).map(r => workbookSchema.parse(JSON.parse(String(r.body)))), pages: this.pages(owner).map(summary) };
        const current = (id) => {
            const b = books.find(item => item.book.id === id && item.book.enabled !== false && item.indexState === 'current' && item.index);
            if (!b)
                throw changed();
            return b;
        };
        if (c.action === 'create') {
            const value = workbookSchema.parse({ id: c.id, bookId: c.bookId, title: c.title, subject: current(c.bookId).book.subject, archived: false });
            this.db.prepare('INSERT OR IGNORE INTO workbooks VALUES(?,?,?)').run(c.id, owner, JSON.stringify(value));
            if (JSON.stringify(this.book(owner, c.id)) !== JSON.stringify(value))
                throw stale();
            return {};
        }
        const p = 'pageId' in c ? this.page(owner, c.pageId) : undefined;
        const w = this.book(owner, 'workbookId' in c ? c.workbookId : p.workbookId);
        if (c.action === 'archive') {
            this.db.prepare('UPDATE workbooks SET body=? WHERE id=? AND owner=?').run(JSON.stringify({ ...w, archived: c.archived }), w.id, owner);
            return {};
        }
        if (c.action === 'image') {
            const img = await this.image(p, c.photoId);
            return { image: { data: img.bytes.toString('base64'), mediaType: img.mediaType } };
        }
        if (c.action === 'page')
            return { page: p };
        const book = current(w.bookId);
        if (w.archived || book.book.subject !== w.subject)
            throw changed();
        if (c.action === 'upload') {
            const existing = this.db.prepare('SELECT id FROM workbook_pages WHERE workbook=? AND num=?').get(w.id, c.number);
            const bytes = Buffer.from(c.data, 'base64');
            if (existing) {
                const prior = this.page(owner, String(existing.id));
                if (prior.photos[0]?.sha256 === hash(bytes))
                    return { page: prior };
                throw new Error('页码已存在，请在原页补拍或更换页码');
            }
            const photo = await this.mistakes.retainPhoto(randomUUID(), bytes);
            return this.save({ id: randomUUID(), workbookId: w.id, number: c.number, revision: 1, photos: [photo], sourceId: photo.id, lessons: [], indexHash: '', title: '', state: 'photo', questions: [], results: [], round: 0, date: '', submitted: null, archived: false }, 0);
        }
        if (!p || c.revision !== p.revision)
            throw stale();
        const done = settled(p);
        if (c.action === 'append') {
            if (p.state === 'draft' || p.state === 'review' || p.state === 'complete' || p.photos.length >= 40)
                throw new Error('请先处理当前作答或检查照片数量');
            const bytes = Buffer.from(c.data, 'base64');
            const photo = p.photos.find(v => v.sha256 === hash(bytes)) ?? await this.mistakes.retainPhoto(randomUUID(), bytes);
            if (!p.photos.includes(photo))
                p.photos.push(photo);
            if (c.role === 'key')
                p.answerKey = photo.id;
            else {
                p.sourceId = photo.id;
                p.date = '';
            }
            p.state = 'photo';
        }
        else if (c.action === 'answer') {
            pageLinks(book, p);
            if (!['draft', 'ready'].includes(p.state) || c.answers.length !== p.questions.length)
                throw stale();
            p.questions.forEach((q, i) => {
                if (done.has(i))
                    return;
                q.response = c.answers[i];
                q.status = q.response.trim() ? 'pending' : 'blank';
            });
            if (c.submit && !p.questions.some((q, i) => !done.has(i) && q.response.trim()))
                throw new Error('请先填写答案');
            p.state = c.submit ? 'review' : 'draft';
            p.submitted = c.submit ? Date.now() : null;
        }
        else if (c.action === 'retake') {
            pageLinks(book, p);
            if (p.state !== 'complete')
                throw stale();
            p.round++;
            p.questions = p.questions.map(q => ({ ...q, response: '', teacher: 'none', status: 'blank' }));
            p.state = 'ready';
            p.date = '';
            p.submitted = null;
        }
        else if (c.action === 'save') {
            if (p.state === 'draft')
                throw stale();
            if (new Set(c.questions.map(q => q.number)).size !== c.questions.length)
                throw new Error('请为每道题填写不同的题号');
            if (p.results.length || p.state === 'review') {
                if (c.questions.length !== p.questions.length || c.questions.some((q, i) => q.number !== p.questions[i].number || q.prompt !== p.questions[i].prompt || done.has(i) && JSON.stringify(q) !== JSON.stringify(p.questions[i])))
                    throw stale();
            }
            Object.assign(p, { lessons: c.lessons, indexHash: c.indexHash, number: c.number, questions: c.questions, title: c.title, date: c.date });
            const links = pageLinks(book, p);
            if (!c.confirm) {
                if (p.state !== 'review')
                    p.state = 'edit';
            }
            else {
                if (c.questions.some(q => !q.prompt.trim() || q.status === 'unclear' || q.status === 'pending' || (q.status === 'blank') !== !q.response.trim()))
                    throw new Error('请核对题干、作答和判定，空白题保留为未做');
                const fresh = c.questions.flatMap((question, index) => done.has(index) || question.status === 'blank' ? [] : [{ index, question, sessionId: session, links, sourceId: p.sourceId, round: p.round, online: p.submitted !== null, at: p.submitted ?? (c.date ? Date.parse(c.date + 'T12:00:00') : null) }]);
                p.results.push(...fresh);
                p.state = settled(p).size === p.questions.length ? 'complete' : 'ready';
                p.submitted = null;
                const wrong = fresh.filter(v => v.question.status === 'wrong');
                if (wrong.length)
                    return this.publish(w, p, wrong);
            }
        }
        else
            throw stale();
        return this.save(p, c.revision);
    }
    async publish(w, p, wrong) {
        const id = randomUUID(), photoId = randomUUID();
        const photo = await this.mistakes.retainPhoto(photoId, (await this.image(p, p.sourceId)).bytes, id);
        const batch = captureSchema.parse({ id, title: w.title + ' · 第 ' + p.number + ' 页', subject: w.subject, date: wrong[0].online ? '' : p.date, closed: true, pages: [{ ...photo, state: 'ready' }] });
        const put = (key, record) => {
            this.db.exec('UPDATE mistake_clock SET value=value+1 WHERE id=1');
            const body = JSON.stringify(record);
            this.db.prepare('INSERT INTO mistake_current SELECT ?,value,?,?,? FROM mistake_clock WHERE id=1').run(key, 'workbook-' + id, hash(body), body);
        };
        this.db.exec('BEGIN IMMEDIATE');
        try {
            const saved = this.save(p, p.revision);
            put('batch/' + id, batch);
            for (const row of wrong) {
                const q = row.question;
                const m = mistakeSchema.parse({ id: randomUUID(), batchId: id, number: q.number, stem: q.prompt, answer: q.response, reference: q.reference, note: batch.title, judgment: 'wrong', grading: q.teacher === 'wrong' ? 'teacher' : 'parent', confirmed: true, regions: [{ pageId: photo.id, x: 0, y: 0, width: 1, height: 1 }], links: row.links });
                put('question/' + m.id, m);
            }
            this.db.exec('COMMIT');
            return saved;
        }
        catch (error) {
            this.db.exec('ROLLBACK');
            throw error;
        }
    }
}
//# sourceMappingURL=store.js.map