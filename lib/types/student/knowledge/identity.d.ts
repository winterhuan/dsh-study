import type { KnowledgeIndex } from './schema.ts';
/** Assign persistent IDs before review and digest calculation, independent of ordering and display titles. */
export declare function retainTextbookIds(subject: string, lessons: KnowledgeIndex['lessons'], concepts: KnowledgeIndex['concepts'], prior?: KnowledgeIndex): void;
//# sourceMappingURL=identity.d.ts.map