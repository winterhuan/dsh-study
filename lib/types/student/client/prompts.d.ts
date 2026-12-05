import type { Translate } from './locales.ts';
/** Compose editable tutoring context from the selected course and its displayed official result. */
export declare function tutoringPrompt(t: Translate, course: {
    id: string;
    title: string;
}, answer?: {
    question: string;
    answer: string | string[];
    grade: number | null;
    feedback: string;
}): string;
/** Generate an interactive classroom from the current library selection in its native session. */
export declare function knowledgeGenerationPrompt(): string;
//# sourceMappingURL=prompts.d.ts.map