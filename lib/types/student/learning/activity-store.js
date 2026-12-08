import { createHash, randomUUID } from 'node:crypto';
import { z } from 'zod';
import { canonical } from "./shared.js";
import { activitySchema, questionSchema, transcriptSchema } from "./activity-schema.js";
export const learningHash = (value) => createHash('sha256').update(canonical(value)).digest('hex');
const bytesHash = (value) => createHash('sha256').update(value).digest('hex');
const deliverySchema = z.object({ id: z.string(), activityId: z.string(), sessionId: z.string(), kind: z.enum(['start', 'answer', 'end']), attemptId: z.string().optional(), state: z.enum(['pending', 'delivered']) }).strict();
const sameOwner = (a, b) => a.learnerId === b.learnerId && a.termId === b.termId;
export class LearningStore {
    db;
    constructor(db) {
        this.db = db;
        db.exec(`CREATE TABLE IF NOT EXISTS learning_activities (id TEXT PRIMARY KEY, learner TEXT NOT NULL, term TEXT NOT NULL, session TEXT NOT NULL, updated INTEGER NOT NULL, body TEXT NOT NULL) STRICT;
      CREATE INDEX IF NOT EXISTS learning_activities_owner ON learning_activities(learner,term,updated);
      CREATE TABLE IF NOT EXISTS learning_assets (hash TEXT PRIMARY KEY, media_type TEXT NOT NULL, bytes BLOB NOT NULL) STRICT;
      CREATE TABLE IF NOT EXISTS learning_receipts (id TEXT PRIMARY KEY, hash TEXT NOT NULL, result TEXT NOT NULL) STRICT;
      CREATE TABLE IF NOT EXISTS learning_delivery (id TEXT PRIMARY KEY, activity TEXT NOT NULL REFERENCES learning_activities(id), body TEXT NOT NULL) STRICT;
      CREATE TABLE IF NOT EXISTS learning_transcripts (audio TEXT NOT NULL, revision INTEGER NOT NULL, body TEXT NOT NULL, PRIMARY KEY(audio,revision)) STRICT;
      CREATE TABLE IF NOT EXISTS learning_dismissals (learner TEXT NOT NULL, term TEXT NOT NULL, evidence TEXT NOT NULL, PRIMARY KEY(learner,term,evidence)) STRICT;`);
    }
    transaction(run) {
        this.db.exec('BEGIN IMMEDIATE');
        try {
            const value = run();
            this.db.exec('COMMIT');
            return value;
        }
        catch (error) {
            this.db.exec('ROLLBACK');
            throw error;
        }
    }
    receipt(key, request, run, decode) {
        return this.transaction(() => {
            const digest = learningHash(request), prior = this.db.prepare('SELECT * FROM learning_receipts WHERE id=?').get(key);
            if (prior) {
                if (prior.hash !== digest)
                    throw new Error('同一次操作的内容已改变，请刷新后重试');
                return decode(JSON.parse(String(prior.result)));
            }
            const value = run();
            this.db.prepare('INSERT INTO learning_receipts VALUES(?,?,?)').run(key, digest, JSON.stringify(value));
            return value;
        });
    }
    write(activity) {
        const parsed = activitySchema.parse(activity);
        this.db.prepare('INSERT INTO learning_activities VALUES(?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET updated=excluded.updated,body=excluded.body').run(parsed.id, parsed.owner.learnerId, parsed.owner.termId, parsed.sessionId, parsed.updatedAt, JSON.stringify(parsed));
    }
    get(owner, id, sessionId) {
        const row = this.db.prepare('SELECT body FROM learning_activities WHERE id=? AND learner=? AND term=?').get(id, owner.learnerId, owner.termId);
        if (!row)
            throw new Error('当前学习者或学期无法访问这次学习');
        const activity = activitySchema.parse(JSON.parse(String(row.body)));
        if (!sameOwner(owner, activity.owner) || (sessionId !== undefined && activity.sessionId !== sessionId))
            throw new Error('请打开这次学习所属的会话');
        return activity;
    }
    list(owner, limit = 60) {
        return this.db.prepare('SELECT body FROM learning_activities WHERE learner=? AND term=? ORDER BY updated DESC LIMIT ?').all(owner.learnerId, owner.termId, limit).map(row => activitySchema.parse(JSON.parse(String(row.body))));
    }
    priorStart(owner, sessionId, requestId, request) {
        const row = this.db.prepare('SELECT * FROM learning_receipts WHERE id=?').get(learningHash([owner, sessionId, requestId]));
        if (!row)
            return;
        if (row.hash !== learningHash(request))
            throw new Error('开始请求已用于另一份材料');
        return this.get(owner, z.string().parse(JSON.parse(String(row.result))), sessionId);
    }
    start(owner, sessionId, requestId, request, source, assets, related) {
        const key = learningHash([owner, sessionId, requestId]);
        const id = this.receipt(key, request, () => {
            for (const asset of assets) {
                if (bytesHash(asset.bytes) !== asset.hash)
                    throw new Error('学习材料校验失败');
                this.db.prepare('INSERT OR IGNORE INTO learning_assets VALUES(?,?,?)').run(asset.hash, asset.mediaType, asset.bytes);
            }
            const now = Date.now();
            const original = related?.questionId ? related.activity.questions.find(q => q.id === related.questionId) : undefined;
            const question = original ? { ...original, id: randomUUID(), instance: randomUUID(), nonce: randomUUID(), accepting: true, createdAt: now } : source.original ? this.newQuestion({ prompt: source.text, type: 'text', options: [], hints: [source.original.note || '请先说说题目中已知的条件，再尝试第一步。'], presentation: 'native' }) : undefined;
            if (question && source.selection.kind === 'mistake' && !original)
                question.originId = learningHash(['mistake', source.selection.mistakeId, source.selection.revision]).slice(0, 40);
            const activity = { id: key.slice(0, 40), owner, sessionId, source, state: 'active', revision: 1, createdAt: now, updatedAt: now, questions: question ? [question] : [], attempts: [], events: [], checkpoint: { draft: '', choices: [], hints: [], audioPosition: 0, speed: 1, loop: false, hideText: false, ...(question ? { questionId: question.id } : {}), ...(related?.segmentId ? { segmentId: related.segmentId, audioPosition: source.transcript?.segments.find(s => s.id === related.segmentId)?.start ?? 0 } : {}) }, ...(related ? { relatedActivityId: related.activity.id } : {}) };
            this.write(activity);
            this.enqueue(activity, 'start');
            return activity.id;
        }, value => z.string().parse(value));
        return this.get(owner, id, sessionId);
    }
    asset(owner, activityId, hash) {
        const activity = this.get(owner, activityId);
        if (!activity.source.images.some(image => image.hash === hash) && activity.source.audio?.sha256 !== hash)
            throw new Error('材料不属于这次学习');
        const row = this.db.prepare('SELECT * FROM learning_assets WHERE hash=?').get(hash);
        if (!row || !(row.bytes instanceof Uint8Array) || bytesHash(row.bytes) !== hash)
            throw new Error('这份材料暂不可用，已保存的回答仍可查看');
        return { data: Buffer.from(row.bytes).toString('base64'), mediaType: String(row.media_type) };
    }
    enqueue(activity, kind, attemptId) {
        const delivery = { id: `learning-${attemptId ?? activity.id + '-' + kind}`, activityId: activity.id, sessionId: activity.sessionId, kind, ...(attemptId ? { attemptId } : {}), state: 'pending' };
        this.db.prepare('INSERT INTO learning_delivery VALUES(?,?,?)').run(delivery.id, activity.id, JSON.stringify(delivery));
    }
    deliveries(owner, sessionId, activityId) {
        return this.db.prepare('SELECT d.body FROM learning_delivery d JOIN learning_activities a ON a.id=d.activity WHERE a.learner=? AND a.term=? AND a.session=?').all(owner.learnerId, owner.termId, sessionId).map(row => deliverySchema.parse(JSON.parse(String(row.body)))).filter(row => !activityId || row.activityId === activityId);
    }
    delivered(delivery) { this.db.prepare('UPDATE learning_delivery SET body=? WHERE id=?').run(JSON.stringify({ ...delivery, state: 'delivered' }), delivery.id); }
    newQuestion(input) { const id = randomUUID(); return questionSchema.parse({ ...input, id, originId: id, revision: 1, accepting: true, instance: randomUUID(), nonce: randomUUID(), createdAt: Date.now() }); }
    question(owner, sessionId, activityId, requestId, input) {
        this.receipt(learningHash([owner, sessionId, requestId]), { activityId, input }, () => {
            const activity = this.get(owner, activityId, sessionId);
            if (activity.state !== 'active')
                throw new Error('学习已暂停或结束，请等待用户继续');
            const current = activity.checkpoint.questionId;
            if (current && activity.questions.some(q => q.id === current && q.accepting))
                throw new Error('请先等待当前问题的回答，不要替换未完成的问题');
            if (input.relatedQuestionId && !activity.questions.some(q => q.id === input.relatedQuestionId))
                throw new Error('关联题目不属于本次学习');
            const question = this.newQuestion(input);
            activity.questions.push(question);
            activity.checkpoint = { ...activity.checkpoint, questionId: question.id, draft: '', choices: [], hints: [] };
            this.advance(activity);
            return activityId;
        }, value => z.string().parse(value));
        return this.get(owner, activityId, sessionId);
    }
    feedback(owner, sessionId, id, attemptId, requestId, text, judgment) {
        this.receipt(learningHash([owner, sessionId, requestId]), { id, attemptId, text, judgment }, () => {
            const activity = this.get(owner, id, sessionId), attempt = activity.attempts.find(a => a.id === attemptId);
            if (!attempt || attempt.skipped)
                throw new Error('请选择已保存的回答');
            attempt.feedback.push({ id: randomUUID(), source: 'tutor', text, judgment, at: Date.now() });
            this.advance(activity);
            return id;
        }, value => z.string().parse(value));
        return this.get(owner, id, sessionId);
    }
    advance(activity) { activity.revision++; activity.updatedAt = Date.now(); this.write(activity); }
    command(owner, sessionId, command) {
        this.receipt(learningHash([owner, sessionId, command.requestId]), command, () => {
            const activity = this.get(owner, command.id, sessionId);
            if (activity.revision !== command.revision)
                throw new Error('学习记录已在另一处更新，请刷新后继续；当前草稿已保留');
            if (activity.state === 'ended' && command.action !== 'confirm')
                throw new Error('这次学习已结束，请开始新活动');
            if (command.action === 'resume')
                activity.state = 'active';
            else if (command.action === 'checkpoint') {
                const cp = command.checkpoint, q = activity.questions.find(q => q.id === cp.questionId);
                if (cp.questionId && !q)
                    throw new Error('续学题目不存在');
                if (cp.questionId !== activity.checkpoint.questionId || cp.hints.some(h => !q?.hints[h]) || activity.checkpoint.hints.some(h => !cp.hints.includes(h)))
                    throw new Error('请通过看提示或再答一次更新题目状态');
                if (cp.segmentId && !activity.source.transcript?.segments.some(s => s.id === cp.segmentId))
                    throw new Error('音频片段不存在');
                if (cp.audioPosition > (activity.source.audio?.duration ?? 0))
                    throw new Error('播放位置超出音频长度');
                activity.checkpoint = cp;
                activity.state = command.state ?? activity.state;
                if (command.state === 'ended')
                    this.enqueue(activity, 'end');
            }
            else if (command.action === 'answer') {
                const q = activity.questions.find(q => q.id === command.questionId);
                if (activity.state !== 'active' || !q || !q.accepting || q.id !== activity.checkpoint.questionId || q.instance !== command.instance || q.nonce !== command.nonce || q.revision !== command.questionRevision)
                    throw new Error('这张题卡已过期，请使用当前题目');
                if (activity.attempts.some(a => a.questionId === q.id && a.at > 0 && a.id === learningHash(command).slice(0, 40)))
                    throw new Error('回答已提交');
                if (!command.skipped) {
                    if (q.type === 'text' ? typeof command.answer !== 'string' || !command.answer.trim() : !Array.isArray(command.answer) || !command.answer.length || new Set(command.answer).size !== command.answer.length || command.answer.some(v => !q.options.some(o => o.id === v)) || (q.type === 'single' && command.answer.length !== 1))
                        throw new Error('请填写回答或选择选项');
                }
                const id = learningHash([activity.id, command.requestId]).slice(0, 40);
                activity.attempts.push({ id, questionId: q.id, questionRevision: 1, answer: command.answer, skipped: command.skipped, hints: [...activity.checkpoint.hints], at: Date.now(), feedback: [], deliveryId: `learning-${id}` });
                q.accepting = false;
                activity.checkpoint = { ...activity.checkpoint, draft: '', choices: [] };
                this.enqueue(activity, 'answer', id);
            }
            else if (command.action === 'hint' || command.action === 'retry') {
                const q = activity.questions.find(q => q.id === command.questionId);
                if (!q || q.id !== activity.checkpoint.questionId || activity.state !== 'active')
                    throw new Error('请先继续当前题目');
                if (command.action === 'hint') {
                    if (!q.hints[command.hint])
                        throw new Error('提示不存在');
                    activity.checkpoint.hints = [...new Set([...activity.checkpoint.hints, command.hint])];
                }
                else {
                    q.instance = randomUUID();
                    q.nonce = randomUUID();
                    q.accepting = true;
                    activity.checkpoint = { ...activity.checkpoint, draft: '', choices: [], hints: [] };
                }
            }
            else if (command.action === 'event') {
                if ((command.kind === 'not-heard' || command.kind === 'heard') && (!command.segmentId || activity.source.transcript?.state !== 'reviewed' || !activity.source.transcript.segments.some(s => s.id === command.segmentId)))
                    throw new Error('请先选择已核对的音频片段');
                activity.events.push({ id: randomUUID(), kind: command.kind, ...(command.segmentId ? { segmentId: command.segmentId } : {}), at: Date.now() });
            }
            else {
                const attempt = activity.attempts.find(a => a.id === command.attemptId);
                if (!attempt || attempt.skipped)
                    throw new Error('请先提交回答');
                attempt.feedback.push({ id: randomUUID(), source: 'parent', judgment: command.judgment, text: command.text, at: Date.now() });
            }
            this.advance(activity);
            return activity.id;
        }, value => z.string().parse(value));
        return this.get(owner, command.id, sessionId);
    }
    transcript(audioId, sha256) {
        const row = this.db.prepare('SELECT body FROM learning_transcripts WHERE audio=? ORDER BY revision DESC LIMIT 1').get(audioId);
        if (!row)
            return;
        const value = transcriptSchema.parse(JSON.parse(String(row.body)));
        return value.sha256 === sha256 ? value : { ...value, state: 'stale' };
    }
    saveTranscript(command, duration) {
        return this.receipt(learningHash(['transcript', command.audioId, command.requestId]), command, () => {
            const current = this.transcript(command.audioId, command.sha256);
            if ((current?.revision ?? 0) !== command.revision)
                throw new Error('转写已更新，请重新打开后核对');
            if (command.action === 'review' && (!current || current.state !== 'draft'))
                throw new Error('请先保存转写草稿，再对照音频核对');
            const value = transcriptSchema.parse({ audioId: command.audioId, sha256: command.sha256, duration, revision: command.revision + 1, state: command.action === 'review' ? 'reviewed' : 'draft', segments: command.action === 'save' ? command.segments : current.segments, reviewedAt: command.action === 'review' ? Date.now() : null });
            this.db.prepare('INSERT INTO learning_transcripts VALUES(?,?,?)').run(value.audioId, value.revision, JSON.stringify(value));
            return value;
        }, value => transcriptSchema.parse(value));
    }
    dismiss(owner, id) { this.db.prepare('INSERT OR IGNORE INTO learning_dismissals VALUES(?,?,?)').run(owner.learnerId, owner.termId, id); }
    recommendations(owner) {
        const activities = this.list(owner, 300), candidates = [];
        const resolved = new Map();
        const questionKey = (a, q) => learningHash([a.source.hash, q.originId]);
        for (const a of activities)
            for (const attempt of a.attempts) {
                const q = a.questions.find(q => q.id === attempt.questionId);
                const latest = attempt.feedback.filter(f => f.source === 'parent').at(-1);
                if (!attempt.skipped && !attempt.hints.length && latest?.judgment === 'resolved')
                    resolved.set(questionKey(a, q), Math.max(resolved.get(questionKey(a, q)) ?? 0, latest.at));
            }
        const keys = new Map();
        for (const a of activities) {
            for (const attempt of a.attempts) {
                if (attempt.skipped)
                    continue;
                const q = a.questions.find(q => q.id === attempt.questionId), explicit = attempt.feedback.filter(f => f.source === 'parent').at(-1);
                const reason = explicit?.judgment === 'needs-help' ? 'error' : attempt.hints.length ? 'hint' : undefined;
                if (!reason || (resolved.get(questionKey(a, q)) ?? 0) >= attempt.at)
                    continue;
                const value = { id: explicit?.judgment === 'needs-help' ? explicit.id : attempt.id, activityId: a.id, sessionId: a.sessionId, title: a.source.title, reason, questionId: q.id, attemptId: attempt.id, source: reason === 'error' ? 'parent' : 'self', at: explicit?.at ?? attempt.at };
                const key = questionKey(a, q) + reason, old = keys.get(key);
                if (!old || value.at > old.at)
                    keys.set(key, value);
            }
            if (a.source.original && ['teacher', 'parent'].includes(a.source.original.grading) && !a.attempts.length && a.questions[0] && !(resolved.get(questionKey(a, a.questions[0])) ?? 0))
                keys.set(questionKey(a, a.questions[0]) + 'error', { id: a.id, activityId: a.id, sessionId: a.sessionId, title: a.source.title, reason: 'error', questionId: a.questions[0].id, source: a.source.original.grading === 'teacher' ? 'teacher' : 'parent', at: a.createdAt });
            for (const event of a.events.filter(e => e.kind === 'not-heard')) {
                const key = learningHash([a.source.audio?.sha256, a.source.transcript?.revision, event.segmentId]);
                const laterHeard = activities.some(other => other.source.audio?.sha256 === a.source.audio?.sha256 && other.source.transcript?.revision === a.source.transcript?.revision && other.events.some(e => e.kind === 'heard' && e.segmentId === event.segmentId && e.at > event.at));
                if (laterHeard)
                    continue;
                const value = { id: event.id, activityId: a.id, sessionId: a.sessionId, title: a.source.title, reason: 'listening', segmentId: event.segmentId, source: 'self', at: event.at };
                if (!keys.has(key) || keys.get(key).at < event.at)
                    keys.set(key, value);
            }
        }
        for (const value of keys.values())
            if (!this.db.prepare('SELECT 1 FROM learning_dismissals WHERE learner=? AND term=? AND evidence=?').get(owner.learnerId, owner.termId, value.id))
                candidates.push(value);
        const priority = { error: 0, hint: 1, listening: 2 };
        return candidates.sort((a, b) => priority[a.reason] - priority[b.reason] || b.at - a.at);
    }
}
//# sourceMappingURL=activity-store.js.map