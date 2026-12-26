/** School papers own all uploaded pages, including those with no mistakes. */
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { runImmediateTransaction } from "../shared-io.js";
import { captureSchema, mistakeSchema } from "../mistakes/schema.js";
import { schoolQuestionSchema } from "./school-schema.js";
const hash = (input) => createHash('sha256').update(JSON.stringify(input)).digest('hex');
const stale = () => new Error('试卷已变化，请刷新后核对');
const notebookFields = z.object(mistakeSchema.shape).pick({ reference: true, note: true, errorTags: true, links: true });
/** The latest revision is current. Older transcriptions and regrades remain available for audit. */
export class SchoolPaperStore {
    db;
    photos;
    constructor(db, photos) {
        this.db = db;
        this.photos = photos;
        db.exec('CREATE TABLE IF NOT EXISTS school_papers (id TEXT PRIMARY KEY, owner TEXT NOT NULL, manifest TEXT NOT NULL, receipt TEXT NOT NULL) STRICT; CREATE TABLE IF NOT EXISTS school_reviews (paper TEXT NOT NULL REFERENCES school_papers(id), page TEXT NOT NULL, revision INTEGER NOT NULL, operation TEXT NOT NULL, reviewed INTEGER NOT NULL, at INTEGER NOT NULL, reviewer TEXT NOT NULL, body TEXT NOT NULL, PRIMARY KEY(paper,page,revision), UNIQUE(paper,page,operation)) STRICT; CREATE TABLE IF NOT EXISTS school_mistake_metadata (paper TEXT NOT NULL REFERENCES school_papers(id), question TEXT NOT NULL, body TEXT NOT NULL, PRIMARY KEY(paper,question)) STRICT');
    }
    list(owner) {
        return this.db.prepare('SELECT id FROM school_papers WHERE owner=? ORDER BY rowid DESC').all(owner).map(row => this.paper(owner, String(row.id)));
    }
    paper(owner, id) {
        const row = this.db.prepare('SELECT manifest FROM school_papers WHERE id=? AND owner=?').get(id, owner);
        if (!row)
            throw new Error('找不到这份学校试卷');
        const pageIds = JSON.parse(String(row.manifest));
        const batch = this.photos.batch(id);
        const reviewed = [], pending = [];
        for (const entry of this.db.prepare('SELECT page, reviewed, body, MAX(revision) FROM school_reviews WHERE paper=? GROUP BY page').all(id)) {
            (entry.reviewed && schoolQuestionSchema.array().parse(JSON.parse(String(entry.body))).every(q => q.judgment !== 'unknown') ? reviewed : pending).push(String(entry.page));
        }
        return { batch, pageIds, reviewed, pending };
    }
    create(owner, command) {
        return runImmediateTransaction(this.db, () => {
            const { id, pageIds } = command;
            const old = this.db.prepare('SELECT receipt FROM school_papers WHERE id=?').get(id);
            if (old) {
                if (old.receipt !== hash(command))
                    throw stale();
                return this.paper(owner, id);
            }
            const key = 'batch/' + id, row = this.photos.row(key);
            let batch;
            if (command.action === 'adopt') {
                batch = this.photos.batch(id);
                if (row?.revision !== command.revision || batch.closed || batch.pages.some(p => p.state === 'running') || this.photos.questions(id).length || JSON.stringify(batch.pages.map(p => p.id)) !== JSON.stringify(pageIds))
                    throw stale();
            }
            else {
                if (row)
                    throw stale();
                batch = { id, title: command.title, date: command.date, subject: command.subject, pages: [], closed: false };
            }
            const source = captureSchema.parse({ ...batch, schoolPaper: true, closed: true });
            this.photos.writeSourceInTransaction(key, 'school-' + id, command, source);
            this.db.prepare('INSERT INTO school_papers VALUES(?,?,?,?)').run(id, owner, JSON.stringify(pageIds), hash(command));
            return this.paper(owner, id);
        });
    }
    async upload(owner, id, pageId, bytes) {
        const paper = this.paper(owner, id);
        if (!paper.pageIds.includes(pageId))
            throw stale();
        const existing = paper.batch.pages.find(page => page.id === pageId);
        const digest = createHash('sha256').update(bytes).digest('hex');
        if (existing) {
            if (existing.sha256 !== digest)
                throw stale();
            return paper;
        }
        if (paper.batch.pages.some(page => page.sha256 === digest))
            throw new Error('这张照片已经上传，请核对页序');
        const photo = await this.photos.retainPhoto(pageId, bytes, id);
        return runImmediateTransaction(this.db, () => {
            const { batch, pageIds } = this.paper(owner, id);
            if (batch.pages.some(page => page.id === pageId || page.sha256 === digest))
                throw stale();
            batch.pages.push(photo);
            batch.pages.sort((a, b) => pageIds.indexOf(a.id) - pageIds.indexOf(b.id));
            this.photos.writeSourceInTransaction('batch/' + id, 'page-' + pageId, photo, batch);
            return this.paper(owner, id);
        });
    }
    page(owner, id, pageId) {
        const { batch } = this.paper(owner, id);
        if (!batch.pages.some(page => page.id === pageId))
            throw stale();
        const rows = this.db.prepare('SELECT * FROM school_reviews WHERE paper=? AND page=? ORDER BY revision DESC').all(id, pageId);
        const latest = rows[0];
        const read = (body) => schoolQuestionSchema.array().parse(JSON.parse(String(body)));
        return { pageId, revision: Number(latest?.revision ?? 0), reviewed: !!latest?.reviewed, questions: latest ? read(latest.body) : [],
            history: rows.slice(1, 21).map(row => ({ at: Number(row.at), judgments: read(row.body).map(q => q.judgment) })) };
    }
    save(owner, reviewer, command, reviewed = true, maxReplyBytes = Number.POSITIVE_INFINITY) {
        return runImmediateTransaction(this.db, () => {
            const { id, pageId, revision, operationId, questions } = command;
            const current = this.page(owner, id, pageId);
            const prior = this.db.prepare('SELECT revision,body,reviewed FROM school_reviews WHERE paper=? AND page=? AND operation=?').get(id, pageId, operationId);
            if (prior) {
                if (prior.body !== JSON.stringify(questions) || prior.revision !== revision + 1 || !!prior.reviewed !== reviewed)
                    throw stale();
                return current;
            }
            if (current.revision !== revision || (!reviewed && current.reviewed))
                throw stale();
            const { batch } = this.paper(owner, id);
            if (reviewed && !questions.length)
                throw new Error('请添加本页题目并逐题标记，空白题也需要保留记录');
            if (new Set(questions.map(q => q.id)).size !== questions.length || questions.some(q => !q.stem.trim() || q.regions[0]?.pageId !== pageId || q.regions.some(r => !batch.pages.some(p => p.id === r.pageId))))
                throw new Error('请核对题干、题目编号及原图区域');
            if (reviewed && current.questions.some(q => !questions.some(next => next.id === q.id)))
                throw new Error('请保留本页识别出的每道题');
            if (reviewed && questions.some(q => q.judgment === 'unknown'))
                throw new Error('请逐题完成本页判定');
            this.db.prepare('INSERT INTO school_reviews VALUES(?,?,?,?,?,?,?,?)').run(id, pageId, revision + 1, operationId, Number(reviewed), Date.now(), reviewer, JSON.stringify(questions));
            if (reviewed) {
                const references = new Map(current.questions.map(q => [q.id, q.reference]));
                for (const question of questions)
                    this.publish(id, pageId, question, operationId, references.get(question.id));
            }
            const result = this.page(owner, id, pageId), reply = { page: result, paper: this.paper(owner, id) };
            if (Buffer.byteLength(JSON.stringify(reply)) > maxReplyBytes)
                throw new Error('本页核对结果超过传输限制，请缩短题干、作答或参考答案后重试');
            return result;
        });
    }
    publish(paperId, pageId, question, operation, priorReference) {
        const { id: questionId, judgment, ...fields } = question;
        const id = hash(['school', paperId, pageId, questionId]).slice(0, 40), key = 'question/' + id;
        const previous = this.photos.row(key)?.value;
        if (previous && (!('stem' in previous) || previous.schoolSource?.paperId !== paperId))
            throw stale();
        const stored = previous ? undefined : this.db.prepare('SELECT body FROM school_mistake_metadata WHERE paper=? AND question=?').get(paperId, id);
        const preserved = previous ?? (stored ? notebookFields.parse(JSON.parse(String(stored.body))) : undefined);
        // A page-wide save only overrides a notebook edit when this question's reference changed.
        const reference = preserved && question.reference === priorReference ? preserved.reference : question.reference;
        if (judgment !== 'wrong' && judgment !== 'partial') {
            if (preserved)
                this.db.prepare('INSERT INTO school_mistake_metadata VALUES(?,?,?) ON CONFLICT(paper,question) DO UPDATE SET body=excluded.body').run(paperId, id, JSON.stringify({ ...notebookFields.parse(preserved), reference }));
            if (previous)
                this.photos.writeSourceInTransaction(key, operation, question, null);
            return;
        }
        const value = mistakeSchema.parse({ ...fields, reference, id, batchId: paperId, schoolSource: { paperId, questionId, pageId }, judgment,
            confirmed: true, grading: 'parent', links: preserved?.links ?? [], note: preserved?.note ?? '', errorTags: preserved?.errorTags ?? [] });
        if (JSON.stringify(previous) !== JSON.stringify(value))
            this.photos.writeSourceInTransaction(key, operation, question, value);
    }
}
//# sourceMappingURL=school-store.js.map