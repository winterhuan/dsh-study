import { publishQuestionChange } from "../mistakes/projections.js";
import { replaceQuestionPoints } from "../records/learning.js";
import { conceptName } from "./concepts.js";
function rememberName(db, owner, pointId, key) {
    db.prepare(`INSERT INTO knowledge_aliases(owner,subject_id,name_key,knowledge_point_id)
    SELECT owner,subject_id,?,id FROM knowledge_points WHERE owner=? AND id=? AND name_key<>?
    ON CONFLICT(owner,subject_id,name_key) DO NOTHING`).run(key, owner, pointId, key);
}
export function editPoint(db, owner, { pointId, details }) {
    const point = db.prepare('SELECT subject_id,name_key,name FROM knowledge_points WHERE owner=? AND id=?').get(owner, pointId);
    if (!point)
        throw new Error('找不到知识点');
    const subject = String(point.subject_id);
    const name = conceptName(subject, details.name);
    const key = name.normalize('NFKC').trim().replace(/\s+/gu, ' ').toLowerCase();
    const conflict = db.prepare(`SELECT 1 FROM knowledge_points WHERE owner=? AND subject_id=? AND name_key=? AND id<>?
    UNION ALL SELECT 1 FROM knowledge_aliases WHERE owner=? AND subject_id=? AND name_key=? AND knowledge_point_id<>?`);
    if (conflict.get(owner, subject, key, pointId, owner, subject, key, pointId))
        throw new Error('此名称已属于其他知识点，请先核对是否需要合并');
    db.prepare(`UPDATE knowledge_points SET name=?,name_key=?,definition=?,example=?,explanation=?,edited=1
    WHERE owner=? AND id=?`).run(name, key, details.definition, details.example, details.explanation, owner, pointId);
    db.prepare('DELETE FROM knowledge_aliases WHERE knowledge_point_id=? AND name_key=?').run(pointId, key);
    rememberName(db, owner, pointId, String(point.name_key));
    if (name !== point.name) {
        for (const row of db.prepare('SELECT question_id FROM question_knowledge_points WHERE knowledge_point_id=?').all(pointId)) {
            publishQuestionChange(db, String(row.question_id), 'links');
        }
    }
}
/** Reinsert with the ordinary cycle guards. An indirect path between the two identities can become a cycle. */
function redirectEdges(db, keep, alias) {
    const edges = db.prepare(`SELECT * FROM knowledge_point_relations WHERE knowledge_point_id=? OR related_point_id=?`).all(alias, alias);
    db.prepare('DELETE FROM knowledge_point_relations WHERE knowledge_point_id=? OR related_point_id=?').run(alias, alias);
    const insert = db.prepare('INSERT INTO knowledge_point_relations VALUES(?,?,?) ON CONFLICT DO NOTHING');
    for (const edge of edges) {
        const a = edge.knowledge_point_id === alias ? keep : String(edge.knowledge_point_id);
        const b = edge.related_point_id === alias ? keep : String(edge.related_point_id);
        if (a === b)
            continue;
        const reverse = edge.relation_type === 'related' && a > b;
        insert.run(reverse ? b : a, reverse ? a : b, String(edge.relation_type));
    }
    db.prepare(`INSERT INTO declined_textbook_relations
    SELECT min(?,other),max(?,other) FROM (
      SELECT CASE WHEN left_id=? THEN right_id ELSE left_id END other FROM declined_textbook_relations
      WHERE left_id=? OR right_id=?
    ) WHERE other<>? ON CONFLICT DO NOTHING`).run(keep, keep, alias, alias, alias, keep);
    // A surviving explicit connection takes precedence over a declined import on its alias.
    db.prepare(`DELETE FROM declined_textbook_relations WHERE (left_id=? OR right_id=?) AND EXISTS (
    SELECT 1 FROM knowledge_point_relations WHERE knowledge_point_id=left_id AND related_point_id=right_id AND relation_type='related'
  )`).run(keep, keep);
}
function redirectQuestions(db, keep, alias) {
    const affected = db.prepare(`SELECT q.id,q.reviewed_at FROM questions q JOIN question_knowledge_points p
    ON p.question_id=q.id WHERE p.knowledge_point_id=?`).all(alias);
    const links = db.prepare(`SELECT knowledge_point_id,lesson_id,concept_id FROM question_knowledge_points
    WHERE question_id=? ORDER BY position`);
    for (const q of affected) {
        const id = String(q.id);
        const targets = new Map();
        for (const row of links.all(id)) {
            const knowledgePointId = row.knowledge_point_id === alias ? keep : String(row.knowledge_point_id);
            const previous = targets.get(knowledgePointId);
            // Preserve the first occurrence's position, preferring a reviewed local reference over a bare link.
            if (previous && (row.concept_id === null || (previous.conceptId && row.knowledge_point_id === alias)))
                continue;
            targets.set(knowledgePointId, {
                knowledgePointId,
                lessonId: row.lesson_id === null ? undefined : String(row.lesson_id),
                conceptId: row.concept_id === null ? undefined : String(row.concept_id),
            });
        }
        if (q.reviewed_at === null)
            throw new Error('请先核对题目的知识点关联');
        replaceQuestionPoints(db, id, [...targets.values()], Number(q.reviewed_at));
        publishQuestionChange(db, id, 'links');
    }
}
/** The graph command owns the encompassing transaction, including validation of its reply. */
export function mergePoint(db, owner, keep, alias) {
    const pair = db.prepare(`SELECT b.name_key,b.definition,b.example,b.explanation FROM knowledge_points a
    JOIN knowledge_points b USING(owner,subject_id) WHERE a.id=? AND b.id=? AND a.owner=? AND a.id<>b.id`).get(keep, alias, owner);
    if (!pair)
        throw new Error('请选择同一档案和学科中的两个不同知识点');
    redirectEdges(db, keep, alias);
    db.prepare('UPDATE textbook_knowledge_points SET knowledge_point_id=? WHERE knowledge_point_id=?').run(keep, alias);
    db.prepare(`INSERT INTO lesson_knowledge_points SELECT lesson_id,? FROM lesson_knowledge_points
    WHERE knowledge_point_id=? ON CONFLICT DO NOTHING`).run(keep, alias);
    redirectQuestions(db, keep, alias);
    db.prepare(`INSERT INTO question_proposals(question_id,knowledge_point_id,reason,created_at) SELECT question_id,?,reason,created_at FROM question_proposals
    WHERE knowledge_point_id=? ON CONFLICT DO NOTHING`).run(keep, alias);
    db.prepare(`DELETE FROM question_proposals WHERE knowledge_point_id=? AND question_id IN
    (SELECT question_id FROM question_knowledge_points WHERE knowledge_point_id=?)`).run(keep, keep);
    db.prepare('UPDATE knowledge_aliases SET knowledge_point_id=? WHERE knowledge_point_id=?').run(keep, alias);
    db.prepare('UPDATE merged_knowledge_points SET knowledge_point_id=? WHERE knowledge_point_id=?').run(keep, alias);
    db.prepare('INSERT INTO merged_knowledge_points VALUES(?,?,?)').run(alias, owner, keep);
    db.prepare(`UPDATE knowledge_points SET edited=1,
    definition=coalesce(nullif(definition,''),?), example=coalesce(nullif(example,''),?), explanation=coalesce(nullif(explanation,''),?)
    WHERE id=?`).run(String(pair.definition), String(pair.example), String(pair.explanation), keep);
    db.prepare('DELETE FROM knowledge_points WHERE owner=? AND id=?').run(owner, alias);
    rememberName(db, owner, keep, String(pair.name_key));
}
//# sourceMappingURL=graph-edit.js.map