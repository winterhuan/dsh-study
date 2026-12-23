/** Student-owned HTTPS phone transport, device grants and recoverable parsing queue. */
import { createHash, randomBytes, randomUUID, timingSafeEqual, X509Certificate } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:https';
import { isIP } from 'node:net';
import { networkInterfaces } from 'node:os';
import { Service } from '@deepseek-ai/cordis';
import { brandString } from '@deepseek-ai/dsh-brand';
import { credentialKey } from '@deepseek-ai/dsh-credentials';
import s from '@deepseek-ai/schemastery';
import { z } from 'zod';
import { applicationStudyFiles } from "../files/application.js";
import { textbookCommand, uploadSchema, textbookId, TextbookError } from "./schema.js";
import { TextbookStore } from "./store.js";
import { parseTextbookPage } from "./parser.js";
import { createTextbookReviewer } from "./reviewer.js";
import { generatePageCandidate } from "./generator.js";
import { adjudicateTextbookPage } from "./adjudicator.js";
import { processTextbook, textbookSnapshot } from "./processing.js";
import { ExamError } from "../exams/store.js";
import { readKnowledge } from "../knowledge/read.js";
import { organizationKey } from "./organization.js";
import { organizeTextbook } from "./organizer.js";
import { advertisePhoneMdns } from "./mdns.js";
import { resolveStudyModel } from "../fast-model/service.js";
import { REVIEW_RESERVE } from "./reviewer.js";
import { processWorkbook } from "../workbooks/processing.js";
import { scanWorkbook, adjudicateWorkbook } from "../workbooks/models.js";
import { recognizeWorkbook } from "../workbooks/recognize.js";
const scope = 'student-textbooks';
const base = '/student/textbooks/v1';
const digest = (secret) => createHash('sha256').update(secret).digest('hex');
const ownerSchema = z.object({ sessionId: z.string(), workspace: z.string() }).strict();
const deviceSchema = ownerSchema.extend({ id: textbookId, name: z.string().min(1).max(100), tokenHash: z.string().regex(/^[a-f0-9]{64}$/u), createdAt: z.number(), mistakes: z.boolean().default(false), exams: z.boolean().default(false) }).strict();
function isPrivateLanIpv4(address) {
    const parts = address.split('.').map(Number);
    if (parts.length !== 4 || parts.some(part => !Number.isInteger(part) || part < 0 || part > 255))
        return false;
    const [a, b] = parts;
    return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}
