/** Cross-panel navigation intents for opening a specific library section or textbook lesson. */
export type KnowledgeSection = 'shelf' | 'mistakes' | 'manage';
export interface KnowledgeIntent {
    sessionId: string;
    bookId: string;
    lessonId: string;
    sequence: number;
}
export interface KnowledgeSectionIntent {
    section: KnowledgeSection;
    sequence: number;
}
export declare function requestKnowledgeLesson(sessionId: string, bookId: string, lessonId: string): void;
export declare function requestKnowledgeSection(section: KnowledgeSection): void;
export declare function readKnowledgeIntent(): KnowledgeIntent | undefined;
export declare function clearKnowledgeIntent(value: KnowledgeIntent): void;
export declare function readKnowledgeSectionIntent(): KnowledgeSectionIntent | undefined;
export declare function clearKnowledgeSectionIntent(value: KnowledgeSectionIntent): void;
export declare function subscribeKnowledgeIntent(listener: () => void): () => void;
//# sourceMappingURL=knowledge-intent.d.ts.map