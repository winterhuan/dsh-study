import { DatabaseSync } from 'node:sqlite'
import type { KnowledgeBook } from '../../src/student/knowledge/schema.ts'

/** Test catalogs must be backed by real book and lesson IDs, as they are in Student. */
export function seedWorkbookTextbook(filename:string, {book,index}:KnowledgeBook) {
  const db=new DatabaseSync(filename)
  try {
    db.prepare('INSERT INTO textbooks(book_id,title,subject_id,created_at) VALUES(?,?,?,1)').run(book.id,book.title,book.subject)
    for (const [i,lesson] of (index?.lessons ?? []).entries()) {
      const name=lesson.unit||'Unit'
      db.prepare('INSERT OR IGNORE INTO units(book_id,title,position) VALUES(?,?,?)').run(book.id,name,i+1)
      db.prepare(`INSERT INTO lessons(chapter_id,book_id,title,unit_id,position)
        SELECT ?,?,?,unit_id,? FROM units WHERE book_id=? AND title=?`).run(book.id+':'+lesson.id,book.id,lesson.title,i+1,book.id,name)
    }
  } finally {db.close()}
}
