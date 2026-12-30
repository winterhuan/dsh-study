import { type ReactNode } from 'react';
import type { Context } from '@deepseek-ai/cordis';
import type { StudentSessionId } from '../types.ts';
export declare const name = "student";
export declare const inject: string[];
declare module '@deepseek-ai/dsh-api-session-controller/client' {
    interface SessionReferenceSourceMap {
        studentAssessmentDraft: unknown;
    }
}
declare module '@deepseek-ai/dsh-client-ui-slots' {
    interface SlotMap {
        'student.knowledge.mistakes': {
            kind: 'single';
            scope: 'root';
            owner: {
                sessionId: StudentSessionId;
                active: boolean;
                openMistakeId?: string;
                mistakeStates?: Record<string, import('../profile/schema.ts').LearningStatus> | undefined;
            };
        };
        'student.knowledge.reading': {
            kind: 'single';
            scope: 'root';
            owner: {
                sessionId: StudentSessionId;
                active: boolean;
                learnerGrade?: string | undefined;
                chineseSummary?: import('../types.ts').ChineseReadingSummary | undefined;
            };
        };
        'student.mistakes': {
            kind: 'single';
            scope: 'root';
            owner: {
                sessionId: StudentSessionId;
                bookId?: string;
                pageIds?: string[];
            };
        };
        'student.desk': {
            kind: 'single';
            scope: 'root';
            owner: {
                sessionId: StudentSessionId;
                workspace?: string | undefined;
                visible: boolean;
                running: boolean;
                pending: boolean;
            };
        };
        'student.knowledge.tools': {
            kind: 'single';
            scope: 'root';
            owner: {
                sessionId: StudentSessionId;
                pairing?: ReactNode;
                hiddenBookIds?: readonly string[] | undefined;
            };
        };
        'student.knowledge.textbooks': {
            kind: 'single';
            scope: 'root';
            props: {
                maintenance: boolean;
                workspaceSessionId?: StudentSessionId;
            };
        };
    }
}
/** Register the learning desk inside DSH's existing session sidebar. */
export declare function apply(context: Context): Promise<void>;
//# sourceMappingURL=sidebar.d.ts.map