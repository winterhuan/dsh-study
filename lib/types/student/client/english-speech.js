import { useEffect, useMemo, useRef, useState } from 'react';
import { hasChineseText } from "./text-diff.js";
import { setStudyAudio } from "./companion/companion-bus.js";
let currentSpeaker;
function resolveLanguage(text, requested) {
    if (requested === 'zh' || requested === 'en')
        return requested;
    return hasChineseText(text) ? 'zh' : 'en';
}
/** One cancellable Chinese/English voice with browser fallback and cross-control interruption. */
export function createEnglishSpeaker(options) {
    let controller, audio, utterance;
    let playingKey = null;
    function stop() {
        setStudyAudio(stop, false);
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
    function failed() { stop(); options.onStateChange?.({ playingKey: null, error: 'Speech is unavailable. Please try again.' }); }
    async function speak(key, text, opts) {
        const same = key === playingKey;
        stop();
        if (same)
            return;
        currentSpeaker?.();
        currentSpeaker = stop;
        setStudyAudio(stop, true);
        const task = new AbortController();
        controller = task;
        const language = resolveLanguage(text, opts?.language);
        const waitEnd = opts?.waitForEnd === true;
        playingKey = key;
        options.onStateChange?.({ playingKey });
        try {
            if (options.synthesize) {
                try {
                    const reply = await options.synthesize({ text, language, rate: opts?.slow ? 0.72 : 1 }, task.signal);
                    if (task.signal.aborted)
                        return;
                    if (reply.mode === 'audio') {
                        const player = new Audio('data:' + reply.mediaType + ';base64,' + reply.data);
                        audio = player;
                        if (waitEnd) {
                            await new Promise((resolve, reject) => {
                                player.onended = () => { if (!task.signal.aborted)
                                    stop(); resolve(); };
                                player.onerror = () => reject(new Error('audio'));
                                task.signal.addEventListener('abort', () => resolve(), { once: true });
                                void player.play().catch(reject);
                            });
                        }
                        else {
                            player.onended = () => { if (!task.signal.aborted)
                                stop(); };
                            await new Promise((resolve, reject) => {
                                player.onerror = () => reject(new Error('audio'));
                                task.signal.addEventListener('abort', () => resolve(), { once: true });
                                void player.play().then(resolve, reject);
                            });
                            if (!task.signal.aborted)
                                player.onerror = failed;
                        }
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
            speech.lang = language === 'zh' ? 'zh-CN' : 'en-US';
            speech.rate = opts?.slow ? 0.75 : 1;
            const voicePattern = language === 'zh' ? /^zh[-_]/iu : /^en[-_]/iu;
            speech.voice = window.speechSynthesis.getVoices().find(voice => voicePattern.test(voice.lang)) ?? null;
            if (waitEnd) {
                await new Promise((resolve) => {
                    speech.onend = () => { if (!task.signal.aborted)
                        stop(); resolve(); };
                    speech.onerror = () => { if (!task.signal.aborted)
                        failed(); resolve(); };
                    task.signal.addEventListener('abort', () => resolve(), { once: true });
                    window.speechSynthesis.speak(speech);
                });
            }
            else {
                speech.onend = () => { if (!task.signal.aborted)
                    stop(); };
                speech.onerror = () => { if (!task.signal.aborted)
                    failed(); };
                window.speechSynthesis.speak(speech);
            }
        }
        catch {
            if (!task.signal.aborted)
                failed();
        }
    }
    return { speak, stop, dispose: stop };
}
/** Alias for creating a shared Chinese/English read-aloud speaker. */
export const createTextSpeaker = createEnglishSpeaker;
/** React hook binding a cancellable Chinese/English speaker to component lifetime. */
export function useEnglishSpeaker(synthesize) {
    const callback = useRef(synthesize);
    callback.current = synthesize;
    const [state, setState] = useState({ playingKey: null });
    const speaker = useMemo(() => createEnglishSpeaker({ synthesize: (request, signal) => callback.current ? callback.current(request, signal) : Promise.resolve({ mode: 'browser' }), onStateChange: setState }), []);
    useEffect(() => () => speaker.dispose(), [speaker]);
    return { ...speaker, ...state };
}
/** Alias for using the shared Chinese/English read-aloud hook. */
export const useTextSpeaker = useEnglishSpeaker;
//# sourceMappingURL=english-speech.js.map