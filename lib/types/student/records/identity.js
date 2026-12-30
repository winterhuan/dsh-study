import { ownerParts } from "./learning.js";
/** Resolve legacy identities without reassigning an existing term to another learner. */
export function termId(db, owner) {
    if (!owner.startsWith('{'))
        return owner;
    const { learnerId, termId: id } = ownerParts(owner);
    if (!db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='terms'").get())
        return owner;
    const find = db.prepare('SELECT learner_id FROM terms WHERE term_id=?');
    const prior = find.get(id);
    if (!prior) {
        db.prepare('INSERT INTO learners(learner_id,created_at) VALUES(?,?) ON CONFLICT DO NOTHING').run(learnerId, Date.now());
        const legacy = db.prepare("SELECT 1 FROM pragma_table_info('terms') WHERE name='settings_json'").get();
        db.prepare(legacy
            ? "INSERT INTO terms(term_id,learner_id,label,settings_json) VALUES(?,?,?,'{}') ON CONFLICT DO NOTHING"
            : 'INSERT INTO terms(term_id,learner_id,label) VALUES(?,?,?) ON CONFLICT DO NOTHING').run(id, learnerId, id);
    }
    if ((prior ?? find.get(id))?.learner_id !== learnerId)
        throw new Error('学习者与学期不匹配');
    return id;
}
//# sourceMappingURL=identity.js.map