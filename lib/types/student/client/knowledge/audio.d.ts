import type { LearningActions } from '../learning-actions.ts';
import type { ResourceSnapshot } from '@deepseek-ai/dsh-client-resources/client';
import type { StudentSessionId } from '../../types.ts';
import type { KnowledgeBook, KnowledgeLesson } from '../../knowledge/schema.ts';
import { type AudioUpload } from '../../knowledge/audio-schema.ts';
import { type KnowledgeResource } from '../resource.ts';
import type { Translate } from './copy.ts';
/** Authenticated mutations and application-owned feedback supplied by the client registration. */
export interface AudioActions {
    start?: LearningActions['start'];
    transcript?: LearningActions['transcript'];
    upload(sessionId: StudentSessionId, input: AudioUpload): Promise<void>;
    remove(sessionId: StudentSessionId, bookId: string, audioId: string): Promise<void>;
    notify(message: string, success: boolean): void;
}
interface Props {
    book: KnowledgeBook;
    lesson: KnowledgeLesson;
    sessionId: StudentSessionId;
    t: Translate;
    useResource(address: string): ResourceSnapshot<KnowledgeResource>;
    actions?: AudioActions | undefined;
    refresh: number;
    retry(): void;
}
/** Display recordings beside their lesson; importing does not create a course or assessment. */
export declare function LessonAudioPanel(props: Props): import("react/jsx-runtime").JSX.Element;
export {};
//# sourceMappingURL=audio.d.ts.map