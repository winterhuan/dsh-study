/** Directed prerequisites and categories, plus one canonical row per undirected pair. */
import type { DatabaseSync } from 'node:sqlite'
import { migrateTables } from '../shared-io.ts'

export type RelationType = 'is_a' | 'requires' | 'related'

export function ensureKnowledgeGraph(db: DatabaseSync) {
  db.exec(`CREATE TABLE IF NOT EXISTS knowledge_point_relations (
    knowledge_point_id TEXT NOT NULL REFERENCES knowledge_points ON DELETE CASCADE,
    related_point_id TEXT NOT NULL REFERENCES knowledge_points ON DELETE CASCADE,
    relation_type TEXT NOT NULL CHECK(relation_type IN ('is_a','requires','related')),
    PRIMARY KEY(knowledge_point_id, related_point_id, relation_type),
    CHECK(knowledge_point_id<>related_point_id AND (relation_type<>'related' OR knowledge_point_id<related_point_id))
  ) STRICT;
  CREATE INDEX IF NOT EXISTS point_incoming ON knowledge_point_relations(related_point_id,relation_type);
  CREATE TABLE IF NOT EXISTS merged_knowledge_points (
    old_id TEXT PRIMARY KEY, owner TEXT NOT NULL, knowledge_point_id TEXT NOT NULL,
    CHECK(old_id<>knowledge_point_id),
    FOREIGN KEY(owner,knowledge_point_id) REFERENCES knowledge_points(owner,id) ON DELETE CASCADE
  ) STRICT;
  CREATE TABLE IF NOT EXISTS declined_textbook_relations (
    left_id TEXT NOT NULL REFERENCES knowledge_points ON DELETE CASCADE,
    right_id TEXT NOT NULL REFERENCES knowledge_points ON DELETE CASCADE,
    PRIMARY KEY(left_id,right_id), CHECK(left_id<right_id)
  ) STRICT;
  CREATE TRIGGER IF NOT EXISTS relation_identity BEFORE UPDATE ON knowledge_point_relations
  BEGIN SELECT RAISE(ABORT,'请先移除旧关系再添加新关系'); END;
  CREATE TRIGGER IF NOT EXISTS relation_scope BEFORE INSERT ON knowledge_point_relations
  WHEN NOT EXISTS(SELECT 1 FROM knowledge_points a JOIN knowledge_points b USING(owner,subject_id)
    WHERE a.id=NEW.knowledge_point_id AND b.id=NEW.related_point_id)
  BEGIN SELECT RAISE(ABORT,'只能关联同一学习档案和学科的知识点'); END;
  CREATE TRIGGER IF NOT EXISTS relation_cycle BEFORE INSERT ON knowledge_point_relations
  WHEN NEW.relation_type<>'related' AND EXISTS(
    WITH RECURSIVE path(id) AS (
      SELECT NEW.related_point_id UNION
      SELECT r.related_point_id FROM path JOIN knowledge_point_relations r ON r.knowledge_point_id=path.id
      WHERE r.relation_type=NEW.relation_type
    ) SELECT 1 FROM path WHERE id=NEW.knowledge_point_id
  ) BEGIN SELECT RAISE(ABORT,'知识点关系不能形成循环'); END;`)
}

/** Reviewed textbook associations never establish prerequisite or category direction. */
export function importKnowledgeRelations(db: DatabaseSync, owner: string, bookId: string) {
  db.prepare(`INSERT INTO knowledge_point_relations(knowledge_point_id,related_point_id,relation_type)
    SELECT DISTINCT min(a.knowledge_point_id,b.knowledge_point_id),max(a.knowledge_point_id,b.knowledge_point_id),'related'
    FROM textbook_concept_relations r JOIN textbook_knowledge_points a USING(book_id,concept_id)
    JOIN textbook_knowledge_points b ON b.book_id=r.book_id AND b.owner=a.owner AND b.concept_id=r.related_id
    WHERE r.book_id=? AND a.owner=? AND a.knowledge_point_id<>b.knowledge_point_id
      AND NOT EXISTS(SELECT 1 FROM declined_textbook_relations d WHERE d.left_id=min(a.knowledge_point_id,b.knowledge_point_id)
        AND d.right_id=max(a.knowledge_point_id,b.knowledge_point_id)) ON CONFLICT DO NOTHING`).run(bookId,owner)
}

/** An explicit removal of a textbook association survives importing the same textbook again. */
export function changeRelation(db: DatabaseSync, owner: string, from: string, to: string, type: RelationType, add: boolean) {
  migrateTables(db, () => {
    if (from === to || !db.prepare(`SELECT 1 FROM knowledge_points a JOIN knowledge_points b USING(owner,subject_id)
      WHERE a.owner=? AND a.id=? AND b.id=?`).get(owner,from,to)) throw new Error('请选择同一档案和学科中的两个不同知识点')
    const [left,right] = type === 'related' && from > to ? [to,from] : [from,to]
    if (type === 'related') {
      db.prepare(add ? 'DELETE FROM declined_textbook_relations WHERE left_id=? AND right_id=?'
        : 'INSERT INTO declined_textbook_relations VALUES(?,?) ON CONFLICT DO NOTHING').run(left,right)
    }
    db.prepare(add ? 'INSERT INTO knowledge_point_relations VALUES(?,?,?) ON CONFLICT DO NOTHING'
      : 'DELETE FROM knowledge_point_relations WHERE knowledge_point_id=? AND related_point_id=? AND relation_type=?').run(left,right,type)
  })
}
