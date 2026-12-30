import type { WorkbookAssignment, WorkbookPage } from './schema.ts';
/** Explicit placements override the scan default for just the selected question. */
export declare function assignedScope(page: WorkbookPage, index: number): WorkbookAssignment;
/** Validate and translate every lesson mentioned by the scan or any individual assignment. */
export declare function referencedLessons(page: WorkbookPage): string[];
/** Navigation follows each question's resolved placement, including assignments outside the original scope. */
export declare function placedLessons(page: WorkbookPage): string[];
//# sourceMappingURL=scope.d.ts.map