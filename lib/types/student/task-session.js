/** Session identities reserved for Student's single-use import workers. */
export function isStudentTaskSession(id) {
    return /^(?:textbook-(?:(?:knowledge|review|assist|order)-)?|mistake-)[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u.test(id ?? '');
}
/** Background work directories never become a source in the learning library picker. */
export function isStudentTaskWorkspace(cwd) {
    return /(?:^|[/\\])student-imports[/\\][0-9a-f]{64}$/u.test(cwd ?? '');
}
//# sourceMappingURL=task-session.js.map