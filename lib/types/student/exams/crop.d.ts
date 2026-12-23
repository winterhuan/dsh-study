/** Deterministic A4 page-slot crop rectangles for per-question parent photo review. */
import { type ExamVersion } from './schema.ts';
import { type ExamPageLayout } from './layout-geometry.ts';
/** Normalized (0–1) crop rectangle inside one upright A4 exam page photo. */
export interface ExamQuestionCrop {
    pageNumber: number;
    x: number;
    y: number;
    width: number;
    height: number;
    layout: ExamPageLayout;
}
/** Compute the normalized A4 region for one question index using the shared printed template geometry.
 * @param version - Sealed or draft ExamVersion.
 * @param questionIndex - 0-based index into `version.questions`.
 * @returns Normalized crop rectangle on the question's printed A4 page.
 */
export declare function examQuestionCropRect(version: Pick<ExamVersion, 'questions' | 'pageRanges'>, questionIndex: number): ExamQuestionCrop;
//# sourceMappingURL=crop.d.ts.map