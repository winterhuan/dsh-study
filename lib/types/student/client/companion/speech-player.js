const MAX_SPOKEN_CHARS = 360;
/** Strip markdown, code blocks and URLs so the companion speaks natural guidance sentences.
 * @param raw - Raw reply or prompt text.
 * @returns Concise spoken text bounded for comfortable listening.
 */
export function cleanForCompanionSpeech(raw) {
    const cleaned = raw
        .replace(/```[\s\S]*?```/gu, ' ')
        .replace(/`([^`]+)`/gu, '$1')
        .replace(/!\[([^\]]*)\]\([^)]*\)/gu, ' ')
        .replace(/\[([^\]]+)\]\([^)]*\)/gu, '$1')
        .replace(/https?:\/\/\S+/gu, ' ')
        .replace(/<[^>]+>/gu, ' ')
        .replace(/^#{1,6}\s+/gmu, '')
        .replace(/[*_~>]+/gu, ' ')
        .replace(/\s+/gu, ' ')
        .trim();
    if (cleaned.length <= MAX_SPOKEN_CHARS)
        return cleaned;
    const slice = cleaned.slice(0, MAX_SPOKEN_CHARS);
    const stop = Math.max(slice.lastIndexOf('。'), slice.lastIndexOf('！'), slice.lastIndexOf('？'), slice.lastIndexOf('. '), slice.lastIndexOf('! '), slice.lastIndexOf('? '));
    return (stop > 40 ? slice.slice(0, stop + 1) : slice).trim();
}
/** Detect Chinese vs English dominant script for automatic voice selection. */
export function detectCompanionLanguage(text) {
    const cjk = (text.match(/[一-鿿]/gu) ?? []).length;
    const latin = (text.match(/[A-Za-z]/gu) ?? []).length;
    return cjk >= latin || cjk >= 4 ? 'zh' : 'en';
}
function browserAudioContext() {
    if (typeof window === 'undefined')
        return undefined;
    if (typeof window.AudioContext === 'function')
        return window.AudioContext;
    return undefined;
}
/** Create a cancellable speech player with real-time RMS lip-sync for Host audio and boundary beats for browser TTS.
 * @param options - Host TTS callback and reactive UI listeners.
 * @returns Controller exposing play, stop and dispose.
 */
export function createCompanionSpeechPlayer(options) {
    let controller;
    let audio;
    let audioCtx;
    let rafId = 0;
    let beatTimer;
    let disposed = false;
    let generation = 0;
    let utteranceOwner;
    function stopAnim() {
        if (rafId) {
            cancelAnimationFrame(rafId);
            rafId = 0;
        }
        if (beatTimer !== undefined) {
            clearInterval(beatTimer);
            beatTimer = undefined;
        }
        options.onMouth(0);
    }
    function stopInternal() {
        generation += 1;
        controller?.abort();
        controller = undefined;
        if (audio) {
            audio.onended = null;
            audio.onerror = null;
            audio.pause();
            audio.src = '';
            audio = undefined;
        }
        if (audioCtx) {
            void audioCtx.close().catch(() => { });
            audioCtx = undefined;
        }
        if (utteranceOwner) {
            utteranceOwner = undefined;
            try {
                window.speechSynthesis.cancel();
            }
            catch { }
        }
        stopAnim();
        options.onPlaying(false);
    }
    function startFallbackBeat(token) {
        let phase = 0;
        beatTimer = setInterval(() => {
            if (disposed || token !== generation)
                return;
            phase += 1;
            options.onMouth(0.25 + 0.55 * Math.abs(Math.sin(phase * 0.9)));
        }, 95);
    }
    function playHostAudio(mediaType, base64, rate, token) {
        return new Promise((resolve, reject) => {
            if (disposed || token !== generation) {
                resolve();
                return;
            }
            if (typeof Audio === 'undefined') {
                reject(new Error('Audio unavailable'));
                return;
            }
            const element = new Audio(`data:${mediaType};base64,${base64}`);
            element.playbackRate = rate;
            audio = element;
            options.onEngine?.('host');
            options.onPlaying(true);
            const Ctx = browserAudioContext();
            if (Ctx) {
                try {
                    const ctx = new Ctx();
                    audioCtx = ctx;
                    const source = ctx.createMediaElementSource(element);
                    const analyser = ctx.createAnalyser();
                    analyser.fftSize = 256;
                    source.connect(analyser);
                    analyser.connect(ctx.destination);
                    const samples = new Uint8Array(analyser.fftSize);
                    let smoothed = 0;
                    const step = () => {
                        if (disposed || token !== generation)
                            return;
                        analyser.getByteTimeDomainData(samples);
                        let sum = 0;
                        for (let i = 0; i < samples.length; i++) {
                            const centered = (samples[i] - 128) / 128;
                            sum += centered * centered;
                        }
                        const rms = Math.sqrt(sum / samples.length);
                        const target = Math.min(1, Math.max(0, (rms - 0.015) * 6.5));
                        smoothed = smoothed * 0.45 + target * 0.55;
                        options.onMouth(smoothed);
                        rafId = requestAnimationFrame(step);
                    };
                    rafId = requestAnimationFrame(step);
                }
                catch {
                    startFallbackBeat(token);
                }
            }
            else {
                startFallbackBeat(token);
            }
            const finishHostAudio = () => {
                stopAnim();
                if (audio === element)
                    audio = undefined;
                if (audioCtx) {
                    void audioCtx.close().catch(() => { });
                    audioCtx = undefined;
                }
                options.onPlaying(false);
            };
            element.onended = () => {
                if (token === generation)
                    finishHostAudio();
                resolve();
            };
            controller?.signal.addEventListener('abort', () => resolve(), { once: true });
            element.onerror = () => {
                if (token === generation)
                    finishHostAudio();
                reject(new Error('Audio playback failed'));
            };
            void element.play().catch(error => {
                if (token === generation)
                    finishHostAudio();
                reject(error);
            });
        });
    }
    function playBrowserSpeech(text, language, rate, token) {
        return new Promise((resolve, reject) => {
            if (disposed || token !== generation) {
                resolve();
                return;
            }
            if (typeof window === 'undefined' || !('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
                reject(new Error('Browser speech unavailable'));
                return;
            }
            const utterance = new SpeechSynthesisUtterance(text);
            utterance.lang = language === 'en' ? 'en-US' : 'zh-CN';
            utterance.rate = rate;
            const voices = window.speechSynthesis.getVoices?.() ?? [];
            const prefix = language === 'en' ? 'en' : 'zh';
            const matched = voices.find(item => item.lang.toLowerCase().startsWith(prefix));
            if (matched)
                utterance.voice = matched;
            options.onEngine?.('browser');
            options.onPlaying(true);
            startFallbackBeat(token);
            utterance.onboundary = () => {
                if (disposed || token !== generation)
                    return;
                options.onMouth(0.85);
            };
            utterance.onend = () => {
                if (utteranceOwner === utterance)
                    utteranceOwner = undefined;
                if (token === generation) {
                    stopAnim();
                    options.onPlaying(false);
                }
                resolve();
            };
            utterance.onerror = () => {
                if (utteranceOwner === utterance)
                    utteranceOwner = undefined;
                if (token === generation) {
                    stopAnim();
                    options.onPlaying(false);
                }
                reject(new Error('Browser speech failed'));
            };
            controller?.signal.addEventListener('abort', () => resolve(), { once: true });
            utteranceOwner = utterance;
            window.speechSynthesis.speak(utterance);
        });
    }
    return {
        async play(raw, rate) {
            stopInternal();
            if (disposed)
                return;
            const text = cleanForCompanionSpeech(raw);
            if (!text)
                return;
            const language = detectCompanionLanguage(text);
            const token = generation;
            const task = new AbortController();
            controller = task;
            if (options.synthesize) {
                try {
                    const reply = await options.synthesize({ text, language, rate }, task.signal);
                    if (disposed || token !== generation || task.signal.aborted)
                        return;
                    if (reply.mode === 'audio') {
                        await playHostAudio(reply.mediaType, reply.data, rate, token);
                        return;
                    }
                }
                catch {
                    if (disposed || token !== generation || task.signal.aborted)
                        return;
                    // Fall back gracefully to browser speechSynthesis when host TTS is unavailable.
                }
            }
            if (disposed || token !== generation || task.signal.aborted)
                return;
            try {
                await playBrowserSpeech(text, language, rate, token);
            }
            catch (reason) {
                if (disposed || token !== generation)
                    return;
                utteranceOwner = undefined;
                stopAnim();
                options.onPlaying(false);
                options.onError?.(reason instanceof Error ? reason.message : 'Speech unavailable');
            }
        },
        stop() { stopInternal(); },
        dispose() { disposed = true; stopInternal(); },
    };
}
//# sourceMappingURL=speech-player.js.map