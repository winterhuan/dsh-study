import { resumeStorage } from "./resume-storage.js";
const positions = resumeStorage('study:listening-resume', (a, b) => a.bookId === b.bookId && a.lessonId === b.lessonId && a.audioId === b.audioId && a.sha256 === b.sha256 && a.revision === b.revision);
/** Prefer this session's recording, then another in the same workspace. */
export const readListeningResume = positions.read;
/** Save unfinished listening progress or clear the completed recording. */
export const saveListeningResume = positions.save;
export const removeListeningResume = positions.remove;
//# sourceMappingURL=listening-resume.js.map