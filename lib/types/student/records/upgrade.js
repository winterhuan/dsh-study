import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { lessonTables, textbookTable } from "./textbook-tables.js";
import { legacyReferences } from "./legacy-directory.js";
import { ensureDirectories } from "./directory.js";
import { ensureTextbookMetadata } from "./textbook-metadata.js";
import { ensureLearningCore } from "./learning.js";
const unused = ['learning_delivery', 'learning_activities', 'learning_dismissals', 'learning_assets', 'assessments', 'responses', 'source_records', 'source_sessions', 'study_attempts', 'question_sources', 'course_questions', 'course_chapters', 'courses'];
/** The pre-OpenMAIC schema was never populated by the interactive client. Refuse to discard nonempty records. */
function dropUnusedTables(db) {
    db.exec("DROP VIEW IF EXISTS study_results; DROP VIEW IF EXISTS attempt_question_results");
    const exists = db.prepare("SELECT 1 FROM sqlite_schema WHERE name=? AND type='table'");
    for (const name of unused) {
        if (!exists.get(name))
            continue;
        if (db.prepare(`SELECT 1 FROM ${name} LIMIT 1`).get())
            throw new Error(`Cannot discard legacy course data in ${name}`);
        db.exec(`DROP TABLE ${name}`);
    }
}
/** Caller rolls back every module if any decoder, integrity check or constraint fails. */
export function beginWorkspace(db) {
    const version = () => Number(db.prepare('PRAGMA user_version').get().user_version);
    const before = version();
    if (![0, 2, 3, 4, 5, 6].includes(before))
        throw new Error('Student requires an empty database or version 2, 3, 4 or 5 for upgrade, or version 6. The existing database is unchanged.');
    db.exec('PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;');
    db.exec(before > 0 && before < 6 ? 'PRAGMA foreign_keys=OFF' : 'PRAGMA foreign_keys=ON');
    db.exec('BEGIN IMMEDIATE');
    const current = version();
    if (before !== current && current !== 6)
        throw new Error('Student records changed while opening the workspace. Please retry.');
    if (current === 0) {
        const source = fileURLToPath(new URL('./schema.sql', import.meta.url)), bundled = fileURLToPath(new URL('../schema.sql', import.meta.url));
        db.exec(readFileSync(existsSync(source) ? source : bundled, 'utf8'));
        db.exec(textbookTable + lessonTables);
    }
    const upgrading = current > 0 && current < 5;
    const references = upgrading ? legacyReferences(db) : [];
    if (upgrading || current === 5)
        dropUnusedTables(db);
    if (upgrading) {
        db.exec(`ALTER TABLE books RENAME TO textbooks; ALTER TABLE textbooks RENAME COLUMN subject TO subject_id;
      ALTER TABLE chapters RENAME TO lessons`);
        if (db.prepare("SELECT 1 FROM sqlite_schema WHERE name='textbook_units'").get())
            db.exec('ALTER TABLE textbook_units RENAME TO units');
        ensureDirectories(db);
        ensureTextbookMetadata(db);
        db.exec(`CREATE TEMP TABLE old_books AS SELECT * FROM textbooks; CREATE TEMP TABLE old_lessons AS SELECT * FROM lessons;
      DROP TABLE lessons; DROP TABLE textbooks; ${textbookTable} ${lessonTables}
      INSERT INTO textbooks(book_id,title,subject_id,edition,expected_pages,directory_revision,directory_hash,row_revision,archived_at,created_at,enabled,confirmed_at)
        SELECT book_id,title,subject_id,edition,expected_pages,directory_revision,directory_hash,row_revision,archived_at,created_at,enabled,confirmed_at FROM old_books;
      INSERT INTO lessons(chapter_id,book_id,title,unit_id,position,supplemental,retired_at)
        SELECT chapter_id,book_id,title,unit_id,position,supplemental,retired_at FROM old_lessons;
      DROP TABLE temp.old_books; DROP TABLE temp.old_lessons;`);
    }
    ensureLearningCore(db);
    return { upgrading, references, initialized: current !== 6 };
}
export function finishWorkspace(db, initialized) {
    if (initialized) {
        const broken = db.prepare('PRAGMA foreign_key_check').get();
        if (broken)
            throw new Error(`Invalid reference from ${broken.table} row ${broken.rowid} to ${broken.parent}`);
        if (db.prepare('PRAGMA integrity_check').get()?.integrity_check !== 'ok')
            throw new Error('Student database integrity check failed.');
        db.exec('PRAGMA user_version=6');
    }
    db.exec('COMMIT; PRAGMA foreign_keys=ON');
}
//# sourceMappingURL=upgrade.js.map