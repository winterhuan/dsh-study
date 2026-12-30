import { z } from 'zod';
import { migrateTables } from "../shared-io.js";
import { modelSchema, processingSchema } from "../textbooks/schema.js";
import { clearPublishedCandidates } from "./directory.js";
export const activeIndex = "kind='index' AND state IN ('queued','reviewing','generating','checking')";
const indexStates = processingSchema.shape.state.options.map(state => `'${state}'`).join(', ');
const jobTable = `CREATE TABLE IF NOT EXISTS textbook_jobs (
  job_id TEXT PRIMARY KEY,
  book_id TEXT NOT NULL REFERENCES textbooks(book_id),
  page_id TEXT,
  kind TEXT NOT NULL CHECK (kind IN ('parse', 'index')),
  request_key TEXT NOT NULL,
  input_hash TEXT NOT NULL CHECK (length(input_hash) = 64 AND input_hash NOT GLOB '*[^0-9a-f]*'),
  base_revision INTEGER NOT NULL CHECK (base_revision > 0),
  provider TEXT NOT NULL,
  model TEXT NOT NULL,
  state TEXT NOT NULL,
  session_id TEXT,
  page_position INTEGER CHECK (page_position IS NULL OR page_position > 0),
  completed_pages INTEGER NOT NULL DEFAULT 0 CHECK (completed_pages >= 0),
  total_pages INTEGER NOT NULL DEFAULT 0 CHECK (total_pages >= 0),
  source_key TEXT,
  attempts INTEGER CHECK (attempts IS NULL OR attempts >= 0),
  retry_at INTEGER,
  automatic INTEGER CHECK (automatic IS NULL OR automatic IN (0, 1)),
  retry_uncertain INTEGER NOT NULL DEFAULT 0 CHECK (retry_uncertain IN (0, 1)),
  message TEXT,
  error TEXT,
  created_at INTEGER NOT NULL CHECK (created_at >= 0),
  updated_at INTEGER NOT NULL CHECK (updated_at >= created_at),
  UNIQUE (book_id, request_key),
  FOREIGN KEY (book_id, page_id) REFERENCES pages (book_id, page_id),
  CHECK ((kind = 'parse' AND page_id IS NOT NULL AND state IN ('queued','running','succeeded','failed','uncertain','conflict','cancelled'))
    OR (kind = 'index' AND page_id IS NULL AND state IN (${indexStates})))
) STRICT;`;
const artifactTable = `CREATE TABLE IF NOT EXISTS textbook_job_artifacts (
  job_id TEXT NOT NULL REFERENCES textbook_jobs(job_id) ON DELETE CASCADE,
  purpose TEXT NOT NULL CHECK (purpose IN ('review', 'adjudication', 'page-checkpoint', 'knowledge-candidate', 'other')),
  path TEXT NOT NULL,
  file_id TEXT NOT NULL REFERENCES files(file_id),
  PRIMARY KEY (job_id, path)
) STRICT;`;
const indexes = `
CREATE INDEX IF NOT EXISTS textbook_jobs_book_kind_created ON textbook_jobs(book_id, kind, created_at DESC);
CREATE INDEX IF NOT EXISTS textbook_jobs_book_created ON textbook_jobs(book_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS one_page_job ON textbook_jobs(page_id) WHERE kind = 'parse' AND state IN ('queued', 'running');
CREATE UNIQUE INDEX IF NOT EXISTS one_index_job ON textbook_jobs(book_id) WHERE ${activeIndex};
CREATE INDEX IF NOT EXISTS textbook_job_artifacts_path ON textbook_job_artifacts(path);
CREATE INDEX IF NOT EXISTS textbook_job_artifacts_file ON textbook_job_artifacts(file_id);
CREATE INDEX IF NOT EXISTS textbook_job_artifacts_job_purpose ON textbook_job_artifacts(job_id, purpose);`;
export function artifactPurpose(path) {
    if (/\/reviews\/[^/]+\.independent\.json$/u.test(path))
        return 'adjudication';
    if (/\/reviews\/[^/]+\.json$/u.test(path))
        return 'review';
    if (path.endsWith('/knowledge-candidate.json'))
        return 'knowledge-candidate';
    if (path.endsWith('/review-summary.json'))
        return 'other';
    if (/\/processing\/[^/]+\/[^/]+\.json$/u.test(path))
        return 'page-checkpoint';
    return 'other';
}
const artifacts = z.record(z.string(), z.json());
const emptyCheckpoint = z.strictObject({});
function migrateLegacyJobs(db, save) {
    const insert = db.prepare(`INSERT INTO textbook_jobs(rowid,job_id,book_id,page_id,kind,request_key,input_hash,base_revision,provider,model,state,
    session_id,page_position,completed_pages,total_pages,source_key,attempts,retry_at,automatic,retry_uncertain,message,error,created_at,updated_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
    const revision = db.prepare('INSERT INTO record_revisions(path,revision) VALUES(?,1) ON CONFLICT(path) DO NOTHING');
    for (const row of db.prepare('SELECT * FROM temp.textbook_jobs_legacy ORDER BY old_rowid').iterate()) {
        const model = modelSchema.parse(JSON.parse(String(row.model_json)));
        const checkpoint = JSON.parse(String(row.checkpoint_json));
        const job = row.kind === 'index' ? processingSchema.parse(checkpoint) : undefined;
        if (job) {
            if (job.id !== row.request_key || job.bookId !== row.book_id || model.provider !== job.model.provider || model.model !== job.model.model) {
                throw new Error('Textbook checkpoint does not match its task.');
            }
            revision.run(`.study/textbooks/${job.bookId}/processing.json`);
        }
        else
            emptyCheckpoint.parse(checkpoint);
        insert.run(row.old_rowid, row.job_id, row.book_id, row.page_id, row.kind, row.request_key, row.input_hash, row.base_revision, model.provider, model.model, job?.state ?? row.state, job?.sessionId ?? null, job?.pagePosition ?? null, job?.completedPages ?? 0, job?.totalPages ?? 0, job?.sourceKey ?? null, job?.attempts ?? null, job?.retryAt ?? null, job?.automatic === undefined ? null : Number(job.automatic), Number(job?.retryUncertain ?? false), job?.message ?? null, row.error, row.created_at, job?.updatedAt ?? row.updated_at);
        for (const [path, value] of Object.entries(artifacts.parse(JSON.parse(String(row.artifacts_json))))) {
            save(String(row.job_id), String(row.book_id), path, value);
            revision.run(path);
        }
    }
    // Replacing a job used to update only its coarse state, leaving an active checkpoint behind.
    db.exec(`DROP TABLE temp.textbook_jobs_legacy;
    UPDATE textbook_jobs SET state='stale' WHERE ${activeIndex} AND rowid NOT IN (
      SELECT rowid FROM (SELECT rowid, row_number() OVER (PARTITION BY book_id ORDER BY created_at DESC,rowid DESC) AS rank
        FROM textbook_jobs WHERE kind='index') WHERE rank=1
    )`);
}
/** Stage old rows without renaming tables while other workspace triggers are still being installed. */
export function ensureTextbookJobs(db, save) {
    migrateTables(db, () => {
        const legacy = db.prepare("SELECT 1 FROM pragma_table_info('textbook_jobs') WHERE name='model_json'").get();
        const inline = db.prepare("SELECT 1 FROM pragma_table_info('textbook_job_artifacts') WHERE name='body'").get();
        if (legacy && db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='textbook_job_artifacts'").get()
            && db.prepare('SELECT 1 FROM textbook_job_artifacts LIMIT 1').get())
            throw new Error('Conflicting textbook artifact tables.');
        if (inline)
            db.exec(`CREATE TEMP TABLE textbook_inline_artifacts AS SELECT * FROM textbook_job_artifacts;
      DROP TABLE textbook_job_artifacts`);
        if (legacy)
            db.exec(`CREATE TEMP TABLE textbook_jobs_legacy AS SELECT rowid AS old_rowid,* FROM textbook_jobs;
      DROP TABLE textbook_jobs`);
        db.exec(jobTable + artifactTable);
        if (legacy)
            migrateLegacyJobs(db, save);
        if (inline) {
            const revision = db.prepare('INSERT INTO record_revisions(path,revision) VALUES(?,1) ON CONFLICT(path) DO NOTHING');
            for (const row of db.prepare('SELECT job_id,book_id,path,body FROM temp.textbook_inline_artifacts LEFT JOIN textbook_jobs USING(job_id)').iterate()) {
                if (row.book_id === null)
                    throw new Error('Textbook artifact has no matching job.');
                save(String(row.job_id), String(row.book_id), String(row.path), JSON.parse(String(row.body)));
                revision.run(row.path);
            }
            db.exec('DROP TABLE temp.textbook_inline_artifacts');
        }
        db.exec(indexes);
        if (legacy || inline)
            clearPublishedCandidates(db);
    });
}
//# sourceMappingURL=textbook-jobs.js.map