import { randomUUID } from 'node:crypto';
import { clearQuestionSuggestions, replaceQuestionPoints } from "../records/learning.js";
import { materialReader } from "./materials.js";
import { createWorkbookTables, ensureQuestionMaterials } from "./section-tables.js";
import { legacyScans } from "./legacy-scans.js";
import { readScope, resolveSection } from "./sections.js";
import { beginActivity, readResult, response, storeLinks, storeResponse } from "./answers.js";
import { pageSchema, workbookSchema, questionRound, settled } from "./schema.js";
export function workbookTransaction(db, action) {
    db.exec('SAVEPOINT workbook_rows');
    try {
        const value = action();
        db.exec('RELEASE workbook_rows');
        return value;
    }
    catch (error) {
        db.exec('ROLLBACK TO workbook_rows; RELEASE workbook_rows');
        throw error;
    }
}
const bookQuery = `SELECT w.*,t.subject_id subject FROM workbooks w JOIN textbooks t ON t.book_id=w.textbook_id`;
function readBook(row) {
    return workbookSchema.parse({ id: row.id, title: row.title, subject: row.subject, bookId: row.textbook_id ?? row.book_id, archived: !!row.archived });
}
/** Transactional scan projection over shared questions, sections and activity records. */
export class WorkbookRows {
    db;
    constructor(db, migrate) {
        this.db = db;
        const columns = db.prepare('PRAGMA table_info(workbooks)').all().map(r => r.name);
        if (columns.includes('textbook_id')) {
            ensureQuestionMaterials(db);
            return;
        }
        workbookTransaction(db, () => {
            if (!columns.length) {
                createWorkbookTables(db);
                return;
            }
            const books = new Map(db.prepare('SELECT * FROM workbooks ORDER BY rowid').all().map(r => {
                const book = r.body ? workbookSchema.parse(JSON.parse(String(r.body))) : readBook(r);
                if (book.id !== r.id)
                    throw new Error('练习册编号不一致');
                return [book.id, { owner: String(r.owner), book }];
            }));
            const scans = columns.includes('body') ? db.prepare('SELECT * FROM workbook_pages ORDER BY rowid').all().map(r => {
                const collection = books.get(String(r.workbook));
                if (!collection)
                    throw new Error('练习页缺少所属练习册');
                const page = pageSchema.parse(migrate(collection.owner, collection.book, JSON.parse(String(r.body))));
                if (page.id !== r.id || page.workbookId !== r.workbook || page.number !== r.num || page.revision < Number(r.rev))
                    throw new Error('练习页编号或版本不一致');
                return page;
            }) : legacyScans(db);
            // Rename first so SQLite retargets all intake, job, split and recapture FKs.
            db.exec('PRAGMA defer_foreign_keys=ON; ALTER TABLE workbook_pages RENAME TO workbook_scans;');
            if (!columns.includes('body'))
                db.exec(`DROP TABLE workbook_attempt_links; DROP TABLE workbook_attempts;
        DROP TABLE workbook_question_knowledge_points; DROP TABLE workbook_questions;
        DROP TABLE workbook_photos; DROP TABLE workbook_page_lessons;`);
            db.exec('DROP TABLE workbook_scans; DROP TABLE workbooks;');
            createWorkbookTables(db);
            for (const { owner, book } of books.values())
                this.insert(owner, book);
            for (const page of scans.sort((a, b) => a.number - b.number)) {
                if (!this.save(page))
                    throw new Error('练习页缺少所属练习册');
            }
        });
    }
    book(owner, id) {
        const row = this.db.prepare(`${bookQuery} WHERE w.owner=? AND w.id=?`).get(owner, id);
        return row && readBook(row);
    }
    books(owner) {
        return this.db.prepare(`${bookQuery} WHERE w.owner=? ORDER BY w.rowid`).all(owner).map(readBook);
    }
    insert(owner, book) {
        if (this.db.prepare('SELECT subject_id FROM textbooks WHERE book_id=?').get(book.bookId)?.subject_id !== book.subject)
            throw new Error('教材或学科不匹配');
        this.db.prepare('INSERT INTO workbooks VALUES(?,?,?,?,?) ON CONFLICT(id) DO NOTHING').run(book.id, owner, book.bookId, book.title, Number(book.archived));
    }
    save(page, revision = 0, activity) {
        return workbookTransaction(this.db, () => {
            const db = this.db;
            const record = [page.number, page.revision, page.title, page.state, page.indexHash, page.date, page.submitted, Number(page.archived)];
            const row = revision ? db.prepare(`UPDATE workbook_scans SET num=?,rev=?,title=?,state=?,index_hash=?,date=?,submitted=?,archived=?
        WHERE id=? AND workbook=? AND rev=? RETURNING owner`).get(...record, page.id, page.workbookId, revision)
                : db.prepare('INSERT INTO workbook_scans SELECT ?,id,owner,?,?,?,?,?,?,?,? FROM workbooks WHERE id=? RETURNING owner').get(page.id, ...record, page.workbookId);
            if (!row)
                return false;
            const owner = String(row.owner), book = this.book(owner, page.workbookId);
            db.prepare('DELETE FROM workbook_photos WHERE page_id=?').run(page.id);
            db.prepare('DELETE FROM workbook_scan_lessons WHERE page_id=?').run(page.id);
            const photo = db.prepare('INSERT INTO workbook_photos VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
            page.photos.forEach((p, pos) => photo.run(page.id, pos, p.id, p.sha256, p.mediaType, p.width, p.height, p.state, p.error, p.requestId, p.sessionId ?? null, p.startedAt ?? null, p.model?.provider ?? null, p.model?.model ?? null, Number(page.sourceId === p.id), Number(page.answerKey === p.id)));
            const lesson = db.prepare('INSERT INTO workbook_scan_lessons VALUES(?,?,?)');
            page.lessons.forEach((id, i) => lesson.run(page.id, i, id));
            // An untranscribed source can have a scope without creating a placeholder question or answer.
            if (page.questions.length)
                db.prepare('DELETE FROM workbook_scan_placements WHERE page_id=?').run(page.id);
            else
                db.prepare(`INSERT INTO workbook_scan_placements VALUES(?,?) ON CONFLICT(page_id) DO UPDATE SET section_id=excluded.section_id`)
                    .run(page.id, resolveSection(db, book, page, 0));
            const prior = this.slots(page.id);
            if (prior.length > page.questions.length || page.results.some(r => !page.questions[r.index]))
                throw new Error('请保留原题位和作答记录');
            const done = settled(page), groups = new Map(), moved = new Set(), drafts = new Set();
            const attempt = (section, round, session, online, at, status) => {
                const key = JSON.stringify([section, round, session, online, at, status]);
                if (!groups.has(key))
                    groups.set(key, beginActivity(db, owner, section, session, online ? 'online' : 'scan', status, at, page.date));
                return groups.get(key);
            };
            page.questions.forEach((q, i) => {
                const old = prior[i], id = old ? String(old.question_id) : randomUUID(), round = questionRound(page, i);
                if (activity && !activity.indices.has(i))
                    return;
                const section = resolveSection(db, book, page, i);
                if (!old) {
                    db.prepare(`INSERT INTO questions(id,owner,subject_id,type,stem,reference_answer,created_at) VALUES(?,?,?,'workbook',?,?,?)`)
                        .run(id, owner, book.subject, q.prompt, q.reference, Date.now());
                    db.prepare('INSERT INTO workbook_scan_slots VALUES(?,?,?)').run(page.id, i, id);
                }
                else if (old.prompt !== q.prompt || old.reference !== q.reference) {
                    clearQuestionSuggestions(db, id);
                    db.prepare('UPDATE questions SET stem=?,reference_answer=?,revision=revision+1 WHERE id=? AND owner=?').run(q.prompt, q.reference, id, owner);
                }
                const review = page.attributions[i];
                if (review.status !== 'pending' || old?.reviewed_at != null)
                    replaceQuestionPoints(db, id, review.status === 'linked' ? review.targets : [], review.status === 'pending' ? null : review.reviewedAt);
                let phase = done.has(i) ? 'complete' : page.state === 'photo' ? 'edit' : page.state === 'complete' ? 'ready' : page.state;
                if (activity?.operation === 'grade' && !done.has(i))
                    phase = 'ready';
                if (activity?.operation === 'submit' && !q.response.trim())
                    phase = 'ready';
                if (activity?.operation === 'retake')
                    phase = 'ready';
                const position = old?.section_id === section ? Number(old.position) : Number(db.prepare('SELECT COALESCE(MAX(position)+1,0) n FROM workbook_questions WHERE section_id=?').get(section).n);
                if (old && old.section_id !== section)
                    db.prepare('DELETE FROM workbook_questions WHERE section_id=? AND question_id=?').run(old.section_id, id);
                db.prepare(`INSERT INTO workbook_questions VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(section_id,question_id) DO UPDATE SET
          number=excluded.number,manual=excluded.manual,skill_hint=excluded.skill_hint,round=excluded.round,phase=excluded.phase`)
                    .run(section, id, q.number, position, Number(!!page.assignments?.[i]), q.skillHint ?? null, round, phase);
                const existing = db.prepare(`SELECT d.*,a.attempt_id,a.confirmed,t.status,t.mode,a.display_response,a.judgment,a.first_status,a.first_response,a.corrected_response,a.marking FROM workbook_response_details d
          JOIN answers a ON a.id=d.answer_id JOIN attempts t ON t.id=a.attempt_id WHERE a.question_id=? AND d.active=1 AND t.source='workbook' AND t.owner=?`).all(id, owner);
                if (old && old.section_id !== section)
                    for (const r of existing)
                        moved.add(String(r.attempt_id));
                const current = existing.find(r => r.round === round);
                if (current && !current.confirmed && current.status !== 'graded')
                    drafts.add(String(current.attempt_id));
                const pristineBlank = !q.response.trim() && q.status === 'blank' && q.teacher === 'none' && !q.responseEvidence;
                if (!activity && pristineBlank && phase !== 'draft' && phase !== 'review' && (!current || (current.status === 'graded' && !current.confirmed))) {
                    if (current) {
                        db.prepare('DELETE FROM answers WHERE id=? AND confirmed=0').run(current.answer_id);
                        db.prepare(`DELETE FROM attempts WHERE id=? AND status='graded'
              AND NOT EXISTS(SELECT 1 FROM answers WHERE attempt_id=?)`).run(current.attempt_id, current.attempt_id);
                    }
                    return;
                }
                page.results.forEach((r, sequence) => {
                    if (r.index !== i)
                        return;
                    const saved = existing.find(v => v.round === r.round);
                    const answerId = String(saved?.answer_id ?? randomUUID());
                    if (!saved?.confirmed) {
                        const activityId = activity?.id ?? (saved?.status === 'submitted' ? String(saved.attempt_id) : attempt(section, r.round, r.sessionId, r.online, r.at, 'graded'));
                        storeResponse(db, activityId, answerId, id, position, r.question, r.round, r.sourceId, sequence, r.at);
                        db.prepare(`UPDATE attempts SET status='graded',source_session_id=?,submitted_at=?,mode=? WHERE id=?`).run(r.sessionId, r.at, r.online ? 'online' : 'scan', activityId);
                    }
                    storeLinks(db, answerId, r);
                });
                if (done.has(i))
                    return;
                if (!activity && current && old && current.display_response === q.response && current.teacher === q.teacher &&
                    current.judgment === (q.status === 'unclear' ? 'unreadable' : q.status) && current.first_status === (q.responseEvidence?.firstResponseStatus ?? null) &&
                    current.first_response === (q.responseEvidence?.firstResponse ?? null) && current.corrected_response === (q.responseEvidence?.correctedResponse ?? null) &&
                    current.marking === (q.responseEvidence?.marking ?? null) && old.number === q.number && old.phase === phase)
                    return;
                const online = page.submitted !== null || phase === 'draft';
                const status = phase === 'review' ? 'submitted' : phase === 'draft' ? 'draft' : page.results.length ? 'graded' : 'edit';
                const related = page.results.find(r => r.round === round && !prior[r.index]);
                const target = activity?.id ?? (current && (current.status !== 'graded' || phase === 'ready') ? String(current.attempt_id) :
                    related && phase === 'ready' ? attempt(section, round, related.sessionId, related.online, related.at, 'graded') : attempt(section, round, null, online, page.submitted, status));
                if (current && current.attempt_id !== target && current.status === 'graded')
                    db.prepare('UPDATE workbook_response_details SET active=0 WHERE answer_id=?').run(current.answer_id);
                const answerId = current && (current.attempt_id === target || current.status !== 'graded') ? String(current.answer_id) : randomUUID();
                storeResponse(db, target, answerId, id, position, q, round, page.sourceId, null, page.submitted);
                if (!activity)
                    db.prepare('UPDATE attempts SET status=?,submitted_at=?,mode=? WHERE id=? AND status!=\'graded\'').run(status, page.submitted, online ? 'online' : 'scan', target);
            });
            // Several scans can have separate drafts before the learner submits them as one section.
            for (const id of drafts)
                db.prepare(`DELETE FROM attempts WHERE id=? AND owner=? AND source='workbook'
        AND status IN ('draft','edit','submitted') AND NOT EXISTS (SELECT 1 FROM answers WHERE attempt_id=?)`).run(id, owner, id);
            for (const id of moved) {
                const destinations = db.prepare(`SELECT DISTINCT q.section_id FROM answers a JOIN workbook_questions q USING(question_id)
          JOIN workbook_sections s ON s.id=q.section_id WHERE a.attempt_id=? AND s.workbook_id=?`).all(id, book.id);
                if (destinations.length === 1)
                    db.prepare(`UPDATE attempts SET workbook_section_id=? WHERE id=? AND owner=? AND source='workbook'`)
                        .run(destinations[0].section_id, id, owner);
            }
            return true;
        });
    }
    slots(pageId) {
        return this.db.prepare(`SELECT x.question_index,w.*,q.stem prompt,q.reference_answer reference,q.reviewed_at,s.scope,s.unit_id,s.title
      FROM workbook_scan_slots x JOIN workbook_questions w USING(question_id) JOIN questions q ON q.id=w.question_id
      JOIN workbook_sections s ON s.id=w.section_id JOIN workbook_scans p ON p.id=x.page_id AND p.workbook=s.workbook_id
      WHERE x.page_id=? ORDER BY x.question_index`).all(pageId);
    }
    sectionItems(owner, workbookId, sectionId) {
        const items = this.db.prepare(`SELECT w.*,x.page_id,x.question_index FROM workbook_questions w JOIN workbook_sections s ON s.id=w.section_id
      JOIN workbook_question_sources x ON x.question_id=w.question_id AND x.workbook_id=s.workbook_id
      JOIN workbook_scans p ON p.id=x.page_id WHERE s.id=? AND s.workbook_id=? AND p.owner=? AND p.archived=0 ORDER BY w.position`).all(sectionId, workbookId, owner);
        const materials = materialReader(this.db, owner);
        const pages = new Map();
        return items.map(r => {
            const pageId = String(r.page_id), index = Number(r.question_index);
            if (!pages.has(pageId))
                pages.set(pageId, this.page(owner, pageId));
            const page = pages.get(pageId);
            return { questionId: String(r.question_id), materials: materials(String(r.question_id)), pageId, index, revision: page.revision, round: Number(r.round), question: page.questions[index], phase: r.phase };
        });
    }
    page(owner, id) {
        const row = this.db.prepare('SELECT * FROM workbook_scans WHERE owner=? AND id=?').get(owner, id);
        return row && this.project(row);
    }
    pages(owner, workbookId) {
        return workbookTransaction(this.db, () => this.db.prepare(`SELECT * FROM workbook_scans WHERE (? IS NULL OR owner=?)
      AND (? IS NULL OR workbook=?) ORDER BY ${workbookId ? 'rowid' : 'num'}`).all(owner ?? null, owner ?? null, workbookId ?? null, workbookId ?? null).map(row => this.project(row)));
    }
    project(p) {
        const db = this.db, id = String(p.id), slots = this.slots(id);
        const photos = db.prepare('SELECT * FROM workbook_photos WHERE page_id=? ORDER BY pos').all(id), key = photos.find(r => r.is_key);
        const lessons = db.prepare('SELECT lesson_id FROM workbook_scan_lessons WHERE page_id=? ORDER BY pos').all(id).map(r => String(r.lesson_id));
        const extra = Map.groupBy(db.prepare(`SELECT x.question_index,m.page_id FROM workbook_scan_slots x
      JOIN workbook_question_materials m USING(question_id) WHERE x.page_id=? ORDER BY m.position`).all(id), r => r.question_index);
        const targets = Map.groupBy(db.prepare(`SELECT x.question_index,k.name,l.* FROM workbook_scan_slots x JOIN question_knowledge_points l USING(question_id)
      JOIN knowledge_points k ON k.id=l.knowledge_point_id WHERE x.page_id=? ORDER BY l.position`).all(id), r => r.question_index);
        const rows = db.prepare(`SELECT x.question_index,a.*,d.*,t.mode,t.source_session_id FROM workbook_scan_slots x JOIN answers a USING(question_id)
      JOIN workbook_response_details d ON d.answer_id=a.id JOIN attempts t ON t.id=a.attempt_id
      WHERE x.page_id=? AND t.owner=? AND t.source='workbook' AND d.active=1 ORDER BY d.sequence`).all(id, p.owner);
        const links = Map.groupBy(db.prepare(`SELECT l.* FROM workbook_scan_slots x JOIN answers a USING(question_id)
      JOIN workbook_response_links l ON l.answer_id=a.id WHERE x.page_id=? ORDER BY l.pos`).all(id), r => r.answer_id);
        const scopes = Map.groupBy(db.prepare(`SELECT x.question_index,substr(l.lesson_id,length(w.textbook_id)+2) lesson FROM workbook_scan_slots x
      JOIN workbook_questions q USING(question_id) JOIN workbook_section_lessons l USING(section_id)
      JOIN workbooks w ON w.id=? WHERE x.page_id=? ORDER BY l.position`).all(p.workbook, id), r => r.question_index);
        const questionLessons = slots.map((_, i) => (scopes.get(i) ?? []).map(r => String(r.lesson)));
        const assignments = slots.map((r, i) => r.manual ? readScope(r, questionLessons[i]) : null);
        const rounds = slots.map(r => Number(r.round)), round = Math.max(0, ...rounds);
        return pageSchema.parse({ id, workbookId: p.workbook, number: p.num, revision: p.rev, title: p.title, state: p.state, indexHash: p.index_hash,
            round, date: p.date, submitted: p.submitted, archived: !!p.archived, lessons,
            ...(extra.size ? { materialPageIds: slots.map((_, i) => (extra.get(i) ?? []).map(r => String(r.page_id))) } : {}),
            ...(rounds.some(n => n !== round) ? { questionRounds: rounds } : {}), ...(assignments.some(Boolean) ? { assignments } : {}),
            ...(lessons.length > 1 || questionLessons.some(ids => ids.join() !== lessons.join()) ? { questionLessons } : {}),
            sourceId: photos.find(r => r.is_source)?.id ?? id, ...(key ? { answerKey: key.id } : {}),
            photos: photos.map(r => ({ id: r.id, sha256: r.sha256, mediaType: r.media_type, width: r.width, height: r.height, state: r.state, error: r.error, requestId: r.request_id,
                ...(r.session_id === null ? {} : { sessionId: r.session_id }), ...(r.started_at === null ? {} : { startedAt: r.started_at }), ...(r.provider === null ? {} : { model: { provider: r.provider, model: r.model } }) })),
            questions: slots.map((q, i) => response(q, rows.find(a => a.question_index === i && a.round === q.round))),
            attributions: slots.map((q, index) => {
                const reviewedAt = q.reviewed_at, selected = targets.get(index);
                if (reviewedAt === null)
                    return { index, status: 'pending' };
                if (!selected)
                    return { index, status: 'no-match', reviewedAt };
                return { index, status: 'linked', reviewedAt, targets: selected.map(t => ({ knowledgePointId: t.knowledge_point_id, name: t.name,
                        ...(t.lesson_id === null ? {} : { lessonId: t.lesson_id }), ...(t.concept_id === null ? {} : { conceptId: t.concept_id }) })) };
            }), results: rows.filter(a => a.confirmed).map(a => readResult(a, links.get(a.id) ?? [])) });
    }
}
//# sourceMappingURL=rows.js.map