const day = 86_400_000;
/** Activities with a separate history when no explicit concept was assessed. */
export const ACTIVITY_KINDS = {
    audio: 'listening',
    recitation: 'recitation',
    roleplay: 'roleplay',
    writing: 'writing',
    vocabulary: 'vocabulary',
    'chinese-wordbook': 'chinese-wordbook',
    'math-notebook': 'math-notebook',
};
/** Recent independent performance must span distinct questions and at least a day. */
export function learningStatus(rows, now) {
    const recent = [...rows].sort((a, b) => (b.at ?? 0) - (a.at ?? 0)).slice(0, 3);
    const last = recent[0];
    if (!last)
        return 'unknown';
    if (last.outcome === 'incorrect')
        return 'weak';
    if (last.outcome !== 'correct')
        return 'uncertain';
    if (last.hint === 'assisted')
        return 'assisted';
    if (last.hint !== 'independent' || last.at === null)
        return 'uncertain';
    const stable = recent.length === 3 && recent.every(row => row.outcome === 'correct' && row.hint === 'independent' && row.at !== null) &&
        new Set(recent.map(row => row.question.trim())).size === 3 && last.at - (recent[2].at ?? last.at) >= day;
    if (now - last.at >= (stable ? 7 : 1) * day)
        return 'review';
    return stable ? 'stable' : 'progress';
}
function key(book, revision, lesson, concept) {
    return JSON.stringify([book, revision, lesson, concept ?? '']);
}
function activityKey(book, revision, lesson, kind, extra = '') {
    return JSON.stringify([book, revision, lesson, 'activity', kind, extra]);
}
/** Resolve the deterministic topic identity for one evidence row. */
export function topicIdForEvidence(row) {
    if (row.exam)
        return key(row.exam.bookId, row.exam.indexSha256, row.exam.lessonId, row.exam.conceptId);
    const source = row.selection;
    if (source && 'bookId' in source) {
        if (row.conceptId)
            return key(source.bookId, source.indexSha256, source.lessonId, row.conceptId);
        const activity = ACTIVITY_KINDS[source.kind];
        if (activity)
            return activityKey(source.bookId, source.indexSha256, source.lessonId, activity, source.kind === 'audio' ? `${source.audioId}:${source.sha256}` : '');
        return key(source.bookId, source.indexSha256, source.lessonId, '');
    }
    if (source?.kind === 'mistake')
        return JSON.stringify(['source', [source.mistakeId, source.revision]]);
    if (source?.kind === 'mistakes') {
        const matched = row.targetId ? source.questions.find(item => item.mistakeId === row.targetId) : undefined;
        if (matched)
            return JSON.stringify(['source', [matched.mistakeId, matched.revision]]);
        return JSON.stringify(['mistakes-group', source.group.bookId, source.group.lessonId, source.group.conceptId ?? '']);
    }
    return JSON.stringify(['source', row.courseId ?? row.id]);
}
function isAudioOnlyRecordedUnknown(rows) {
    const recent = [...rows].sort((a, b) => (b.at ?? 0) - (a.at ?? 0)).slice(0, 3);
    const last = recent[0];
    return !!last && last.assessed !== false && last.outcome === 'unknown' && last.recording && !last.answer;
}
function extractKeywords(fields) {
    const raw = [fields?.progress ?? '', fields?.goal ?? ''].join(' ').trim();
    if (!raw)
        return [];
    return tokens(raw);
}
function tokens(text) {
    const parts = text.normalize('NFKC').toLowerCase().match(/unit\s*\d+|[a-z]+|\d+|\p{Script=Han}+/gu) ?? [];
    return [...new Set(parts.map(word => word.replace(/\s+/gu, '')).filter(word => word.length >= 2 || /^\d$/u.test(word)))];
}
function matchKeywordScore(topic, keywords) {
    if (!keywords.length)
        return 0;
    const titles = tokens(`${topic.title} ${topic.lessonTitle}`);
    let score = 0;
    for (const word of keywords) {
        for (const title of titles) {
            if (title === word)
                score += word.length;
            else if (/^\p{Script=Han}/u.test(title) && (title.includes(word) || word.includes(title)))
                score += Math.min(title.length, word.length);
        }
    }
    return score;
}
/** Group only explicit concept assignments; specialized activities stay separate from generic lesson Q&A. */
export function learningTopics(books, evidence, now) {
    const topics = new Map();
    const bookById = new Map(books.map(item => [item.book.id, item]));
    for (const book of books) {
        if (!book.index || book.indexState !== 'current' || book.book.enabled === false)
            continue;
        const index = book.index;
        for (const lesson of index.lessons.filter(item => !item.supplemental)) {
            const selection = { kind: 'passage', bookId: book.book.id, lessonId: lesson.id, indexSha256: index.review.candidateSha256 };
            const add = (title, conceptId) => {
                const id = key(book.book.id, selection.indexSha256, lesson.id, conceptId);
                topics.set(id, { id, title, lessonTitle: lesson.title, subject: book.book.subject, status: 'unknown', evidenceCount: 0, latestAt: null, selection: lesson.pageIds.every(id => book.pages.some(page => page.id === id && page.status === 'confirmed' && page.hasContent)) ? selection : null, ...(conceptId ? { conceptId } : {}) });
            };
            add(lesson.title);
            for (const concept of index.concepts.filter(item => item.sources.some(source => source.lessonId === lesson.id)))
                add(concept.name, concept.id);
        }
    }
    const groups = new Map();
    for (const row of evidence) {
        const source = row.selection;
        const id = topicIdForEvidence(row);
        let topic = topics.get(id);
        if (!topic) {
            let subject = '';
            let lessonTitle = row.title;
            let selection = null;
            let activityKind;
            if (source && 'bookId' in source) {
                const book = bookById.get(source.bookId);
                const activeBook = book && book.index && book.indexState === 'current' && book.book.enabled !== false && book.index.review.candidateSha256 === source.indexSha256 ? book : undefined;
                const lesson = activeBook?.index?.lessons.find(item => item.id === source.lessonId);
                subject = book?.book.subject ?? '';
                lessonTitle = lesson?.title ?? row.title;
                activityKind = !row.conceptId ? ACTIVITY_KINDS[source.kind] : undefined;
                const pagesConfirmed = !!lesson && lesson.pageIds.every(pageId => activeBook.pages.some(page => page.id === pageId && page.status === 'confirmed' && page.hasContent));
                const allowSupplemental = source.kind === 'audio' || source.kind === 'vocabulary' || source.kind === 'chinese-wordbook' || source.kind === 'math-notebook';
                const lessonAllowed = !!lesson && (allowSupplemental || !lesson.supplemental);
                if (activeBook && pagesConfirmed && lessonAllowed && activityKind) {
                    selection = source;
                }
            }
            else if (source?.kind === 'mistake') {
                selection = source;
            }
            else if (source?.kind === 'mistakes') {
                subject = bookById.get(source.group.bookId)?.book.subject ?? '';
                const matched = row.targetId ? source.questions.find(item => item.mistakeId === row.targetId) : undefined;
                selection = matched ? { kind: 'mistake', mistakeId: matched.mistakeId, revision: matched.revision } : source;
            }
            topic = {
                id,
                title: row.title,
                lessonTitle,
                subject,
                status: 'unknown',
                evidenceCount: 0,
                latestAt: null,
                selection,
                ...(row.conceptId ? { conceptId: row.conceptId } : {}),
                ...(activityKind ? { activityKind } : {}),
            };
            topics.set(id, topic);
        }
        const rows = groups.get(id) ?? [];
        rows.push(row);
        groups.set(id, rows);
        topic.evidenceCount = rows.length;
        if (row.at !== null)
            topic.latestAt = Math.max(topic.latestAt ?? 0, row.at);
    }
    for (const [id, rows] of groups) {
        const topic = topics.get(id);
        topic.status = learningStatus(rows, now);
        if (topic.status === 'uncertain' && isAudioOnlyRecordedUnknown(rows))
            topic.audioOnlyUnknown = true;
    }
    // Attach deterministic prerequisite links from reviewed textbook concept relations (never claims mastery).
    const conceptTopicIds = new Map();
    const bookLessonOrder = new Map();
    const conceptRelations = new Map();
    for (const book of books) {
        if (!book.index || book.indexState !== 'current' || book.book.enabled === false)
            continue;
        const rev = book.index.review.candidateSha256;
        book.index.lessons.forEach((lesson, idx) => bookLessonOrder.set(`${book.book.id}:${lesson.id}`, idx));
        for (const concept of book.index.concepts) {
            const primarySource = concept.sources[0];
            if (!primarySource)
                continue;
            const topicId = key(book.book.id, rev, primarySource.lessonId, concept.id);
            if (!topics.has(topicId))
                continue;
            conceptTopicIds.set(`${book.book.id}:${concept.id}`, topicId);
            if (concept.related?.length)
                conceptRelations.set(topicId, concept.related.map(relId => `${book.book.id}:${relId}`));
        }
    }
    const prereqPriority = { weak: 0, assisted: 1, uncertain: 2, review: 3, unknown: 4, progress: 5, stable: 6 };
    for (const [topicId, relKeys] of conceptRelations) {
        const owner = topics.get(topicId);
        if (!owner || (owner.status !== 'weak' && owner.status !== 'assisted' && owner.status !== 'uncertain' && owner.status !== 'review'))
            continue;
        const ownerLessonId = owner.selection && 'lessonId' in owner.selection ? owner.selection.lessonId : '';
        const ownerBookId = owner.selection && 'bookId' in owner.selection ? owner.selection.bookId : '';
        const ownerOrder = bookLessonOrder.get(`${ownerBookId}:${ownerLessonId}`) ?? Number.MAX_SAFE_INTEGER;
        const list = relKeys
            .map(relKey => conceptTopicIds.get(relKey))
            .filter((id) => !!id && id !== topicId)
            .map(id => topics.get(id))
            .filter(candidate => {
            if (candidate.status === 'stable')
                return false;
            const candLessonId = candidate.selection && 'lessonId' in candidate.selection ? candidate.selection.lessonId : '';
            const candOrder = bookLessonOrder.get(`${ownerBookId}:${candLessonId}`) ?? 0;
            // Prefer earlier or same-lesson related concepts as prerequisites.
            return candOrder <= ownerOrder;
        })
            .sort((a, b) => prereqPriority[a.status] - prereqPriority[b.status] || a.title.localeCompare(b.title))
            .slice(0, 3)
            .map(candidate => ({
            topicId: candidate.id,
            title: candidate.title,
            lessonTitle: candidate.lessonTitle,
            status: candidate.status,
            selectable: !!candidate.selection,
        }));
        if (list.length)
            owner.prerequisites = list;
    }
    return [...topics.values()].sort((a, b) => (b.latestAt ?? 0) - (a.latestAt ?? 0) || a.title.localeCompare(b.title));
}
/** Recommend one actionable topic; ties within a priority tier prefer school-progress/goal matches. */
export function recommendedTopic(topics, profileFields) {
    const keywords = extractKeywords(profileFields);
    const pick = (candidates) => {
        if (!candidates.length)
            return undefined;
        if (!keywords.length)
            return candidates[0];
        let best = candidates[0];
        let bestScore = matchKeywordScore(best, keywords);
        for (const candidate of candidates.slice(1)) {
            const score = matchKeywordScore(candidate, keywords);
            if (score > bestScore) {
                best = candidate;
                bestScore = score;
            }
        }
        return best;
    };
    const buckets = [
        topics.filter(item => item.status === 'weak' && item.selection),
        topics.filter(item => item.status === 'assisted' && item.selection),
        topics.filter(item => item.status === 'uncertain' && !item.audioOnlyUnknown && item.selection),
        topics.filter(item => item.status === 'review' && item.selection),
        topics.filter(item => item.status === 'uncertain' && !!item.audioOnlyUnknown && item.selection),
    ];
    for (const bucket of buckets) {
        const chosen = pick(bucket);
        if (chosen)
            return chosen;
    }
    return undefined;
}
/** Suggest one unpracticed current lesson matching the learner's stated school progress or goal. */
export function progressSuggestedTopic(topics, profileFields) {
    const keywords = extractKeywords(profileFields);
    if (!keywords.length)
        return undefined;
    let best;
    let bestScore = 0;
    for (const item of topics) {
        if (item.status !== 'unknown' || item.conceptId || item.activityKind || item.selection?.kind !== 'passage')
            continue;
        const score = matchKeywordScore(item, keywords);
        if (score > bestScore) {
            best = item;
            bestScore = score;
        }
    }
    return best;
}
/** Match evidence to the same exact revision and activity stream represented by a topic. */
export function evidenceForTopic(topic, evidence) {
    return evidence.filter(row => topicIdForEvidence(row) === topic.id);
}
/** Derive deterministic consolidation states for confirmed mistakes from authorized single and attributed grouped attempts. */
export function mistakeConsolidationStates(mistakes, evidence, now) {
    return Object.fromEntries(mistakes.map(({ question, revision }) => {
        const rows = evidence.filter(row => {
            const source = row.selection;
            if (source?.kind === 'mistake')
                return source.mistakeId === question.id && source.revision === revision;
            if (source?.kind === 'mistakes')
                return row.targetId === question.id && source.questions.some(item => item.mistakeId === question.id && item.revision === revision);
            return false;
        });
        return [question.id, learningStatus(rows, now)];
    }));
}
//# sourceMappingURL=derive.js.map