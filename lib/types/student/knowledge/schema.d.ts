/** Source-bound navigation metadata; it never grants learner mastery. */
import { z } from 'zod';
import { type Textbook, type TextbookPage } from '../textbooks/schema.ts';
import type { LessonAudio } from './audio-schema.ts';
/** Explicit lesson choice; the Host checks this index revision before admitting teaching. */
export declare const knowledgeLessonSelectionSchema: z.ZodObject<{
    bookId: z.ZodString;
    lessonId: z.ZodString;
    indexSha256: z.ZodString;
}, z.core.$strict>;
/** A source selection carries no school confirmation or learner evidence. */
export type KnowledgeLessonSelection = z.infer<typeof knowledgeLessonSelectionSchema>;
/** A directory lookup is pinned to the reviewed revision the learner saw. */
export declare const knowledgeGenerationSchema: z.ZodObject<{
    bookId: z.ZodString;
    indexSha256: z.ZodString;
    target: z.ZodUnion<readonly [z.ZodObject<{
        unit: z.ZodString;
    }, z.core.$strict>, z.ZodObject<{
        lessonId: z.ZodString;
    }, z.core.$strict>]>;
    mode: z.ZodLiteral<"course">;
    requirement: z.ZodOptional<z.ZodString>;
    pageIds: z.ZodOptional<z.ZodArray<z.ZodString>>;
    audioIds: z.ZodOptional<z.ZodArray<z.ZodString>>;
}, z.core.$strict>;
export type KnowledgeGeneration = z.infer<typeof knowledgeGenerationSchema>;
export declare const knowledgeIndexSchema: z.ZodObject<{
    format: z.ZodLiteral<1>;
    bookId: z.ZodString;
    pages: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        sha256: z.ZodString;
        contentSha256: z.ZodString;
        contentPath: z.ZodString;
        position: z.ZodNumber;
    }, z.core.$strict>>;
    lessons: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        unit: z.ZodString;
        title: z.ZodString;
        pageIds: z.ZodArray<z.ZodString>;
        supplemental: z.ZodBoolean;
    }, z.core.$strict>>;
    concepts: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        name: z.ZodString;
        definition: z.ZodString;
        example: z.ZodString;
        foundation: z.ZodString;
        sources: z.ZodArray<z.ZodObject<{
            lessonId: z.ZodString;
            pageId: z.ZodString;
        }, z.core.$strict>>;
        related: z.ZodArray<z.ZodString>;
    }, z.core.$strict>>;
    review: z.ZodObject<{
        model: z.ZodString;
        candidateSha256: z.ZodString;
        at: z.ZodString;
        requests: z.ZodArray<z.ZodString>;
        minimumScore: z.ZodNumber;
        threshold: z.ZodNumber;
        uncontestedMinimumScore: z.ZodOptional<z.ZodNumber>;
        adjudications: z.ZodOptional<z.ZodArray<z.ZodString>>;
    }, z.core.$strict>;
}, z.core.$strict>;
/** Reviewed directory and concepts stored beside one imported textbook. */
export type KnowledgeIndex = z.infer<typeof knowledgeIndexSchema>;
/** Ordered whole-lesson page grouping, with front matter and appendices marked separately. */
export type KnowledgeLesson = KnowledgeIndex['lessons'][number];
/** Source-backed explanation and relationships; reading it records no learner assessment. */
export type KnowledgeConcept = KnowledgeIndex['concepts'][number];
/** Lightweight page metadata for navigation before fetching its revision's content. */
export type KnowledgePage = Pick<TextbookPage, 'id' | 'position' | 'printedPage' | 'revision' | 'status'> & {
    hasContent: boolean;
    contentSha256?: string;
};
/** Source pages remain available when the index cannot be used; indexState explains why. */
export interface TranscriptSummary {
    state: 'none' | 'draft' | 'reviewed' | 'stale';
    revision: number;
    segments: number;
}
/** One catalog row with its readable pages, reviewed index state and available learning material. */
export interface KnowledgeBook {
    /** Explicit directed prerequisites, translated to textbook source IDs for the concept browser. */
    prerequisites?: Record<string, {
        bookId: string;
        conceptId: string;
    }[]>;
    book: Textbook;
    pages: KnowledgePage[];
    index: KnowledgeIndex | null;
    indexState: 'current' | 'unreviewed' | 'stale' | 'missing' | 'invalid';
    error?: string;
    audio?: LessonAudio[];
    transcripts?: Record<string, TranscriptSummary>;
    courses?: {
        id: string;
        chapterId: string;
        title: string;
        state: string;
    }[];
}
/** Catalog and individual page/image requests keep large books off the wire until opened. */
export type KnowledgeRequest = {
    kind: 'catalog';
} | {
    kind: 'audio';
    bookId: string;
    audioId: string;
    sha256: string;
} | {
    kind: 'page';
    bookId: string;
    pageId: string;
    revision: number;
} | {
    kind: 'image';
    bookId: string;
    pageId: string;
    revision: number;
    image: 'original' | 'asset';
    index: number;
};
/** Authorized catalog, revision-bound Markdown, or base64 image content for one request. */
export type KnowledgeReply = {
    kind: 'catalog';
    books: KnowledgeBook[];
} | {
    kind: 'audio';
    data: string;
    mediaType: string;
} | {
    kind: 'page';
    page: TextbookPage;
    markdown: string;
} | {
    kind: 'image';
    data: string;
    mediaType: string;
};
//# sourceMappingURL=schema.d.ts.map