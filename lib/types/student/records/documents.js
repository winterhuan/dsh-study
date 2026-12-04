import { createHash } from 'node:crypto';
import { termSettingsSchema } from "../files/schema.js";
import { TextbookRecords } from "./textbooks.js";
const json = JSON.stringify;
const hash = (value) => createHash('sha256').update(value).digest('hex');
/** Project only textbook records and the retained learner profile. */
export class StudentDocuments {
    db;
    workspace;
    textbooks;
    constructor(db, workspace) {
        this.db = db;
        this.workspace = workspace;
        this.textbooks = new TextbookRecords(db, workspace);
    }
    read(path) {
        if (path.startsWith('.study/textbooks/'))
            return this.textbooks.read(path);
        if (path === '.study/settings.json') {
            const row = this.db.prepare('SELECT settings_json FROM workspace_settings JOIN terms ON active_term_id=term_id WHERE singleton=1').get();
            return row ? termSettingsSchema.parse(JSON.parse(String(row.settings_json))) : undefined;
        }
        return undefined;
    }
    write(path, raw) {
        if (path.startsWith('.study/textbooks/'))
            return this.textbooks.write(path, raw);
        if (path === '.study/settings.json') {
            const settings = termSettingsSchema.parse(raw);
            if (!settings.learnerId)
                throw new Error('A Student profile requires a learner ID.');
            this.db.prepare('INSERT INTO learners VALUES(?,?,?) ON CONFLICT(learner_id) DO UPDATE SET display_name=excluded.display_name').run(settings.learnerId, settings.profile.nickname ?? null, settings.updatedAt);
            this.db.prepare('INSERT INTO terms(term_id,learner_id,label,grade,settings_json,row_revision) VALUES(?,?,?,?,?,?) ON CONFLICT(term_id) DO UPDATE SET label=excluded.label,grade=excluded.grade,settings_json=excluded.settings_json,row_revision=excluded.row_revision').run(settings.termId, settings.learnerId, `${settings.profile.schoolYear} ${settings.profile.term}`, settings.profile.grade, json(settings), settings.revision);
            this.db.prepare('INSERT INTO workspace_settings VALUES(1,?,?,?,1) ON CONFLICT(singleton) DO UPDATE SET learner_id=excluded.learner_id,active_term_id=excluded.active_term_id,row_revision=workspace_settings.row_revision+1').run(hash(this.workspace), settings.learnerId, settings.termId);
            return;
        }
        throw new Error('This path is not a Student textbook or profile.');
    }
}
//# sourceMappingURL=documents.js.map