/** Concept catalog projection, batch attribution validation, and weak-concept aggregation for mistakes. */
import { z } from 'zod';
import { knowledgeLinks } from "../knowledge/links.js";
import { CHINESE_ERROR_TAGS, ENGLISH_ERROR_TAGS, MATH_ERROR_TAGS, mistakeLinkKey, } from "./schema.js";
const DIAGNOSIS_PREFIX = '知识点诊断：';
/** Build a compact, verified list of current textbook concepts for one subject. */
export function buildSubjectConceptCatalog(books, subject) {
    const eligible = books.filter(book => book.book.enabled !== false && book.indexState === 'current' && book.index && book.book.subject === subject);
    if (!eligible.length)
        return [];
    const links = knowledgeLinks(eligible);
    const linkByConceptKey = new Map();
    for (const link of links) {
        if (!link.conceptId || !link.lessonId)
            continue;
        const key = `${link.bookId}\0${link.conceptId}`;
        if (!linkByConceptKey.has(key))
            linkByConceptKey.set(key, link);
    }
    const entries = [];
    for (const book of eligible) {
        const index = book.index;
        const lessonById = new Map(index.lessons.map(lesson => [lesson.id, lesson]));
        for (const concept of index.concepts) {
            const link = linkByConceptKey.get(`${book.book.id}\0${concept.id}`);
            if (!link || !link.lessonId)
                continue;
            const lesson = lessonById.get(link.lessonId);
            entries.push({
                bookId: book.book.id,
                bookTitle: book.book.title,
                conceptId: concept.id,
                name: concept.name,
                lessonId: link.lessonId,
                lessonTitle: lesson?.title ?? '',
                definition: concept.definition.slice(0, 80),
                link,
            });
        }
    }
    return entries;
}
/** Resolve untrusted model-proposed concept IDs strictly against the verified subject concept catalog. */
export function resolveConceptLinks(catalog, proposedIds, existingLinks = []) {
    if (!proposedIds.length && !existingLinks.length)
        return [];
    const byExact = new Map();
    const byConceptId = new Map();
    for (const entry of catalog) {
        byExact.set(`${entry.bookId}:${entry.conceptId}`, entry);
        if (!byConceptId.has(entry.conceptId))
            byConceptId.set(entry.conceptId, entry);
    }
    const merged = [];
    const seen = new Set();
    const push = (link) => {
        const k = mistakeLinkKey(link);
        if (seen.has(k) || merged.length >= 20)
            return;
        seen.add(k);
        merged.push(link);
    };
    for (const link of existingLinks)
        push(link);
    let added = 0;
    for (const rawId of proposedIds) {
        if (added >= 3)
            break;
        const id = rawId.trim();
        if (!id)
            continue;
        const entry = byExact.get(id) ?? byConceptId.get(id);
        if (!entry)
            continue;
        const before = merged.length;
        push(entry.link);
        if (merged.length > before)
            added += 1;
    }
    return merged;
}
/** Merge a concise model diagnosis into a mistake's note field without duplicating or truncating user notes. */
export function mergeDiagnosisNote(existingNote, diagnosis) {
    const clean = diagnosis.trim().replace(/\s+/gu, ' ').slice(0, 360);
    if (!clean)
        return existingNote;
    const base = existingNote.trim();
    if (base.includes(clean))
        return existingNote;
    const line = clean.startsWith(DIAGNOSIS_PREFIX) ? clean : `${DIAGNOSIS_PREFIX}${clean}`;
    const combined = base ? `${base}\n${line}` : line;
    return combined.slice(0, 8000);
}
/** Allowed error tags for one subject. */
export function subjectErrorTags(subject) {
    if (subject === 'math')
        return MATH_ERROR_TAGS;
    if (subject === 'chinese')
        return CHINESE_ERROR_TAGS;
    if (subject === 'english')
        return ENGLISH_ERROR_TAGS;
    return [];
}
const batchDiagnosisResponseSchema = z.object({
    items: z.array(z.object({
        mistakeId: z.string().min(1).max(160),
        conceptIds: z.array(z.string().max(160)).max(3).default([]),
        errorTags: z.array(z.string().max(40)).max(5).default([]),
        diagnosis: z.string().max(400).default(''),
    }).strict()).max(40),
}).strict();
/** Validate batch attribution output from a model against the exact requested mistakes and live concept catalog. */
export function parseBatchDiagnosis(value, requested, catalog) {
    const parsed = batchDiagnosisResponseSchema.parse(value);
    const reqById = new Map(requested.map(item => [item.id, item]));
    const seen = new Set();
    const result = [];
    for (const item of parsed.items) {
        const target = reqById.get(item.mistakeId);
        if (!target || seen.has(item.mistakeId))
            continue;
        seen.add(item.mistakeId);
        const allowedTags = new Set(subjectErrorTags(target.subject));
        const tags = [...new Set(item.errorTags.filter(tag => allowedTags.has(tag)))];
        const links = resolveConceptLinks(catalog, item.conceptIds);
        const diagnosis = item.diagnosis.trim().replace(/\s+/gu, ' ').slice(0, 360);
        if (!links.length && !tags.length && !diagnosis)
            continue;
        result.push({
            mistakeId: target.id,
            revision: target.revision,
            links,
            errorTags: tags,
            diagnosis,
        });
    }
    return result;
}
/** Deterministically aggregate confirmed mistakes by textbook concept and attach prerequisite chains. */
export function deriveWeakConcepts(params) {
    const { questions, batchById, books, subject, mistakeStates } = params;
    const bookById = new Map();
    const lessonOrderByBook = new Map();
    const lessonTitleByBook = new Map();
    const conceptMetaByKey = new Map();
    for (const book of books) {
        if (book.book.enabled === false || book.indexState !== 'current' || !book.index)
            continue;
        bookById.set(book.book.id, book);
        const order = new Map();
        const titles = new Map();
        book.index.lessons.forEach((lesson, idx) => {
            order.set(lesson.id, idx);
            titles.set(lesson.id, lesson.title);
        });
        lessonOrderByBook.set(book.book.id, order);
        lessonTitleByBook.set(book.book.id, titles);
        for (const concept of book.index.concepts) {
            const primary = concept.sources[0];
            if (!primary)
                continue;
            conceptMetaByKey.set(`${book.book.id}:${concept.id}`, {
                bookId: book.book.id,
                bookTitle: book.book.title,
                subject: book.book.subject,
                conceptId: concept.id,
                name: concept.name,
                lessonId: primary.lessonId,
                lessonTitle: titles.get(primary.lessonId) ?? '',
                related: concept.related ?? [],
            });
        }
    }
    const buckets = new Map();
    const unattributed = [];
    let attributedMistakeCount = 0;
    for (const row of questions) {
        const q = row.value;
        if (!q.confirmed)
            continue;
        const batch = batchById.get(q.batchId);
        const qSubject = batch?.subject ?? 'other';
        if (subject && qSubject !== subject)
            continue;
        const conceptLinks = q.links.filter(link => Boolean(link.conceptId && link.lessonId && bookById.has(link.bookId)));
        if (!conceptLinks.length) {
            if (qSubject !== 'other')
                unattributed.push({ id: q.id, revision: row.revision });
            continue;
        }
        attributedMistakeCount += 1;
        const isConsolidated = mistakeStates?.[q.id] === 'stable';
        const diagnosisLine = extractDiagnosisLine(q.note);
        const seenKeys = new Set();
        for (const link of conceptLinks) {
            const key = `${link.bookId}:${link.conceptId}`;
            if (seenKeys.has(key))
                continue;
            seenKeys.add(key);
            const meta = conceptMetaByKey.get(key);
            const book = bookById.get(link.bookId);
            const lessonTitles = lessonTitleByBook.get(link.bookId);
            let bucket = buckets.get(key);
            if (!bucket) {
                bucket = {
                    key,
                    bookId: link.bookId,
                    bookTitle: meta?.bookTitle ?? book.book.title,
                    lessonId: link.lessonId,
                    lessonTitle: meta?.lessonTitle ?? lessonTitles?.get(link.lessonId) ?? '',
                    conceptId: link.conceptId,
                    conceptName: meta?.name ?? link.label.split(' · ').at(-1) ?? link.conceptId,
                    subject: meta?.subject ?? book.book.subject,
                    mistakes: [],
                    unconsolidatedCount: 0,
                    latestRevision: 0,
                    tagCounts: new Map(),
                    sampleDiagnosis: '',
                    sampleRevision: -1,
                };
                buckets.set(key, bucket);
            }
            bucket.mistakes.push({ mistakeId: q.id, revision: row.revision });
            if (!isConsolidated)
                bucket.unconsolidatedCount += 1;
            if (row.revision > bucket.latestRevision)
                bucket.latestRevision = row.revision;
            for (const tag of q.errorTags)
                bucket.tagCounts.set(tag, (bucket.tagCounts.get(tag) ?? 0) + 1);
            if (diagnosisLine && row.revision > bucket.sampleRevision) {
                bucket.sampleDiagnosis = diagnosisLine;
                bucket.sampleRevision = row.revision;
            }
        }
    }
    const concepts = [...buckets.values()].map(bucket => {
        const meta = conceptMetaByKey.get(bucket.key);
        const order = lessonOrderByBook.get(bucket.bookId);
        const ownerOrder = order?.get(bucket.lessonId) ?? Number.MAX_SAFE_INTEGER;
        const prerequisites = [];
        if (meta?.related.length) {
            for (const relId of meta.related) {
                const relMeta = conceptMetaByKey.get(`${bucket.bookId}:${relId}`);
                if (!relMeta || relMeta.conceptId === bucket.conceptId)
                    continue;
                const relOrder = order?.get(relMeta.lessonId) ?? 0;
                if (relOrder <= ownerOrder) {
                    prerequisites.push({ conceptId: relMeta.conceptId, name: relMeta.name, lessonTitle: relMeta.lessonTitle });
                    if (prerequisites.length >= 3)
                        break;
                }
            }
        }
        const sortedMistakes = [...bucket.mistakes].sort((a, b) => b.revision - a.revision);
        const topErrorTags = [...bucket.tagCounts.entries()]
            .sort((a, b) => b[1] - a[1])
            .slice(0, 3)
            .map(([tag, count]) => ({ tag, count }));
        return {
            key: bucket.key,
            bookId: bucket.bookId,
            bookTitle: bucket.bookTitle,
            lessonId: bucket.lessonId,
            lessonTitle: bucket.lessonTitle,
            conceptId: bucket.conceptId,
            conceptName: bucket.conceptName,
            subject: bucket.subject,
            groupKey: JSON.stringify([bucket.bookId, bucket.lessonId, bucket.conceptId]),
            mistakeCount: sortedMistakes.length,
            unconsolidatedCount: bucket.unconsolidatedCount,
            latestRevision: bucket.latestRevision,
            mistakes: sortedMistakes,
            topErrorTags,
            sampleDiagnosis: bucket.sampleDiagnosis,
            prerequisites,
        };
    }).sort((a, b) => b.unconsolidatedCount - a.unconsolidatedCount || b.mistakeCount - a.mistakeCount || b.latestRevision - a.latestRevision);
    return {
        concepts,
        attributedMistakeCount,
        unattributedMistakeIds: unattributed.sort((a, b) => b.revision - a.revision).map(item => item.id),
    };
}
function extractDiagnosisLine(note) {
    const lines = note.split('\n').map(line => line.trim()).filter(Boolean);
    const prefixed = lines.find(line => line.startsWith(DIAGNOSIS_PREFIX));
    if (prefixed)
        return prefixed.slice(DIAGNOSIS_PREFIX.length).trim();
    return '';
}
//# sourceMappingURL=diagnosis.js.map