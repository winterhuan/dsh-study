import { bookSchema, pageSchema } from "../textbooks/schema.js";
import { migrateTables } from "../shared-io.js";
const schema = `CREATE TABLE IF NOT EXISTS textbook_organization (
  book_id TEXT PRIMARY KEY REFERENCES textbooks ON DELETE CASCADE,
  request_key TEXT NOT NULL, state TEXT NOT NULL, attempts INTEGER NOT NULL,
  session_id TEXT NOT NULL, message TEXT NOT NULL, retry_at INTEGER
) STRICT;
CREATE TABLE IF NOT EXISTS textbook_page_originals (
  page_id TEXT PRIMARY KEY REFERENCES pages ON DELETE CASCADE,
  relative_path TEXT NOT NULL, sha256 TEXT NOT NULL CHECK(length(sha256)=64),
  media_type TEXT NOT NULL CHECK(media_type IN ('image/jpeg','image/png','image/webp')),
  width INTEGER NOT NULL CHECK(width>0), height INTEGER NOT NULL CHECK(height>0)
) STRICT;
CREATE TABLE IF NOT EXISTS textbook_page_selection (
  page_id TEXT PRIMARY KEY REFERENCES pages ON DELETE CASCADE,
  source TEXT NOT NULL CHECK(source IN ('automatic','manual')), reason TEXT NOT NULL, replacement_id TEXT
) STRICT;
CREATE TABLE IF NOT EXISTS textbook_page_tasks (
  page_id TEXT PRIMARY KEY REFERENCES pages ON DELETE CASCADE,
  request_id TEXT NOT NULL, provider TEXT NOT NULL, model TEXT NOT NULL,
  session_id TEXT, started_at INTEGER, attempts INTEGER, retry_at INTEGER,
  correction_attempt INTEGER, correction_feedback TEXT,
  CHECK((correction_attempt IS NULL) = (correction_feedback IS NULL))
) STRICT;
CREATE TABLE IF NOT EXISTS textbook_page_content (
  page_id TEXT NOT NULL REFERENCES pages ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK(kind IN ('content','candidate')),
  path TEXT NOT NULL, source TEXT NOT NULL CHECK(source IN ('agent','manual')),
  published_path TEXT GENERATED ALWAYS AS (CASE WHEN kind='content' THEN path END) VIRTUAL REFERENCES files(relative_path),
  PRIMARY KEY(page_id,kind)
) STRICT;
CREATE TABLE IF NOT EXISTS textbook_page_issues (
  page_id TEXT NOT NULL, kind TEXT NOT NULL, position INTEGER NOT NULL,
  issue TEXT NOT NULL, PRIMARY KEY(page_id,kind,position),
  FOREIGN KEY(page_id,kind) REFERENCES textbook_page_content ON DELETE CASCADE
) STRICT;
CREATE TABLE IF NOT EXISTS page_assets (
  page_id TEXT NOT NULL, kind TEXT NOT NULL, position INTEGER NOT NULL,
  path TEXT NOT NULL, left_px INTEGER NOT NULL CHECK(left_px>=0), top_px INTEGER NOT NULL CHECK(top_px>=0),
  width INTEGER NOT NULL CHECK(width>0), height INTEGER NOT NULL CHECK(height>0),
  published_path TEXT GENERATED ALWAYS AS (CASE WHEN kind='content' THEN path END) VIRTUAL REFERENCES files(relative_path),
  PRIMARY KEY(page_id,kind,position),
  FOREIGN KEY(page_id,kind) REFERENCES textbook_page_content ON DELETE CASCADE
) STRICT;`;
/** Convert the old metadata columns and file references without consulting the workspace. */
export function ensureTextbookMetadata(db) {
    if (db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='textbook_page_content'").get())
        return;
    migrateTables(db, () => {
        const legacy = db.prepare("SELECT 1 FROM pragma_table_info('pages') WHERE name='metadata_json'").get();
        if (legacy)
            db.exec('ALTER TABLE page_assets RENAME TO legacy_page_assets');
        db.exec(schema);
        if (!legacy)
            return;
        db.exec(`ALTER TABLE textbooks ADD COLUMN enabled INTEGER CHECK(enabled IN (0,1));
      ALTER TABLE textbooks ADD COLUMN confirmed_at INTEGER;
      UPDATE textbooks SET enabled=json_extract(metadata_json,'$.enabled'), confirmed_at=json_extract(metadata_json,'$.confirmedAt');
      DROP TRIGGER page_revision;
      ALTER TABLE pages ADD COLUMN status TEXT NOT NULL DEFAULT 'received' CHECK(status IN ('received','queued','parsing','review','confirmed','failed'));
      ALTER TABLE pages ADD COLUMN updated_at INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE pages ADD COLUMN error TEXT;
      UPDATE pages SET status=json_extract(metadata_json,'$.status'),updated_at=json_extract(metadata_json,'$.updatedAt'),error=json_extract(metadata_json,'$.error');`);
        for (const row of db.prepare('SELECT * FROM textbooks').all()) {
            const book = bookSchema.parse({ ...JSON.parse(String(row.metadata_json)), format: 1, id: row.book_id, title: row.title, subject: row.subject_id, expectedPages: row.expected_pages, revision: row.row_revision });
            saveOrganization(db, book);
        }
        for (const row of db.prepare(`SELECT p.*,f.relative_path,f.sha256,f.media_type FROM pages p LEFT JOIN files f ON f.file_id=p.original_file_id`).all()) {
            const page = pageSchema.parse({ ...JSON.parse(String(row.metadata_json)), format: 1, id: row.page_id, bookId: row.book_id,
                position: row.position, printedPage: row.printed_page, original: row.relative_path, sha256: row.sha256, mediaType: row.media_type,
                revision: row.row_revision, excluded: !!row.excluded, duplicateOf: row.duplicate_of ?? undefined });
            savePageMetadata(db, page);
        }
        db.exec(`DROP TABLE legacy_page_assets;
      ALTER TABLE textbooks DROP COLUMN metadata_json;
      DROP TRIGGER page_file_type;
      ALTER TABLE pages DROP COLUMN original_file_id;
      ALTER TABLE pages DROP COLUMN metadata_json;
      CREATE TRIGGER page_revision BEFORE UPDATE ON pages
      WHEN NEW.page_id IS NOT OLD.page_id OR NEW.book_id IS NOT OLD.book_id OR
        (OLD.markdown_file_id IS NOT NULL AND NEW.markdown_file_id IS NOT OLD.markdown_file_id) OR NEW.row_revision <> OLD.row_revision + 1
      BEGIN SELECT RAISE(ABORT, 'Keep page identity and increment its row revision'); END;`);
    });
}
/** Replace an optional organization task in the same transaction as the book. */
export function saveOrganization(db, book) {
    const o = book.organization;
    db.prepare('DELETE FROM textbook_organization WHERE book_id=?').run(book.id);
    if (o)
        db.prepare('INSERT INTO textbook_organization VALUES(?,?,?,?,?,?,?)').run(book.id, o.key, o.state, o.attempts, o.sessionId, o.message, o.retryAt ?? null);
}
/** Project one book and its current organization task. */
export function readBook(db, id) {
    const b = db.prepare('SELECT * FROM textbooks WHERE book_id=?').get(id);
    if (!b)
        return;
    const o = db.prepare('SELECT * FROM textbook_organization WHERE book_id=?').get(id);
    return bookSchema.parse({ format: 1, id, title: b.title, subject: b.subject_id, expectedPages: b.expected_pages, revision: b.row_revision,
        ...(b.grade != null && { grade: b.grade }), ...(b.semester != null && { semester: b.semester }),
        ...(b.enabled !== null && { enabled: !!b.enabled }), ...(b.confirmed_at !== null && { confirmedAt: b.confirmed_at }),
        ...(o && { organization: { key: o.request_key, state: o.state, attempts: o.attempts, sessionId: o.session_id, message: o.message, retryAt: o.retry_at ?? undefined } }) });
}
/** Retain the original upload descriptor separately from mutable proofreading data. */
export function savePageMetadata(db, page) {
    const { id, selection, job } = page;
    if (page.original)
        db.prepare('INSERT INTO textbook_page_originals VALUES(?,?,?,?,?,?) ON CONFLICT(page_id) DO NOTHING').run(id, page.original, page.sha256, page.mediaType, page.width, page.height);
    db.prepare('DELETE FROM textbook_page_selection WHERE page_id=?').run(id);
    if (selection)
        db.prepare('INSERT INTO textbook_page_selection VALUES(?,?,?,?)').run(id, selection.source, selection.reason, selection.replacementId ?? null);
    db.prepare('DELETE FROM textbook_page_tasks WHERE page_id=?').run(id);
    if (job)
        db.prepare('INSERT INTO textbook_page_tasks VALUES(?,?,?,?,?,?,?,?,?,?)').run(id, job.id, job.model.provider, job.model.model, job.sessionId ?? null, job.startedAt ?? null, job.attempts ?? null, job.retryAt ?? null, job.correction?.attempt ?? null, job.correction?.feedback ?? null);
    db.prepare('DELETE FROM textbook_page_content WHERE page_id=?').run(id);
    for (const kind of ['content', 'candidate']) {
        const content = page[kind];
        if (!content)
            continue;
        db.prepare('INSERT INTO textbook_page_content VALUES(?,?,?,?)').run(id, kind, content.path, content.source);
        const issue = db.prepare('INSERT INTO textbook_page_issues VALUES(?,?,?,?)');
        content.issues.forEach((message, i) => issue.run(id, kind, i, message));
        const asset = db.prepare('INSERT INTO page_assets VALUES(?,?,?,?,?,?,?,?)');
        content.assets.forEach((a, i) => asset.run(id, kind, i, a.path, a.left, a.top, a.width, a.height));
    }
}
/** Assemble editable page data without reading the original image. */
export function readTextbookPage(db, bookId, id) {
    const p = db.prepare('SELECT * FROM pages WHERE book_id=? AND page_id=?').get(bookId, id);
    if (!p)
        return;
    const original = db.prepare('SELECT * FROM textbook_page_originals WHERE page_id=?').get(id);
    const selection = db.prepare('SELECT * FROM textbook_page_selection WHERE page_id=?').get(id);
    const job = db.prepare('SELECT * FROM textbook_page_tasks WHERE page_id=?').get(id);
    const contents = db.prepare('SELECT * FROM textbook_page_content WHERE page_id=?').all(id);
    const assets = db.prepare('SELECT * FROM page_assets WHERE page_id=? ORDER BY position').all(id);
    const issues = db.prepare('SELECT * FROM textbook_page_issues WHERE page_id=? ORDER BY position').all(id);
    return pageSchema.parse({ format: 1, id, bookId, position: p.position, printedPage: p.printed_page, status: p.status, updatedAt: p.updated_at,
        original: original?.relative_path ?? '', sha256: original?.sha256 ?? '', mediaType: original?.media_type ?? '', width: original?.width ?? 0, height: original?.height ?? 0,
        revision: p.row_revision, excluded: !!p.excluded, ...(p.duplicate_of && { duplicateOf: p.duplicate_of }), ...(p.error !== null && { error: p.error }),
        ...(selection && { selection: { source: selection.source, reason: selection.reason, replacementId: selection.replacement_id ?? undefined } }),
        ...(job && { job: { id: job.request_id, model: { provider: job.provider, model: job.model }, sessionId: job.session_id ?? undefined,
                startedAt: job.started_at ?? undefined, attempts: job.attempts ?? undefined, retryAt: job.retry_at ?? undefined,
                ...(job.correction_attempt !== null && { correction: { attempt: job.correction_attempt, feedback: job.correction_feedback } }) } }),
        ...Object.fromEntries(contents.map(c => [c.kind, { path: c.path, source: c.source,
                assets: assets.filter(a => a.kind === c.kind).map(a => ({ path: a.path, left: a.left_px, top: a.top_px, width: a.width, height: a.height })),
                issues: issues.filter(i => i.kind === c.kind).map(i => i.issue),
            }])),
    });
}
//# sourceMappingURL=textbook-metadata.js.map