import type { LessonAudio, StudentSessionId } from '../types.ts';
import type { LearningActions } from './learning-actions.ts';
import type { Translate } from './knowledge/copy.ts';
export declare function TranscriptEditor({ recording, sessionId, transcript, t }: {
    recording: LessonAudio;
    sessionId: StudentSessionId;
    transcript: LearningActions['transcript'];
    t: Translate;
}): import("react/jsx-runtime").JSX.Element;
//# sourceMappingURL=learning-transcript.d.ts.map