import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots';
import type { ActivityCheckpoint, LearningActivity } from '../learning/activity-schema.ts';
import type { StudentSessionId } from '../types.ts';
import type { Translate } from './locales.ts';
export declare function LearningAudio({ activity, checkpoint, sessionId, useResource, change, event, t }: Pick<PropsRuntime<'student.desk'>, 'useResource'> & {
    activity: LearningActivity;
    checkpoint: ActivityCheckpoint;
    sessionId: StudentSessionId;
    change(value: ActivityCheckpoint): void;
    event(kind: 'played' | 'read-aloud' | 'not-heard' | 'heard', segmentId?: string): void;
    t: Translate;
}): import("react/jsx-runtime").JSX.Element;
//# sourceMappingURL=learning-audio.d.ts.map