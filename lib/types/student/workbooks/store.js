/** Workbook writes use the same SQLite connection and mistake clock as the knowledge library. */
import { createHash, randomUUID } from 'node:crypto';
import { SessionId } from '@deepseek-ai/dsh-session';
import sharp from 'sharp';
import { captureSchema, mistakeSchema } from "../mistakes/schema.js";
import { workbookPhotoPath } from "../mistakes/store.js";
import { materialBytesAsync } from "../records/textbooks.js";
import { workbookSchema, commandSchema, pageSchema, legacyPageSchema, settled, inWorkbookLesson } from "./schema.js";
import { WorkbookIntakeStore } from "./intake-store.js";
import { workbookPreflight } from "./preflight.js";
import { runImmediateTransaction } from "../shared-io.js";
import { projectResults, syncWorkbookMistakes, translatePage, workbookSource } from "./associations.js";
import { bindingLinks } from "./workbook-skills.js";
import { WorkbookRows, workbookTransaction } from "./rows.js";
import { questionRound } from "./schema.js";
import { beginActivity } from "./answers.js";
import { placedLessons, referencedLessons } from "./scope.js";
import { listSections } from "./sections.js";
const hash = (v) => createHash('sha256').update(v).digest('hex');
const stale = () => new Error('练习页已更新，请刷新后重试');
const changed = () => new Error('教材目录已变化，请重新核对课本关联');
function retainedAttributions(page, questions) {
    return questions.map((question, index) => {
        const previous = page.attributions[index];
        return previous && page.questions[index]?.prompt === question.prompt ? previous : { index, status: 'pending' };
    });
}
const intakeSummary = (pageId, record) => ({
    pageId, revision: record.revision, pageRevision: record.pageRevision, indexHash: record.indexHash,
    preflight: record.preflight, organization: record.organization, approval: record.approval,
    transcriptionHash: record.transcriptionHash, transcriptionReviewed: !!record.transcriptionReview,
    repairs: record.repairs, acceptedIssues: record.acceptedIssues, message: record.message,
});
function pageLinks(book, page) {
    if (!book.index || page.indexHash !== book.index.review.candidateSha256 || new Set(page.lessons).size !== page.lessons.length)
        throw changed();
    return referencedLessons(page).map(id => {
        const lesson = book.index.lessons.find(l => !l.supplemental && l.id === id);
        const p = lesson && book.pages.find(v => lesson.pageIds.includes(v.id) && v.hasContent && v.status === 'confirmed');
        if (!p?.contentSha256 || !lesson)
            throw changed();
        return { bookId: book.book.id, pageId: p.id, lessonId: id, label: `${book.book.title} · ${p.printedPage || p.position} · ${lesson.title}`.slice(0, 300), contentSha256: p.contentSha256, indexSha256: page.indexHash };
    });
}
function summary(p) {
    const { id, workbookId, number, title, revision, state, indexHash } = p;
    const lessons = placedLessons(p);
    const counts = (lesson) => {
        const questions = p.questions.filter((_, i) => !lesson || inWorkbookLesson(p, i, lesson));
        const graded = p.results.filter(r => r.round === questionRound(p, r.index) && (!lesson || inWorkbookLesson(p, r.index, lesson)));
        return { total: questions.length, done: graded.length, wrong: graded.filter(r => r.question.status === 'wrong' || r.question.status === 'partial').length,
            written: questions.filter(q => q.response.trim()).length, marked: questions.some(q => q.teacher !== 'none') };
    };
    return { id, workbookId, number, title, revision, state, lessons, indexHash, ...counts(),
        ...(p.questionLessons ? { byLesson: Object.fromEntries(lessons.map(l => [l, counts(l)])) } : {}) };
}
/** One store per workspace. Owner keys include both learner and term. */
export class WorkbookStore {
    db;
    mistakes;
    points;
    rows;
    intake;
    constructor(db, mistakes, points, rows) {
        this.db = db;
        this.mistakes = mistakes;
        this.points = points;
        this.rows = rows;
        this.intake = new WorkbookIntakeStore(db, rows);
    }
    /** Upgrade attempts before attaching dependent mistake records. */
    static openRows(db, points) {
        return new WorkbookRows(db, (owner, book, raw) => {
            const current = pageSchema.safeParse(raw);
            if (current.success)
                return current.data;
            const { bindings, attributions, ...page } = legacyPageSchema.parse(raw);
            const old = new Map(bindings?.map(b => [b.index, b]));
            if (old.size !== (bindings?.length ?? 0) || [...old.keys()].some(i => i >= page.questions.length) ||
                attributions && (bindings || attributions.length !== page.questions.length || attributions.some((a, i) => a.index !== i)))
                throw new Error('旧练习题号与知识点记录不一致');
            return pageSchema.parse({ ...page, attributions: page.questions.map((_, index) => {
                    const review = attributions?.[index];
                    if (review && review.status !== 'linked')
                        return review;
                    const target = review?.target ?? old.get(index);
                    if (!target)
                        return { index, status: 'pending' };
                    const conceptId = 'conceptId' in target ? target.conceptId : undefined;
                    const id = 'knowledgePointId' in target && target.knowledgePointId || 'skillId' in target && target.skillId;
                    const point = id ? points.get(owner, id) : points.getOrCreate(owner, book.subject, target.name);
                    if (!point || point.subject !== book.subject)
                        throw new Error('无法验证旧知识点归属');
                    return { index, status: 'linked', reviewedAt: review?.reviewedAt ?? 0,
                        targets: [{ knowledgePointId: point.id, name: point.name, lessonId: target.lessonId, conceptId }] };
                }) });
        });
    }
    book(owner, id) {
        const book = this.rows.book(owner, id);
        if (!book)
            throw new Error('找不到这本练习册');
        return book;
    }
    /** Read-only snapshot of owned workbooks and pages. */
    snapshot(owner) {
        return { books: this.rows.books(owner), pages: this.rows.pages(owner) };
    }
    /** Resolve a source position to its stable question before combining review sources. */
    questionIds(owner) {
        const rows = this.db.prepare(`SELECT x.* FROM workbook_scan_slots x JOIN workbook_scans s ON s.id=x.page_id
      WHERE s.owner=? AND s.archived=0`).all(owner);
        return new Map(rows.map(row => [String(row.page_id) + '/' + row.question_index, String(row.question_id)]));
    }
    /** Resolve a page only through its owning collection. */
    page(owner, id) {
        const page = this.rows.page(owner, id);
        if (!page)
            throw new Error('找不到这张练习页');
        return page;
    }
    /** Verify retained originals before display, recognition or mistake publication. */
    async image(page, id) {
        const photo = page.photos.find(p => p.id === id);
        if (!photo)
            throw new Error('这张照片不属于当前练习页');
        const bytes = await materialBytesAsync(this.mistakes.workspace, workbookPhotoPath(id));
        if (hash(bytes) !== photo.sha256)
            throw new Error('练习册照片已变化，请重新拍摄');
        return { bytes, mediaType: photo.mediaType };
    }
    /** Only human-confirmed responses contribute evidence. Unknown dates remain unknown. */
    evidence(owner) {
        const snapshot = this.snapshot(owner), subjects = new Map(snapshot.books.map(book => [book.id, book.subject]));
        return snapshot.pages.flatMap(p => p.results.map((r) => {
            const decision = p.attributions[r.index];
            const ref = decision?.status === 'linked' && decision.targets.length === 1 && r.links.length === 1 ? r.links[0] : undefined;
            const subject = subjects.get(p.workbookId);
            const knowledgePoints = decision?.status === 'linked' && subject ? decision.targets.map(t => ({ id: t.knowledgePointId, name: t.name, subject })) : [];
            return { id: 'workbook/' + p.id + '/' + r.round + '/' + r.index, sessionId: SessionId(r.sessionId), at: r.at, source: 'workbook',
                title: knowledgePoints.map(t => t.name).join(' · ') || ref?.label || p.title, question: r.question.prompt, answer: r.question.response, feedback: r.question.reference,
                hint: 'unknown', assessed: true, outcome: r.question.status === 'correct' ? 'correct' : 'incorrect', recording: false,
                ...(ref?.conceptId ? { conceptId: ref.conceptId } : {}),
                ...(knowledgePoints.length ? { knowledgePoints } : {}),
                ...(ref?.lessonId && ref.indexSha256 ? { selection: { kind: 'passage', bookId: ref.bookId, lessonId: ref.lessonId, indexSha256: ref.indexSha256, ...(ref.conceptId ? { practice: { conceptId: ref.conceptId } } : {}) } } : {}) };
        }));
    }
    save(page, revision, activity) {
        const next = pageSchema.parse({ ...page, revision: revision + 1 });
        const row = this.db.prepare('SELECT id FROM workbook_scans WHERE workbook=? AND num=?').get(next.workbookId, next.number);
        if (row && row.id !== next.id)
            throw new Error('页码已存在，请在原页补拍或更换页码');
        if (!this.rows.save(next, revision, activity))
            throw stale();
        const owner = this.db.prepare('SELECT owner FROM workbooks WHERE id=?').get(next.workbookId).owner;
        return { page: this.page(String(owner), next.id) };
    }
    editablePage(owner, id, revision) {
        const page = this.page(owner, id);
        if (page.revision !== revision || this.book(owner, page.workbookId).archived)
            throw stale();
        return page;
    }
    saveLinks(before, target, book) {
        const revised = projectResults(book, target, pageLinks(book, target));
        if (JSON.stringify(revised) === JSON.stringify(before))
            return before;
        const after = this.save(revised, before.revision).page;
        const intake = this.intake.get(before);
        if (intake.organization && intake.indexHash === before.indexHash && JSON.stringify(intake.organization.lessons) === JSON.stringify(before.lessons)) {
            this.intake.put(after, { ...intake, indexHash: after.indexHash, organization: { ...intake.organization, lessons: after.lessons },
                ...(intake.pageRevision !== before.revision ? { transcriptionReview: null } : {}) }, intake.revision);
        }
        return after;
    }
    /** Runs inside the same publication transaction as the textbook and mistake index. */
    migrateCatalog(book, prior, migrate, stable = false) {
        const pages = this.db.prepare('SELECT id, owner FROM workbooks WHERE textbook_id=?').all(book.book.id).flatMap(row => {
            if (book.book.subject !== 'other')
                this.points.registerTextbookIndex(String(row.owner), book.book.subject, book.index);
            return this.rows.pages(String(row.owner), String(row.id));
        });
        const pairs = pages.flatMap(before => {
            if (before.indexHash !== prior.index.review.candidateSha256)
                return [];
            const target = translatePage(before, book, { before: prior.index, prior, migrate, stable });
            return target ? [{ before, after: this.saveLinks(before, target, book) }] : [];
        });
        if (book.book.subject !== 'other')
            syncWorkbookMistakes(this.mistakes, pairs, book.book.subject);
    }
    reconcile(w, book) {
        const all = this.rows.pages(undefined, w.id);
        const shared = new Map();
        for (const page of all)
            for (const r of page.results)
                for (const link of r.links) {
                    const key = JSON.stringify([page.indexHash, link.lessonId]);
                    if (!shared.has(key))
                        shared.set(key, []);
                    const anchors = shared.get(key);
                    if (!anchors.some(l => l.pageId === link.pageId && l.contentSha256 === link.contentSha256 && l.indexSha256 === link.indexSha256 && l.bookId === link.bookId))
                        anchors.push(link);
                }
        let pages = 0, unresolved = 0;
        const pairs = all.flatMap(before => {
            if (before.workbookId !== w.id || before.archived || !before.indexHash)
                return [];
            if (before.indexHash === book.index.review.candidateSha256)
                return [{ before, after: before }];
            const target = translatePage(before, book, undefined, shared);
            if (!target) {
                unresolved++;
                return [];
            }
            const after = this.saveLinks(before, target, book);
            pages++;
            return [{ before, after }];
        });
        syncWorkbookMistakes(this.mistakes, pairs, w.subject);
        return { reconciled: { sources: 0, pages, unresolved } };
    }
    /** Recheck one unreviewed transcription without replacing its source-bound image. */
    repair(owner, id, revision, patch) {
        const page = this.editablePage(owner, id, revision);
        if (page.state !== 'edit' || page.results.length)
            throw stale();
        if (page.questions.length && (page.questions.length !== patch.questions.length || page.questions.some((q, i) => q.number !== patch.questions[i].number)))
            throw new Error('自动修正不能改变题目数量或顺序');
        page.attributions = retainedAttributions(page, patch.questions);
        return this.save({ ...page, ...patch, questions: patch.questions.map((question, i) => {
                const prior = page.questions[i];
                return prior ? { ...prior, prompt: question.prompt, reference: question.reference } : question;
            }), state: 'edit' }, revision).page;
    }
    /** Late model output must still name the exact unedited source revision. */
    candidate(owner, id, revision, patch) {
        const page = this.editablePage(owner, id, revision);
        if (page.state !== 'photo')
            throw stale();
        const done = settled(page);
        if (page.questions.length) {
            if (page.questions.length !== patch.questions.length || page.questions.some((q, i) => q.number !== patch.questions[i].number))
                throw new Error('题号与原页不符，请核对照片或手动录入');
            patch.questions = page.questions.map((q, i) => done.has(i) ? q : { ...patch.questions[i], prompt: q.prompt, reference: q.reference || patch.questions[i].reference });
            patch.lessons = page.lessons;
            patch.indexHash = page.indexHash;
            patch.title = page.title;
        }
        return this.save({ ...page, ...patch, attributions: retainedAttributions(page, patch.questions), state: 'edit' }, revision);
    }
    /** Organization changes navigation only; existing questions and attempts remain untouched. */
    organize(owner, id, revision, lessons, indexHash, title) {
        const page = this.editablePage(owner, id, revision);
        if (page.state !== 'photo' || page.questions.length || page.results.length)
            return page;
        return this.save({ ...page, lessons, indexHash, title }, revision).page;
    }
    /** Only reviewed, untouched, entirely blank drafts may be released automatically. */
    release(owner, id, revision, book) {
        const page = this.editablePage(owner, id, revision), record = this.intake.get(page);
        if (page.state !== 'edit' || !page.questions.length || page.results.length || record.approval === 'pending' || !record.transcriptionReview || record.transcriptionHash !== hash(JSON.stringify(page.questions)) || record.pageRevision !== page.revision || page.questions.some(q => q.response.trim() || q.teacher !== 'none' || q.status !== 'blank'))
            throw stale();
        pageLinks(book, page);
        return this.save({ ...page, state: 'ready' }, revision).page;
    }
    /** Serialize through StudentRecords.run. Recognition runs outside the workspace queue. */
    async command(owner, session, input, books) {
        const c = commandSchema.parse(input);
        if (c.action === 'list') {
            const { books: collections, pages } = this.snapshot(owner);
            const pagesByWorkbook = new Map();
            for (const page of pages) {
                const list = pagesByWorkbook.get(page.workbookId);
                if (list)
                    list.push(page);
                else
                    pagesByWorkbook.set(page.workbookId, [page]);
            }
            for (const workbook of collections)
                this.intake.migrate(owner, workbook.id, pagesByWorkbook.get(workbook.id) ?? []);
            const intakes = this.intake.getAll(pages);
            const indexHashByBookId = new Map(books.map(item => [item.book.id, item.index?.review.candidateSha256 ?? '']));
            return {
                books: collections,
                sections: listSections(this.db, owner),
                units: this.db.prepare(`SELECT DISTINCT u.book_id,u.unit_id,u.title,u.position FROM units u JOIN workbooks w ON w.textbook_id=u.book_id
          WHERE w.owner=? ORDER BY u.position`).all(owner).map(r => ({ bookId: String(r.book_id), unitId: Number(r.unit_id), title: String(r.title) })),
                pages: pages.map(summary),
                intake: pages.map(page => intakeSummary(page.id, intakes.get(page.id) ?? this.intake.get(page))),
                jobs: this.intake.jobs(owner),
                recaptures: this.intake.recaptures(owner),
                problems: Object.fromEntries(collections.map(workbook => [workbook.id, this.intake.problems(pagesByWorkbook.get(workbook.id) ?? [], indexHashByBookId.get(workbook.bookId) ?? '', intakes)])),
            };
        }
        const current = (id) => {
            const b = books.find(item => item.book.id === id && item.book.enabled !== false && item.indexState === 'current' && item.index);
            if (!b)
                throw changed();
            return b;
        };
        if (c.action === 'create') {
            const value = workbookSchema.parse({ id: c.id, bookId: c.bookId, title: c.title, subject: current(c.bookId).book.subject, archived: false });
            this.rows.insert(owner, value);
            if (JSON.stringify(this.book(owner, c.id)) !== JSON.stringify(value))
                throw stale();
            return {};
        }
        const p = 'pageId' in c ? this.page(owner, c.pageId) : undefined;
        const w = this.book(owner, 'workbookId' in c ? c.workbookId : p.workbookId);
        if (c.action === 'archive') {
            this.db.prepare('UPDATE workbooks SET archived=? WHERE id=? AND owner=?').run(Number(c.archived), w.id, owner);
            return {};
        }
        if (c.action === 'recapture-create') {
            return { recaptures: this.intake.createRecaptures(owner, w.id, c.kind, c.pageIds, c.detail, this.rows.pages(owner).filter(page => page.workbookId === w.id)) };
        }
        if (c.action === 'split-spread') {
            const page = p, record = this.intake.get(page), organization = record.organization;
            if (page.revision !== c.revision || record.revision !== c.intakeRevision || record.pageRevision !== page.revision || page.state !== 'photo' || page.questions.length || page.results.length || record.approval !== 'manual' || organization?.role !== 'spread' || !record.acceptedIssues.includes('spread'))
                throw stale();
            const prior = this.intake.split(page.id);
            if (prior) {
                if (prior.sourceRevision !== page.revision || prior.axis !== c.axis)
                    throw new Error('本页已拆分，请刷新后查看派生页面');
                return { splitPages: [this.page(owner, prior.leftPage), this.page(owner, prior.rightPage)].map(summary) };
            }
            const original = (await this.image(page, page.sourceId)).bytes;
            const { data: upright, info } = await sharp(original).rotate().toBuffer({ resolveWithObject: true });
            const vertical = c.axis === 'vertical';
            const extent = vertical ? info.width : info.height;
            const half = Math.floor(extent / 2);
            if (half < 200 || (vertical ? info.height : info.width) < 200)
                throw new Error('照片尺寸不足，无法拆分成两张清晰页面');
            const max = Number(this.db.prepare('SELECT COALESCE(MAX(num),0) AS n FROM workbook_scans WHERE workbook=?').get(page.workbookId)?.n ?? 0);
            if (max > 9997)
                throw new Error('练习册页数已达上限，无法创建两张派生页');
            const crops = vertical
                ? [{ side: 'left', left: 0, top: 0, width: half, height: info.height }, { side: 'right', left: half, top: 0, width: info.width - half, height: info.height }]
                : [{ side: 'top', left: 0, top: 0, width: info.width, height: half }, { side: 'bottom', left: 0, top: half, width: info.width, height: info.height - half }];
            const children = await Promise.all(crops.map(async (crop, index) => {
                const bytes = await sharp(upright).extract({ left: crop.left, top: crop.top, width: crop.width, height: crop.height }).jpeg({ quality: 92 }).toBuffer();
                const photo = await this.mistakes.retainPhoto(randomUUID(), bytes);
                return pageSchema.parse({ id: randomUUID(), workbookId: page.workbookId, number: max + index + 1, revision: 1, photos: [photo], sourceId: photo.id, lessons: [], indexHash: '', title: `${organization.title || `第 ${page.number} 页`} · ${crop.side === 'left' || crop.side === 'top' ? '1' : '2'}`, state: 'photo', questions: [], attributions: [], results: [], round: 0, date: '', submitted: null, archived: false });
            }));
            runImmediateTransaction(this.db, () => {
                for (let index = 0; index < children.length; index++) {
                    const child = this.save(children[index], 0).page;
                    this.intake.captureDerived(owner, child, page.id, crops[index].side);
                }
                this.intake.saveSplit(page.id, page.revision, children[0].id, children[1].id, c.axis);
            });
            return { splitPages: children.map(summary) };
        }
        if (c.action === 'preflight') {
            const pages = this.intake.migrate(owner, w.id), canonical = new Map(), prior = [];
            const complete = (result) => !!result && !result.warnings.includes('unreadable');
            for (const page of pages) {
                const record = this.intake.get(page);
                if (record.preflight && record.sha256) {
                    if (record.preflight.duplicateOf)
                        canonical.set(record.sha256, record.preflight.duplicateOf);
                    else if (!canonical.has(record.sha256))
                        canonical.set(record.sha256, page.id);
                    if (complete(record.preflight))
                        prior.push({ page, result: record.preflight });
                }
            }
            for (const page of pages) {
                const record = this.intake.get(page);
                if (!record.sha256 || complete(record.preflight) || !page.photos.some(photo => photo.id === page.sourceId))
                    continue;
                try {
                    const result = await workbookPreflight(this, page, prior, canonical);
                    this.intake.put(page, { ...record, preflight: result, message: record.message.startsWith('本地预检无法读取') ? '' : record.message }, record.revision);
                    prior.push({ page, result });
                }
                catch (error) {
                    const photo = page.photos.find(item => item.id === page.sourceId);
                    const duplicateOf = canonical.get(photo.sha256) ?? null;
                    if (!duplicateOf)
                        canonical.set(photo.sha256, page.id);
                    const result = { sha256: photo.sha256, width: photo.width, height: photo.height, signature: '0'.repeat(64), mean: 0, deviation: 0, edge: 0, warnings: ['unreadable'], similarTo: null, duplicateOf };
                    this.intake.put(page, { ...record, preflight: result, message: `本地预检无法读取原图：${error instanceof Error ? error.message.slice(0, 500) : '请重新拍摄'}` }, record.revision);
                }
            }
            return { intake: pages.map(page => intakeSummary(page.id, this.intake.get(page))) };
        }
        if (c.action === 'intake-save') {
            const page = this.page(owner, c.pageId), record = this.intake.get(page);
            if (page.revision !== c.revision || record.revision !== c.intakeRevision || !record.preflight || page.state !== 'photo' || page.questions.length || page.results.length)
                throw stale();
            const acceptedIssues = [...new Set(c.acceptIssues)];
            const requiredIssues = new Set([...c.organization.issues, ...(record.preflight.warnings.length ? ['quality'] : []), ...(record.preflight.duplicateOf ? ['duplicate'] : [])]);
            if ([...requiredIssues].some(issue => !acceptedIssues.includes(issue)))
                throw new Error('请先明确处理每个整理异常');
            if (record.preflight.duplicateOf && c.organization.duplicateOf !== record.preflight.duplicateOf)
                throw new Error('完全重复照片必须保留为重复候选，不能直接作为独立练习页');
            const book = books.find(item => item.book.id === w.bookId);
            if (!book?.index || book.indexState !== 'current' || !book.index.lessons.length)
                throw changed();
            if (c.organization.lessons.some(id => !book.index.lessons.some(lesson => lesson.id === id && !lesson.supplemental)))
                throw new Error('课文关联已变化');
            const revised = ['practice', 'test'].includes(c.organization.role) && c.organization.lessons.length && !c.organization.duplicateOf && c.organization.printedPage
                ? this.organize(owner, page.id, page.revision, c.organization.lessons, book.index.review.candidateSha256, c.organization.title || `第 ${page.number} 页`)
                : page;
            const updated = this.intake.put(revised, { ...record, organization: c.organization, indexHash: book.index.review.candidateSha256, approval: 'manual', organizationReview: null, acceptedIssues, message: '' }, record.revision);
            return { intake: [intakeSummary(page.id, updated)] };
        }
        if (c.action === 'image') {
            const img = await this.image(p, c.photoId);
            return { image: { data: img.bytes.toString('base64'), mediaType: img.mediaType } };
        }
        if (c.action === 'page')
            return { page: p };
        const book = current(w.bookId);
        if (w.archived || book.book.subject !== w.subject)
            throw changed();
        if (c.action === 'materials')
            return workbookTransaction(this.db, () => {
                const slot = this.db.prepare('SELECT question_id FROM workbook_scan_slots WHERE page_id=? AND question_index=?').get(c.pageId, c.index);
                if (!slot || p.archived || !this.db.prepare('UPDATE workbook_scans SET rev=rev+1 WHERE id=? AND rev=? AND owner=?').run(c.pageId, c.revision, owner).changes)
                    throw stale();
                if (new Set(c.pageIds).size !== c.pageIds.length)
                    throw new Error('请移除重复的补充资料');
                this.db.prepare('DELETE FROM workbook_question_materials WHERE question_id=?').run(slot.question_id);
                const insert = this.db.prepare('INSERT INTO workbook_question_materials(question_id,page_id,position) VALUES(?,?,?)');
                c.pageIds.forEach((pageId, position) => insert.run(slot.question_id, pageId, position));
                return { page: this.page(owner, c.pageId) };
            });
        if (c.action === 'section' || c.action === 'section-work') {
            const items = this.rows.sectionItems(owner, w.id, c.sectionId);
            if (!items.length)
                throw stale();
            if (c.action === 'section')
                return { sectionItems: items };
            return workbookTransaction(this.db, () => {
                if (items.length !== c.items.length || items.some((item, i) => item.questionId !== c.items[i].questionId || item.revision !== c.items[i].revision))
                    throw stale();
                const operation = c.operation, retake = operation === 'retake', grading = operation === 'grade';
                if (items.some(item => item.phase === 'edit') || retake !== items.every(item => item.phase === 'complete') || grading !== items.some(item => item.phase === 'review'))
                    throw stale();
                const active = items.filter(item => retake || (grading ? item.phase === 'review' : item.phase !== 'complete'));
                const inputs = new Map(c.items.map(item => [item.questionId, item]));
                if (operation === 'submit' && !active.some(item => inputs.get(item.questionId).response.trim()))
                    throw new Error('请先填写答案');
                const at = Date.now(), status = grading ? 'graded' : operation === 'submit' ? 'submitted' : 'draft';
                const previous = this.db.prepare(`SELECT DISTINCT a.id,a.status,a.submitted_at FROM attempts a JOIN answers r ON r.attempt_id=a.id
          JOIN workbook_response_details d ON d.answer_id=r.id AND d.active=1 JOIN workbook_questions q ON q.question_id=r.question_id AND q.round=d.round
          WHERE a.owner=? AND a.source='workbook' AND a.workbook_section_id=? AND q.section_id=? AND a.status IN ('draft','submitted')`).all(owner, c.sectionId, c.sectionId);
                const reuse = !retake && previous.length === 1 ? previous[0] : undefined;
                const submitted = grading ? Number(reuse?.submitted_at ?? at) : operation === 'submit' ? at : null;
                const activityId = reuse ? String(reuse.id) : beginActivity(this.db, owner, c.sectionId, session, 'online', status, at, '');
                this.db.prepare('UPDATE attempts SET status=?,submitted_at=?,source_session_id=? WHERE id=?').run(status, submitted, session, activityId);
                const batches = [];
                for (const [pageId, group] of Map.groupBy(active, item => item.pageId)) {
                    const page = this.editablePage(owner, pageId, group[0].revision);
                    const links = pageLinks(book, page), byIndex = bindingLinks(book, page, links);
                    const wrong = [];
                    page.questionRounds = page.questions.map((_, i) => questionRound(page, i));
                    for (const item of group) {
                        const input = inputs.get(item.questionId), q = page.questions[item.index];
                        if (grading) {
                            if (input.response !== q.response || !input.judgment || !q.response.trim())
                                throw new Error('请核对每道已作答的题目');
                            q.status = input.judgment;
                            const result = { index: item.index, round: item.round, question: q, sessionId: session, sourceId: page.sourceId, online: true, at: submitted,
                                links: byIndex.get(item.index) ?? links };
                            page.results.push(result);
                            if (q.status === 'wrong' || q.status === 'partial')
                                wrong.push(result);
                        }
                        else {
                            if (retake)
                                page.questionRounds[item.index] = item.round + 1;
                            delete q.responseEvidence;
                            q.teacher = 'none';
                            q.response = retake ? '' : input.response;
                            q.status = q.response.trim() ? 'pending' : 'blank';
                        }
                    }
                    page.state = settled(page).size === page.questions.length ? 'complete' : operation === 'submit' ? 'review' : operation === 'draft' ? 'draft' : 'ready';
                    page.submitted = operation === 'submit' ? at : null;
                    const saved = this.save(page, page.revision, { id: activityId, operation, session, indices: new Set(group.map(item => item.index)) }).page;
                    if (wrong.length)
                        batches.push({ page: saved, wrong });
                }
                for (const { page, wrong } of batches)
                    this.writeMistakes(w, page, wrong);
                return { sectionItems: this.rows.sectionItems(owner, w.id, c.sectionId) };
            });
        }
        if (c.action === 'reconcile') {
            if (c.indexHash !== book.index.review.candidateSha256)
                throw changed();
            return runImmediateTransaction(this.db, () => this.reconcile(w, book));
        }
        const retryUpload = (requestId, data, recaptureId) => {
            const prior = requestId ? this.intake.requested(owner, w.id, requestId) : undefined;
            if (!prior)
                return undefined;
            if (prior.sha256 !== hash(Buffer.from(data, 'base64')) || prior.recaptureId !== recaptureId)
                throw stale();
            if (recaptureId)
                this.intake.resolveRecapture(owner, w.id, recaptureId);
            return { page: this.page(owner, prior.pageId) };
        };
        if (c.action === 'upload') {
            const retried = retryUpload(c.requestId, c.data, c.recaptureId);
            if (retried)
                return retried;
            const recapture = c.recaptureId ? this.intake.recapture(owner, w.id, c.recaptureId) : undefined;
            if (recapture && (recapture.kind !== 'missing' || recapture.number !== c.number))
                throw new Error('补拍任务与上传页码不匹配');
            const existing = this.db.prepare('SELECT id FROM workbook_scans WHERE workbook=? AND num=?').get(w.id, c.number);
            const bytes = Buffer.from(c.data, 'base64');
            if (existing) {
                const prior = this.page(owner, String(existing.id));
                if (prior.photos[0]?.sha256 === hash(bytes))
                    return { page: prior };
                throw new Error('页码已存在，请在原页补拍或更换页码');
            }
            const photo = await this.mistakes.retainPhoto(randomUUID(), bytes);
            const reply = this.save({ id: randomUUID(), workbookId: w.id, number: c.number, revision: 1, photos: [photo], sourceId: photo.id, lessons: [], indexHash: '', title: '', state: 'photo', questions: [], attributions: [], results: [], round: 0, date: '', submitted: null, archived: false }, 0);
            this.intake.capture(owner, reply.page, c);
            if (recapture)
                this.intake.resolveRecapture(owner, w.id, recapture.id);
            return reply;
        }
        if (c.action === 'append' && p) {
            const retried = retryUpload(c.requestId, c.data, c.recaptureId);
            if (retried)
                return retried;
        }
        if (!p || !('revision' in c) || c.revision !== p.revision)
            throw stale();
        if (c.action === 'assign') {
            if (p.archived || c.assignments.length !== p.questions.length || c.indexHash !== book.index.review.candidateSha256)
                throw stale();
            return workbookTransaction(this.db, () => {
                const target = { ...p, assignments: c.assignments, indexHash: c.indexHash };
                const after = this.save(projectResults(book, target, pageLinks(book, target)), p.revision).page;
                syncWorkbookMistakes(this.mistakes, [{ before: p, after }], w.subject);
                return { page: after };
            });
        }
        if (c.action === 'review-skills') {
            if (p.archived || !p.questions.length || p.state === 'photo' || p.state === 'draft')
                throw stale();
            if (c.attributions.length !== p.questions.length || c.attributions.some((item, index) => item.index !== index))
                throw new Error('请为每道题保留一个核对状态');
            return runImmediateTransaction(this.db, () => {
                if (book.index.review.candidateSha256 !== c.indexHash)
                    throw changed();
                this.points.registerTextbookIndex(owner, w.subject, book.index);
                const reviewedAt = Date.now();
                const attributions = c.attributions.map(item => {
                    if (item.status === 'pending')
                        return item;
                    const previous = p.attributions[item.index];
                    if (item.status === 'no-match')
                        return previous?.status === 'no-match' ? previous : { ...item, reviewedAt };
                    const targets = item.targets.map(t => {
                        const concept = t.conceptId && book.index.concepts.find(c => c.id === t.conceptId && c.sources.some(s => s.lessonId === t.lessonId));
                        if (t.conceptId && (!concept || concept.name !== t.name && !t.knowledgePointId))
                            throw changed();
                        const source = concept ? this.points.textbookPoint(owner, w.bookId, concept.id) ?? this.points.getOrCreate(owner, w.subject, concept.name).id : undefined;
                        if (source && t.knowledgePointId && source !== t.knowledgePointId)
                            throw changed();
                        const id = source ?? t.knowledgePointId;
                        const point = id ? this.points.get(owner, id) : this.points.getOrCreate(owner, w.subject, t.name);
                        if (!point || point.subject !== w.subject || (id && point.name !== t.name && !book.index.concepts.some(v => v.id === t.conceptId && v.name === t.name)))
                            throw changed();
                        return { ...t, knowledgePointId: point.id, name: point.name };
                    });
                    if (new Set(targets.map(t => t.knowledgePointId)).size !== targets.length)
                        throw new Error('请勿重复关联同一知识点');
                    if (previous?.status === 'linked' && JSON.stringify(previous.targets) === JSON.stringify(targets))
                        return previous;
                    return { index: item.index, status: 'linked', reviewedAt, targets };
                });
                const page = this.saveLinks(p, { ...p, lessons: c.lessons, indexHash: c.indexHash, attributions }, book);
                syncWorkbookMistakes(this.mistakes, [{ before: p, after: page }], w.subject);
                return { page };
            });
        }
        const done = settled(p);
        if (c.action === 'append') {
            const recapture = c.recaptureId ? this.intake.recapture(owner, w.id, c.recaptureId) : undefined;
            if (recapture && (recapture.kind !== 'replace' || recapture.pageId !== p.id || recapture.role !== c.role))
                throw new Error('补拍任务与目标页不匹配');
            if (recapture && (p.state !== 'photo' || p.questions.length || p.results.length))
                throw new Error('已有识别或作答的页面不能通过补拍任务替换原照');
            if (p.state === 'draft' || p.state === 'review' || p.state === 'complete' || p.photos.length >= 40)
                throw new Error('请先处理当前作答或检查照片数量');
            const bytes = Buffer.from(c.data, 'base64');
            const photo = p.photos.find(v => v.sha256 === hash(bytes)) ?? await this.mistakes.retainPhoto(randomUUID(), bytes);
            if (!p.photos.includes(photo))
                p.photos.push(photo);
            if (c.role === 'key')
                p.answerKey = photo.id;
            else {
                p.sourceId = photo.id;
                p.date = '';
            }
            p.state = 'photo';
        }
        else if (c.action === 'answer') {
            pageLinks(book, p);
            if (!['draft', 'ready'].includes(p.state) || c.answers.length !== p.questions.length)
                throw stale();
            p.questions.forEach((q, i) => {
                if (done.has(i))
                    return;
                delete q.responseEvidence;
                q.teacher = 'none';
                q.response = c.answers[i];
                q.status = q.response.trim() ? 'pending' : 'blank';
            });
            if (c.submit && !p.questions.some((q, i) => !done.has(i) && q.response.trim()))
                throw new Error('请先填写答案');
            p.state = c.submit ? 'review' : 'draft';
            p.submitted = c.submit ? Date.now() : null;
        }
        else if (c.action === 'retake') {
            pageLinks(book, p);
            if (p.state !== 'complete')
                throw stale();
            p.round++;
            delete p.questionRounds;
            p.questions = p.questions.map(({ responseEvidence: _evidence, ...q }) => ({ ...q, response: '', teacher: 'none', status: 'blank' }));
            p.state = 'ready';
            p.date = '';
            p.submitted = null;
        }
        else if (c.action === 'save') {
            if (p.state === 'draft')
                throw stale();
            if (new Set(c.questions.map(q => q.number)).size !== c.questions.length)
                throw new Error('请为每道题填写不同的题号');
            if (p.results.length || p.state === 'review') {
                if (c.questions.length !== p.questions.length || c.questions.some((q, i) => q.number !== p.questions[i].number || q.prompt !== p.questions[i].prompt || done.has(i) && JSON.stringify(q) !== JSON.stringify(p.questions[i])))
                    throw stale();
            }
            for (const q of c.questions)
                if (q.responseEvidence)
                    q.responseEvidence.marking = q.teacher;
            const scopeChanged = p.indexHash !== c.indexHash || JSON.stringify(p.lessons) !== JSON.stringify(c.lessons);
            if (p.results.length && scopeChanged)
                throw new Error('已有作答，请在逐题知识点核对中调整课文');
            p.attributions = retainedAttributions(p, c.questions);
            Object.assign(p, { lessons: c.lessons, indexHash: c.indexHash, number: c.number, questions: c.questions, title: c.title, date: c.date });
            const links = pageLinks(book, p);
            const byIndex = bindingLinks(book, p, links);
            if (!c.confirm) {
                if (p.state !== 'review')
                    p.state = 'edit';
            }
            else {
                if (c.questions.some(q => !q.prompt.trim() || q.status === 'unclear' || q.status === 'pending' || (q.status === 'blank') !== !q.response.trim()))
                    throw new Error('请核对题干、作答和判定，空白题保留为未做');
                const fresh = c.questions.flatMap((question, index) => done.has(index) || question.status === 'blank' ? [] : [{ index, question, sessionId: session, links: byIndex.get(index) ?? links, sourceId: p.sourceId, round: questionRound(p, index), online: p.submitted !== null, at: p.submitted ?? (c.date ? Date.parse(c.date + 'T12:00:00') : null) }]);
                p.results.push(...fresh);
                p.state = settled(p).size === p.questions.length ? 'complete' : 'ready';
                p.submitted = null;
                const wrong = fresh.filter(v => v.question.status === 'wrong' || v.question.status === 'partial');
                if (wrong.length)
                    return this.publish(w, p, wrong);
            }
        }
        else
            throw stale();
        const reply = this.save(p, c.revision);
        if (c.action === 'append')
            this.intake.capture(owner, reply.page, c, c.role === 'key' ? reply.page.answerKey : reply.page.sourceId);
        if (c.action === 'append' && c.recaptureId)
            this.intake.resolveRecapture(owner, w.id, c.recaptureId);
        return reply;
    }
    async publish(w, p, wrong) {
        const id = randomUUID(), photoId = randomUUID();
        const original = await this.image(p, p.sourceId).catch(() => undefined);
        const photo = original && await this.mistakes.retainPhoto(photoId, original.bytes, id).catch(() => undefined);
        return workbookTransaction(this.db, () => {
            const saved = this.save(p, p.revision);
            this.writeMistakes(w, p, wrong, id, photo);
            return saved;
        });
    }
    writeMistakes(w, p, wrong, id = randomUUID(), photo) {
        const batch = captureSchema.parse({ id, title: w.title + ' · 第 ' + p.number + ' 页', subject: w.subject, date: wrong[0].online ? '' : p.date, closed: true, pages: photo ? [{ ...photo, state: 'ready' }] : [] });
        this.mistakes.writeSourceInTransaction('batch/' + id, 'workbook-' + id, batch, batch);
        for (const row of wrong) {
            const q = row.question;
            const m = mistakeSchema.parse({ id: hash(JSON.stringify(['workbook', w.id, p.id, row.round, row.index])).slice(0, 40), batchId: id, workbookSource: workbookSource(p, row, w.subject), number: q.number, stem: q.prompt, answer: q.response, ...(q.responseEvidence ? { responseEvidence: q.responseEvidence } : {}), reference: q.reference, note: batch.title, judgment: q.status, grading: q.teacher === 'wrong' ? 'teacher' : 'parent', confirmed: true, regions: photo ? [{ pageId: photo.id, x: 0, y: 0, width: 1, height: 1 }] : [], links: row.links });
            this.mistakes.writeSourceInTransaction('question/' + m.id, 'workbook-' + id, m, m);
        }
    }
}
//# sourceMappingURL=store.js.map