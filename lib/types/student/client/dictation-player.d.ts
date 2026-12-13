import type { ExamQuestion, StudentSessionId } from '../types.ts';
import { type SpeakText } from './english-speech.ts';
import type { ExamTranslate } from './exams-copy.ts';
/**
 * Automatically read Chinese dictation prompts in sequence with configurable repeats and pause intervals.
 * Strictly hides target Chinese answers so learners can write independently on printed tianzi sheets.
 */
export declare function DictationPlayer({ questions, sessionId, synthesizeSpeech, learnerGrade, t, }: {
    questions: readonly ExamQuestion[];
    sessionId: StudentSessionId;
    synthesizeSpeech?: SpeakText | undefined;
    learnerGrade?: string | undefined;
    t: ExamTranslate;
}): import("react").JSX.Element | null;
//# sourceMappingURL=dictation-player.d.ts.map