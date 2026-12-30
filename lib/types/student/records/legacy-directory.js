import { knowledgeIndexSchema } from "../knowledge/schema.js";
/** Decode the previous relational layout during upgrade only. */
export function readV3Directory(db, bookId, indexHash) {
    const key = [bookId, indexHash];
    const row = db.prepare('SELECT * FROM textbook_directory_versions WHERE book_id=? AND index_hash=?').get(...key);
    if (!row)
        return;
    const requests = db.prepare('SELECT kind,digest FROM textbook_directory_requests WHERE book_id=? AND index_hash=? ORDER BY ordinal').all(...key);
    const lessons = new Map();
    for (const l of db.prepare('SELECT * FROM textbook_lessons WHERE book_id=? AND index_hash=? ORDER BY ordinal').all(...key)) {
        const id = String(l.lesson_id);
        lessons.set(id, { id, unit: String(l.unit), title: String(l.title), supplemental: !!l.supplemental, pageIds: [] });
    }
    const pages = db.prepare('SELECT * FROM textbook_directory_pages WHERE book_id=? AND index_hash=? ORDER BY position').all(...key).map(p => {
        lessons.get(String(p.lesson_id)).pageIds.push(String(p.page_id));
        return { id: p.page_id, sha256: p.archived_photo_hash, contentSha256: p.content_hash, contentPath: p.content_path, position: p.position };
    });
    const concepts = new Map();
    for (const c of db.prepare('SELECT * FROM textbook_concept_versions WHERE book_id=? AND index_hash=? ORDER BY ordinal').all(...key)) {
        const id = String(c.concept_id);
        concepts.set(id, { id, name: String(c.name), definition: String(c.definition), example: String(c.example), foundation: String(c.foundation), sources: [], related: [] });
    }
    for (const s of db.prepare('SELECT * FROM textbook_concept_source_order WHERE book_id=? AND index_hash=? ORDER BY concept_id,ordinal').all(...key)) {
        concepts.get(String(s.concept_id)).sources.push({ lessonId: String(s.lesson_id), pageId: String(s.page_id) });
    }
    for (const r of db.prepare('SELECT * FROM textbook_concept_relations WHERE book_id=? AND index_hash=? ORDER BY concept_id,ordinal').all(...key)) {
        concepts.get(String(r.concept_id)).related.push(String(r.related_id));
    }
    return knowledgeIndexSchema.parse({ format: 1, bookId, pages, lessons: [...lessons.values()], concepts: [...concepts.values()], review: {
            model: row.model, candidateSha256: indexHash, at: row.reviewed_at, minimumScore: row.minimum_score, threshold: row.threshold,
            requests: requests.filter(r => r.kind === 'request').map(r => r.digest),
            ...(row.uncontested_minimum_score !== null ? { uncontestedMinimumScore: row.uncontested_minimum_score, adjudications: requests.filter(r => r.kind === 'adjudication').map(r => r.digest) } : {}),
        } });
}
/** Keep only the outgoing content needed to resolve existing references during this transaction. */
export function legacyReferences(db) {
    const has = (table) => db.prepare("SELECT 1 FROM sqlite_schema WHERE name=?").get(table);
    const result = [];
    if (!has('workbook_catalog_history') && !has('textbook_directory_versions'))
        return result;
    const used = new Set();
    const collect = (sql) => {
        for (const row of db.prepare(sql).all())
            if (row.digest)
                used.add(JSON.stringify([row.book, row.digest]));
    };
    if (has('workbook_pages')) {
        const legacy = db.prepare("SELECT 1 FROM pragma_table_info('workbook_pages') WHERE name='body'").get();
        collect(legacy
            ? "SELECT DISTINCT json_extract(w.body,'$.bookId') book,json_extract(p.body,'$.indexHash') digest FROM workbook_pages p JOIN workbooks w ON p.workbook=w.id"
            : 'SELECT DISTINCT w.book_id book,p.index_hash digest FROM workbook_pages p JOIN workbooks w ON p.workbook=w.id');
    }
    if (has('mistake_links'))
        collect('SELECT DISTINCT bookId book,indexSha256 digest FROM mistake_links');
    else if (has('mistake_current'))
        collect("SELECT DISTINCT json_extract(l.value,'$.bookId') book,json_extract(l.value,'$.indexSha256') digest FROM mistake_current m,json_each(m.body,'$.links') l");
    if (has('workbook_catalog_history')) {
        for (const row of db.prepare('SELECT * FROM workbook_catalog_history').all()) {
            if (!used.has(JSON.stringify([row.book_id, row.index_hash])))
                continue;
            const index = knowledgeIndexSchema.parse(JSON.parse(String(row.index_json)));
            if (index.bookId !== row.book_id || index.review.candidateSha256 !== row.index_hash)
                throw new Error('Invalid historical textbook reference');
            result.push(index);
        }
        db.exec('DROP TABLE workbook_catalog_history');
    }
    if (has('textbook_directory_versions')) {
        for (const row of db.prepare('SELECT book_id,index_hash FROM textbook_directory_versions JOIN books USING(book_id) WHERE index_hash<>directory_hash').all()) {
            if (!used.has(JSON.stringify([row.book_id, row.index_hash])))
                continue;
            const index = readV3Directory(db, String(row.book_id), String(row.index_hash));
            if (index)
                result.push(index);
        }
    }
    return result;
}
//# sourceMappingURL=legacy-directory.js.map