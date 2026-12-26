/** Prefer the active session over another position from the same workspace. */
export function nextResume(sessionId, audio, text) {
    const positions = [
        ...(audio?.indexSha256 ? [{ kind: 'listening', value: audio }] : []),
        ...(text?.indexSha256 ? [{ kind: 'recitation', value: text }] : []),
    ];
    return positions
        .filter(({ value }) => Number.isInteger(value.index) && value.index >= 0 && (value.total === undefined || value.index < value.total))
        .sort((a, b) => Number(b.value.sessionId === sessionId) - Number(a.value.sessionId === sessionId) || b.value.updatedAt - a.value.updatedAt)[0];
}
const IDLE_GREETING = { teacher: 'compIdle', otter: 'compOcean', fox: 'compForest', astronaut: 'compSpace' };
/** Derive the companion's current mood, short prompt bubble and optional one-click next action.
 * @param input - Current workbench, profile, reward and conversation signals.
 * @param t - Localized copy helper.
 * @returns Presentational guidance state without side effects.
 */
export function deriveCompanionGuide(input, t) {
    const say = (mood, message, action, spokenText = message) => (action ? { mood, message, spokenText, action } : { mood, message, spokenText });
    const act = (kind, message, labelKey) => say('idle', message, { kind, label: t(labelKey) });
    if (input.working && !input.listening && !input.signalMood && !input.playingMaterial)
        return say('thinking', t('compThinking'));
    if (input.listening)
        return say('listening', t('compListening'));
    if (input.playingMaterial)
        return say('listening', t('compOriginal'), undefined, '');
    if (input.signalMood)
        return say(input.signalMood, t(input.signalMood === 'celebrating' ? 'compCelebrating' : 'compEncouraging'));
    if (input.exercise)
        return say('idle', input.exercise.hint || t(input.exercise.ask ? 'compOfferHint' : 'compFocus'));
    if (input.showOnboarding)
        return act('onboarding', t('compOnboarding'), 'compActOnboarding');
    if (input.inProgressExamTitle)
        return act('exam', t('compExam').replace('{title}', input.inProgressExamTitle), 'compActExam');
    if (input.resumeListeningSentence !== undefined)
        return act('listening', t('compResumeListening').replace('{n}', String(input.resumeListeningSentence)), 'compActListening');
    if (input.resumeRecitationSentence !== undefined)
        return act('recitation', t('compResumeRecitation').replace('{n}', String(input.resumeRecitationSentence)), 'compActRecitation');
    if (input.readyCourseTitle)
        return act('course', t('compCourse').replace('{title}', input.readyCourseTitle), 'compActCourse');
    if (input.recommendedTopicTitle)
        return act('practice', t('compPractice').replace('{title}', input.recommendedTopicTitle), 'compActPractice');
    if (input.pendingRewards > 0)
        return act('rewards', t('compPendingRewards').replace('{n}', String(input.pendingRewards)), 'compActRewards');
    return act('library', t(IDLE_GREETING[input.character ?? 'teacher']), 'compActLibrary');
}
//# sourceMappingURL=companion-guide.js.map