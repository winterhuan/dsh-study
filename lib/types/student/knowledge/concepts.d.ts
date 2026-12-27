import type { KnowledgeConcept } from './schema.ts';
export declare function conceptName(subject: string, name: string): string;
export declare function conceptGroup(subject: string, item: KnowledgeConcept): string;
/** Merge proven aliases across lessons and identical definitions within a lesson.
 * Keep every source and redirect all edges before independent review. */
export declare function consolidateConcepts(subject: string, input: KnowledgeConcept[], digest: (text: string) => string, separate?: Set<string>): KnowledgeConcept[];
//# sourceMappingURL=concepts.d.ts.map