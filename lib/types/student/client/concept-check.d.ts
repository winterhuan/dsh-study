import type { Mistake, MistakeBatchDiagnosisItem, MistakeDiagnosisJob } from '../types.ts';
import type { KnowledgeBook } from '../knowledge/schema.ts';
import type { Translate } from './mistakes-copy.ts';
type Row = {
    q: Mistake;
    revision: number;
    subject: string;
    stale: boolean;
};
export declare function WorkbookPoints({ q }: {
    q: Mistake;
}): import("react").JSX.Element | null;
type Props = {
    rows: Row[];
    books: KnowledgeBook[];
    job: MistakeDiagnosisJob | undefined;
    disabled: boolean;
    t: Translate;
    apply(item: MistakeBatchDiagnosisItem): void;
};
/** Re-evaluate against the current catalog locally, without a paid model request. */
export default function ConceptCheck({ rows, ...props }: Props): import("react").JSX.Element;
export {};
//# sourceMappingURL=concept-check.d.ts.map