import { TextbookRecords } from "./textbooks.js";
/** Project textbook metadata records. */
export class StudentDocuments {
    db;
    textbooks;
    constructor(db, workspace) {
        this.db = db;
        this.textbooks = new TextbookRecords(db, workspace);
    }
    read(path) {
        if (path.startsWith('.study/textbooks/'))
            return this.textbooks.read(path);
        return undefined;
    }
    write(path, raw) {
        if (path.startsWith('.study/textbooks/'))
            return this.textbooks.write(path, raw);
        throw new Error('This path is not a Student textbook record.');
    }
}
//# sourceMappingURL=documents.js.map