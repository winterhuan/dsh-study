import type { DatabaseSync } from 'node:sqlite'
import type { WorkbookMaterial } from './schema.ts'

/** Resolve current photos at read time. Missing originals cannot hide a question or its transcript. */
export function materialReader(db: DatabaseSync, owner: string) {
  const query = db.prepare(`SELECT s.id, p.id photo_id, s.num, x.position FROM (
      SELECT page_id,-1 position FROM workbook_scan_slots WHERE question_id=?
      UNION ALL SELECT page_id,position FROM workbook_question_materials WHERE question_id=?
    ) x JOIN workbook_scans s ON s.id=x.page_id LEFT JOIN workbook_photos p ON p.page_id=s.id AND p.is_source=1
    WHERE s.owner=? ORDER BY x.position`)
  return (id: string): WorkbookMaterial[] => query.all(id,id,owner).map(row=>({
    pageId:String(row.id), number:Number(row.num), photoId:row.photo_id===null ? null : String(row.photo_id),
    primary:row.position===-1,
  }))
}
