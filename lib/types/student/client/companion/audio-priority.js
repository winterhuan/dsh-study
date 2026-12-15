import { useLayoutEffect } from 'react';
import { setStudyAudio } from "./companion-bus.js";
/** Reserve audio while acquiring the microphone as well as during capture. */
export function useRecordingPriority(active) {
    useLayoutEffect(() => {
        if (!active)
            return;
        const owner = {};
        setStudyAudio(owner, true, true);
        return () => setStudyAudio(owner, false);
    }, [active]);
}
/** Native audio controls can start playback outside the Study button handlers. */
export function observeStudyMedia() {
    const players = new Set();
    const observer = new MutationObserver(() => {
        for (const player of players)
            if (!player.isConnected)
                release(player);
    });
    function release(player) {
        if (!players.delete(player))
            return;
        setStudyAudio(player, false);
        if (!players.size)
            observer.disconnect();
    }
    function update(event) {
        const player = event.target;
        if (!(player instanceof HTMLMediaElement))
            return;
        if (event.type !== 'play') {
            release(player);
            return;
        }
        if (!players.size)
            observer.observe(document.body, { childList: true, subtree: true });
        players.add(player);
        setStudyAudio(player, true);
    }
    const events = ['play', 'pause', 'ended', 'emptied', 'error'];
    for (const event of events)
        document.addEventListener(event, update, true);
    return () => {
        for (const event of events)
            document.removeEventListener(event, update, true);
        for (const player of players)
            release(player);
    };
}
//# sourceMappingURL=audio-priority.js.map