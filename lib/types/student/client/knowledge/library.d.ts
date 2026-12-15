import { type ReactNode } from 'react';
import type { PropsLocale, PropsRuntime, PropsRenderSlots } from '@deepseek-ai/dsh-client-ui-slots';
import type { ResourceSnapshot } from '@deepseek-ai/dsh-client-resources/client';
import type { KnowledgeBook, KnowledgeGeneration, KnowledgeLessonSelection } from '../../knowledge/schema.ts';
import type { StudentSessionId, TextbookPairing, Textbook } from '../../types.ts';
import { type KnowledgeResource } from '../resource.ts';
import { NS, type Translate } from './copy.ts';
import { type AudioActions } from './audio.tsx';
import type { VocabularyActions } from '../vocabulary-actions.ts';
import type { ChineseWordbookActions } from '../chinese-wordbook-actions.ts';
import type { MathNotebookActions } from '../math-notebook-actions.ts';
import { type SpeakEnglish } from '../english-speech.ts';
import type { TutoringSelection } from '../../tutoring/schema.ts';
import { type WorkbookAction } from './workbooks.tsx';
type View = 'library' | 'catalog' | 'reading' | 'map' | 'workbook';
type Mode = 'read' | 'original';
type UseKnowledge = (address: string) => ResourceSnapshot<KnowledgeResource>;
interface GenerationActions {
    create(source: StudentSessionId): Promise<StudentSessionId>;
    submit(session: StudentSessionId, selection: KnowledgeGeneration, requestId: string): Promise<void>;
    openCourse?(session: StudentSessionId, courseId: string): Promise<void>;
}
interface ReadProps {
    workbook?: WorkbookAction | undefined;
    startTutoring?: ((sessionId: StudentSessionId, selection: TutoringSelection, requestId: string) => Promise<void>) | undefined;
    synthesizeSpeech?: SpeakEnglish | undefined;
    vocabulary?: VocabularyActions | undefined;
    chineseWordbook?: ChineseWordbookActions | undefined;
    mathNotebook?: MathNotebookActions | undefined;
    audioActions?: AudioActions | undefined;
    renderMistakes?: ((bookId: string, pageIds: string[]) => ReactNode) | undefined;
    generation?: GenerationActions | undefined;
    embedded?: boolean;
    learnerGrade?: string | undefined;
    sessionId: StudentSessionId;
    useResource: UseKnowledge;
    t: Translate;
    refresh: number;
    retry: () => void;
    startLesson?: ((sessionId: StudentSessionId, selection: KnowledgeLessonSelection, requestId: string) => Promise<void>) | undefined;
}
interface Selection {
    bookId: string;
    lessonId: string;
    conceptId?: string | undefined;
    pageId: string;
    mode: Mode;
    view: View;
    audioId?: string | undefined;
    focusSequence?: number | undefined;
}
/** Remove only importer metadata; retain later subheadings and all source text. */
export declare function readingText(markdown: string, first: boolean, subjectOrEnglish?: boolean | 'english' | 'chinese' | 'math' | 'other'): {
    text: string;
    annotation: string;
};
/** Tested independently of DSH's shell; all reads still use the native resource seat. */
export declare function KnowledgeContent(props: ReadProps & {
    books: KnowledgeBook[];
    focus?: {
        bookId: string;
        lessonId: string;
        audioId?: string | undefined;
        sequence?: number;
    } | undefined;
    navigation?: {
        value: Selection | undefined;
        select(value: Selection): void;
    };
}): import("react").JSX.Element;
type ShelfOptions = {
    toggle: (book: Textbook) => Promise<void>;
    pair: () => Promise<TextbookPairing>;
};
/** Keep the catalog's source session stable while generation adds another session to the workspace. */
export declare function useLibraryWorkspace<T extends {
    id: StudentSessionId;
    cwd?: string | undefined;
}>(candidates: T[], source?: StudentSessionId): {
    session: T | undefined;
    workspaces: T[];
    selectWorkspace: (cwd: string) => void;
};
type Props = PropsRuntime<'main'> & PropsLocale<typeof NS> & PropsRenderSlots<'student.knowledge.tools' | 'student.mistakes'> & Pick<ReadProps, 'workbook' | 'startTutoring' | 'startLesson' | 'embedded' | 'generation' | 'audioActions' | 'vocabulary' | 'chineseWordbook' | 'mathNotebook' | 'synthesizeSpeech'> & {
    shelf?: ShelfOptions;
    maintenance?: boolean;
    workspaceSessionId?: StudentSessionId;
};
export declare function KnowledgeLibrary({ t, workbook, useSessions, useResource, renderSlot, startTutoring, startLesson, generation, audioActions, vocabulary, chineseWordbook, mathNotebook, synthesizeSpeech, embedded, maintenance, workspaceSessionId, shelf }: Props): import("react").JSX.Element;
/** Render the book shelf inside the knowledge main panel for the selected workspace. */
export declare function KnowledgeShelf(props: Props & {
    pairPhone: (id: StudentSessionId) => Promise<TextbookPairing>;
    setBookEnabled: (id: StudentSessionId, book: Textbook) => Promise<void>;
}): import("react").JSX.Element;
export {};
//# sourceMappingURL=library.d.ts.map