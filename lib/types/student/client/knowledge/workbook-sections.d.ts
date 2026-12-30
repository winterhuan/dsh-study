import type { SectionItem, WorkbookAssignment, WorkbookCommand, WorkbookPage, WorkbookReply, WorkbookSection } from '../../workbooks/schema.ts';
import { type ReadScan } from './materials.tsx';
import type { Translate } from './copy.ts';
type Submission = Extract<WorkbookCommand, {
    action: 'section-work';
}>;
export declare function SectionPractice({ section, items, t, zh, submit, back, open, read }: {
    section: WorkbookSection;
    items: SectionItem[];
    read: ReadScan;
    t: Translate;
    zh: boolean;
    submit: (command: Submission) => void;
    back: () => void;
    open: (id: string) => void;
}): import("react").JSX.Element;
export declare function AssignQuestions({ page, lessons, units, zh, t, save }: {
    page: WorkbookPage;
    lessons: {
        id: string;
        title: string;
        unit: string;
    }[];
    units: NonNullable<WorkbookReply['units']>;
    zh: boolean;
    t: Translate;
    save: (values: (WorkbookAssignment | null)[]) => void;
}): import("react").JSX.Element;
export {};
//# sourceMappingURL=workbook-sections.d.ts.map