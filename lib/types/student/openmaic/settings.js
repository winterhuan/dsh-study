var __runInitializers = (this && this.__runInitializers) || function (thisArg, initializers, value) {
    var useValue = arguments.length > 2;
    for (var i = 0; i < initializers.length; i++) {
        value = useValue ? initializers[i].call(thisArg, value) : initializers[i].call(thisArg);
    }
    return useValue ? value : void 0;
};
var __esDecorate = (this && this.__esDecorate) || function (ctor, descriptorIn, decorators, contextIn, initializers, extraInitializers) {
    function accept(f) { if (f !== void 0 && typeof f !== "function") throw new TypeError("Function expected"); return f; }
    var kind = contextIn.kind, key = kind === "getter" ? "get" : kind === "setter" ? "set" : "value";
    var target = !descriptorIn && ctor ? contextIn["static"] ? ctor : ctor.prototype : null;
    var descriptor = descriptorIn || (target ? Object.getOwnPropertyDescriptor(target, contextIn.name) : {});
    var _, done = false;
    for (var i = decorators.length - 1; i >= 0; i--) {
        var context = {};
        for (var p in contextIn) context[p] = p === "access" ? {} : contextIn[p];
        for (var p in contextIn.access) context.access[p] = contextIn.access[p];
        context.addInitializer = function (f) { if (done) throw new TypeError("Cannot add initializers after decoration has completed"); extraInitializers.push(accept(f || null)); };
        var result = (0, decorators[i])(kind === "accessor" ? { get: descriptor.get, set: descriptor.set } : descriptor[key], context);
        if (kind === "accessor") {
            if (result === void 0) continue;
            if (result === null || typeof result !== "object") throw new TypeError("Object expected");
            if (_ = accept(result.get)) descriptor.get = _;
            if (_ = accept(result.set)) descriptor.set = _;
            if (_ = accept(result.init)) initializers.unshift(_);
        }
        else if (_ = accept(result)) {
            if (kind === "field") initializers.unshift(_);
            else descriptor[key] = _;
        }
    }
    if (target) Object.defineProperty(target, contextIn.name, descriptor);
    done = true;
};
import { credentialRef } from '@deepseek-ai/dsh-credentials';
import { Remote, RemoteError, TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol';
import { z } from 'zod';
import { probeVideoEnvironment } from "../video/service.js";
import { listPaseoStudyModels } from "../fast-model/paseo.js";
const fieldSchema = z.enum(['account', 'password', 'accessCode']);
const writeSchema = z.object({ field: fieldSchema, ref: z.string(), value: z.string().min(1).max(16384) }).strict();
/** Profile-level settings share the same provider and references as course generation. */
let StudentOpenmaicSettings = (() => {
    let _classSuper = TypertRemoteService;
    let _instanceExtraInitializers = [];
    let _describe_decorators;
    let _set_decorators;
    let _videoDoctor_decorators;
    let _listModels_decorators;
    return class StudentOpenmaicSettings extends _classSuper {
        static {
            const _metadata = typeof Symbol === "function" && Symbol.metadata ? Object.create(_classSuper[Symbol.metadata] ?? null) : void 0;
            _describe_decorators = [Remote];
            _set_decorators = [Remote];
            _videoDoctor_decorators = [Remote];
            _listModels_decorators = [Remote];
            __esDecorate(this, null, _describe_decorators, { kind: "method", name: "describe", static: false, private: false, access: { has: obj => "describe" in obj, get: obj => obj.describe }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _set_decorators, { kind: "method", name: "set", static: false, private: false, access: { has: obj => "set" in obj, get: obj => obj.set }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _videoDoctor_decorators, { kind: "method", name: "videoDoctor", static: false, private: false, access: { has: obj => "videoDoctor" in obj, get: obj => obj.videoDoctor }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _listModels_decorators, { kind: "method", name: "listModels", static: false, private: false, access: { has: obj => "listModels" in obj, get: obj => obj.listModels }, metadata: _metadata }, null, _instanceExtraInitializers);
            if (_metadata) Object.defineProperty(this, Symbol.metadata, { enumerable: true, configurable: true, writable: true, value: _metadata });
        }
        static inject = ['credentials', 'typert'];
        refs = __runInitializers(this, _instanceExtraInitializers);
        ffmpegPath;
        constructor(ctx, config) {
            super(ctx, 'studentOpenmaicSettings');
            this.refs = { account: config.accountRef, password: config.passwordRef, accessCode: config.accessCodeRef };
            this.ffmpegPath = config.ffmpegPath ?? 'ffmpeg';
        }
        /** Read configured state without returning saved values or masked fragments.
         * @param signal - Cancels the configuration read when its page closes.
         * @returns Presence and writability for the active Host references.
         */
        async describe(signal) {
            signal.throwIfAborted();
            const describe = async (field) => {
                const ref = this.refs[field];
                const info = ref ? await this.ctx.credentials.describe(credentialRef(ref)) : undefined;
                return { ref, configured: info?.configured ?? false, writable: info?.writable ?? false };
            };
            try {
                const [account, password, accessCode] = await Promise.all([describe('account'), describe('password'), describe('accessCode')]);
                signal.throwIfAborted();
                return { account, password, accessCode };
            }
            catch {
                signal.throwIfAborted();
                throw new RemoteError('gateway/internal', 'Could not read OpenMAIC credential status.', {});
            }
        }
        /** Store one explicit edit under its original configured reference.
         * @param field - Credential selected on the plugin page.
         * @param ref - Reference observed when editing; changes require reloading.
         * @param value - Literal input, including any password whitespace.
         */
        async set(field, ref, value) {
            const parsed = writeSchema.safeParse({ field, ref, value });
            if (!parsed.success || !ref || this.refs[field] !== ref)
                throw new RemoteError('gateway/bad-request', 'Reload OpenMAIC settings before saving.', {});
            try {
                await this.ctx.credentials.set(credentialRef(ref), value);
            }
            catch {
                throw new RemoteError('gateway/internal', 'Could not save the OpenMAIC credential.', {});
            }
        }
        /** Probe host browser, FFmpeg, and optional HyperFrames CLI readiness for local MP4 export.
         * @param signal - Cancels the environment check.
         * @returns Structured dependency status report.
         */
        async videoDoctor(signal) {
            return probeVideoEnvironment({ ffmpegPath: this.ffmpegPath, signal });
        }
        /** List configured DSH providers and models so the settings UI offers direct per-category model pickers.
         * @param signal - Cancels model listing when the settings page closes.
         * @returns Flat list of configured provider/model pairs with image-input capability hints.
         */
        async listModels(signal) {
            signal.throwIfAborted();
            const llm = this.ctx.get('llm');
            const nativePromise = llm
                ? Promise.all(llm.listProviders().map(async (provider) => {
                    try {
                        const models = await llm.listModels(provider.id);
                        return models.map(item => ({
                            provider: item.provider,
                            providerName: provider.name || provider.id,
                            model: item.id,
                            modelName: item.name || item.id,
                            supportsImage: !item.inputModalities || item.inputModalities.includes('image'),
                        }));
                    }
                    catch {
                        return [];
                    }
                })).then(groups => groups.flat())
                : Promise.resolve([]);
            const [nativeModels, paseoModels] = await Promise.all([nativePromise, listPaseoStudyModels(signal)]);
            signal.throwIfAborted();
            return [...nativeModels, ...paseoModels];
        }
    };
})();
export { StudentOpenmaicSettings };
//# sourceMappingURL=settings.js.map