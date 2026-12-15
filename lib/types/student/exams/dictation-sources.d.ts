import type { KnowledgeBook } from '../knowledge/schema.ts';
import { currentSource } from '../notebooks/sources.ts';
import type { ExamConcept } from './schema.ts';
/** List exact concept and page pairs available for a new or edited question. */
export declare function conceptOptions(book: KnowledgeBook, subject: string): ExamConcept[];
/** Compare the sealed attribution fields, including the exact source page. */
export declare function sameConcept(a: ExamConcept, b: ExamConcept): boolean;
type Entry = {
    id: string;
    sources: Parameters<typeof currentSource>[2][];
};
/** Find only concepts backed by this entry's current pages, preferring the selected lesson. */
export declare function entryConcepts(book: KnowledgeBook, subject: 'chinese' | 'english', entry: Entry, preferredLesson: string): {
    bookId: string;
    indexSha256: string;
    lessonId: string;
    conceptId: string;
    conceptTitle: string;
    pageId?: string | undefined;
    contentSha256?: string | undefined;
}[];
/** Resolve only text from the same page revision as the question's knowledge point. */
export declare function dictationSentence(entry: Entry, concept: ExamConcept): string | undefined;
export {};
//# sourceMappingURL=dictation-sources.d.ts.map