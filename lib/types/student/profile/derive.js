const day = 86_400_000;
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
/** Group only explicit concept assignments; lesson-level evidence stays at lesson level. */
export function learningTopics(books, evidence, now) {
    const topics = new Map();
    const key = (book, revision, lesson, concept) => JSON.stringify([book, revision, lesson, concept ?? '']);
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
        const id = row.exam ? key(row.exam.bookId, row.exam.indexSha256, row.exam.lessonId, row.exam.conceptId) : source && 'bookId' in source ? key(source.bookId, source.indexSha256, source.lessonId, row.conceptId)
            : JSON.stringify(['source', source?.kind === 'mistake' ? [source.mistakeId, source.revision] : row.courseId ?? row.id]);
        let topic = topics.get(id);
        if (!topic) {
            topic = { id, title: row.title, lessonTitle: row.title, subject: '', status: 'unknown', evidenceCount: 0, latestAt: null,
                selection: source?.kind === 'mistake' ? source : null };
            topics.set(id, topic);
        }
        const rows = groups.get(id) ?? [];
        rows.push(row);
        groups.set(id, rows);
        topic.evidenceCount = rows.length;
        if (row.at !== null)
            topic.latestAt = Math.max(topic.latestAt ?? 0, row.at);
    }
    for (const [id, rows] of groups)
        topics.get(id).status = learningStatus(rows, now);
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
/** Recommend one actionable topic; progress alone does not require immediate repetition. */
export function recommendedTopic(topics) {
    for (const status of ['weak', 'assisted', 'uncertain', 'review']) {
        const topic = topics.find(item => item.status === status && item.selection);
        if (topic)
            return topic;
    }
    return undefined;
}
/** Match evidence to the same exact revision represented by a topic. */
export function evidenceForTopic(topic, evidence) {
    return evidence.filter(row => {
        const source = row.selection;
        const id = row.exam ? JSON.stringify([row.exam.bookId, row.exam.indexSha256, row.exam.lessonId, row.exam.conceptId]) : source && 'bookId' in source ? JSON.stringify([source.bookId, source.indexSha256, source.lessonId, row.conceptId ?? ''])
            : JSON.stringify(['source', source?.kind === 'mistake' ? [source.mistakeId, source.revision] : row.courseId ?? row.id]);
        return id === topic.id;
    });
}
//# sourceMappingURL=derive.js.map