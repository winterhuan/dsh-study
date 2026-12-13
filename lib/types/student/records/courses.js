/** Generate the classroom for a selection and retain the provider's own results. */
import { z } from 'zod';
import sharp from 'sharp';
import { createHash } from 'node:crypto';
import { TextbookStore } from "../textbooks/store.js";
import { workspaceStudyFiles } from "../files/application.js";
import { COURSE_REQUIREMENT_LIMIT, lessonSchema } from "../openmaic.js";
import { officialQuestionSchema } from "../openmaic/feedback-schema.js";
import { OpenmaicError } from "../openmaic/connection.js";
import { knowledgeGenerationSchema } from "../knowledge/schema.js";
import { selectedGenerationScope } from "../knowledge/read.js";
import { audioBelongsToLesson, lessonAudioSchema } from "../knowledge/audio-schema.js";
import { recordHash } from "./store.js";
const requestSchema = z.object({ id: z.string(), requestId: z.string(), hash: z.string(), sessionId: z.string(), learnerId: z.string(), termId: z.string(), selection: knowledgeGenerationSchema, title: z.string(), subject: z.enum(['math', 'chinese', 'english']), sourcePath: z.string(), sourceHash: z.string(), audio: z.array(lessonAudioSchema).max(3).optional(), lessonId: z.string().optional(), createdAt: z.number() }).strict();
export const classroomAnswersSchema = z.array(z.object({ id: z.string(), question: z.string(), answer: z.union([z.string(), z.array(z.string())]), grade: z.number().nullable(), feedback: z.string(), correct: z.boolean().nullable().optional(), at: z.number().optional() }));
const commandSchema = z.object({ action: z.enum(['list', 'read', 'review', 'continue', 'results', 'capabilities', 'media', 'retry']), id: z.string().min(1).max(160).optional(), requirement: z.string().trim().min(1).max(COURSE_REQUIREMENT_LIMIT).optional(), elementId: z.string().min(1).max(200).optional(), offset: z.number().int().nonnegative().optional() }).strict();
export function courseRequests(store) {
    return (store?.interactiveCards() ?? []).map(row => requestSchema.parse(JSON.parse(String(row.admission))));
}
/** Read all cached results for this owner without fetching external classroom data. */
export function courseEvidence(store) {
    return store.interactiveEvidence().map(row => ({ request: requestSchema.parse(JSON.parse(String(row.admission))), answers: classroomAnswersSchema.parse(JSON.parse(String(row.result))) }));
}
export async function admitCourse(exec, requestId, hash, selection, books) {
    const agent = exec.agent;
    if (!agent?.session.header.cwd)
        throw new Error('Open a Student workspace.');
    const service = agent.ctx.get('studentRecords');
    const workspace = agent.session.header.cwd;
    return service.run(workspace, async () => {
        const store = service.ensure(exec), source = workspaceStudyFiles(exec);
        const id = recordHash(JSON.stringify([agent.session.id, requestId])).slice(0, 40);
        const saved = store.interactive(id);
        if (saved) {
            const prior = requestSchema.parse(JSON.parse(String(saved.admission)));
            if (prior.hash !== hash)
                throw new Error('This course request already belongs to different material.');
            return prior;
        }
        const { book, lessons } = selectedGenerationScope(books, selection);
        const availableAudio = store.audio.list(book.book.id).filter(item => book.index.lessons.some(lesson => lessons.some(selected => selected.id === lesson.id) && audioBelongsToLesson(item, lesson)));
        const audio = selection.audioIds === undefined ? availableAudio : selection.audioIds.map(id => {
            const item = availableAudio.find(item => item.id === id);
            if (!item)
                throw new Error('所选音频与当前单元不一致，请刷新后重新选择。');
            return item;
        });
        if (audio.length > 3 || new Set(audio.map(item => item.id)).size !== audio.length)
            throw new Error('每节课最多选择三份不同的示范音频。');
        for (const item of audio)
            store.audio.bytes(item);
        if (!['math', 'chinese', 'english'].includes(book.book.subject))
            throw new Error('Choose a Chinese, mathematics or English textbook.');
        const parts = [`# ${book.book.title}`];
        const textbooks = new TextbookStore(workspace, store.files(source));
        const images = [];
        let imageBytes = 0;
        if (lessons.flatMap(lesson => lesson.pageIds).length > 20)
            throw new Error('Select at most 20 textbook pages for one course.');
        for (const lesson of lessons) {
            parts.push(`## ${lesson.title}`);
            for (const id of lesson.pageIds) {
                const page = book.index.pages.find(page => page.id === id);
                if (!page.contentPath || !book.pages.some(page => page.id === id && page.hasContent && page.status === 'confirmed'))
                    throw new Error('Confirm the selected textbook pages before generating a course.');
                const bytes = await source.read(page.contentPath, exec.signal, 49152);
                if (recordHash(Buffer.from(bytes).toString('utf8')) !== page.contentSha256)
                    throw new Error('Textbook content changed. Refresh the selection.');
                const original = await textbooks.page(book.book.id, id);
                const photo = await source.read(original.original, exec.signal, 20 * 1024 * 1024);
                if (original.revision !== book.pages.find(row => row.id === id).revision || original.sha256 !== page.sha256 || createHash('sha256').update(photo).digest('hex') !== original.sha256)
                    throw new Error('Textbook image changed. Refresh the selection.');
                const image = await sharp(photo).rotate().resize({ width: 2000, height: 2000, fit: 'inside', withoutEnlargement: true }).webp({ quality: 85 }).toBuffer();
                imageBytes += image.length;
                if (image.length > 5 * 1024 * 1024 || imageBytes > 32 * 1024 * 1024)
                    throw new Error('Selected page images exceed the attachment limit. Select fewer pages.');
                const filename = `page-${original.position}.webp`;
                images.push({ filename, data: image.toString('base64') });
                parts.push(`### Page ${original.printedPage || original.position} (${filename})`, Buffer.from(bytes).toString('utf8'));
            }
        }
        if (audio.length)
            parts.push('## 配套示范音频', ...audio.map(item => `### ${item.title}\n\n文件：${item.filename}\n时长：${item.duration.toFixed(1)} 秒\n用途：教材或老师示范朗读\n${item.description}`));
        const text = parts.join('\n\n');
        if (Buffer.byteLength(text) > 8_388_608)
            throw new Error('Selected material exceeds the 8 MiB attachment limit.');
        const { learnerId, termId } = store.courseOwner();
        const title = 'unit' in selection.target ? selection.target.unit : lessons[0].title;
        const request = requestSchema.parse({ id, requestId, hash, sessionId: agent.session.id, learnerId, termId, selection, title, subject: book.book.subject, sourcePath: selection.bookId, sourceHash: recordHash(text), ...(audio.length ? { audio } : {}), lessonId: id, createdAt: Date.now() });
        const now = new Date().toISOString();
        const lesson = lessonSchema.parse({ id, blockId: id, title, learnerId, termId, createdAt: now, updatedAt: now, base: agent.ctx.get('studentOpenmaic').connection.baseUrl, requirement: selection.requirement ?? '请根据附件中的教材制作互动课程。', status: 'planned', subject: book.book.subject, ...(audio.length ? { audioTitles: audio.map(item => item.title) } : {}) });
        exec.signal.throwIfAborted();
        store.admitInteractive(id, request, text, lesson, images);
        return request;
    });
}
export async function courseOperation(exec, raw) {
    const command = commandSchema.parse(raw);
    const result = await runCourseCommand(exec, command);
    if (command.action !== 'continue')
        return result;
    const review = z.object({ reviewRequirement: z.string(), title: z.string(), audioTitles: z.array(z.string()) }).safeParse(result);
    if (!review.success)
        return result;
    const { reviewRequirement, title } = review.data;
    const questions = exec.agent?.ctx.get('userQuestions');
    if (!questions || !exec.agent)
        throw new Error('请在学习会话中打开制课要求并确认后生成。');
    const { answers } = await questions.ask({
        agent: exec.agent, signal: exec.signal,
        questions: [{
                id: 'course-requirement', header: '制课要求', question: `按以下要求生成《${title}》吗？`,
                detail: reviewRequirement + (review.data.audioTitles.length ? `\n\n随课上传的示范音频：\n${review.data.audioTitles.map(title => `- ${title}`).join('\n')}` : ''),
                options: [{ label: '确认生成' }, { label: '暂不生成' }],
            }],
    });
    const answer = answers.find(item => item.id === 'course-requirement');
    if (answer?.custom?.trim())
        throw new Error(`请按用户意见修改制课要求，再展示完整新稿：\n${answer.custom.trim()}`);
    if (answer?.selected.length !== 1 || answer.selected[0] !== '确认生成')
        throw new Error('已保留制课要求，等待用户决定是否生成。');
    exec.signal.throwIfAborted();
    return runCourseCommand(exec, command, reviewRequirement);
}
async function runCourseCommand(exec, command, approved) {
    const agent = exec.agent;
    if (!agent?.session.header.cwd)
        throw new Error('Open a Student workspace.');
    const workspace = agent.session.header.cwd, records = agent.ctx.get('studentRecords');
    const provider = agent.ctx.get('studentOpenmaic');
    if (command.action === 'capabilities')
        return z.json().parse(await provider.connection.capabilities(exec.signal));
    const loaded = await records.run(workspace, async () => {
        const store = records.ensure(exec);
        if (command.action === 'list')
            return { kind: 'list', requests: courseRequests(store) };
        const row = store.interactive(command.id ?? '');
        if (!row)
            throw new Error('Select an existing textbook course.');
        const request = requestSchema.parse(JSON.parse(String(row.admission)));
        const lesson = lessonSchema.parse(JSON.parse(String(row.lesson)));
        const active = store.courseOwner();
        if (request.learnerId !== active.learnerId || request.termId !== active.termId)
            throw new Error('Course belongs to a different learner or term.');
        return { kind: 'row', store, row, request, lesson };
    });
    if (loaded.kind === 'list')
        return z.json().parse({ requests: loaded.requests });
    const { row, request, lesson } = loaded;
    const owner = { learnerId: request.learnerId, termId: request.termId, blockId: request.id };
    if (command.action === 'read') {
        const source = String(row.source);
        return z.json().parse({ request, lesson, source: source.slice(0, 16000), sourceTruncated: source.length > 16000 });
    }
    if (command.action === 'media') {
        if (!lesson.jobId || (await provider.connection.identity(exec.signal)).learnerKey !== lesson.learnerKey || provider.connection.baseUrl !== lesson.base)
            throw new OpenmaicError('identity-changed');
        const detail = await provider.connection.request(`/api/generation-runs/${encodeURIComponent(lesson.jobId)}`, {}, exec.signal);
        const { run } = z.object({ run: z.object({ media: z.record(z.string(), z.object({ status: z.string(), retryable: z.boolean().optional() })) }) }).parse(detail);
        return z.json().parse(run.media);
    }
    if (command.action === 'results' || command.action === 'review') {
        if (!lesson.classroomId || !lesson.learnerKey)
            throw new Error('The classroom is not ready.');
        const original = { ...owner, classroomId: lesson.classroomId, learnerKey: lesson.learnerKey, base: lesson.base };
        const reader = provider.feedback(workspace);
        if (command.action === 'review') {
            const { contentHash, scenes } = await reader.content(original, exec.signal);
            const content = JSON.stringify(scenes);
            const offset = command.offset ?? 0;
            const text = content.slice(offset, offset + 8000);
            const end = offset + text.length;
            return { contentHash, text, nextOffset: end < content.length ? end : null };
        }
        const saved = classroomAnswersSchema.parse(JSON.parse(String(row.result ?? '[]')));
        let observations;
        try {
            const { binding } = await reader.prepare(original, { goalId: request.id, familyId: request.id, scope: { id: request.id, description: request.title, modality: 'written' } }, exec.signal);
            ({ observations } = await reader.read(original, binding, exec.signal));
        }
        catch (error) {
            if (row.result && error instanceof OpenmaicError && ['service-unavailable', 'operation-timeout'].includes(error.code))
                return z.json().parse({ answers: saved, cached: true });
            throw error;
        }
        return records.run(workspace, async () => {
            const store = records.ensure(exec);
            const latestRow = store.interactive(request.id);
            const latestSaved = classroomAnswersSchema.parse(JSON.parse(String(latestRow?.result ?? '[]')));
            const values = new Map(latestSaved.map(item => [item.id, item]));
            for (const observation of observations) {
                const question = officialQuestionSchema.safeParse(observation.question.snapshot);
                const grade = observation.official?.result;
                const previous = values.get(observation.responseId);
                if (previous && JSON.stringify(previous.answer) !== JSON.stringify(observation.source.submittedAnswer))
                    throw new Error('The original classroom answer changed.');
                values.set(observation.responseId, { id: observation.responseId, correct: grade?.correct ?? (observation.official ? null : previous?.correct ?? null), at: Date.parse(observation.source.submission.createdAt), question: question.data ? [question.data.question, ...(question.data.options ?? []).map(option => `${option.value}. ${option.label}`)].join('\n') : observation.source.questionId, answer: observation.source.submittedAnswer, grade: grade?.earned ?? (observation.official ? null : previous?.grade ?? null), feedback: grade?.aiComment ?? (observation.official ? '' : previous?.feedback ?? '') });
            }
            const answers = [...values.values()];
            store.saveInteractive(request.id, 'result', answers);
            store.learningProfile.synced(JSON.stringify(owner), request.id);
            return z.json().parse({ answers });
        });
    }
    if (command.action === 'retry' && !command.elementId && (lesson.status !== 'failed' || lesson.retryable === false))
        throw new Error('Only a paused generation step can be retried.');
    if (command.action === 'retry' && !lesson.jobId)
        throw new Error('The course has no accepted job to retry.');
    if (lesson.status === 'ready' && command.action !== 'retry')
        return z.json().parse(lesson);
    const original = request.selection.requirement;
    const requirement = command.requirement === undefined || command.requirement === lesson.requirement ? lesson.requirement
        : original && !command.requirement.includes(original) ? `用户要求：\n${original}\n\n制课说明：\n${command.requirement}` : command.requirement;
    lessonSchema.shape.requirement.parse(requirement);
    if (approved !== undefined && (approved !== lesson.requirement || approved !== requirement))
        throw new Error('制课要求已更新，请查看并确认最新版本。');
    if (lesson.jobId && requirement !== lesson.requirement)
        throw new Error('This course already has a generation job. Resume with the original instructions.');
    const prepared = await records.run(workspace, async () => {
        const store = records.ensure(exec);
        const latestRow = store.interactive(request.id);
        if (!latestRow)
            throw new Error('Select an existing textbook course.');
        const latestLesson = lessonSchema.parse(JSON.parse(String(latestRow.lesson)));
        if (command.action === 'retry' && !command.elementId && (latestLesson.status !== 'failed' || latestLesson.retryable === false))
            throw new Error('Only a paused generation step can be retried.');
        if (command.action === 'retry' && !latestLesson.jobId)
            throw new Error('The course has no accepted job to retry.');
        if (latestLesson.status === 'ready' && command.action !== 'retry')
            return { kind: 'ready', lesson: latestLesson };
        if (approved !== undefined && (approved !== latestLesson.requirement || approved !== requirement))
            throw new Error('制课要求已更新，请查看并确认最新版本。');
        if (latestLesson.jobId && requirement !== latestLesson.requirement)
            throw new Error('This course already has a generation job. Resume with the original instructions.');
        if (!latestLesson.jobId && latestLesson.approvedRequirementHash !== recordHash(requirement)) {
            if (approved === undefined) {
                store.saveInteractive(request.id, 'lesson', { ...latestLesson, requirement, approvedRequirementHash: undefined });
                return { kind: 'review', reviewRequirement: requirement, title: latestLesson.title, audioTitles: (request.audio ?? []).map(item => item.title) };
            }
            latestLesson.approvedRequirementHash = recordHash(requirement);
            store.saveInteractive(request.id, 'lesson', latestLesson);
        }
        const audio = !latestLesson.jobId && request.audio?.length ? await Promise.all(request.audio.map(async (item) => ({ filename: item.filename, mediaType: item.mediaType, data: (await store.audio.bytesAsync(item)).toString('base64') }))) : undefined;
        return { kind: 'run', lesson: latestLesson, source: String(latestRow.source), images: String(latestRow.images ?? '[]'), audio };
    });
    if (prepared.kind === 'ready')
        return z.json().parse(prepared.lesson);
    if (prepared.kind === 'review')
        return { reviewRequirement: prepared.reviewRequirement, title: prepared.title, audioTitles: prepared.audioTitles };
    const activeLesson = prepared.lesson;
    try {
        const result = await provider.generation(workspace).run({ ...owner, ...(activeLesson.jobId ? { jobId: activeLesson.jobId, ...(command.action === 'retry' ? { retry: { elementId: command.elementId } } : {}) } : { requirement, material: { filename: request.title.slice(0, 100) + '.md', text: prepared.source, images: z.array(z.object({ filename: z.string(), data: z.string() })).parse(JSON.parse(prepared.images)), ...(prepared.audio ? { audio: prepared.audio } : {}) } }) }, exec.signal);
        return await records.run(workspace, async () => {
            const store = records.ensure(exec);
            const latestRow = store.interactive(request.id);
            const latestLesson = latestRow ? lessonSchema.parse(JSON.parse(String(latestRow.lesson))) : activeLesson;
            if (latestLesson.status === 'ready' && result.status !== 'ready' && command.action !== 'retry')
                return z.json().parse(JSON.parse(JSON.stringify(latestLesson)));
            const updated = lessonSchema.parse({ ...latestLesson, ...owner, requirement, status: result.status, jobId: result.jobId, classroomId: result.classroomId, url: result.url, learnerKey: result.learnerKey, error: result.error?.slice(0, 500), warning: result.warning?.slice(0, 1000), retryable: result.retryable, pollUrl: result.pollUrl, runId: result.jobId, updatedAt: new Date().toISOString() });
            store.saveInteractive(request.id, 'lesson', updated);
            if (updated.status === 'ready')
                store.clearInteractiveImages(request.id);
            return z.json().parse(JSON.parse(JSON.stringify(updated)));
        });
    }
    catch (error) {
        await records.run(workspace, async () => {
            const store = records.ensure(exec);
            const latestRow = store.interactive(request.id);
            if (!latestRow)
                return;
            const latestLesson = lessonSchema.parse(JSON.parse(String(latestRow.lesson)));
            // Never overwrite a classroom that concurrently reached ready or acquired a newer job.
            if (latestLesson.status === 'ready' || (latestLesson.jobId && !activeLesson.jobId))
                return;
            store.saveInteractive(request.id, 'lesson', { ...latestLesson, requirement, error: String(error instanceof Error ? error.message : error).slice(0, 500) });
        }).catch(() => undefined);
        throw error;
    }
}
//# sourceMappingURL=courses.js.map