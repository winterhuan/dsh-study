const key = 'study:listening-resume';
function readAll() {
    try {
        const value = localStorage.getItem(key);
        const parsed = value ? JSON.parse(value) : {};
        return parsed && typeof parsed === 'object' ? parsed : {};
    }
    catch {
        return {};
    }
}
/** Read the saved position for one learning session. */
export function readListeningResume(sessionId) { return readAll()[sessionId]; }
/** Save only the current interface position; never write a submission or attempt. */
export function saveListeningResume(value) {
    try {
        localStorage.setItem(key, JSON.stringify({ ...readAll(), [value.sessionId]: value }));
    }
    catch { /* Practice continues without a saved position. */ }
}
//# sourceMappingURL=listening-resume.js.map