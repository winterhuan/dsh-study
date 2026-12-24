/** Shared bounded microphone recorder hook with 6 MiB / 120 s limits and leak-free MediaStream teardown. */
import { useEffect, useRef, useState } from 'react';
import { readRecording } from "./recording.js";
const MAX_RECORDING_BYTES = 6 * 1024 * 1024;
const MAX_RECORDING_SECONDS = 120;
/** Format elapsed seconds as `MM:SS` for recording timers. */
export function formatRecordingClock(seconds) {
    const clamped = Math.max(0, Math.floor(seconds));
    return `${String(Math.floor(clamped / 60)).padStart(2, '0')}:${String(clamped % 60).padStart(2, '0')}`;
}
/** Manage MediaRecorder capture, byte/duration caps, elapsed clock, and teardown on unmount. */
export function useAudioRecorder(options) {
    const [recordingNow, setRecordingNow] = useState(false);
    const [recordingSeconds, setRecordingSeconds] = useState(0);
    const [asking, setAsking] = useState(false);
    const recorder = useRef(undefined);
    const stream = useRef(undefined);
    const timer = useRef(undefined);
    const alive = useRef(true);
    const acquiring = useRef(false);
    const optsRef = useRef(options);
    optsRef.current = options;
    useEffect(() => {
        optsRef.current.onRecordingChange?.(recordingNow);
        if (!recordingNow) {
            setRecordingSeconds(0);
            return;
        }
        const startedAt = Date.now();
        setRecordingSeconds(0);
        const tick = window.setInterval(() => setRecordingSeconds(Math.min(MAX_RECORDING_SECONDS, Math.floor((Date.now() - startedAt) / 1000))), 1000);
        return () => { window.clearInterval(tick); optsRef.current.onRecordingChange?.(false); };
    }, [recordingNow]);
    useEffect(() => {
        alive.current = true;
        return () => {
            alive.current = false;
            clearTimeout(timer.current);
            if (recorder.current?.state === 'recording')
                recorder.current.stop();
            stream.current?.getTracks().forEach(track => track.stop());
        };
    }, [options.resetKey]);
    async function toggleRecord() {
        optsRef.current.onBeforeStart?.();
        if (acquiring.current || optsRef.current.isBlocked?.())
            return;
        if (recorder.current?.state === 'recording') {
            recorder.current.stop();
            return;
        }
        acquiring.current = true;
        setAsking(true);
        try {
            if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined')
                throw new Error('microphone');
            const input = await navigator.mediaDevices.getUserMedia({ audio: true });
            if (!alive.current) {
                input.getTracks().forEach(track => track.stop());
                return;
            }
            stream.current = input;
            const mimeType = ['audio/webm', 'audio/mp4', 'audio/ogg'].find(type => MediaRecorder.isTypeSupported(type));
            const capture = new MediaRecorder(input, mimeType ? { mimeType } : undefined);
            recorder.current = capture;
            const chunks = [];
            let bytes = 0;
            let failed = false;
            capture.ondataavailable = event => {
                bytes += event.data.size;
                if (bytes <= MAX_RECORDING_BYTES)
                    chunks.push(event.data);
                else if (capture.state === 'recording')
                    capture.stop();
            };
            capture.onerror = () => {
                failed = true;
                clearTimeout(timer.current);
                input.getTracks().forEach(track => track.stop());
                if (alive.current) {
                    setRecordingNow(false);
                    optsRef.current.onError('mic');
                }
            };
            capture.onstop = () => {
                clearTimeout(timer.current);
                input.getTracks().forEach(track => track.stop());
                if (!alive.current)
                    return;
                setRecordingNow(false);
                if (failed)
                    return;
                if (bytes > MAX_RECORDING_BYTES) {
                    optsRef.current.onError('file');
                    return;
                }
                if (optsRef.current.lockWhileDecoding) {
                    acquiring.current = true;
                    setAsking(true);
                }
                void readRecording(new Blob(chunks, { type: capture.mimeType }))
                    .then(value => { if (alive.current)
                    optsRef.current.onCaptured(value); })
                    .catch(() => { if (alive.current)
                    optsRef.current.onError('file'); })
                    .finally(() => {
                    if (optsRef.current.lockWhileDecoding) {
                        acquiring.current = false;
                        if (alive.current)
                            setAsking(false);
                    }
                });
            };
            capture.start(1000);
            setRecordingNow(true);
            optsRef.current.onStarted?.();
            timer.current = setTimeout(() => { if (capture.state === 'recording')
                capture.stop(); }, MAX_RECORDING_SECONDS * 1000);
        }
        catch {
            stream.current?.getTracks().forEach(track => track.stop());
            if (alive.current)
                optsRef.current.onError('mic');
        }
        finally {
            acquiring.current = false;
            if (alive.current)
                setAsking(false);
        }
    }
    return {
        recordingNow,
        recordingSeconds,
        asking,
        setAsking,
        alive,
        isActive: () => recorder.current?.state === 'recording' || acquiring.current,
        toggleRecord,
    };
}
//# sourceMappingURL=use-audio-recorder.js.map