/** Reserve a tab during the click gesture, then navigate after the authorized link resolves.
 * @param resolve - Session-authorized classroom link lookup.
 * @param t - Localized blocked-popup and closed-tab messages.
 * @returns The handoff result; failures close the reserved tab and leave the current page intact.
 */
export async function openClassroom(resolve, t) {
    const tab = window.open('about:blank', '_blank');
    if (!tab)
        throw new Error(t('classroomPopupBlocked'));
    try {
        tab.opener = null;
        const result = await resolve();
        if (result.status !== 'opened') {
            tab.close();
            return result;
        }
        if (tab.closed)
            throw new Error(t('classroomTabClosed'));
        tab.location.replace(result.classroomUrl);
        return result;
    }
    catch (error) {
        tab.close();
        throw error;
    }
}
//# sourceMappingURL=classroom.js.map