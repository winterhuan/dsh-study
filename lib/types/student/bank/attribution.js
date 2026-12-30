import { publishQuestionChange } from "../mistakes/projections.js";
import { knowledgePointSchema } from "../knowledge/point.js";
import { skillHint } from "../knowledge/skills.js";
import { proposeAttributions } from "../workbooks/workbook-skills.js";
import { replaceQuestionPoints } from "../records/learning.js";
/** A proposed name may have no matching ID. Only a reviewer can add it to the catalog. */
export class QuestionReview {
    db;
    catalog;
    constructor(db, catalog) {
        this.db = db;
        this.catalog = catalog;
    }
    candidate(owner, subject, questionId, name, reason, concept) {
        const valid = knowledgePointSchema.shape.subject.safeParse(subject);
        if (!valid.success || !name.trim() || name.length > 300)
            return;
        const resolved = concept && this.db.prepare(`SELECT knowledge_point_id FROM textbook_knowledge_points
      WHERE owner=? AND book_id=? AND concept_id=?`).get(owner, concept.bookId, concept.id);
        const id = resolved?.knowledge_point_id ?? this.catalog.find(owner, valid.data, name)?.id;
        if (id)
            this.db.prepare('INSERT OR IGNORE INTO question_proposals(question_id,knowledge_point_id,reason,created_at) VALUES(?,?,?,?)').run(questionId, id, reason, Date.now());
        else
            this.db.prepare('INSERT OR IGNORE INTO question_proposals(question_id,name,reason,created_at) VALUES(?,?,?,?)').run(questionId, name, reason, Date.now());
    }
    /** Apply the same recognition pass to every original question. Reviewed decisions always win. */
    importWorkbook(owner, workbooks, books) {
        const snapshot = workbooks.snapshot(owner);
        const catalogs = new Map(snapshot.books.map(w => [w.id, books.get(w.bookId)]));
        const slots = this.db.prepare(`SELECT x.question_index,q.id,q.review_status,q.subject_id FROM workbook_scan_slots x
      JOIN questions q ON q.id=x.question_id WHERE x.page_id=? AND q.owner=? ORDER BY x.question_index`);
        for (const page of snapshot.pages) {
            const book = catalogs.get(page.workbookId);
            const predictions = book && page.questions.length ? proposeAttributions(book, page) : [];
            for (const row of slots.all(page.id, owner)) {
                if (row.review_status !== 'pending')
                    continue;
                const id = String(row.id), index = Number(row.question_index), prediction = predictions[index];
                if (book && prediction?.status === 'linked') {
                    for (const target of prediction.targets)
                        this.candidate(owner, book.book.subject, id, target.name, target.conceptId ? '课文范围和题目内容相符' : '题目内容提示', target.conceptId ? { bookId: book.book.id, id: target.conceptId } : undefined);
                }
                this.suggest(owner, id);
            }
        }
    }
    suggest(owner, id) {
        const db = this.db;
        const row = db.prepare(`SELECT coalesce(c.stem,q.stem) stem,coalesce(c.reference_answer,q.reference_answer) reference_answer,
      q.subject_id,q.review_status FROM questions q LEFT JOIN question_amendments c ON c.question_id=q.id
      WHERE q.id=? AND q.owner=?`).get(id, owner);
        if (!row)
            throw new Error('找不到题目');
        if (row.review_status !== 'pending')
            return;
        const hint = skillHint(String(row.subject_id), String(row.stem), String(row.reference_answer ?? ''));
        if (hint && !db.prepare(`SELECT 1 FROM question_proposals WHERE question_id=? AND knowledge_point_id IS NOT NULL`).get(id)) {
            this.candidate(owner, String(row.subject_id), id, hint.name, '题目内容提示');
        }
        // Literal terminology and aliases are retrieval signals only, regardless of scope or frequency.
        db.prepare(`INSERT OR IGNORE INTO question_proposals(question_id,knowledge_point_id,reason,created_at)
      SELECT ?, k.id,'题干出现知识点名称或同义词',? FROM knowledge_points k
      WHERE k.owner=? AND k.subject_id=? AND ((length(k.name_key)>=3 AND instr(lower(?),k.name_key)>0) OR
        EXISTS(SELECT 1 FROM knowledge_aliases a WHERE a.knowledge_point_id=k.id AND length(a.name_key)>=3 AND instr(lower(?),a.name_key)>0))
      ORDER BY length(k.name_key) DESC,k.id LIMIT 5`).run(id, Date.now(), owner, row.subject_id, row.stem, row.stem);
    }
    decide(owner, decision) {
        const db = this.db;
        const row = db.prepare('SELECT subject_id FROM questions WHERE id=? AND owner=? AND revision=?').get(decision.id, owner, decision.revision);
        if (!row)
            throw new Error('题目已更新，请刷新后核对');
        const targets = new Set(decision.pointIds);
        for (const name of decision.newPoints ?? []) {
            const subject = knowledgePointSchema.shape.subject.parse(row.subject_id);
            targets.add(this.catalog.getOrCreate(owner, subject, name).id);
        }
        if ((targets.size > 0) !== (decision.status === 'linked'))
            throw new Error('请确认知识点，或选择暂无对应知识点');
        const existing = db.prepare(`SELECT knowledge_point_id,lesson_id,concept_id FROM question_knowledge_points WHERE question_id=?`).all(decision.id);
        replaceQuestionPoints(db, decision.id, [...targets].map(knowledgePointId => {
            const old = existing.find(r => r.knowledge_point_id === knowledgePointId);
            return { knowledgePointId, ...(old?.lesson_id && { lessonId: String(old.lesson_id) }), ...(old?.concept_id && { conceptId: String(old.concept_id) }) };
        }), decision.status === 'pending' ? null : Date.now());
        // Retain reviewed page references, but retire removed concept citations so a later unrelated edit cannot restore them.
        db.prepare(`DELETE FROM question_citations AS c WHERE question_id=? AND conceptId IS NOT NULL AND NOT EXISTS(
      SELECT 1 FROM question_knowledge_points q JOIN textbook_knowledge_points m USING(knowledge_point_id)
      WHERE q.question_id=c.question_id AND m.book_id=c.bookId AND m.concept_id=c.conceptId AND m.owner=?)`).run(decision.id, owner);
        db.prepare(`UPDATE workbook_scans SET rev=rev+1 WHERE id IN (SELECT page_id FROM workbook_scan_slots WHERE question_id=?)`).run(decision.id);
        publishQuestionChange(db, decision.id, 'links');
    }
}
//# sourceMappingURL=attribution.js.map