function localLanIpv4Addresses() {
    const seen = new Set();
    const primary = [];
    const secondary = [];
    for (const [name, entries] of Object.entries(networkInterfaces())) {
        const isTunnel = /^(?:utun|tun|tap|wg|tailscale|zt|bridge|veth|docker|lo)/iu.test(name);
        for (const item of entries ?? []) {
            if (!item || item.internal || item.family !== 'IPv4' || !isPrivateLanIpv4(item.address) || seen.has(item.address))
                continue;
            seen.add(item.address);
            if (isTunnel)
                secondary.push(item.address);
            else
                primary.push(item.address);
        }
    }
    return [...primary, ...secondary];
}
function hasLocalInterface(address) {
    return Object.values(networkInterfaces()).flat().some(item => item?.address === address);
}
export const textbookConfig = s.object({ host: s.string().default(''), port: s.number().step(1).min(1).max(65535).default(3082), certFile: s.string().default(''), keyFile: s.string().default(''), parseTimeoutMs: s.number().step(1).min(1000).max(3600000).default(600000), pollIntervalMs: s.number().step(1).min(1000).max(60000).default(15000), reviewBudgetUsd: s.number().min(0).max(100).default(1), autoProcess: s.boolean().default(true), jevBaseUrl: s.string().pattern(/^https?:\/\/[^/?#@\s]+(?:\/[^?#\s]*)?$/u).default('https://api.typesafe.ai').description('Jev Base URL（服务根地址，自动追加 /v1/systemone）').volatile(), jevApiKey: s.string().role('secret').default('').description('Jev API Key（留空使用服务端 TYPESAFE_API_KEY）').volatile() });
/** Shared Host service; the LAN listener exposes no general DSH API. */
export class StudentTextbooks extends Service {
    config;
    static inject = ['credentials', 'agents', 'attachments', 'llm', 'typert', 'studentMistakes', 'studentRecords', 'sessionTitle'];
    shutdown = new AbortController();
    pairings = new Map();
    jobs = new Map();
    processingJobs = new Map();
    workbookControllers = new Map();
    pendingPages = new Set();
    pendingBooks = new Set();
    wakeups = new Map();
    operations = new Map();
    server;
    certificate;
    boundHost;
    transportUnavailableReason;
    mdns;
    transportLock = Promise.resolve();
    // Student validates these fields and passes the live configuration references.
    constructor(ctx, config) {
        super(ctx, 'studentTextbooks');
        this.config = config;
    }
    get reviewApiKey() { return this.config.jevApiKey?.get().trim() || process.env.TYPESAFE_API_KEY?.trim() || ''; }
    /** Report model calls and a conservative Jev reservation ceiling before paid work. */
    workbookPlan(agent, pageIds, kind) {
        const route = resolveStudyModel(this.ctx, agent, 'vision');
        const count = pageIds.length, reserve = REVIEW_RESERVE;
        return { pageIds, model: route ? `${route.provider}/${route.model}` : '未选择视觉模型', scanCalls: kind === 'organize' ? Math.ceil(count / 6) + count : count * 3, minReviewCalls: count + 1, maxReviewCalls: count * 3 + 1, reviewModel: 'jev-1.14.0', reviewReserveUsd: reserve, budgetUsd: this.config.reviewBudgetUsd ?? 0, configured: !!route && !!this.reviewApiKey && (this.config.reviewBudgetUsd ?? 0) >= reserve };
    }
    /** Cancel the current model call after a durable pause has been recorded. */
    pauseWorkbook(jobId) { this.workbookControllers.get(jobId)?.abort(); }
    /** Wake durable jobs after their queue or resume command commits. */
    wakeWorkbooks(agent) { this.wakeBooks(this.owner(agent)); }
    async [Service.init]() {
        const rawHost = this.config.host.trim();
        const { port, certFile, keyFile } = this.config;
        let watchDynamicLan = false;
        if (rawHost) {
            const isAuto = rawHost.toLowerCase() === 'auto';
            if (!isAuto && (!isIP(rawHost) || rawHost === '0.0.0.0' || rawHost === '::')) {
                throw new Error('Student textbooks requires an explicit local interface and TLS certificate/key.');
            }
            if (!certFile || !keyFile) {
                throw new Error('Student textbooks requires an explicit local interface and TLS certificate/key.');
            }
            watchDynamicLan = isAuto || rawHost !== '127.0.0.1' && rawHost !== '::1';
            await this.syncPhoneTransport(rawHost, isAuto, port, certFile, keyFile);
        }
        this.ctx.effect(() => {
            const timer = setInterval(() => {
                if (watchDynamicLan) {
                    void this.reconcilePhoneTransport(rawHost, rawHost.toLowerCase() === 'auto', port, certFile, keyFile)
                        .catch(() => this.ctx.logger.warn('Student phone transport check will retry.'));
                }
                void this.recover().catch(() => this.ctx.logger.warn('Student textbook recovery will retry.'));
            }, this.config.pollIntervalMs);
            return async () => {
                clearInterval(timer);
                this.shutdown.abort();
                for (const controller of this.workbookControllers.values())
                    controller.abort();
                await this.transportLock.catch(() => undefined);
                await this.stopPhoneTransport();
                await Promise.allSettled([...this.jobs.values(), ...this.processingJobs.values()]);
            };
        });
    }
    resolveTargetHost(rawHost, isAuto, certificate) {
        const lanIps = localLanIpv4Addresses();
        if (isAuto) {
            const matched = lanIps.find(ip => certificate.checkIP(ip) !== undefined);
            if (matched)
                return { host: matched };
            const current = lanIps.length ? lanIps.join('、') : '未检测到私有局域网 IPv4';
            return { reason: `手机局域网 HTTPS 未启动：当前局域网地址为 ${current}，与 TLS 证书允许的 IP 不匹配；请重新签发包含当前 IP 的证书后重启。` };
        }
        if (hasLocalInterface(rawHost))
            return { host: rawHost };
        const fallback = lanIps.find(ip => certificate.checkIP(ip) !== undefined);
        if (fallback)
            return { host: fallback, fallbackFrom: rawHost };
        const current = lanIps.length ? lanIps.join('、') : '未检测到私有局域网 IPv4';
        return { reason: `手机局域网 HTTPS 未启动：配置地址 ${rawHost} 不在本机网卡上（当前局域网地址：${current}）；本地学习功能不受影响，如需手机传图请更新证书并配置 host 为 auto 或固定 DHCP 地址。` };
    }
    async reconcilePhoneTransport(rawHost, isAuto, port, certFile, keyFile) {
        if (this.shutdown.signal.aborted)
            return;
        const next = this.transportLock.catch(() => undefined).then(() => this.syncPhoneTransport(rawHost, isAuto, port, certFile, keyFile));
        this.transportLock = next;
        await next;
    }
    async stopPhoneTransport() {
        const mdns = this.mdns;
        const server = this.server;
        this.mdns = undefined;
        this.server = undefined;
        this.boundHost = undefined;
        if (mdns)
            await mdns.stop().catch(() => undefined);
        if (server) {
            await new Promise(resolve => {
                server.closeAllConnections();
                server.close(() => resolve());
            });
        }
    }
    async syncPhoneTransport(rawHost, isAuto, port, certFile, keyFile) {
        if (this.shutdown.signal.aborted)
            return;
        let cert;
        let key;
        let certificate;
        try {
            ;
            [cert, key] = await Promise.all([readFile(certFile), readFile(keyFile)]);
            certificate = new X509Certificate(cert);
        }
        catch (reason) {
            const detail = reason instanceof Error ? reason.message : String(reason);
            await this.stopPhoneTransport();
            this.certificate = undefined;
            this.transportUnavailableReason = `手机局域网 HTTPS 证书无法读取（${detail}），请检查 certFile/keyFile 后重启。`;
            this.ctx.logger.warn(`Student phone transport disabled: ${detail}`);
            return;
        }
        const resolved = this.resolveTargetHost(rawHost, isAuto, certificate);
        const pin = createHash('sha256').update(certificate.raw).digest('hex');
        const currentPin = this.certificate ? createHash('sha256').update(this.certificate.raw).digest('hex') : undefined;
        if (!resolved.host) {
            await this.stopPhoneTransport();
            this.certificate = undefined;
            if (this.transportUnavailableReason !== resolved.reason) {
                this.transportUnavailableReason = resolved.reason;
                this.ctx.logger.warn(`Student phone transport disabled: ${resolved.reason}`);
            }
            return;
        }
        if (this.server && this.boundHost === resolved.host && currentPin === pin) {
            return;
        }
        const previousHost = this.boundHost;
        await this.stopPhoneTransport();
        if (this.shutdown.signal.aborted)
            return;
        const server = createServer({ cert, key, minVersion: 'TLSv1.2' }, (request, response) => { void this.http(request, response); });
        server.requestTimeout = 60000;
        server.headersTimeout = 10000;
        try {
            await new Promise((resolve, reject) => {
                server.once('error', reject);
                server.listen(port, resolved.host, () => { server.off('error', reject); resolve(); });
            });
        }
        catch (reason) {
            const detail = reason instanceof Error ? reason.message : String(reason);
            this.certificate = undefined;
            this.transportUnavailableReason = `手机局域网 HTTPS 无法监听 ${resolved.host}:${port}（${detail}）；本地学习功能不受影响。`;
            this.ctx.logger.warn(`Student phone transport failed to listen on ${resolved.host}:${port}: ${detail}`);
            return;
        }
        if (this.shutdown.signal.aborted) {
            await new Promise(resolve => { server.closeAllConnections(); server.close(() => resolve()); });
            return;
        }
        this.certificate = certificate;
        this.server = server;
        this.boundHost = resolved.host;
        this.transportUnavailableReason = undefined;
        this.mdns = advertisePhoneMdns({ port, pin, host: resolved.host }, message => this.ctx.logger.warn(message));
        if (previousHost && previousHost !== resolved.host) {
            this.ctx.logger.info(`Student phone transport rebound from ${previousHost}:${port} to ${resolved.host}:${port}.`);
        }
        else if (resolved.fallbackFrom) {
            this.ctx.logger.warn(`Student phone transport configured host ${resolved.fallbackFrom} is not present locally; bound to certificate-matched LAN IP ${resolved.host}:${port}.`);
        }
    }
    /** Resolve a previously authorized Session and reject moved workspaces. */
    async agent(owner) {
        const id = brandString(owner.sessionId);
        if (!this.ctx.agents.get(id))
            await this.ctx.typert.lookups.get('agent')?.resolve(id);
        const agent = this.ctx.agents.get(id);
        if (!agent || agent.session.header.cwd !== owner.workspace || agent.session.header.parentSession || agent.session.header.origin === 'subagent')
            throw new TextbookError('unauthorized', '原学习工作区不可用，请在 Mac 重新配对。');
        return agent;
    }
    owner(agent) {
        const workspace = agent.session.header.cwd;
        if (!workspace)
            throw new TextbookError('unavailable', '请先打开学习工作区。');
        return { workspace, sessionId: agent.id };
    }
    store(agent) { return new TextbookStore(this.owner(agent).workspace, applicationStudyFiles({ agent, signal: this.shutdown.signal }), this.shutdown.signal); }
    async serialize(workspace, action) {
        const previous = this.operations.get(workspace) ?? Promise.resolve();
        const next = previous.catch(() => undefined).then(action);
        this.operations.set(workspace, next);
        try {
            return await next;
        }
        finally {
            if (this.operations.get(workspace) === next)
                this.operations.delete(workspace);
        }
    }
    /** Apply a desktop or device command with the same filesystem ownership and validation. */
    async command(agent, input) {
        const command = textbookCommand.parse(input);
        const owner = this.owner(agent);
        const visionModel = resolveStudyModel(this.ctx, agent, 'vision') ?? { provider: '', model: '' };
        const knowledgeModel = resolveStudyModel(this.ctx, agent, 'knowledge') ?? visionModel;
        const model = command.action === 'process' ? knowledgeModel : visionModel;
        const runsModel = command.action === 'queue' || command.action === 'process';
        if (runsModel && (!model.provider || !model.model))
            throw new TextbookError('unavailable', '请先在 Student 中选择视觉模型。');
        if (command.action === 'process' && (!(this.config.reviewBudgetUsd > 0) || !this.reviewApiKey))
            throw new TextbookError('unavailable', '请在 Study 插件配置中填写 Jev API Key（或设置 TYPESAFE_API_KEY）和工作区累计审核预算 reviewBudgetUsd；生成模型费用另计。');
        if (runsModel)
            await this.ctx.credentials.modifyRecord(credentialKey(scope, `workspace-${digest(owner.workspace)}`), async () => ({ kind: 'grant', payload: owner }));
        const reply = await this.serialize(owner.workspace, async () => {
            const store = this.store(agent);
            if (command.action === 'process' && (await store.processing(command.bookId))?.id !== command.requestId) {
                for (const page of await store.pages(command.bookId))
                    if (!page.excluded && ['received', 'failed'].includes(page.status))
                        await store.command({ action: 'queue', bookId: page.bookId, pageId: page.id, revision: page.revision }, visionModel.provider && visionModel.model ? visionModel : model);
            }
            const result = await store.command(command, model);
            if (command.action === 'process' && result.processing && this.config.autoProcess) {
                result.processing = { ...result.processing, automatic: true };
                await store.saveProcessing(result.processing);
            }
            if (command.action === 'book' && result.processing?.state === 'ready' && result.processing.sourceKey !== (await textbookSnapshot(store, command.bookId)).sourceKey)
                return { ...result, processing: { ...result.processing, state: 'stale' } };
            return result;
        });
        if (runsModel)
            this.wake(owner);
        return { ...reply, workspaceId: digest(owner.workspace) };
    }
    /** Accept the original and optional parsing intent together, then let the Host finish independently. */
    async upload(agent, input, bytes) {
        const request = uploadSchema.parse(input);
        const owner = this.owner(agent);
        const model = resolveStudyModel(this.ctx, agent, 'vision') ?? { provider: '', model: '' };
        if (request.requestId) {
            if (!model.provider || !model.model)
                throw new TextbookError('unavailable', '请先在 Student 中选择视觉模型。');
            await this.ctx.credentials.modifyRecord(credentialKey(scope, `workspace-${digest(owner.workspace)}`), async () => ({ kind: 'grant', payload: owner }));
        }
        const page = await this.serialize(owner.workspace, () => this.store(agent).upload(request, bytes, model));
        if (request.requestId)
            this.wake(owner);
        return page;
    }
    /** Read only a file referenced by the selected page, never a caller-supplied path. */
    async file(agent, bookId, pageId, kind, index, candidate, revision) {
        const store = this.store(agent);
        const page = await store.page(textbookId.parse(bookId), textbookId.parse(pageId));
        if (kind !== 'original' && page.revision !== revision)
            throw new TextbookError('conflict', '页面配图已更新，请重新同步。');
        const content = candidate ? page.candidate : page.content;
        const path = kind === 'original' ? page.original : kind === 'asset' ? content?.assets[index]?.path : undefined;
        if (!path || !path.startsWith(`.study/textbooks/${bookId}/pages/${pageId}/`))
            throw new TextbookError('missing', '页面图片不存在。');
        return { bytes: await store.bytes(path), mediaType: kind === 'original' ? page.mediaType : 'image/png' };
    }
    /** Issue a short-lived pairing grant from an authorized desktop Session. */
    pair(agent, grants = {}) {
        if (!this.server || !this.certificate || !this.boundHost) {
            throw new TextbookError('unavailable', this.transportUnavailableReason ?? '请先配置 Student 的局域网 HTTPS 入口。');
        }
        const now = Date.now();
        for (const [key, value] of this.pairings)
            if (value.expiresAt <= now)
                this.pairings.delete(key);
        const code = randomBytes(24).toString('base64url');
        const expiresAt = now + 10 * 60000;
        const mistakes = grants.mistakes === true, exams = grants.exams === true;
        this.pairings.set(digest(code), { ...this.owner(agent), expiresAt, mistakes, exams });
        const host = isIP(this.boundHost) === 6 ? `[${this.boundHost}]` : this.boundHost;
        return { version: 1, url: 'https://' + host + ':' + this.config.port + base, pin: createHash('sha256').update(this.certificate.raw).digest('hex'), code, expiresAt, workspaceId: digest(this.owner(agent).workspace), mistakes, exams };
    }
    /** List or revoke devices belonging to the authorized workspace. */
    async devices(agent, revoke) {
        const owner = this.owner(agent);
        const devices = [];
        for (const entry of await this.ctx.credentials.listRecords())
            if (entry.key.startsWith(`${scope}/device-`)) {
                const record = await this.ctx.credentials.readRecord(entry.key);
                const value = record?.kind === 'grant' ? deviceSchema.parse(record.payload) : undefined;
                if (value?.workspace !== owner.workspace)
                    continue;
                if (value.id === revoke)
                    await this.ctx.credentials.deleteRecord(entry.key);
                else
                    devices.push({ id: value.id, name: value.name, createdAt: value.createdAt });
            }
        return devices;
    }
    wake(owner) {
        if (this.shutdown.signal.aborted)
            return;
        this.wakeBooks(owner);
        if (this.jobs.has(owner.workspace)) {
            this.pendingPages.add(owner.workspace);
            this.wakeups.get(owner.workspace)?.();
            return;
        }
        const work = this.drain(owner).catch(() => this.ctx.logger.warn('Student textbook queue could not run; original files are retained.')).finally(() => {
            this.jobs.delete(owner.workspace);
            this.wakeBooks(owner);
            if (this.pendingPages.delete(owner.workspace))
                this.wake(owner);
        });
        this.jobs.set(owner.workspace, work);
    }
    wakeBooks(owner) {
        if (this.shutdown.signal.aborted)
            return;
        if (this.processingJobs.has(owner.workspace)) {
            this.pendingBooks.add(owner.workspace);
            return;
        }
        const work = this.processBooks(owner).catch(() => this.ctx.logger.warn('Student textbook processing could not run; checkpoints are retained.')).finally(() => {
            this.processingJobs.delete(owner.workspace);
            if (this.pendingBooks.delete(owner.workspace))
                this.wakeBooks(owner);
        });
        this.processingJobs.set(owner.workspace, work);
    }
    async recover() {
        for (const entry of await this.ctx.credentials.listRecords())
            if (entry.key.startsWith(`${scope}/workspace-`)) {
                const record = await this.ctx.credentials.readRecord(entry.key);
                if (record?.kind === 'grant')
                    this.wake(ownerSchema.parse(record.payload));
            }
    }
    async drain(owner) {
        const store = this.store(await this.agent(owner));
        const running = new Map();
        let failure;
        const parse = async (original) => {
            const page = await this.serialize(owner.workspace, async () => {
                const current = await store.page(original.bookId, original.id);
                if (!current.job || current.excluded || (current.job.retryAt ?? 0) > Date.now())
                    return undefined;
                const legacyFailure = this.config.autoProcess && current.status === 'failed' && current.job.attempts === undefined;
                if (!['queued', 'parsing'].includes(current.status) && !legacyFailure)
                    return undefined;
                const attempts = current.job.attempts ?? (legacyFailure ? 1 : 0);
                if (attempts >= 3) {
                    await store.savePage({ ...current, status: 'failed', error: '自动解析已尝试 3 次仍未完成，请检查模型或原图后重试' }, current.revision);
                    return undefined;
                }
                return store.savePage({ ...current, status: 'parsing', job: { ...current.job, attempts: attempts + 1, retryAt: undefined, sessionId: `textbook-${randomUUID()}`, startedAt: Date.now() }, error: undefined }, current.revision);
            });
            if (!page)
                return;
            try {
                await parseTextbookPage(this.ctx, store, page, this.config.parseTimeoutMs, this.shutdown.signal, action => this.serialize(owner.workspace, action));
            }
            catch (error) {
                await this.serialize(owner.workspace, async () => {
                    const current = await store.page(page.bookId, page.id);
                    if (current.job?.id !== page.job?.id || current.status !== 'parsing')
                        return;
                    const attempts = current.job.attempts ?? 1;
                    const retry = this.shutdown.signal.aborted || attempts < 3 && (!(error instanceof TextbookError) || error.code === 'unavailable');
                    await store.savePage({ ...current, status: retry ? 'queued' : 'failed', job: { ...current.job, attempts: this.shutdown.signal.aborted ? attempts - 1 : attempts, retryAt: retry ? Date.now() + 30_000 * 4 ** (attempts - 1) : undefined }, error: retry ? '模型暂未完成解析，将自动重试；原图与已有正文已保留' : error instanceof TextbookError ? error.message : '自动解析未完成，请检查模型或原图后重试' }, current.revision);
                });
            }
        };
        try {
            while (!this.shutdown.signal.aborted && !failure) {
                const changed = Promise.withResolvers();
                this.wakeups.set(owner.workspace, changed.resolve);
                for (const book of await store.books())
                    for (const page of await store.pages(book.id)) {
                        if (running.size >= 3 || failure)
                            break;
                        const taskKey = `${book.id}:${page.id}`;
                        if (!page.job || page.excluded || (page.job.retryAt ?? 0) > Date.now() || !(['queued', 'parsing'].includes(page.status) || this.config.autoProcess && page.status === 'failed' && page.job.attempts === undefined) || running.has(taskKey))
                            continue;
                        const work = parse(page).catch(error => { failure = error; }).finally(() => { running.delete(taskKey); this.wakeups.get(owner.workspace)?.(); });
                        running.set(taskKey, work);
                    }
                if (!running.size)
                    break;
                await Promise.race([...running.values(), changed.promise]);
            }
        }
        finally {
            this.wakeups.delete(owner.workspace);
            await Promise.allSettled(running.values());
        }
        if (failure)
            throw failure;
    }
    async processBooks(owner) {
        const store = this.store(await this.agent(owner));
        for (let book of await store.books()) {
            if (this.shutdown.signal.aborted)
                return;
            let job = await store.processing(book.id);
            let all = await store.pages(book.id), pages = all.filter(page => !page.excluded);
            const parsed = pages.length > 0 && pages.every(page => page.content && !page.candidate && ['review', 'confirmed'].includes(page.status));
            const route = job?.model ?? pages.find(page => page.job)?.job?.model;
            if (this.config.autoProcess && !book.confirmedAt && parsed && route) {
                const key = organizationKey({ book, pages: all }), prior = book.organization;
                if (prior?.key !== key || prior.state === 'running' || prior.state === 'failed' && prior.attempts < 3 && (prior.retryAt ?? 0) <= Date.now()) {
                    const attempts = prior?.key === key ? prior.attempts + 1 : 1;
                    if (attempts > 3) {
                        await this.serialize(owner.workspace, () => store.saveOrganization(book, { ...prior, state: 'failed', message: '自动整理已尝试 3 次，请检查模型后重新处理' }));
                        continue;
                    }
                    const sessionId = `textbook-order-${randomUUID()}`;
                    try {
                        book = await this.serialize(owner.workspace, () => store.saveOrganization(book, { key, state: 'running', attempts, sessionId, message: '正在识别页码、选择完整照片并整理页序' }));
                        const input = { book, pages: all };
                        const plan = await organizeTextbook(this.ctx, store, route, input, sessionId, this.config.parseTimeoutMs, this.shutdown.signal);
                        await this.serialize(owner.workspace, () => store.organize(input, plan));
                    }
                    catch (error) {
                        await this.serialize(owner.workspace, async () => {
                            const current = await store.book(book.id);
                            if (current.organization?.sessionId !== sessionId)
                                return;
                            const changed = organizationKey({ book: current, pages: await store.pages(book.id) }) !== key || error instanceof TextbookError && error.code === 'conflict';
                            await store.saveOrganization(current, { ...current.organization, key: changed ? '' : key, state: 'failed', attempts: this.shutdown.signal.aborted ? attempts - 1 : attempts, retryAt: Date.now() + 30_000 * 4 ** (attempts - 1), message: changed ? '照片或校对内容已更新，将重新整理' : attempts >= 3 ? '自动整理已尝试 3 次，请检查模型后重新处理；原图和页序已保留' : '整理暂未完成，原图和页序已保留，将自动重试' });
                        });
                        continue;
                    }
                    book = await store.book(book.id);
                    all = await store.pages(book.id);
                    pages = all.filter(page => !page.excluded);
                }
                if (book.organization?.state !== 'ready')
                    continue;
            }
            if (this.config.autoProcess && (!job || ['ready', 'stale', 'needs-correction'].includes(job.state) && job.sourceKey !== (await textbookSnapshot(store, book.id)).sourceKey)) {
                if (pages.length === book.expectedPages && pages.every(page => page.content && !page.candidate && ['review', 'confirmed'].includes(page.status))) {
                    const route = job?.model ?? pages.find(page => page.job)?.job?.model;
                    if (route) {
                        job = (await this.serialize(owner.workspace, () => store.command({ action: 'process', bookId: book.id, requestId: randomUUID(), retryUncertain: true }, route))).processing;
                        job = { ...job, automatic: true };
                        await this.serialize(owner.workspace, () => store.saveProcessing(job));
                    }
                }
            }
            if (job?.state === 'budget' && !job.attempts && this.reviewApiKey && this.config.reviewBudgetUsd > 0)
                job = { ...job, state: 'queued' };
            if (!job || (job.retryAt ?? 0) > Date.now() || !['queued', 'reviewing', 'generating', 'checking'].includes(job.state))
                continue;
            if (pages.some(page => ['queued', 'parsing'].includes(page.status)))
                continue;
            if (!this.reviewApiKey || !(this.config.reviewBudgetUsd > 0)) {
                await this.serialize(owner.workspace, () => store.saveProcessing({ ...job, state: 'budget', attempts: 0, message: '自动审核需要服务端审核凭据和可用预算，请检查 Student 配置' }));
                continue;
            }
            if (job.automatic && (job.attempts ?? 0) >= 3) {
                await this.serialize(owner.workspace, () => store.saveProcessing({ ...job, state: 'failed', message: '自动处理已尝试 3 次仍未完成，请检查模型或审核服务后重试' }));
                continue;
            }
            job = { ...job, attempts: (job.attempts ?? 0) + 1, retryAt: undefined };
            await this.serialize(owner.workspace, () => store.saveProcessing(job));
            await processTextbook(store, job, {
                signal: this.shutdown.signal,
                commit: action => this.serialize(owner.workspace, action),
                repair: async (page, feedback) => {
                    await this.serialize(owner.workspace, async () => {
                        const result = await store.command({ action: 'queue', bookId: page.bookId, pageId: page.id, revision: page.revision }, job.model);
                        await store.savePage({ ...result.page, job: { ...result.page.job, correction: { attempt: (page.job?.correction?.attempt ?? 0) + 1, feedback: feedback.slice(0, 12000) } } }, result.page.revision);
                    });
                },
                review: createTextbookReviewer(store, { budget: this.config.reviewBudgetUsd ?? 0, job: `${job.id}-${job.attempts}`, retryUncertain: job.automatic || job.retryUncertain, baseUrl: this.config.jevBaseUrl?.get(), apiKey: this.reviewApiKey, signal: this.shutdown.signal }),
                adjudicate: (input, sessionId) => adjudicateTextbookPage(this.ctx, store, job.model, input, sessionId, this.config.parseTimeoutMs, this.shutdown.signal),
                generate: (input, sessionId) => generatePageCandidate(this.ctx, store.workspace, job.model, input, sessionId, this.config.parseTimeoutMs, this.shutdown.signal),
            });
            const result = await store.processing(book.id);
            if (result?.id === job.id && result.automatic && ['uncertain', 'failed'].includes(result.state) && job.attempts < 3) {
                await this.serialize(owner.workspace, () => store.saveProcessing({ ...result, state: 'queued', retryAt: Date.now() + 30_000 * 4 ** (job.attempts - 1), message: '处理暂未完成，稍后自动续接；已完成的审核与目录结果会复用' }));
            }
        }
        await this.processWorkbooks(owner);
    }
    async processWorkbooks(owner) {
        const records = this.ctx.studentRecords;
        if (!records)
            return;
        const original = await this.agent(owner), workspace = owner.workspace;
        const initial = records.ensure({ agent: original, signal: this.shutdown.signal });
        const initialOwner = JSON.stringify(initial.courseOwner());
        const pending = initial.workbooks.intake.jobs(initialOwner).filter(job => ['queued', 'organizing', 'recognizing', 'reviewing'].includes(job.state));
        for (const saved of pending) {
            if (this.shutdown.signal.aborted)
                return;
            const agent = saved.sessionId === original.id ? original : await this.agent({ ...owner, sessionId: saved.sessionId });
            const recordsForJob = records.ensure({ agent, signal: this.shutdown.signal });
            if (JSON.stringify(recordsForJob.courseOwner()) !== saved.owner)
                continue;
            const store = recordsForJob.workbooks;
            const controller = new AbortController(), signal = AbortSignal.any([this.shutdown.signal, controller.signal]);
            this.workbookControllers.set(saved.id, controller);
            try {
                const files = applicationStudyFiles({ agent, signal: this.shutdown.signal }), textbookStore = this.store(agent);
                await processWorkbook({
                    store, job: saved, signal,
                    commit: action => records.run(workspace, async () => action()),
                    book: async () => {
                        const directory = store.intake.workbook(saved.owner, saved.workbookId);
                        const catalog = await readKnowledge(workspace, files, { kind: 'catalog' }, signal);
                        if (catalog.kind !== 'catalog')
                            throw new TextbookError('unavailable', '无法读取已审核教材目录');
                        const book = catalog.books.find(item => item.book.id === directory.bookId);
                        if (!book?.index || book.indexState !== 'current')
                            throw new TextbookError('conflict', '教材目录已变化，请重新选择处理范围');
                        return book;
                    },
                    scan: (pages, all, book) => scanWorkbook(this.ctx, agent, store, pages, all, book, saved.model, this.config.parseTimeoutMs, signal),
                    transcribe: (page, keys, book, feedback, taskSignal) => recognizeWorkbook(this.ctx, agent, store, page, book, this.config.parseTimeoutMs, taskSignal, { route: saved.model, keys, feedback }),
                    review: createTextbookReviewer(textbookStore, { budget: this.config.reviewBudgetUsd ?? 0, job: `workbook-${saved.id}`, retryUncertain: saved.retryUncertain, baseUrl: this.config.jevBaseUrl?.get(), apiKey: this.reviewApiKey, signal }),
                    adjudicate: (request, rejected, taskSignal) => adjudicateWorkbook(this.ctx, agent, request, rejected, saved.model, this.config.parseTimeoutMs, taskSignal),
                });
            }
            finally {
                if (this.workbookControllers.get(saved.id) === controller)
                    this.workbookControllers.delete(saved.id);
            }
        }
    }
    async body(request, limit) {
        if (Number(request.headers['content-length']) > limit)
            throw new TextbookError('invalid', '上传内容过大。');
        const chunks = [];
        let size = 0;
        for await (const chunk of request) {
            const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
            size += bytes.length;
            if (size > limit)
                throw new TextbookError('invalid', '上传内容过大。');
            chunks.push(bytes);
        }
        return Buffer.concat(chunks);
    }
    async authenticate(request, grant) {
        const match = /^Bearer ([a-zA-Z0-9_-]{1,80})\.([a-zA-Z0-9_-]{43})$/u.exec(request.headers.authorization ?? '');
        if (!match)
            throw new TextbookError('unauthorized', '请先与 Mac 配对。');
        const record = await this.ctx.credentials.readRecord(credentialKey(scope, `device-${match[1]}`));
        const device = record?.kind === 'grant' ? deviceSchema.parse(record.payload) : undefined;
        if (!device || !timingSafeEqual(Buffer.from(device.tokenHash, 'hex'), Buffer.from(digest(match[2]), 'hex')))
            throw new TextbookError('unauthorized', '设备凭证无效或已撤销。');
        if (grant && !device[grant])
            throw new TextbookError('unauthorized', grant === 'exams' ? '请在电脑的考试与测验中为 Phone 授权交卷' : '请在电脑“知识库 → 课本管理 → 配对 Phone”重新配对，授权错题同步');
        return this.agent(device);
    }
    async http(request, response) {
        response.setHeader('Cache-Control', 'no-store');
        response.setHeader('X-Content-Type-Options', 'nosniff');
        const json = (status, body) => { response.writeHead(status, { 'content-type': 'application/json; charset=utf-8' }); response.end(JSON.stringify(body)); };
        try {
            if (request.headers.origin)
                throw new TextbookError('unauthorized', '此接口只允许已配对的应用访问。');
            const url = new URL(request.url ?? '/', 'https://student.invalid');
            if (url.pathname === `${base}/pair` && request.method === 'POST') {
                const input = z.object({ code: z.string().max(100), id: textbookId, name: z.string().min(1).max(100), token: z.string().regex(/^[a-zA-Z0-9_-]{43}$/u) }).strict().parse(JSON.parse((await this.body(request, 4096)).toString('utf8')));
                const pairing = this.pairings.get(digest(input.code));
                if (!pairing || pairing.expiresAt <= Date.now())
                    throw new TextbookError('unauthorized', '配对信息已失效，请在 Mac 重新生成。');
                const device = { id: input.id, name: input.name, tokenHash: digest(input.token), workspace: pairing.workspace, sessionId: pairing.sessionId, createdAt: pairing.device?.createdAt ?? Date.now(), mistakes: pairing.mistakes, exams: pairing.exams };
                if (pairing.device && (pairing.device.id !== device.id || pairing.device.tokenHash !== device.tokenHash))
                    throw new TextbookError('unauthorized', '配对信息已被使用。');
                pairing.device = device;
                await this.ctx.credentials.modifyRecord(credentialKey(scope, `device-${device.id}`), async (existing) => {
                    if (existing) {
                        const current = existing.kind === 'grant' ? deviceSchema.parse(existing.payload) : undefined;
                        if (current?.tokenHash !== device.tokenHash || current.workspace !== device.workspace)
                            throw new TextbookError('conflict', '设备标识已存在。');
                        device.createdAt = current.createdAt;
                        device.mistakes ||= current.mistakes;
                        device.exams ||= current.exams;
                    }
                    return { kind: 'grant', payload: device };
                });
                json(200, { paired: true, workspaceId: digest(device.workspace), mistakes: device.mistakes, exams: device.exams });
                return;
            }
            const grant = url.pathname.startsWith(base + '/mistakes/') ? 'mistakes' : url.pathname.startsWith(base + '/exams/') ? 'exams' : undefined;
            const agent = await this.authenticate(request, grant);
            if (url.pathname === `${base}/mistakes/command` && request.method === 'POST') {
                json(200, await this.ctx.studentMistakes.command(agent, JSON.parse((await this.body(request, 1024 * 1024)).toString('utf8'))));
                return;
            }
            if (url.pathname === `${base}/mistakes/upload` && request.method === 'POST') {
                json(200, await this.ctx.studentMistakes.upload(agent, url.searchParams.get('batchId') ?? '', url.searchParams.get('pageId') ?? '', await this.body(request, 20 * 1024 * 1024)));
                return;
            }
            if (url.pathname === `${base}/mistakes/image` && request.method === 'GET') {
                const result = await this.ctx.studentMistakes.imageAsync(agent, url.searchParams.get('batchId') ?? '', url.searchParams.get('pageId') ?? '');
                response.writeHead(200, { 'content-type': result.mediaType, 'content-length': result.bytes.length });
                response.end(result.bytes);
                return;
            }
            if (url.pathname.startsWith(base + '/exams/')) {
                const workspace = agent.session.header.cwd, records = this.ctx.studentRecords;
                const store = records.ensure({ agent, signal: this.shutdown.signal }), owner = JSON.stringify(store.courseOwner()), workspaceId = digest(workspace);
                const locator = () => textbookId.parse(url.searchParams.get('attemptId') ?? '');
                if (url.pathname === base + '/exams/list' && request.method === 'GET') {
                    const attempts = store.exams.list(owner).attempts
                        .filter(attempt => attempt.mode === 'paper')
                        .map(attempt => ({ attemptId: attempt.id, code: attempt.code, title: attempt.title, paperId: attempt.paperId, versionId: attempt.versionId, versionNumber: attempt.versionNumber, state: attempt.state, expectedPageCount: attempt.expectedPageCount, pages: attempt.photos }));
                    json(200, { workspaceId, attempts });
                    return;
                }
                if (url.pathname === base + '/exams/attempt' && request.method === 'GET') {
                    json(200, { workspaceId, attempt: store.exams.getAttemptForPhone(locator(), owner) });
                    return;
                }
                if (url.pathname === base + '/exams/upload' && request.method === 'POST') {
                    const attempt = store.exams.getAttemptForPhone(locator(), owner);
                    const pageNumber = z.coerce.number().int().positive().max(100).parse(url.searchParams.get('pageNumber'));
                    const photoId = textbookId.parse(url.searchParams.get('photoId') ?? '');
                    const bytes = await this.body(request, 20 * 1024 * 1024);
                    const photos = await records.run(workspace, () => store.exams.uploadPhoto(attempt.attemptId, pageNumber, photoId, bytes));
                    json(200, { workspaceId, attemptId: attempt.attemptId, photoId, sha256: photos.find(photo => photo.id === photoId).sha256, photos });
                    return;
                }
                if (url.pathname === base + '/exams/photos' && request.method === 'GET') {
                    const attempt = store.exams.getAttemptForPhone(locator(), owner);
                    json(200, { workspaceId, attemptId: attempt.attemptId, photos: attempt.pages });
                    return;
                }
                if (url.pathname === base + '/exams/image' && request.method === 'GET') {
                    const attempt = store.exams.getAttemptForPhone(locator(), owner), photoId = textbookId.parse(url.searchParams.get('photoId') ?? '');
                    if (!attempt.pages.some(photo => photo.id === photoId))
                        throw new TextbookError('missing', '试卷来源照片不存在。');
                    const result = await store.exams.photoAsync(attempt.attemptId, photoId);
                    response.writeHead(200, { 'content-type': result.mediaType, 'content-length': result.bytes.length });
                    response.end(result.bytes);
                    return;
                }
            }
            if (url.pathname.startsWith(base + '/workbooks/')) {
                const workspace = agent.session.header.cwd, records = this.ctx.studentRecords;
                const store = records.ensure({ agent, signal: this.shutdown.signal }), owner = JSON.stringify(store.courseOwner()), workspaceId = digest(workspace);
                const files = applicationStudyFiles({ agent, signal: this.shutdown.signal });
                const loadBooks = async () => {
                    const catalog = await readKnowledge(workspace, files, { kind: 'catalog' }, this.shutdown.signal);
                    return catalog.kind === 'catalog' ? catalog.books : [];
                };
                try {
                    if (url.pathname === base + '/workbooks/list' && request.method === 'GET') {
                        const [catalogBooks, listed] = await Promise.all([loadBooks(), store.workbooks.command(owner, agent.id, { action: 'list' }, [])]);
                        const eligibleBooks = catalogBooks.filter(b => b.book.enabled !== false && b.book.subject !== 'other' && b.indexState === 'current' && b.index).map(b => ({ id: b.book.id, title: b.book.title, subject: b.book.subject }));
                        json(200, { workspaceId, books: listed.books ?? [], pages: listed.pages ?? [], recaptures: listed.recaptures ?? [], eligibleBooks });
                        return;
                    }
                    if (url.pathname === base + '/workbooks/create' && request.method === 'POST') {
                        const input = z.object({ id: textbookId, bookId: textbookId, title: z.string().trim().min(1).max(120) }).strict().parse(JSON.parse((await this.body(request, 16384)).toString('utf8')));
                        const catalogBooks = await loadBooks();
                        const listed = await records.run(workspace, async () => {
                            await store.workbooks.command(owner, agent.id, { action: 'create', id: input.id, bookId: input.bookId, title: input.title }, catalogBooks);
                            return store.workbooks.command(owner, agent.id, { action: 'list' }, []);
                        });
                        json(200, { workspaceId, workbook: (listed.books ?? []).find(b => b.id === input.id) });
                        return;
                    }
                    if (url.pathname === base + '/workbooks/upload' && request.method === 'POST') {
                        const workbookId = textbookId.parse(url.searchParams.get('workbookId') ?? '');
                        const number = z.coerce.number().int().min(1).max(9999).parse(url.searchParams.get('number'));
                        const batchId = url.searchParams.has('batchId') ? textbookId.parse(url.searchParams.get('batchId')) : undefined;
                        const requestId = url.searchParams.has('requestId') ? textbookId.parse(url.searchParams.get('requestId')) : undefined;
                        const captureSeq = url.searchParams.has('captureSeq') ? z.coerce.number().int().min(1).max(9999).parse(url.searchParams.get('captureSeq')) : undefined;
                        const recaptureId = url.searchParams.has('recaptureId') ? textbookId.parse(url.searchParams.get('recaptureId')) : undefined;
                        const bytes = await this.body(request, 20 * 1024 * 1024);
                        const catalogBooks = await loadBooks();
                        const reply = await records.run(workspace, () => store.workbooks.command(owner, agent.id, { action: 'upload', workbookId, number, data: bytes.toString('base64'), batchId, requestId, captureSeq, recaptureId }, catalogBooks));
                        const page = reply.page;
                        const photo = page.photos.find(v => v.id === page.sourceId) ?? page.photos[0];
                        json(200, { workspaceId, page, sha256: photo.sha256 });
                        return;
                    }
                    if (url.pathname === base + '/workbooks/append' && request.method === 'POST') {
                        const pageId = textbookId.parse(url.searchParams.get('pageId') ?? '');
                        const revision = z.coerce.number().int().positive().parse(url.searchParams.get('revision'));
                        const role = z.enum(['work', 'key']).parse(url.searchParams.get('role') ?? 'work');
                        const batchId = url.searchParams.has('batchId') ? textbookId.parse(url.searchParams.get('batchId')) : undefined;
                        const requestId = url.searchParams.has('requestId') ? textbookId.parse(url.searchParams.get('requestId')) : undefined;
                        const captureSeq = url.searchParams.has('captureSeq') ? z.coerce.number().int().min(1).max(9999).parse(url.searchParams.get('captureSeq')) : undefined;
                        const recaptureId = url.searchParams.has('recaptureId') ? textbookId.parse(url.searchParams.get('recaptureId')) : undefined;
                        const bytes = await this.body(request, 20 * 1024 * 1024);
                        const bytesHash = createHash('sha256').update(bytes).digest('hex');
                        const catalogBooks = await loadBooks();
                        const reply = await records.run(workspace, async () => {
                            const currentPage = store.workbooks.page(owner, pageId);
                            if (!requestId && currentPage.photos.some(v => v.sha256 === bytesHash && (role === 'key' ? currentPage.answerKey === v.id : currentPage.sourceId === v.id)))
                                return { page: currentPage };
                            return store.workbooks.command(owner, agent.id, { action: 'append', pageId, revision, role, data: bytes.toString('base64'), batchId, requestId, captureSeq, recaptureId }, catalogBooks);
                        });
                        const page = reply.page;
                        const targetId = role === 'key' ? page.answerKey : page.sourceId;
                        const photo = page.photos.find(v => v.id === targetId) ?? page.photos.at(-1);
                        json(200, { workspaceId, page, sha256: photo.sha256 });
                        return;
                    }
                }
                catch (error) {
                    if (error instanceof TextbookError || error instanceof z.ZodError || error instanceof SyntaxError)
                        throw error;
                    throw new TextbookError('invalid', error instanceof Error ? error.message : '练习册操作失败，请重试。');
                }
            }
            if (url.pathname === `${base}/command` && request.method === 'POST') {
                json(200, await this.command(agent, textbookCommand.parse(JSON.parse((await this.body(request, 1024 * 1024)).toString('utf8')))));
                return;
            }
            if (url.pathname === `${base}/upload` && request.method === 'POST') {
                json(200, { page: await this.upload(agent, Object.fromEntries(url.searchParams), await this.body(request, 20 * 1024 * 1024)) });
                return;
            }
            if (url.pathname === `${base}/file` && request.method === 'GET') {
                const result = await this.file(agent, url.searchParams.get('bookId') ?? '', url.searchParams.get('pageId') ?? '', url.searchParams.get('kind') ?? '', z.coerce.number().int().min(0).max(39).parse(url.searchParams.get('index') ?? 0), url.searchParams.get('candidate') === 'true', z.coerce.number().int().min(0).parse(url.searchParams.get('revision') ?? 0));
                response.writeHead(200, { 'content-type': result.mediaType, 'content-length': result.bytes.length });
                response.end(result.bytes);
                return;
            }
            json(404, { error: { code: 'missing', message: '接口不存在。' } });
        }
        catch (error) {
            if (response.headersSent) {
                response.destroy();
                return;
            }
            const problem = error instanceof TextbookError || error instanceof ExamError ? error : error instanceof z.ZodError || error instanceof SyntaxError ? new TextbookError('invalid', '请求格式不正确。') : new TextbookError('unavailable', '操作失败，已保存的数据仍然保留，请刷新后重试。');
            json(problem.code === 'unauthorized' ? 401 : problem.code === 'conflict' ? 409 : problem.code === 'missing' ? 404 : problem.code === 'invalid' ? 400 : 503, { error: { code: problem.code, message: problem.message } });
        }
    }
}
//# sourceMappingURL=service.js.map