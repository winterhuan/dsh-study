export type { TutoringAnswer } from './tutoring/answer.ts';
/** Student wire DTOs contain projections and current versions, never raw file bytes. */
export type { CourseCommand } from './records/courses.ts';
export type { Textbook, TextbookPage, TextbookContent, TextbookModel, TextbookCommand, TextbookReply, TextbookUpload, TextbookProcessing } from './textbooks/schema.ts';
export type { TextbookPairing, TextbookDevice } from './textbooks/service.ts';
import type { FileIssue } from './files/validation.ts';
import type { SessionId } from '@deepseek-ai/dsh-session/types';
/** JSON values owned by this wire face, including dynamic shared query and manual baseline fields. */
export type StudentJsonValue = null | boolean | number | string | StudentJsonValue[] | {
    [key: string]: StudentJsonValue;
};
/** Native DSH Session identity; it is never a Student learning block or term identity. */
export type StudentSessionId = SessionId;
/** Host refresh and complete serialized-response caps. */
export interface StudentTransportConfig {
    speech?: import('./knowledge/speech-config.ts').SpeechConfig;
    assistanceTimeoutMs?: number;
    diagnosisIdleTimeoutMs?: number;
    refreshIntervalMs: number;
    maxWireBytes: number;
}
/** Query selector uses shared business query kinds and bounded pagination. */
export type StudentQueryRequest = {
    kind: 'learning-content';
};
/** Current bounded course projection, with actual source versions. */
export interface StudentQueryResult {
    status: 'valid' | 'missing' | 'invalid';
    data: StudentJsonValue;
    readAt: number;
    refreshAfter: number;
    token: string;
    versions: {
        path: string;
        targetKey: import('@deepseek-ai/dsh-fs').FsTargetKey;
        version: import('@deepseek-ai/dsh-fs').FsVersion;
    }[];
    issues?: FileIssue[];
}
/** Only changed snapshots or current read failures cross one resource stream. */
export type StudentWatchFrame = {
    kind: 'snapshot';
    value: StudentQueryResult;
} | {
    kind: 'failure';
    message: string;
    reason?: 'main-session-required';
};
/** Compact panel admission uses the native request identity without writing learning files. */
export interface StudentPanelRequest {
    requestId: string;
    intent: import('./panel-intent.ts').PanelIntent;
}
/** Admission does not imply the learning operation or answer has been saved. */
export interface StudentPanelReply {
    accepted: true;
}
export type { KnowledgeRequest, KnowledgeReply, KnowledgeBook, KnowledgePage, KnowledgeIndex, KnowledgeLesson, KnowledgeConcept } from './knowledge/schema.ts';
export type { AudioUpload, LessonAudio } from './knowledge/audio-schema.ts';
export type { OpenmaicCredentialField, OpenmaicCredentialSettings } from './openmaic/settings.ts';
export type { MistakeCommand, MistakeReply, MistakeRow, Mistake, MistakeLink, Capture, SourcePage, ErrorTag, EnglishErrorTag, ChineseErrorTag, MathErrorTag } from './mistakes/schema.ts';
export type { ExtractedVocabularyCandidate } from './vocabulary/extract.ts';
export type { EnglishWordReviewMode, VocabularyEntry, VocabularySource, VocabularyCommand, VocabularyReply } from './vocabulary/schema.ts';
export type { EnglishGradeBand, EnglishGradeDefaults } from './vocabulary/grade-band.ts';
export type { ExtractedChineseWordCandidate } from './chinese-wordbook/extract.ts';
export type { ChineseWordCategory, ChineseWordReviewMode, ChineseWordEntry, ChineseWordSource, ChineseWordCommand, ChineseWordReply } from './chinese-wordbook/schema.ts';
export type { ChineseGradeBand, ParsedChineseGrade, ChineseGradeDefaults } from './chinese-wordbook/grade-band.ts';
export type { ExtractedMathNotebookCandidate } from './math-notebook/extract.ts';
export type { MathNotebookCategory, MathNotebookReviewMode, MathNotebookEntry, MathNotebookSource, MathNotebookCommand, MathNotebookReply } from './math-notebook/schema.ts';
export type { TranscriptCommand, AudioTranscript } from './knowledge/transcript.ts';
export type { TutoringSelection } from './tutoring/schema.ts';
export type { RecentEntry } from './tutoring/recent.ts';
export type { LinkSuggestion } from './mistakes/suggestions.ts';
export type { MistakeBatchDiagnosisItem, MistakeDiagnosisJob, StoredMistakeDiagnosisJob, MistakeDiagnosisChunk, MistakeDiagnosisInput, WeakConceptSummary, WeakConceptPrerequisite, WeakConceptReport } from './mistakes/diagnosis.ts';
export type { LearningProfileView, PersonalProfile, ProfileCommand, LearningEvidence, LearningTopic, LearningPrerequisite, LearningStatus, LearningAssessment, EnglishLearningSummary, ChineseLearningSummary, MathLearningSummary } from './profile/schema.ts';
export type { ProfileQuery } from './profile/service.ts';
export type { RewardCommand, RewardResult, RewardView, RewardSettings, RewardReceipt, RewardTheme, RewardKind } from './rewards/schema.ts';
export type { ExamCommand, ExamCommandResult, ExamGenerationRequest, ExamVersionReceipt, ExamVersion, ExamQuestion, ExamPassage, ExamAttemptView, ExamPaperCard, ReviewedAnswer, ExamPhoto, ChineseSheetStyle, ChineseSheetMeta, ChineseDictationPaperRequest, EnglishSheetStyle, EnglishDictationMode, EnglishSheetMeta, EnglishDictationPaperRequest, MathDiagram, ExamTextbookAsset, MistakeExamRequest, ExamWorkbookRef, WorkbookPaperRequest, WorkbookPaperReply } from './exams/schema.ts';
export type { GraphCommand, GraphReply } from './knowledge/graph-schema.ts';
export type { BankCommand, BankReply } from './bank/schema.ts';
export type { WorkbookCommand, WorkbookReply, WorkbookPage, WorkbookSummary, WorkbookQuestion, Workbook } from './workbooks/schema.ts';
export type { RecitationSegment, RecitationMaskMode, RecitationMaskSlot } from './tutoring/recitation.ts';
export type { WritingPortfolioEntry } from './tutoring/writing-archive.ts';
export type { TtsConfig, TtsRequest, TtsReply } from './tts/config.ts';
export type { PracticeCommand, PracticeReply, PracticePrepared, PracticePreparedItem, PracticeCheckKind, PracticeRecordInput, PersistedPracticeAttempt, PrefetchedVariant } from './practice/schema.ts';
export type { CadencePeriod, RetentionStage, MathMasteryStage, ReadingCategory, CadenceCheckIn, ReadingEntry, EnglishTouch, CadenceCommand, CadencePaperRequest, CadenceLessonSource, CadenceLessonItem, CadenceMistakeItem, MathMasteryItem, MathMasterySummary, EnglishDayDot, EnglishStreakSummary, ChineseReadingPassage, ChineseReadingSummary, CadenceDisciplines, CadencePeriodSummary, CadenceView } from './cadence/schema.ts';
export type { ReadingGenre, ShelfBook, ReadingPassage, RecommendedBook, ReadingCommand, ReadingGenreBalance, ReadingReply } from './reading/schema.ts';
export type { VideoDependencyStatus, VideoDoctorReport, RenderExplainerMp4Request, RenderExplainerMp4Reply } from './video/schema.ts';
export type { SchoolCommand, SchoolReply, SchoolPage, SchoolPaper, SchoolQuestion } from './exams/school-schema.ts';
//# sourceMappingURL=types.d.ts.map