/** Top-level tab identifier in the knowledge library panel. */
export type KnowledgeSection = 'shelf' | 'mistakes' | 'manage' | 'reading' | 'graph' | 'bank';
export interface LearningTarget {
    sessionId: string;
    mistakeId?: string;
    pointId?: string;
    questionIds?: string[];
    practice?: boolean;
    paperId?: string;
}
/** One-shot request to open a specific textbook lesson and optionally expand a demonstration recording transcript editor. */
export interface KnowledgeIntent {
    sessionId: string;
    bookId: string;
    lessonId: string;
    audioId?: string | undefined;
    workbook?: boolean;
    sequence: number;
}
/** One-shot request to switch top-level knowledge library tabs. */
export interface KnowledgeSectionIntent {
    section: KnowledgeSection;
    sequence: number;
    target?: LearningTarget;
}
/** Request opening a specific textbook lesson (and optionally focusing one audio transcript editor). */
export declare function requestKnowledgeLesson(sessionId: string, bookId: string, lessonId: string, audioId?: string, workbook?: boolean): void;
/** Request switching to one of the top-level knowledge library tabs. */
export declare function requestKnowledgeSection(section: KnowledgeSection, target?: LearningTarget): void;
/** Read the pending lesson navigation intent, if any. */
export declare function readKnowledgeIntent(): KnowledgeIntent | undefined;
/** Clear a consumed lesson navigation intent. */
export declare function clearKnowledgeIntent(value: KnowledgeIntent): void;
/** Read the pending top-level section navigation intent, if any. */
export declare function readKnowledgeSectionIntent(): KnowledgeSectionIntent | undefined;
/** Clear a consumed section navigation intent. */
export declare function clearKnowledgeSectionIntent(value: KnowledgeSectionIntent): void;
/** Subscribe to cross-panel knowledge navigation intents. */
export declare function subscribeKnowledgeIntent(listener: () => void): () => void;
//# sourceMappingURL=knowledge-intent.d.ts.map