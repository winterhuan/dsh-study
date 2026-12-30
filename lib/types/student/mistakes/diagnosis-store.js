import { migrateTables } from "../shared-io.js";
import { storedMistakeDiagnosisJobSchema } from "./diagnosis.js";
const tables = `
CREATE TABLE IF NOT EXISTS mistake_diagnosis_jobs(
  owner TEXT PRIMARY KEY, id TEXT NOT NULL, status TEXT NOT NULL, error TEXT,
  completed_chunks INTEGER NOT NULL, total_chunks INTEGER NOT NULL, failed_chunks INTEGER NOT NULL,
  next_chunk INTEGER NOT NULL CHECK(next_chunk BETWEEN 0 AND total_chunks),
  has_misses INTEGER NOT NULL CHECK(has_misses IN (0,1)), updated_at INTEGER NOT NULL CHECK(updated_at>=0)
) STRICT;
CREATE TABLE IF NOT EXISTS diagnosis_targets(
  owner TEXT NOT NULL REFERENCES mistake_diagnosis_jobs ON DELETE CASCADE,
  mistake_id TEXT NOT NULL, position INTEGER NOT NULL, chunk INTEGER, slot INTEGER, revision INTEGER,
  subject TEXT, number TEXT, stem TEXT, first_response TEXT,
  result_position INTEGER, diagnosis TEXT, miss_position INTEGER, reason TEXT, skill TEXT,
  PRIMARY KEY(owner,mistake_id), UNIQUE(owner,position), UNIQUE(owner,chunk,slot),
  UNIQUE(owner,result_position), UNIQUE(owner,miss_position),
  CHECK((chunk IS NULL)=(slot IS NULL) AND (chunk IS NULL)=(revision IS NULL)),
  CHECK((result_position IS NULL)=(diagnosis IS NULL) AND (miss_position IS NULL)=(reason IS NULL))
) STRICT;
CREATE TABLE IF NOT EXISTS diagnosis_links(
  owner TEXT NOT NULL, mistake_id TEXT NOT NULL, position INTEGER NOT NULL,
  book_id TEXT NOT NULL, page_id TEXT NOT NULL, lesson_id TEXT, concept_id TEXT,
  index_sha256 TEXT, content_sha256 TEXT NOT NULL, label TEXT NOT NULL,
  PRIMARY KEY(owner,mistake_id,position),
  FOREIGN KEY(owner,mistake_id) REFERENCES diagnosis_targets ON DELETE CASCADE
) STRICT;
CREATE TABLE IF NOT EXISTS diagnosis_tags(
  owner TEXT NOT NULL, mistake_id TEXT NOT NULL, position INTEGER NOT NULL, tag TEXT NOT NULL,
  PRIMARY KEY(owner,mistake_id,position),
  FOREIGN KEY(owner,mistake_id) REFERENCES diagnosis_targets ON DELETE CASCADE
) STRICT;`;
export function ensureDiagnosis(db, currentOwner) {
    const legacy = db.prepare("SELECT 1 FROM pragma_table_info('mistake_diagnosis_jobs') WHERE name='payload'").get();
    if (!legacy) {
        db.exec(tables);
        return;
    }
    const previous = db.prepare('SELECT payload, updated_at FROM mistake_diagnosis_jobs WHERE singleton=1').get();
    db.exec('DROP TABLE mistake_diagnosis_jobs;' + tables);
    if (!previous)
        return;
    const job = storedMistakeDiagnosisJobSchema.parse(JSON.parse(String(previous.payload)));
    const lookup = db.prepare('SELECT owner FROM mistake_current WHERE key=?');
    const owners = new Set(job.mistakeIds.flatMap(id => {
        const row = lookup.get('question/' + id);
        return row ? [String(row.owner)] : [];
    }));
    if (owners.size > 1)
        throw new Error('A saved diagnosis spans multiple learning profiles.');
    saveDiagnosis(db, [...owners][0] ?? currentOwner, job, Number(previous.updated_at));
}
export function saveDiagnosis(db, owner, value, updatedAt = Date.now()) {
    if (Buffer.byteLength(JSON.stringify(value)) > 8_388_608)
        throw new Error('Student diagnosis job exceeds the storage limit.');
    const { snapshot, mistakeIds, chunks, nextChunk } = storedMistakeDiagnosisJobSchema.parse(value);
    migrateTables(db, () => {
        db.prepare('DELETE FROM mistake_diagnosis_jobs WHERE owner=?').run(owner);
        db.prepare('INSERT INTO mistake_diagnosis_jobs VALUES(?,?,?,?,?,?,?,?,?,?)').run(owner, snapshot.id, snapshot.status, snapshot.error ?? null, snapshot.completedChunks, snapshot.totalChunks, snapshot.failedChunks, nextChunk, Number(snapshot.misses !== undefined), updatedAt);
        const target = db.prepare('INSERT INTO diagnosis_targets(owner,mistake_id,position) VALUES(?,?,?)');
        mistakeIds.forEach((id, i) => target.run(owner, id, i));
        const input = db.prepare(`UPDATE diagnosis_targets SET chunk=?,slot=?,revision=?,subject=?,number=?,stem=?,first_response=?
      WHERE owner=? AND mistake_id=? AND revision IS NULL`);
        chunks.forEach(({ subject, group }, chunk) => group.forEach((item, slot) => {
            if (subject !== item.subject || input.run(chunk, slot, item.revision, subject, item.number, item.stem, item.actualWrongAnswer ?? null, owner, item.id).changes !== 1)
                throw new Error('Invalid diagnosis input');
        }));
        const result = db.prepare(`UPDATE diagnosis_targets SET result_position=?,diagnosis=?
      WHERE owner=? AND mistake_id=? AND revision=? AND result_position IS NULL`);
        const link = db.prepare('INSERT INTO diagnosis_links VALUES(?,?,?,?,?,?,?,?,?,?)');
        const tag = db.prepare('INSERT INTO diagnosis_tags VALUES(?,?,?,?)');
        snapshot.items.forEach((item, i) => {
            if (result.run(i, item.diagnosis, owner, item.mistakeId, item.revision).changes !== 1)
                throw new Error('Invalid diagnosis result');
            item.links.forEach((l, pos) => link.run(owner, item.mistakeId, pos, l.bookId, l.pageId, l.lessonId ?? null, l.conceptId ?? null, l.indexSha256 ?? null, l.contentSha256, l.label));
            item.errorTags.forEach((t, pos) => tag.run(owner, item.mistakeId, pos, t));
        });
        const miss = db.prepare(`UPDATE diagnosis_targets SET miss_position=?,reason=?,skill=?
      WHERE owner=? AND mistake_id=? AND revision=? AND miss_position IS NULL`);
        snapshot.misses?.forEach((item, i) => {
            if (miss.run(i, item.reason, item.skill ?? null, owner, item.mistakeId, item.revision).changes !== 1)
                throw new Error('Invalid diagnosis miss');
        });
    });
}
export function readDiagnosis(db, owner) {
    const job = db.prepare('SELECT * FROM mistake_diagnosis_jobs WHERE owner=?').get(owner);
    if (!job)
        return undefined;
    const targets = db.prepare('SELECT * FROM diagnosis_targets WHERE owner=? ORDER BY position').all(owner);
    const links = db.prepare('SELECT * FROM diagnosis_links WHERE owner=? AND mistake_id=? ORDER BY position');
    const tags = db.prepare('SELECT tag FROM diagnosis_tags WHERE owner=? AND mistake_id=? ORDER BY position');
    const chunks = Array.from({ length: Number(job.total_chunks) }, (_, i) => {
        const group = targets.filter(t => t.chunk === i).sort((a, b) => Number(a.slot) - Number(b.slot)).map(t => ({
            id: t.mistake_id, revision: t.revision, subject: t.subject, number: t.number, stem: t.stem,
            ...(t.first_response === null ? {} : { actualWrongAnswer: t.first_response }),
        }));
        return { subject: group[0]?.subject, group };
    });
    const items = targets.filter(t => t.result_position !== null).sort((a, b) => Number(a.result_position) - Number(b.result_position)).map(t => ({
        mistakeId: t.mistake_id, revision: t.revision, diagnosis: t.diagnosis,
        errorTags: tags.all(owner, String(t.mistake_id)).map(r => r.tag),
        links: links.all(owner, String(t.mistake_id)).map(l => ({
            bookId: l.book_id, pageId: l.page_id, contentSha256: l.content_sha256, label: l.label,
            ...(l.lesson_id === null ? {} : { lessonId: l.lesson_id }), ...(l.concept_id === null ? {} : { conceptId: l.concept_id }),
            ...(l.index_sha256 === null ? {} : { indexSha256: l.index_sha256 }),
        })),
    }));
    const misses = targets.filter(t => t.miss_position !== null).sort((a, b) => Number(a.miss_position) - Number(b.miss_position)).map(t => ({
        mistakeId: t.mistake_id, revision: t.revision, reason: t.reason, ...(t.skill === null ? {} : { skill: t.skill }),
    }));
    return storedMistakeDiagnosisJobSchema.parse({
        mistakeIds: targets.map(t => t.mistake_id), chunks, nextChunk: job.next_chunk,
        snapshot: { id: job.id, status: job.status, items, ...(job.has_misses ? { misses } : {}),
            completedChunks: job.completed_chunks, totalChunks: job.total_chunks, failedChunks: job.failed_chunks,
            ...(job.error === null ? {} : { error: job.error }) },
    });
}
//# sourceMappingURL=diagnosis-store.js.map