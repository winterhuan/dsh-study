/** Client plugin composition root registering Study locales, slots, panels, and overlays with DSH. */
import { type ReactNode } from 'react';
import type { Context } from '@deepseek-ai/cordis';
import type { MainPanelId } from '@deepseek-ai/dsh-client-ui-layout/client';
import type { ChineseReadingSummary, StudentSessionId } from '../../types.ts';
import type { LearningStatus } from '../../profile/schema.ts';
export declare const name = "student";
export declare const inject: string[];
export declare const KNOWLEDGE_PANEL_ID: MainPanelId;
export declare const EXAM_PANEL_ID: MainPanelId;
declare module '@deepseek-ai/dsh-client-ui-slots' {
    interface SlotMap {
        'student.knowledge.mistakes': {
            kind: 'single';
            scope: 'root';
            owner: {
                sessionId: StudentSessionId;
                active: boolean;
                openMistakeId?: string;
                mistakeStates?: Record<string, LearningStatus> | undefined;
            };
        };
        'student.knowledge.reading': {
            kind: 'single';
            scope: 'root';
            owner: {
                sessionId: StudentSessionId;
                active: boolean;
                learnerGrade?: string | undefined;
                chineseSummary?: ChineseReadingSummary | undefined;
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
/** Register the Study workbench, Knowledge Library, Exams, and overlays inside DSH. */
export declare function apply(context: Context): Promise<void>;
//# sourceMappingURL=register.d.ts.map