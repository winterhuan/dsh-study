/** Curated grade-aligned primary Chinese reading catalog including Happy Reading Bar classics. */
import type { RecommendedBook } from './schema.ts';
/** Built-in curated reading list spanning grades 1–6 across all five balanced genres. */
export declare const RECOMMENDED_READING_CATALOG: readonly RecommendedBook[];
/** Return curated book recommendations prioritized for the learner's current grade. */
export declare function recommendBooksForGrade(gradeText?: string): RecommendedBook[];
//# sourceMappingURL=catalog.d.ts.map