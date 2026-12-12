import { useEffect, useMemo, useRef, useState } from 'react';
let currentSpeaker;
/** One cancellable English voice with browser fallback. */
export function createEnglishSpeaker(options) {
    let controller, audio, utterance;
    let playingKey = null;
    function stop() {
        if (currentSpeaker === stop)
            currentSpeaker = undefined;
        controller?.abort();
        controller = undefined;
        if (audio) {
            audio.onended = null;
            audio.onerror = null;
            audio.pause();
            audio.removeAttribute('src');
            audio = undefined;
        }
        if (utterance) {
            utterance.onend = null;
            utterance.onerror = null;
            window.speechSynthesis?.cancel();
            utterance = undefined;
        }
        playingKey = null;
        options.onStateChange?.({ playingKey });
    }
    function failed() { stop(); options.onStateChange?.({ playingKey: null, error: 'English speech is unavailable. Please try again.' }); }
    async function speak(key, text, opts) {
        const same = key === playingKey;
        stop();
        if (same)
            return;
        currentSpeaker?.();
        currentSpeaker = stop;
        const task = new AbortController();
        controller = task;
        playingKey = key;
        options.onStateChange?.({ playingKey });
        try {
            if (options.synthesize) {
                try {
                    const reply = await options.synthesize({ text, language: 'en', rate: opts?.slow ? 0.72 : 1 }, task.signal);
                    if (task.signal.aborted)
                        return;
                    if (reply.mode === 'audio') {
                        const player = new Audio('data:' + reply.mediaType + ';base64,' + reply.data);
                        audio = player;
                        player.onended = () => { if (!task.signal.aborted)
                            stop(); };
                        await new Promise((resolve, reject) => {
                            player.onerror = () => reject(new Error('audio'));
                            task.signal.addEventListener('abort', () => resolve(), { once: true });
                            void player.play().then(resolve, reject);
                        });
                        if (!task.signal.aborted)
                            player.onerror = failed;
                        return;
                    }
                }
                catch {
                    if (task.signal.aborted)
                        return;
                }
            }
            if (task.signal.aborted)
                return;
            if (audio) {
                audio.pause();
                audio.removeAttribute('src');
                audio.onended = null;
                audio.onerror = null;
                audio = undefined;
            }
            if (!window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined')
                throw new Error('speech');
            const speech = new SpeechSynthesisUtterance(text);
            utterance = speech;
            speech.lang = 'en-US';
            speech.rate = opts?.slow ? 0.75 : 1;
            speech.voice = window.speechSynthesis.getVoices().find(voice => /^en[-_]/iu.test(voice.lang)) ?? null;
            speech.onend = () => { if (!task.signal.aborted)
                stop(); };
            speech.onerror = () => { if (!task.signal.aborted)
                failed(); };
            window.speechSynthesis.speak(speech);
        }
        catch {
            if (!task.signal.aborted)
                failed();
        }
    }
    return { speak, stop, dispose: stop };
}
export function useEnglishSpeaker(synthesize) {
    const callback = useRef(synthesize);
    callback.current = synthesize;
    const [state, setState] = useState({ playingKey: null });
    const speaker = useMemo(() => createEnglishSpeaker({ synthesize: (request, signal) => callback.current ? callback.current(request, signal) : Promise.resolve({ mode: 'browser' }), onStateChange: setState }), []);
    useEffect(() => () => speaker.dispose(), [speaker]);
    return { ...speaker, ...state };
}
//# sourceMappingURL=english-speech.js.map