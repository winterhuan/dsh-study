/** Shared question and activity tables. A slot identifies one occurrence within an activity. */
export declare const subjects = "\nCREATE TABLE IF NOT EXISTS subjects(id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE) STRICT;\nINSERT OR IGNORE INTO subjects VALUES('math','\u6570\u5B66'),('chinese','\u8BED\u6587'),('english','\u82F1\u8BED'),('other','\u5176\u4ED6');";
export declare const learningSchema: string;
//# sourceMappingURL=learning-schema.d.ts.map