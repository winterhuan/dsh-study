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
import { Remote, TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol';
import { lessonSchema } from "../openmaic.js";
/** Browser opening is a Client action, not a model-visible secret exchange. */
let StudentOpenmaicPlayback = (() => {
    let _classSuper = TypertRemoteService;
    let _instanceExtraInitializers = [];
    let _open_decorators;
    return class StudentOpenmaicPlayback extends _classSuper {
        static {
            const _metadata = typeof Symbol === "function" && Symbol.metadata ? Object.create(_classSuper[Symbol.metadata] ?? null) : void 0;
            _open_decorators = [Remote({ resources: { session: sessionId => sessionId } })];
            __esDecorate(this, null, _open_decorators, { kind: "method", name: "open", static: false, private: false, access: { has: obj => "open" in obj, get: obj => obj.open }, metadata: _metadata }, null, _instanceExtraInitializers);
            if (_metadata) Object.defineProperty(this, Symbol.metadata, { enumerable: true, configurable: true, writable: true, value: _metadata });
        }
        static inject = ['typert', 'agents', 'studentOpenmaic', 'remoteAccess'];
        constructor(ctx) {
            super(ctx, 'studentOpenmaicPlayback');
            __runInitializers(this, _instanceExtraInitializers);
        }
        /**
         * Open one independently read lesson after checking original learner, term and block.
         * @param sessionId - Registered main Student conversation identity.
         * @param lessonId - Original agent-authored lesson-log entry.
         * @param signal - Cancellation for independent reads and browser opening.
         * @returns Safe playback, unresolved ownership or recovery outcome.
         */
        async open(sessionId, lessonId, signal) {
            const agent = this.ctx.agents.get(sessionId);
            if (!agent || agent.session.id !== sessionId || agent.session.header.parentSession || agent.session.header.origin === 'subagent')
                return { status: 'unavailable', reason: 'Open the original Student conversation to continue this classroom.' };
            const records = agent.ctx.get('studentRecords');
            return records && agent.session.header.cwd
                ? records.run(agent.session.header.cwd, () => this.openLesson(agent, lessonId, signal))
                : this.openLesson(agent, lessonId, signal);
        }
        async openLesson(agent, lessonId, signal) {
            const workspace = agent.session.header.cwd;
            const store = agent.ctx.get('studentRecords')?.ensure({ agent, signal });
            const row = store?.interactive(lessonId);
            if (!row)
                return { status: 'unavailable', reason: 'Course not found.' };
            const lesson = lessonSchema.parse(JSON.parse(String(row.lesson)));
            if (lesson.status !== 'ready' || !lesson.classroomId || !lesson.learnerKey || !lesson.learnerId || !lesson.termId)
                return { status: 'unavailable', reason: 'The classroom is not ready.' };
            const active = store.courseOwner();
            if (active.learnerId !== lesson.learnerId || active.termId !== lesson.termId)
                return { status: 'ownership-unresolved', reason: 'Course belongs to a different learner or term.' };
            const owner = { learnerId: lesson.learnerId, termId: lesson.termId, blockId: lessonId, classroomId: lesson.classroomId, learnerKey: lesson.learnerKey, base: lesson.base };
            if (!await this.ctx.studentOpenmaic.generation(workspace).verify(owner, lesson.classroomId, signal))
                return { status: 'ownership-unresolved', reason: 'Classroom identity changed.' };
            const result = await this.ctx.studentOpenmaic.browser.open(lesson.classroomId, signal);
            if (result.status === 'opened')
                store.learningProfile.opened(JSON.stringify(active), lessonId);
            return result;
        }
    };
})();
export { StudentOpenmaicPlayback };
//# sourceMappingURL=playback.js.map