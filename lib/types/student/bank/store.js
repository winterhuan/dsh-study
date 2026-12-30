import { publishQuestionChange } from "../mistakes/projections.js";
import { randomUUID } from 'node:crypto';
import { runImmediateTransaction } from "../shared-io.js";
import { clearQuestionSuggestions, replaceQuestionPoints } from "../records/learning.js";
import { bankCommandSchema } from "./schema.js";
import { readBank } from "./read.js";
import { startActivity, changeActivity, viewActivity } from "./activity.js";
import { QuestionReview } from "./attribution.js";
import { bankPaper } from "./paper.js";
/** An assignment updates the one shared question, including its workbook and notebook projections. */
export class QuestionBank {
    db;
    mistakes;
    exams;
    review;
    constructor(db, catalog, mistakes, exams) {
        this.db = db;
        this.mistakes = mistakes;
        this.exams = exams;
        this.review = new QuestionReview(db, catalog);
    }
    command(owner, session, input) {
        const c = bankCommandSchema.parse(input), db = this.db;
        if ('questionIds' in c && new Set(c.questionIds).size !== c.questionIds.length)
            throw new Error('请勿重复选择同一道题');
        if (c.action === 'list')
            return readBank(db, owner, c.filter);
        if (c.action === 'open')
            return { kind: 'activity', activity: viewActivity(db, owner, c.attemptId) };
        if (c.action === 'paper')
            return bankPaper(db, this.exams, owner, session, c);
        return runImmediateTransaction(db, () => {
            if (c.action === 'start')
                return { kind: 'activity', activity: startActivity(db, owner, session, c) };
            if (c.action === 'save' || c.action === 'submit' || c.action === 'grade')
                return { kind: 'activity', activity: changeActivity(db, this.mistakes, owner, c) };
            if (c.action === 'review') {
                if (new Set(c.decisions.map(d => d.id)).size !== c.decisions.length)
                    throw new Error('请勿重复核对同一道题');
                for (const d of c.decisions)
                    this.review.decide(owner, d);
                return { kind: 'saved', questionIds: c.decisions.map(d => d.id) };
            }
            if (c.action === 'suggest') {
                for (const id of c.questionIds)
                    this.review.suggest(owner, id);
                return { kind: 'saved', questionIds: c.questionIds };
            }
            if (c.action === 'add') {
                const id = randomUUID();
                if (c.variantOf && !db.prepare('SELECT 1 FROM questions WHERE owner=? AND id=? AND subject_id=?').get(owner, c.variantOf, c.subject))
                    throw new Error('请核对变式题来源');
                db.prepare(`INSERT INTO questions(id,owner,subject_id,type,stem,reference_answer,explanation,created_at,variant_of,manual)
          VALUES(?,?,?,?,?,?,?,?,?,1)`).run(id, owner, c.subject, c.type, c.stem, c.reference || null, c.explanation || null, Date.now(), c.variantOf ?? null);
                if (c.pointIds.length)
                    replaceQuestionPoints(db, id, c.pointIds.map(knowledgePointId => ({ knowledgePointId })), Date.now());
                else {
                    if (c.variantOf)
                        db.prepare(`INSERT INTO question_proposals(question_id,knowledge_point_id,reason,created_at) SELECT ?,knowledge_point_id,'原题知识点，变式待核对',?
            FROM question_knowledge_points WHERE question_id=?`).run(id, Date.now(), c.variantOf);
                    this.review.suggest(owner, id);
                }
                return { kind: 'saved', questionIds: [id] };
            }
            const updated = db.prepare(`UPDATE questions SET stem=?,reference_answer=?,explanation=?,type=?,revision=revision+1
        WHERE owner=? AND id=? AND revision=? AND manual=1`).run(c.stem, c.reference || null, c.explanation || null, c.type, owner, c.id, c.revision);
            if (!updated.changes)
                throw new Error('请刷新题库，或从原始资料中修改题干');
            clearQuestionSuggestions(db, c.id);
            publishQuestionChange(db, c.id, 'content');
            this.review.suggest(owner, c.id);
            return { kind: 'saved', questionIds: [c.id] };
        });
    }
}
//# sourceMappingURL=store.js.map