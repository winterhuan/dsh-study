import { resumeStorage } from "./resume-storage.js";
const positions = resumeStorage('study:recitation-resume', (a, b) => a.bookId === b.bookId && a.lessonId === b.lessonId && a.contentSha256 === b.contentSha256);
/** Prefer this session's recitation, then another in the same workspace. */
export const readRecitationResume = positions.read;
/** Save unfinished recitation progress or clear the completed text. */
export const saveRecitationResume = positions.save;
//# sourceMappingURL=recitation-resume.js.map