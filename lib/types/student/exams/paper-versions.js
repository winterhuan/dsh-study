import { randomUUID } from 'node:crypto';
import { replaceQuestionPoints } from "../records/learning.js";
import { examVersionSchema, inferExamQuestionKind } from "./schema.js";
const singles = {
    answerRules: 'paper_answer_rules', audio: 'paper_audio', audioPrompt: 'paper_audio_prompts',
    chineseSheet: 'paper_chinese_sheets', englishSheet: 'paper_english_sheets',
    textbookAsset: 'paper_assets', mistakeRef: 'paper_mistake_refs',
};
// Only flat fields from strict schemas are identifiers; all values are bound.
function insert(db, table, data) {
    const columns = Object.keys(data).map(name => `"${name.replaceAll('"', '""')}"`);
    const values = Object.values(data).map(value => typeof value === 'boolean' ? Number(value) : value ?? null);
    return db.prepare(`INSERT INTO ${table}(${columns.join(',')}) VALUES(${columns.map(() => '?').join(',')})`).run(...values);
}
function details(db, item, q) {
    for (const key of Object.keys(singles)) {
        const value = q[key];
        if (value)
            insert(db, singles[key], { item, ...value });
    }
    if (q.workbookRef) {
        const { knowledgePointIds, ...ref } = q.workbookRef;
        insert(db, 'paper_workbook_refs', { item, ...ref });
        knowledgePointIds?.forEach((value, position) => insert(db, 'paper_workbook_points', { item, position, value }));
    }
    q.concepts.forEach((concept, position) => insert(db, 'paper_concepts', { item, position, ...concept }));
    q.rubricSteps?.forEach((step, position) => insert(db, 'paper_rubric_steps', { item, position, ...step }));
    q.options.forEach((value, position) => insert(db, 'paper_options', { item, position, value }));
    const accepted = (answers, part) => answers.forEach((value, position) => insert(db, 'paper_accepted_answers', { item, part, position, value }));
    accepted(q.acceptedAnswers, -1);
    q.subItems?.forEach(({ id, prompt, acceptedAnswers }, position) => {
        insert(db, 'paper_subitems', { item, position, id, prompt });
        accepted(acceptedAnswers, position);
    });
    const d = q.mathDiagram;
    if (!d)
        return;
    const fields = Object.fromEntries(Object.entries(d).filter(([, value]) => typeof value !== 'object'));
    insert(db, 'paper_diagrams', { item, ...fields });
    switch (d.kind) {
        case 'number-line':
            d.marks.forEach((value, position) => insert(db, 'paper_marks', { item, position, value }));
            d.hops.forEach((hop, position) => insert(db, 'paper_hops', { item, position, ...hop }));
            break;
        case 'grid-shape':
            d.cells.forEach(([r, c], position) => insert(db, 'paper_cells', { item, position, r, c }));
            break;
        case 'labeled-shape':
            insert(db, 'paper_shape_labels', { item, ...d.labels });
            break;
        case 'bar-chart':
            d.items.forEach((entry, position) => insert(db, 'paper_bars', { item, position, ...entry }));
            break;
        case 'bar-model':
            d.rows.forEach(({ label, segments }, bar) => {
                insert(db, 'paper_bars', { item, position: bar, label });
                segments.forEach((segment, position) => insert(db, 'paper_segments', { item, bar, position, ...segment }));
            });
    }
}
export function clearDetails(db, item) {
    for (const table of ['paper_workbook_points', 'paper_options', 'paper_accepted_answers', 'paper_subitems', 'paper_rubric_steps',
        'paper_concepts', 'paper_answer_rules', 'paper_audio', 'paper_audio_prompts', 'paper_chinese_sheets', 'paper_english_sheets',
        'paper_assets', 'paper_workbook_refs', 'paper_mistake_refs', 'paper_segments', 'paper_bars', 'paper_marks', 'paper_hops', 'paper_cells',
        'paper_shape_labels', 'paper_diagrams']) {
        if (hasTable(db, table))
            db.prepare(`DELETE FROM ${table} WHERE item=?`).run(item);
    }
}
export function hasTable(db, name) {
    return !!db.prepare('SELECT 1 FROM sqlite_schema WHERE name=? UNION ALL SELECT 1 FROM sqlite_temp_schema WHERE name=?').get(name, name);
}
function originalQuestion(db, owner, subject, q) {
    if (q.bankQuestionId) {
        const current = db.prepare('SELECT stem FROM questions WHERE id=? AND owner=? AND subject_id=?').get(q.bankQuestionId, owner, subject);
        if (!current)
            throw new Error('题目不属于当前学期或学科');
        if (q.mistakeRef?.mode !== 'variant')
            return q.bankQuestionId;
    }
    if (q.mistakeRef?.mode === 'variant')
        return;
    const ref = q.workbookRef;
    if (ref?.questionIndex != null && hasTable(db, 'workbook_question_sources')) {
        const source = db.prepare(`SELECT q.id FROM workbook_question_sources s JOIN questions q ON q.id=s.question_id
      WHERE q.owner=? AND s.workbook_id=? AND s.page_id=? AND s.question_index=?`).get(owner, ref.workbookId, ref.pageId, ref.questionIndex);
        if (source)
            return String(source.id);
    }
    if (q.mistakeRef?.mode === 'redo') {
        const source = hasTable(db, 'legacy_mistake_questions')
            ? db.prepare(`SELECT q.id FROM legacy_mistake_questions m JOIN questions q ON q.id=m.question_id WHERE m.id=? AND q.owner=?`).get(q.mistakeRef.mistakeId, owner)
            : db.prepare(`SELECT q.id FROM mistakes m JOIN answers a ON a.id=m.answer_id JOIN questions q ON q.id=a.question_id
          WHERE m.id=? AND q.owner=?`).get(q.mistakeRef.mistakeId, owner);
        if (source)
            return String(source.id);
    }
}
function bankQuestion(db, owner, subject, q, now, prior) {
    const original = originalQuestion(db, owner, subject, q);
    if (original)
        return original;
    const reference = q.acceptedAnswers[0] ?? null;
    if (prior && prior.subject_id === subject && !prior.explicit_bank && !q.workbookRef && !q.mistakeRef && !prior.external) {
        db.prepare(`UPDATE questions SET type=?,stem=?,reference_answer=?,rubric=?,hint=?,normalize_spaces=?,case_sensitive=?,
      revision=revision+1,updated_at=? WHERE id=? AND owner=?`)
            .run(q.kind, q.prompt, reference, q.rubric, q.hint, Number(q.normalizeSpaces), Number(q.caseSensitive), now, prior.question_id, owner);
        return String(prior.question_id);
    }
    const id = randomUUID();
    insert(db, 'questions', { id, owner, subject_id: subject, type: q.kind, stem: q.prompt, reference_answer: reference, explanation: null, rubric: q.rubric, hint: q.hint, normalize_spaces: Number(q.normalizeSpaces), case_sensitive: Number(q.caseSensitive), created_at: now, updated_at: now });
    if (q.concepts.length && hasTable(db, 'textbook_knowledge_points')) {
        const targets = new Map();
        for (const { lessonId, conceptId, bookId } of q.concepts) {
            const row = db.prepare('SELECT knowledge_point_id FROM textbook_knowledge_points WHERE owner=? AND book_id=? AND concept_id=?').get(owner, bookId, conceptId);
            if (row)
                targets.set(String(row.knowledge_point_id), { knowledgePointId: String(row.knowledge_point_id), lessonId, conceptId });
        }
        if (targets.size)
            replaceQuestionPoints(db, id, [...targets.values()], now);
    }
    return id;
}
export function writeVersion(db, v, meta) {
    const { id: version_id, owner, revision, createdAt } = meta;
    if (version_id !== v.paperId) {
        db.prepare('INSERT INTO paper_version_aliases(version_id,paper_id) VALUES(?,?) ON CONFLICT DO NOTHING').run(version_id, v.paperId);
        if (db.prepare('SELECT paper_id FROM paper_version_aliases WHERE version_id=?').get(version_id)?.paper_id !== v.paperId)
            throw new Error('旧试卷标识冲突');
    }
    for (const [sql, value] of [
        ['UPDATE papers SET title=?,subject_id=?,book_id=?,total_score=?,duration_minutes=?,row_revision=?,updated_at=?,first_mode=?,scope_title=?,kind=?,feedback=?,time_limit=?,hints_allowed=? WHERE id=?', [v.title, v.subject, v.bookId, v.totalPoints, v.rules.timeLimitMinutes, revision, Date.now(), v.firstMode, v.scopeTitle, v.rules.kind, v.rules.feedback, v.rules.timeLimitMinutes, Number(v.rules.hintsAllowed), v.paperId]],
    ])
        db.prepare(sql).run(...value);
    db.prepare('DELETE FROM paper_ranges WHERE paper_id=?').run(v.paperId);
    db.prepare('DELETE FROM paper_passages WHERE paper_id=?').run(v.paperId);
    const prior = new Map(db.prepare(`SELECT p.*,q.subject_id,(w.item IS NOT NULL OR m.item IS NOT NULL) AS external
    FROM paper_questions p JOIN questions q ON q.id=p.question_id LEFT JOIN paper_workbook_refs w ON w.item=p.id
    LEFT JOIN paper_mistake_refs m ON m.item=p.id WHERE p.paper_id=? AND p.page_id IS NULL`).all(v.paperId).map(r => [String(r.slot), r]));
    if (!db.prepare('PRAGMA foreign_keys').get()?.foreign_keys)
        for (const slot of prior.values())
            clearDetails(db, Number(slot.id));
    db.prepare('DELETE FROM paper_questions WHERE paper_id=? AND page_id IS NULL').run(v.paperId);
    const source = db.prepare('SELECT source FROM papers WHERE id=?').get(v.paperId)?.source;
    v.passages?.forEach((passage, position) => insert(db, 'paper_passages', { paper_id: v.paperId, position, ...passage }));
    v.pageRanges?.forEach(range => insert(db, 'paper_ranges', { paper_id: v.paperId, ...range }));
    v.questions.forEach((q, position) => {
        const question_id = bankQuestion(db, owner, v.subject, q, createdAt, meta.id === v.paperId ? prior.get(q.id) : undefined);
        const existing = db.prepare('SELECT revision FROM questions WHERE id=?').get(question_id);
        const schoolSlot = source === 'school' ? db.prepare('SELECT id FROM paper_questions WHERE paper_id=? AND slot=? AND page_id IS NOT NULL').get(v.paperId, q.id) : undefined;
        const itemId = schoolSlot
            ? Number(schoolSlot.id)
            : Number(insert(db, 'paper_questions', { paper_id: v.paperId, slot: q.id, question_id,
                position, number: String(position + 1), points: q.maxPoints, passage_id: q.passageId, explicit_bank: !!q.bankQuestionId }).lastInsertRowid);
        if (schoolSlot) {
            clearDetails(db, itemId);
            db.prepare('UPDATE paper_questions SET question_id=?,number=?,points=?,question_revision=? WHERE id=?')
                .run(question_id, String(position + 1), q.maxPoints, Number(existing?.revision ?? 1), itemId);
        }
        else if (existing)
            db.prepare('UPDATE paper_questions SET question_revision=? WHERE id=?').run(Number(existing.revision), itemId);
        details(db, itemId, q);
    });
}
// Load each kind of detail once per version, not once per question.
function load(db, paperId, table, order = '') {
    const groups = new Map();
    for (const row of db.prepare(`SELECT d.* FROM paper_questions p JOIN ${table} d ON d.item=p.id
    WHERE p.paper_id=? ${order ? 'ORDER BY d.item,' + order : ''}`).all(paperId)) {
        const { item, position: _position, ...fields } = row;
        const group = groups.get(Number(item)) ?? [];
        const entry = Object.fromEntries(Object.entries(fields).filter(([, value]) => value != null).map(([key, value]) => [key, table === 'paper_answer_rules' || ['showText', 'unknown', 'showNumbers'].includes(key) ? !!value : value]));
        group.push(entry);
        groups.set(Number(item), group);
    }
    return (id) => groups.get(id) ?? [];
}
export function readVersion(db, row, attemptId) {
    const version = String(row.paper_id ?? row.id);
    const single = (name) => load(db, version, name);
    const many = (name) => load(db, version, name, 'd.position');
    const optional = Object.entries(singles).map(([key, table]) => ({ key, read: single(table) }));
    const refs = single('paper_workbook_refs'), points = many('paper_workbook_points');
    const concepts = many('paper_concepts'), steps = many('paper_rubric_steps'), options = many('paper_options');
    const accepted = load(db, version, 'paper_accepted_answers', 'd.part,d.position'), parts = many('paper_subitems');
    const diagrams = single('paper_diagrams'), labels = single('paper_shape_labels'), marks = many('paper_marks');
    const hops = many('paper_hops'), cells = many('paper_cells'), bars = many('paper_bars');
    const segments = load(db, version, 'paper_segments', 'd.bar,d.position');
    function diagram(item) {
        const base = diagrams(item)[0];
        switch (base?.kind) {
            case 'number-line': return { ...base, marks: marks(item).map(r => r.value), hops: hops(item) };
            case 'grid-shape': return { ...base, cells: cells(item).map(r => [r.r, r.c]) };
            case 'labeled-shape': return { ...base, labels: labels(item)[0] };
            case 'bar-chart': return { ...base, items: bars(item) };
            case 'bar-model': return { ...base, rows: bars(item).map((r, i) => ({ ...r,
                    segments: segments(item).flatMap(({ bar, ...s }) => bar === i ? [s] : []) })) };
            default: return base;
        }
    }
    const generatedSlots = db.prepare('SELECT 1 FROM paper_questions WHERE paper_id=? AND page_id IS NULL LIMIT 1').get(version);
    const slotFilter = generatedSlots ? 'p.page_id IS NULL' : 'p.page_id IS NOT NULL';
    const questionRows = attemptId
        ? db.prepare(`SELECT p.*,a.question_id AS answered_id,a.slot AS answer_slot,a.position AS answer_position,a.max_points AS answer_points,
        q.type AS current_type,q.stem AS current_stem,q.reference_answer AS current_reference,q.rubric AS current_rubric,q.hint AS current_hint,
        q.normalize_spaces AS current_normalize_spaces,q.case_sensitive AS current_case_sensitive,q.revision AS current_revision
      FROM answers a JOIN questions q ON q.id=a.question_id
      LEFT JOIN paper_questions p ON p.paper_id=? AND p.slot=a.slot AND p.question_id=a.question_id
      WHERE a.attempt_id=? ORDER BY a.position,a.id`).all(version, attemptId)
        : db.prepare(`SELECT p.*,q.type AS current_type,q.stem AS current_stem,q.reference_answer AS current_reference,q.rubric AS current_rubric,q.hint AS current_hint,q.normalize_spaces AS current_normalize_spaces,q.case_sensitive AS current_case_sensitive,q.revision AS current_revision
      FROM paper_questions p JOIN questions q ON q.id=p.question_id WHERE p.paper_id=? AND ${slotFilter} ORDER BY p.position`).all(version);
    const questions = questionRows.map(q => {
        const id = Number(q.id), ref = refs(id)[0];
        const answers = (part) => accepted(id).filter(r => r.part === part).map(r => r.value);
        const acceptedAnswers = q.explicit_bank && q.current_reference != null && q.current_reference !== answers(-1)[0]
            ? [String(q.current_reference)] : answers(-1);
        if (!acceptedAnswers.length && q.current_reference != null)
            acceptedAnswers.push(String(q.current_reference));
        const prompt = String(q.current_stem ?? ''), reference = String(q.current_reference ?? '');
        const kind = (attemptId && !q.id || !acceptedAnswers.length && q.explicit_bank) ? 'short-answer' : ['single-choice', 'true-false', 'fill', 'calculation', 'mental-math', 'written-calculation', 'word-problem', 'dictation', 'recitation', 'short-answer'].includes(String(q.current_type))
            ? q.current_type : inferExamQuestionKind(String(row.subject ?? row.subject_id), prompt, reference);
        return { id: q.answer_slot ?? q.slot, kind, prompt, maxPoints: q.answer_points ?? q.points, rubric: q.current_rubric || '请按题意核对', hint: q.current_hint ?? '',
            normalizeSpaces: !!q.normalize_spaces || !!q.current_normalize_spaces, caseSensitive: !!q.case_sensitive || !!q.current_case_sensitive, concepts: concepts(id),
            options: options(id).map(r => r.value), acceptedAnswers,
            ...(attemptId && !q.id && { bankQuestionId: q.answered_id }),
            ...(q.question_id && (q.explicit_bank || String(q.current_type) === 'school') && { bankQuestionId: q.question_id }),
            ...(q.passage_id != null && { passageId: q.passage_id }),
            ...Object.fromEntries(optional.flatMap(({ key, read }) => read(id).map(value => [key, value]))),
            ...(ref && { workbookRef: { ...ref, ...(points(id).length && { knowledgePointIds: points(id).map(r => r.value) }) } }),
            ...(diagrams(id).length && { mathDiagram: diagram(id) }),
            ...(steps(id).length && { rubricSteps: steps(id) }),
            ...(parts(id).length && { subItems: parts(id).map((part, i) => ({ ...part, acceptedAnswers: answers(i) })) }),
        };
    });
    const pageRanges = db.prepare('SELECT start,end FROM paper_ranges WHERE paper_id=? ORDER BY start').all(version);
    const totalPoints = attemptId ? questions.reduce((sum, question) => sum + Number(question.maxPoints), 0)
        : row.total_score ?? row.total_points ?? questions.reduce((sum, question) => sum + Number(question.maxPoints), 0);
    return examVersionSchema.parse({ paperId: row.paper_id ?? row.id, title: row.title, subject: row.subject ?? row.subject_id, bookId: row.book_id ?? '',
        firstMode: row.first_mode ?? 'online', scopeTitle: row.scope_title || row.title, totalPoints,
        rules: { kind: row.kind ?? 'quiz', feedback: row.feedback ?? 'per-question', timeLimitMinutes: row.time_limit ?? row.duration_minutes ?? null, hintsAllowed: !!row.hints_allowed },
        ...(db.prepare('SELECT 1 FROM paper_passages WHERE paper_id=?').get(version) && { passages: db.prepare('SELECT id,title,content,sourceLessonId FROM paper_passages WHERE paper_id=? ORDER BY position').all(version)
                .map(({ sourceLessonId, ...p }) => sourceLessonId == null ? p : { ...p, sourceLessonId }) }),
        ...(!attemptId && pageRanges.length && { pageRanges }), questions });
}
//# sourceMappingURL=paper-versions.js.map