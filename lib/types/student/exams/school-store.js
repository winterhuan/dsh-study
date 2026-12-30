/** School papers own all uploaded pages, including those with no mistakes. */
import { createHash } from 'node:crypto';
import { examVersionSchema } from "./schema.js";
import { readVersion, writeVersion } from "./paper-versions.js";
import { isDeepStrictEqual } from 'node:util';
import { runImmediateTransaction } from "../shared-io.js";
import { captureSchema, mistakeSchema } from "../mistakes/schema.js";
import { ensureSchoolStorage, insertSchool, readTranscript, recordPage, schoolDigest, revokedAnnotations } from "./school-rows.js";
const hash = (input) => createHash('sha256').update(JSON.stringify(input)).digest('hex');
const stale = () => new Error('试卷已变化，请刷新后核对');
/** The latest revision is current. Older transcriptions and regrades remain available for audit. */
export class SchoolPaperStore {
    db;
    photos;
    constructor(db, photos) {
        this.db = db;
        this.photos = photos;
        ensureSchoolStorage(db, id => photos.batch(id));
    }
    list(owner) {
        return this.db.prepare("SELECT id FROM papers WHERE source='school' AND owner=? ORDER BY rowid DESC").all(owner).map(row => this.paper(owner, String(row.id)));
    }
    paper(owner, id) {
        const row = this.db.prepare("SELECT id FROM papers WHERE source='school' AND id=? AND owner=?").get(id, owner);
        if (!row)
            throw new Error('找不到这份学校试卷');
        const pageIds = this.db.prepare('SELECT page FROM school_pages WHERE paper=? ORDER BY position').all(id).map(p => String(p.page));
        const batch = this.photos.batch(id);
        const reviewed = [], pending = [];
        for (const entry of this.db.prepare(`SELECT page, reviewed, MAX(revision),id FROM school_page_revisions WHERE paper=? GROUP BY page ORDER BY page`).all(id)) {
            (entry.reviewed && !this.db.prepare("SELECT 1 FROM school_transcripts WHERE revision_id=? AND judgment='unknown'").get(Number(entry.id)) ? reviewed : pending).push(String(entry.page));
        }
        return { batch, pageIds, reviewed, pending };
    }
    /** Prepare practice material only after every page is reviewed. School marks and totals stay untouched. */
    practice(owner, id) {
        return runImmediateTransaction(this.db, () => {
            const { batch, reviewed, pageIds } = this.paper(owner, id);
            if (reviewed.length !== pageIds.length)
                throw new Error('请先核对学校试卷的所有页面');
            const items = this.db.prepare(`SELECT p.slot,p.question_id,q.stem,q.reference_answer FROM paper_questions p JOIN questions q ON q.id=p.question_id
        WHERE p.paper_id=? AND p.page_id IS NOT NULL ORDER BY p.position`).all(id);
            const version = examVersionSchema.parse({
                paperId: id, title: batch.title, subject: batch.subject, bookId: '', scopeTitle: batch.title,
                firstMode: 'online', rules: { kind: 'quiz', feedback: 'after-submit', timeLimitMinutes: null, hintsAllowed: false },
                totalPoints: items.length, questions: items.map(q => ({ id: q.slot, bankQuestionId: q.question_id, prompt: q.stem,
                    kind: q.reference_answer ? 'fill' : 'short-answer', maxPoints: 1, rubric: '请按题意核对，练习每题一分',
                    acceptedAnswers: q.reference_answer ? [q.reference_answer] : [] }))
            });
            const previous = this.db.prepare('SELECT * FROM papers WHERE id=?').get(id);
            if (previous && isDeepStrictEqual(readVersion(this.db, previous), version))
                return String(id);
            const versionId = String(id), now = Date.now();
            writeVersion(this.db, version, { id: versionId, owner, number: 1, revision: Number(previous?.row_revision ?? 0) + 1,
                status: 'draft', createdAt: Number(previous?.created_at ?? now) });
            return versionId;
        });
    }
    create(owner, command) {
        return runImmediateTransaction(this.db, () => {
            const { id, pageIds } = command;
            const old = this.db.prepare('SELECT receipt FROM papers WHERE id=?').get(id);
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
            insertSchool(this.db, owner, source, pageIds, hash(command), Date.now());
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
        const rows = this.db.prepare('SELECT * FROM school_page_revisions WHERE paper=? AND page=? ORDER BY revision DESC LIMIT 21').all(id, pageId);
        const latest = rows[0];
        return { pageId, revision: Number(latest?.revision ?? 0), reviewed: !!latest?.reviewed, questions: latest ? readTranscript(this.db, Number(latest.id)) : [],
            history: rows.slice(1).map(row => ({ at: Number(row.at), judgments: this.db.prepare('SELECT judgment FROM school_transcripts WHERE revision_id=? ORDER BY position').all(Number(row.id)).map(q => q.judgment) })) };
    }
    save(owner, reviewer, command, reviewed = true, maxReplyBytes = Number.POSITIVE_INFINITY) {
        return runImmediateTransaction(this.db, () => {
            const { id, pageId, revision, operationId, questions } = command;
            const current = this.page(owner, id, pageId);
            const prior = this.db.prepare('SELECT revision,digest,reviewed FROM school_page_revisions WHERE paper=? AND page=? AND operation=?').get(id, pageId, operationId);
            if (prior) {
                if (prior.digest !== schoolDigest(questions) || prior.revision !== revision + 1 || !!prior.reviewed !== reviewed)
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
            if (questions.some(q => this.db.prepare('SELECT 1 FROM paper_questions WHERE paper_id=? AND page_id<>? AND slot=?').get(id, pageId, q.id)))
                throw new Error('同一试卷的题目 ID 不能跨页重复');
            recordPage(this.db, { paper: id, page: pageId, revision: revision + 1, operation: operationId, reviewed, at: Date.now(), reviewer, questions });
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
        const preserved = previous ?? this.photos.retained?.(id) ?? revokedAnnotations(this.db, paperId, id);
        // A page-wide save only overrides a notebook edit when this question's reference changed.
        const reference = preserved && question.reference === priorReference ? preserved.reference : question.reference;
        const explicitBlank = judgment === 'blank' && question.responseEvidence?.marking === 'wrong';
        if (judgment !== 'wrong' && judgment !== 'partial' && !explicitBlank) {
            if (previous)
                this.photos.writeSourceInTransaction(key, operation, question, null);
            return;
        }
        const value = mistakeSchema.parse({ ...fields, reference, id, batchId: paperId, schoolSource: { paperId, questionId, pageId }, judgment: explicitBlank ? 'wrong' : judgment,
            confirmed: true, grading: 'parent', links: preserved?.links ?? [], note: preserved?.note ?? '', errorTags: preserved?.errorTags ?? [] });
        if (JSON.stringify(previous) !== JSON.stringify(value))
            this.photos.writeSourceInTransaction(key, operation, question, value);
        this.db.prepare('DELETE FROM school_revoked_notes WHERE mistake=?').run(id);
    }
}
//# sourceMappingURL=school-store.js.map