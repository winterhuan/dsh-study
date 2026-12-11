/** Cross-panel navigation from a listening message back to its textbook lesson. */
export interface KnowledgeIntent {
    sessionId: string;
    bookId: string;
    lessonId: string;
    sequence: number;
}
export declare function requestKnowledgeLesson(sessionId: string, bookId: string, lessonId: string): void;
export declare function readKnowledgeIntent(): KnowledgeIntent | undefined;
export declare function clearKnowledgeIntent(value: KnowledgeIntent): void;
//# sourceMappingURL=knowledge-intent.d.ts.map