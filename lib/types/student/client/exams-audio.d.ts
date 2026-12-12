import type { ResourceSnapshot } from '@deepseek-ai/dsh-client-resources/client';
import type { ExamQuestion, StudentSessionId } from '../types.ts';
import { type KnowledgeResource } from './resource.ts';
import type { ExamTranslate } from './exams-copy.ts';
import { type SpeakEnglish } from './english-speech.ts';
export declare function ExamQuestionAudio({ audio, sessionId, useResource, t }: {
    audio: NonNullable<ExamQuestion['audio']>;
    sessionId: StudentSessionId;
    useResource(address: string): ResourceSnapshot<KnowledgeResource>;
    t: ExamTranslate;
}): import("react").JSX.Element;
/** Hidden prompt text never enters rendered student labels or markup. */
export declare function ExamListeningPrompt({ question, bookId, sessionId, useResource, synthesizeSpeech, parent, t }: {
    question: ExamQuestion;
    bookId: string;
    sessionId: StudentSessionId;
    useResource(address: string): ResourceSnapshot<KnowledgeResource>;
    synthesizeSpeech?: SpeakEnglish | undefined;
    parent?: boolean;
    t: ExamTranslate;
}): import("react").JSX.Element | null;
//# sourceMappingURL=exams-audio.d.ts.map