/** Owns the pending answers and serialized writes for one online attempt. */
export class AttemptSession {
    current;
    save;
    changed;
    failed;
    pending = new Map();
    key;
    timer;
    saving;
    closed = false;
    constructor(workspaceId, current, save, changed, failed) {
        this.current = current;
        this.save = save;
        this.changed = changed;
        this.failed = failed;
        this.key = 'study:exam:' + workspaceId + ':' + current.id;
        try {
            const draft = JSON.parse(localStorage.getItem(this.key) ?? 'null');
            if (!draft)
                return;
            if (current.state === 'in-progress' && current.mode === 'online' && draft.rowRevision === current.rowRevision) {
                for (const [id, value] of Object.entries(draft.answers))
                    if (typeof value === 'string')
                        this.put(id, value);
            }
            this.persist();
        }
        catch { /* Browser storage is optional. */ }
    }
    get drafts() { return Object.fromEntries([...this.pending].map(([id, entry]) => [id, entry.answer.response])); }
    get dirty() { return this.pending.size > 0; }
    persist() {
        try {
            if (this.dirty)
                localStorage.setItem(this.key, JSON.stringify({ rowRevision: this.current.rowRevision, answers: this.drafts }));
            else
                localStorage.removeItem(this.key);
        }
        catch { /* Host saves still work without local storage. */ }
    }
    put(questionId, response) {
        this.pending.set(questionId, { requestId: crypto.randomUUID(), answer: { questionId, response, updatedAt: Date.now(), hintCount: 0 } });
    }
    edit(questionId, response) {
        this.put(questionId, response);
        this.persist();
        this.changed();
        this.schedule();
    }
    schedule() {
        clearTimeout(this.timer);
        this.timer = setTimeout(() => { void this.flush().catch(this.failed); }, 500);
    }
    update(latest) {
        if (this.closed || latest.id !== this.current.id || latest.rowRevision < this.current.rowRevision)
            return;
        this.current = latest;
        if (latest.state !== 'in-progress')
            this.pending.clear();
        this.persist();
        this.changed();
    }
    async drain() {
        while (!this.closed && this.dirty) {
            const [id, entry] = this.pending.entries().next().value;
            const result = await this.save(this.current.id, entry);
            if (result.id !== this.current.id)
                throw new Error('Unexpected attempt ID');
            if (this.closed)
                return;
            if (this.pending.get(id) === entry)
                this.pending.delete(id);
            this.update(result);
        }
    }
    flush() {
        clearTimeout(this.timer);
        return this.saving ??= this.drain().finally(() => { this.saving = undefined; });
    }
    close() {
        clearTimeout(this.timer);
        this.closed = true;
    }
}
//# sourceMappingURL=exams-attempt-session.js.map