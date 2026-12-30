/** Recoverable transcription review, candidate generation and source-bound knowledge publication. */
import { z } from 'zod';
import { randomUUID } from 'node:crypto';
import { knowledgeIndexSchema } from "../knowledge/schema.js";
import { retainTextbookIds } from "../knowledge/identity.js";
import { conceptName } from "../knowledge/concepts.js";
import { pageSkills } from "../knowledge/skills.js";
import { reviewMerges, reviewSkill } from "./catalog-review.js";
import { adjudicationReceiptSchema, TextbookError } from "./schema.js";
import { parseAdjudication } from "./adjudicator.js";
import { candidateSchema } from "./generator.js";
import { digest, ProcessingError, question, REVIEW_MODEL, REVIEW_THRESHOLD, reviewImage, transcriptionBlocks } from "./reviewer.js";
/** Exact source identity includes ordering, exclusions, pending candidates and human revisions. */
export async function textbookSnapshot(store, bookId) {
    const book = await store.book(bookId), pages = (await store.pages(bookId)).filter(page => !page.excluded);
    const texts = await Promise.all(pages.map(async (page) => page.content ? (await store.bytes(page.content.path)).toString('utf8') : ''));
    const sourceKey = digest(JSON.stringify({ book: { id: book.id, title: book.title, subject: book.subject, expectedPages: book.expectedPages }, pages, hashes: texts.map(digest) }));
    return { book, pages, texts, sourceKey };
}
const checkpointSchema = z.object({ state: z.enum(['pending', 'done', 'rejected']), candidate: candidateSchema.optional(), attempts: z.number().int().nonnegative().optional(), feedback: z.string().max(12000).optional() });
const adjudicationCheckpoint = z.object({ attempts: z.number().int().positive(), sessionId: z.string(), receipt: adjudicationReceiptSchema.optional() }).strict();
/** Resume checkpoints and bounded corrections; only reviewed source revisions publish. */
export async function processTextbook(store, original, deps) {
    let job = original;
    const base = `.study/textbooks/${job.bookId}`;
    let verifiedRevisionKey = '';
    async function update(patch) { job = { ...job, ...patch }; await deps.commit(() => store.saveProcessing(job)); }
    async function revisionKey() {
        const [b, ps] = await Promise.all([store.book(job.bookId), store.pages(job.bookId)]);
        return `${b.revision}:${ps.map(p => `${p.id}@${p.revision}:${p.excluded ? 1 : 0}:${p.status}:${p.content?.path ?? ''}`).join(',')}`;
    }
    async function current(forceHash = false) {
        deps.signal.throwIfAborted();
        if ((await store.processing(job.bookId))?.id !== job.id)
            throw new ProcessingError('stale', '处理任务已被替换。');
        const rev = await revisionKey();
        if (!forceHash && rev === verifiedRevisionKey)
            return;
        if ((await textbookSnapshot(store, job.bookId)).sourceKey !== job.sourceKey)
            throw new ProcessingError('stale', '原页或校对内容已改变，请重新处理。');
        verifiedRevisionKey = rev;
    }
    try {
        const snapshot = await textbookSnapshot(store, job.bookId);
        if (job.sourceKey && job.sourceKey !== snapshot.sourceKey)
            throw new ProcessingError('stale', '原页或校对内容已改变，请重新处理。');
        verifiedRevisionKey = await revisionKey();
        await update({ sourceKey: snapshot.sourceKey, totalPages: snapshot.pages.length, completedPages: 0, state: 'reviewing', message: undefined });
        const { pages, texts, book } = snapshot;
        const canonical = pages.filter(page => !page.duplicateOf);
        if (!book.expectedPages || pages.length !== book.expectedPages || pages.some((page, i) => page.position !== i + 1 || !page.content || page.candidate || !['review', 'confirmed'].includes(page.status)) || new Set(canonical.map(page => page.sha256)).size !== canonical.length || pages.some(page => page.duplicateOf && !canonical.some(other => other.id === page.duplicateOf && other.sha256 === page.sha256)))
            throw new ProcessingError('needs-correction', '请补齐总页数、解析所有原页、处理重复照片并选定校对稿后再处理。');
        if (texts.some(text => text.length > 24000))
            throw new ProcessingError('needs-correction', '单页正文超过自动处理上限（24000 字符），请拆分后再处理。');
        const requests = [], scores = [], uncontestedScores = [], adjudications = [];
        await current();
        const control = await deps.review({ model: REVIEW_MODEL, state: { source: '小蝌蚪长出两条后腿。' }, questions: { supported: question('The source says tadpoles grow hind legs.'), unsupported: question('The source says tadpoles buy pencils.') } });
        if (!(control.scores.supported >= REVIEW_THRESHOLD && control.scores.supported <= 1 && control.scores.unsupported >= 0 && control.scores.unsupported <= 1 - REVIEW_THRESHOLD))
            throw new ProcessingError('needs-correction', '审核模型未通过证据对照检查，未发布知识目录。');
        requests.push(control.id);
        scores.push(control.scores.supported, 1 - control.scores.unsupported);
        uncontestedScores.push(...scores);
        async function review(request, page, text) {
            await current();
            const result = await deps.review(request);
            const path = `${base}/reviews/${result.id}.json`, old = await store.record(path, value => value);
            await store.saveRecord(path, result, old.observed);
            const rejected = Object.keys(request.questions).filter(key => !Number.isFinite(result.scores[key]) || result.scores[key] < REVIEW_THRESHOLD || result.scores[key] > 1);
            if (rejected.length) {
                const feedback = rejected.map(key => ({ check: key, score: result.scores[key], expected: !key.startsWith('missing_'), ...request.questions[key] }));
                if (!page || text === undefined || rejected.some(key => !Number.isFinite(result.scores[key]) || result.scores[key] < 0 || result.scores[key] > 1))
                    throw new ProcessingError('needs-correction', `审核未通过：${rejected.join('、')}；请对照来源修正，审核记录已保存`, JSON.stringify(feedback));
                const id = digest(JSON.stringify({ requestId: result.id, page, text, model: job.model })), path = `${base}/reviews/${id}.independent.json`;
                const saved = await store.record(path, adjudicationCheckpoint.parse);
                let receipt = saved.value?.receipt;
                if (!receipt) {
                    const attempts = (saved.value?.attempts ?? 0) + 1;
                    if (attempts > 3 || saved.value && !job.automatic && !job.retryUncertain)
                        throw new ProcessingError('uncertain', '独立复核曾中断且未取得完整证据，请检查模型后重试；原记录已保留');
                    const sessionId = `textbook-review-${randomUUID()}`;
                    await store.saveRecord(path, { attempts, sessionId }, saved.observed);
                    await update({ sessionId, pagePosition: page.position, message: `正在独立复核第 ${page.position} 张的退回项` });
                    let decision;
                    try {
                        decision = parseAdjudication(await deps.adjudicate({ page, text, request, rejected }, sessionId), rejected);
                    }
                    catch {
                        throw new ProcessingError('uncertain', '独立复核未取得完整证据，将保留当前稿件和处理记录');
                    }
                    await current();
                    receipt = adjudicationReceiptSchema.parse({ id, requestId: result.id, pageId: page.id, photoSha256: page.sha256, contentSha256: digest(text), revision: page.revision, model: job.model, sessionId, at: new Date().toISOString(), rejectedScores: Object.fromEntries(rejected.map(key => [key, result.scores[key]])), result: decision });
                    const pending = await store.record(path, adjudicationCheckpoint.parse);
                    await store.saveRecord(path, { attempts, sessionId, receipt }, pending.observed);
                }
                if (receipt.result.checks.some(item => item.verdict !== 'accepted'))
                    throw new ProcessingError('needs-correction', `独立复核仍需修正：${rejected.join('、')}`, JSON.stringify({ rejected: feedback, findings: receipt.result.checks }));
                adjudications.push(id);
            }
            requests.push(result.id);
            scores.push(...Object.values(result.scores));
            uncontestedScores.push(...Object.entries(result.scores).filter(([key]) => !rejected.includes(key)).map(([, score]) => score));
        }
        const baseline = await store.record(`${base}/knowledge.json`, value => knowledgeIndexSchema.safeParse(value).data);
        const prior = baseline.value;
        if (prior && (prior.bookId !== book.id || prior.review.candidateSha256 !== digest(JSON.stringify({ bookId: prior.bookId, pages: prior.pages, lessons: prior.lessons, concepts: prior.concepts }))))
            throw new ProcessingError('needs-correction', '原知识目录与审核摘要不一致，请先核对。');
        const reuse = prior && prior.review.model === REVIEW_MODEL && (prior.review.uncontestedMinimumScore ?? prior.review.minimumScore) >= prior.review.threshold && prior.pages.length === pages.length && prior.pages.every((p, i) => {
            const page = pages[i];
            return page.status === 'confirmed' && p.id === page.id && p.position === page.position && p.sha256 === page.sha256 && p.contentPath === page.content.path && p.contentSha256 === digest(texts[i]);
        }) ? prior : undefined;
        if (reuse) {
            for (const id of reuse.review.adjudications ?? []) {
                const receipt = (await store.record(`${base}/reviews/${id}.independent.json`, adjudicationCheckpoint.parse)).value?.receipt;
                const source = reuse.pages.find(p => p.id === receipt?.pageId);
                if (!receipt || receipt.id !== id || !reuse.review.requests.includes(receipt.requestId) || source?.sha256 !== receipt.photoSha256 || source.contentSha256 !== receipt.contentSha256 || receipt.result.checks.some(c => c.verdict !== 'accepted'))
                    throw new ProcessingError('needs-correction', '原目录独立复核证据缺失或已失效。');
                adjudications.push(id);
            }
            requests.push(...reuse.review.requests);
            scores.push(reuse.review.minimumScore);
            uncontestedScores.push(reuse.review.uncontestedMinimumScore ?? reuse.review.minimumScore);
        }
        for (const [i, page] of pages.entries()) {
            if (reuse)
                continue;
            const assets = {};
            async function asset(path) { const bytes = await reviewImage(await store.bytes(path)), id = `image-${digest(bytes)}`; assets[id] = { type: 'image', format: 'jpg', data_base64: bytes.toString('base64') }; return id; }
            if (digest(await store.bytes(page.original)) !== page.sha256)
                throw new ProcessingError('stale', '原图与已接收的照片不一致，请重新导入。');
            const photo = await asset(page.original), illustrations = [];
            for (const image of page.content.assets)
                illustrations.push({ image: await asset(image.path), crop: image });
            const blocks = transcriptionBlocks(texts[i], Object.fromEntries(illustrations.map(item => [`../assets/${item.crop.path.split('/').at(-1)}`, item.image])));
            try {
                await review({ model: REVIEW_MODEL, state: { page: photo, transcription: texts[i], illustrations }, assets, questions: {
                        missing_text: { type: 'noul', instructions: 'Is there a readable printed passage or exercise on page that is absent from transcription and the retained illustrations?', criteria: { true: 'A printed passage or exercise is missing.', false: 'The printed passages and exercises are retained in text or illustrations. Check only the main textbook page. Ignore reward stickers, illegible handwriting, decorative borders, and partial neighboring pages visible along photo edges.' } },
                        missing_illustration: { type: 'noul', instructions: 'Is there a teaching diagram or illustration on page that is missing from the retained illustrations?', criteria: { true: 'A teaching illustration, graph or diagram is missing or cut off.', false: 'The teaching illustrations are retained. A page without teaching illustrations also satisfies this. Check only the main textbook page. Ignore reward stickers, illegible handwriting, decorative borders, and partial neighboring pages visible along photo edges.' } },
                    } }, page, texts[i]);
                // Unrelated crops can be mistaken for the source page during literal comparison.
                const literalAssets = Object.fromEntries(Object.entries(assets).filter(([id]) => id === photo || blocks.some(block => block.includes(id))));
                await review({ model: REVIEW_MODEL, state: { page: photo, transcription: texts[i], issues: page.content.issues }, assets: literalAssets, questions: {
                        unanswered: question('The transcription adds no answers or worked solutions absent from the printed source. Answers or examples already printed are allowed. If the source page has no exercises, this claim is satisfied. Unreadable text explicitly marked as uncertain is not an invented answer.'),
                        uncertainty: question('Readable printed textbook content is not replaced by uncertainty markers or guesses. Reward stickers and illegible handwriting may be omitted or marked; they do not require correction.'),
                        ...Object.fromEntries(blocks.map((block, j) => [`text_${j}`, question({ claim: 'This transcription block matches the readable printed textbook characters, numbers, symbols and pinyin tones. Ignore Markdown layout, reward stickers and illegible handwriting.', block })])),
                    } }, page, texts[i]);
            }
            catch (error) {
                if (!(error instanceof ProcessingError) || error.state !== 'needs-correction')
                    throw error;
                if (!job.automatic || page.content.source !== 'agent' || page.status !== 'review' || (page.job?.correction?.attempt ?? 0) >= 2)
                    throw new ProcessingError('needs-correction', `第 ${page.position} 张仍未通过审核，请核对原图或补拍：${error.message}`);
                await current();
                await deps.repair(page, error.feedback ?? error.message);
                await update({ state: 'queued', sourceKey: undefined, attempts: 0, message: `正在自动修正第 ${page.position} 张，完成后继续审核` });
                return;
            }
            await update({ completedPages: i + 1 });
        }
        await update({ state: 'generating', completedPages: pages.length });
        const reviewed = pages.map((page, i) => prior?.pages.some(p => p.id === page.id && p.contentSha256 === digest(texts[i]))
            ? [...new Set(prior.concepts.filter(c => c.sources.some(s => s.pageId === page.id)).map(c => conceptName(book.subject, c.name)))] : []);
        const candidates = [];
        for (const [i, page] of pages.entries()) {
            await current();
            const path = `${base}/processing/${job.id}/${page.id}.json`, saved = await store.record(path, checkpointSchema.parse);
            if (saved.value?.state === 'done' && saved.value.candidate) {
                candidates.push(saved.value.candidate);
                continue;
            }
            if (saved.value?.state === 'pending' && !job.automatic)
                throw new ProcessingError('uncertain', '目录生成曾中断，可能已计费。请发起新的处理任务后重试。');
            const attempts = (saved.value?.attempts ?? 0) + 1;
            if (attempts > 3)
                throw new ProcessingError('needs-correction', `第 ${page.position} 张的目录生成已尝试 3 次，请核对来源或模型后重试`);
            await store.saveRecord(path, { ...saved.value, state: 'pending', attempts }, saved.observed);
            const previous = candidates.at(-1);
            let candidate;
            const sessionId = `textbook-knowledge-${randomUUID()}`;
            await update({ sessionId, pagePosition: page.position });
            try {
                candidate = candidateSchema.parse(await deps.generate({ textbook: book.title, subject: book.subject, reviewedSkills: reviewed[i], page: { id: page.id, position: page.position, text: texts[i] }, ...(previous ? { previous: { text: texts[i - 1], unit: previous.unit, title: previous.title } } : {}), ...(texts[i + 1] ? { next: texts[i + 1] } : {}), ...(saved.value?.feedback ? { feedback: saved.value.feedback } : {}) }, sessionId));
            }
            catch {
                throw new ProcessingError('uncertain', '目录生成未返回完整候选，可能已计费；重新生成可能再次计费。');
            }
            const pending = await store.record(path, checkpointSchema.parse);
            await store.saveRecord(path, { state: 'done', candidate, attempts }, pending.observed);
            candidates.push(candidate);
        }
        async function correctCandidate(page, error) {
            if (!(error instanceof ProcessingError) || error.state !== 'needs-correction' || !job.automatic)
                throw error;
            await current();
            const path = `${base}/processing/${job.id}/${page.id}.json`, saved = await store.record(path, checkpointSchema.parse);
            if ((saved.value?.attempts ?? 1) >= 3)
                throw new ProcessingError('needs-correction', `第 ${page.position} 张的目录修正仍未通过：${error.message}`);
            await store.saveRecord(path, { ...saved.value, state: 'rejected', feedback: JSON.stringify({ failedReview: error.feedback ?? error.message, rejectedCandidate: saved.value?.candidate }).slice(0, 12000) }, saved.observed);
            await update({ state: 'queued', attempts: 0, message: `正在自动修正第 ${page.position} 张的目录与知识点` });
        }
        const lessons = [], concepts = [];
        for (const [i, candidate] of candidates.entries()) {
            const page = pages[i], previous = lessons.at(-1);
            const lesson = previous && previous.title === candidate.title && previous.unit === candidate.unit && previous.supplemental === candidate.supplemental ? previous : { id: `lesson-${i + 1}`, unit: candidate.unit, title: candidate.title, supplemental: candidate.supplemental, pageIds: [] };
            if (lesson !== previous)
                lessons.push(lesson);
            lesson.pageIds.push(page.id);
            for (const [j, concept] of candidate.concepts.entries())
                concepts.push({ id: `concept-${i + 1}-${j + 1}`, name: concept.name, definition: concept.definition, example: concept.example, foundation: concept.foundation, sources: [{ pageId: page.id, lessonId: lesson.id }], related: [] });
        }
        for (const [i, candidate] of candidates.entries())
            for (const [j, concept] of candidate.concepts.entries()) {
                const entry = concepts.find(item => item.id === `concept-${i + 1}-${j + 1}`);
                entry.related = [...new Set(concept.relatedNames.flatMap(name => { const other = concepts.find(item => item.id !== entry.id && conceptName(book.subject, item.name) === conceptName(book.subject, name)); return other ? [other.id] : []; }))];
            }
        const sourceTexts = new Map(pages.map((page, i) => [page.id, texts[i]]));
        const check = (request, id) => review(request, pages.find(p => p.id === id), sourceTexts.get(id));
        const merged = await reviewMerges(book.subject, concepts, sourceTexts, check);
        concepts.splice(0, concepts.length, ...merged.concepts);
        retainTextbookIds(book.subject, lessons, concepts, prior);
        for (const [i, page] of pages.entries()) {
            const names = new Set(concepts.filter(c => c.sources.some(s => s.pageId === page.id)).map(c => conceptName(book.subject, c.name)));
            const missing = reviewed[i].filter(name => !names.has(name) && !prior?.concepts.some(old => conceptName(book.subject, old.name) === name && concepts.some(c => c.id === old.id && c.sources.some(s => s.pageId === page.id))));
            if (missing.length) {
                await correctCandidate(page, new ProcessingError('needs-correction', `第 ${page.position} 张缺少已审核知识点：${missing.join('、')}`));
                return;
            }
        }
        const emptyLesson = lessons.find(lesson => !lesson.supplemental && !concepts.some(concept => concept.sources.some(source => source.lessonId === lesson.id)));
        if (emptyLesson) {
            await correctCandidate(pages.find(page => page.id === emptyLesson.pageIds[0]), new ProcessingError('needs-correction', '教学章节缺少知识点候选，请根据本页正文补齐。'));
            return;
        }
        const content = { bookId: book.id, pages: pages.map((page, i) => ({ id: page.id, position: page.position, sha256: page.sha256, contentPath: page.content.path, contentSha256: digest(texts[i]) })), lessons, concepts };
        const candidateSha256 = digest(JSON.stringify(content));
        const index = knowledgeIndexSchema.parse({ format: 1, ...content, review: { model: REVIEW_MODEL, candidateSha256, at: new Date().toISOString(), requests, minimumScore: 1, threshold: REVIEW_THRESHOLD } });
        index.review.candidateSha256 = digest(JSON.stringify({ bookId: index.bookId, pages: index.pages, lessons: index.lessons, concepts: index.concepts }));
        const candidatePath = `${base}/processing/${job.id}/knowledge-candidate.json`;
        const priorCandidate = await store.record(candidatePath, value => value);
        await store.saveRecord(candidatePath, index, priorCandidate.observed);
        await update({ state: 'checking' });
        for (const [i, candidate] of candidates.entries()) {
            const page = pages[i], lesson = lessons.find(item => item.pageIds.includes(page.id));
            const previous = reuse?.lessons.find(l => l.pageIds.includes(page.id));
            const sameLesson = previous && previous.title === lesson.title && previous.unit === lesson.unit && previous.supplemental === lesson.supplemental && JSON.stringify(previous.pageIds) === JSON.stringify(lesson.pageIds);
            const onPage = concepts.filter(c => c.sources.some(s => s.pageId === page.id));
            const coverage = (list) => JSON.stringify(list.filter(c => c.sources.some(s => s.pageId === page.id)).map(c => JSON.stringify([c.name, c.definition])).sort());
            const checkSkills = pageSkills(book.subject, texts[i]).filter(h => !onPage.some(c => h.matches.test(c.name))).map(h => h.name);
            if (!checkSkills.length && sameLesson && coverage(reuse.concepts) === coverage(onPage))
                continue;
            try {
                await review({ model: REVIEW_MODEL, state: { page: texts[i], previous: texts[i - 1], next: texts[i + 1], navigation: { unit: lesson.unit, title: lesson.title, supplemental: lesson.supplemental } }, questions: {
                        ...sameLesson ? {} : {
                            title: question('The navigation title and unit accurately identify the whole lesson or supplementary section on this page, including continuations and exercises.'),
                            boundary: question('The proposed navigation grouping respects the lesson boundaries visible in the current and adjacent pages.'),
                        },
                        coverage: question({ claim: 'The final concepts cover the distinct learning skills explicitly taught or practiced here, including exercises and review tasks. Verify possible omissions against this page only; equivalent wording is sufficient. Do not require incidental mentions. A supplemental page may have no concepts. A teaching page is not mislabeled supplemental.', possibleOmissions: checkSkills, concepts: onPage.map(({ name, definition }) => ({ name, definition })), supplemental: candidate.supplemental }),
                    } }, page, texts[i]);
            }
            catch (error) {
                await correctCandidate(page, error);
                return;
            }
        }
        for (const concept of concepts) {
            try {
                await reviewSkill(concept, index.concepts, sourceTexts, reuse, check);
            }
            catch (error) {
                await correctCandidate(pages.find(page => page.id === concept.sources[0].pageId), error);
                return;
            }
        }
        index.concepts = knowledgeIndexSchema.shape.concepts.parse(concepts);
        index.review = { ...index.review, candidateSha256: digest(JSON.stringify({ bookId: index.bookId, pages: index.pages, lessons: index.lessons, concepts: index.concepts })), requests: [...new Set(requests)], minimumScore: Math.min(...scores), ...(adjudications.length ? { uncontestedMinimumScore: Math.min(...uncontestedScores), adjudications: [...new Set(adjudications)] } : {}), at: new Date().toISOString() };
        knowledgeIndexSchema.parse(index);
        await deps.commit(async () => {
            await current(true);
            await store.saveRecord(`${base}/knowledge.json`, index, baseline.observed);
            for (const page of pages) {
                const latestPage = await store.page(page.bookId, page.id);
                if (latestPage.status !== 'confirmed')
                    await store.savePage({ ...latestPage, status: 'confirmed' }, latestPage.revision);
            }
            const latestBook = await store.book(book.id);
            if (job.automatic && !latestBook.confirmedAt)
                await store.command({ action: 'complete', bookId: latestBook.id, revision: latestBook.revision }, job.model);
            job = { ...job, state: 'ready', sourceKey: (await textbookSnapshot(store, book.id)).sourceKey, message: undefined };
            await store.saveProcessing(job);
        });
    }
    catch (error) {
        if (deps.signal.aborted)
            return;
        if ((await store.processing(job.bookId))?.id !== job.id)
            return;
        await update({ state: error instanceof ProcessingError ? error.state : error instanceof TextbookError && error.code === 'conflict' ? 'stale' : 'failed', message: error instanceof ProcessingError || error instanceof TextbookError ? error.message : '处理未完成，请检查模型连接和服务配置后重试；候选与审核记录已保留。' });
    }
}
//# sourceMappingURL=processing.js.map