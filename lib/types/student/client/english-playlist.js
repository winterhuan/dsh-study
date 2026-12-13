import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** Casual listening is deliberately separate from learning evidence. */
import { useEffect, useRef, useState } from 'react';
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client';
import css from './knowledge/library.module.css';
/** Sequential/looping textbook audio player; casual listening stays separate from learning evidence. */
export function EnglishPlaylist({ recordings, loadAudio, t, titleKey = 'playlistTitle', disclaimerKey = 'playlistDisclaimer' }) {
    const [selected, setSelected] = useState(() => recordings.map(item => item.id));
    const [loop, setLoop] = useState(false), [speed, setSpeed] = useState(1), [minutes, setMinutes] = useState(0);
    const [current, setCurrent] = useState(''), [playing, setPlaying] = useState(false), [loading, setLoading] = useState(false), [error, setError] = useState(false);
    const player = useRef(null), request = useRef(undefined);
    const continuing = useRef(false);
    const tracks = recordings.filter(item => selected.includes(item.id));
    const trackKey = tracks.map(item => item.id + ':' + item.sha256).join(',');
    const rate = useRef(speed);
    rate.current = speed;
    function pause() {
        continuing.current = false;
        request.current?.abort();
        request.current = undefined;
        player.current?.pause();
        setPlaying(false);
        setLoading(false);
    }
    function stop() {
        continuing.current = false;
        request.current?.abort();
        request.current = undefined;
        if (player.current) {
            player.current.pause();
            player.current.currentTime = 0;
            player.current.removeAttribute('src');
        }
        setCurrent('');
        setPlaying(false);
        setLoading(false);
    }
    useEffect(() => {
        const audio = player.current;
        return () => { continuing.current = false; request.current?.abort(); audio?.pause(); if (audio) {
            audio.removeAttribute('src');
            audio.load();
        } };
    }, []);
    const currentKey = recordings.map(item => item.id).join(',');
    useEffect(() => { setSelected(previous => { const next = previous.filter(id => recordings.some(item => item.id === id)); return next.length ? next : recordings.map(item => item.id); }); }, [currentKey]);
    useEffect(() => { stop(); setCurrent(''); }, [trackKey]);
    useEffect(() => { if (player.current)
        player.current.playbackRate = speed; }, [speed]);
    useEffect(() => {
        if (!minutes)
            return;
        const timer = window.setTimeout(() => { stop(); setMinutes(0); }, minutes * 60_000);
        return () => window.clearTimeout(timer);
    }, [minutes]);
    async function play(recording) {
        stop();
        const controller = new AbortController();
        request.current = controller;
        continuing.current = true;
        setCurrent(recording.id);
        setLoading(true);
        setError(false);
        try {
            const bytes = await loadAudio(recording, controller.signal);
            if (controller.signal.aborted || !player.current)
                return;
            const audio = player.current;
            audio.src = 'data:' + bytes.mediaType + ';base64,' + bytes.data;
            audio.playbackRate = rate.current;
            await audio.play();
            if (!controller.signal.aborted)
                setPlaying(true);
            else
                audio.pause();
        }
        catch {
            if (!controller.signal.aborted) {
                setError(true);
                stop();
            }
        }
        finally {
            if (!controller.signal.aborted)
                setLoading(false);
        }
    }
    async function resume() {
        const audio = player.current;
        if (!audio?.getAttribute('src') || !current) {
            const recording = tracks.find(item => item.id === current) ?? tracks[0];
            if (recording)
                await play(recording);
            return;
        }
        const controller = new AbortController();
        request.current = controller;
        continuing.current = true;
        setLoading(true);
        setError(false);
        try {
            await audio.play();
            if (!controller.signal.aborted)
                setPlaying(true);
            else
                audio.pause();
        }
        catch {
            if (!controller.signal.aborted) {
                setError(true);
                stop();
            }
        }
        finally {
            if (!controller.signal.aborted)
                setLoading(false);
        }
    }
    function next() {
        if (!continuing.current)
            return;
        const at = tracks.findIndex(item => item.id === current);
        const recording = tracks[at + 1] ?? (loop ? tracks[0] : undefined);
        if (recording)
            void play(recording);
        else
            stop();
    }
    return _jsxs("section", { className: css.playlist, "aria-label": t(titleKey), children: [_jsx("p", { className: css.note, children: t(disclaimerKey) }), _jsxs("div", { className: css.playlistTracks, children: [_jsx("div", { className: css.audioControls, children: _jsx(Button, { size: "sm", variant: "outline", onClick: () => setSelected(recordings.map(item => item.id)), children: t('playlistSelectAll') }) }), recordings.map(item => _jsxs("label", { className: css.playlistTrack, children: [_jsx("input", { type: "checkbox", checked: selected.includes(item.id), onChange: event => setSelected(previous => event.target.checked ? [...previous, item.id] : previous.filter(id => id !== item.id)) }), _jsx("span", { children: item.title })] }, item.id))] }), _jsxs("div", { className: css.audioControls, children: [_jsxs("label", { children: [t('playlistMode'), _jsxs("select", { value: loop ? 'loop' : 'order', onChange: event => setLoop(event.target.value === 'loop'), children: [_jsx("option", { value: "order", children: t('playlistOrder') }), _jsx("option", { value: "loop", children: t('playlistLoop') })] })] }), _jsxs("label", { children: [t('audioSpeed'), _jsx("select", { value: speed, onChange: event => setSpeed(Number(event.target.value)), children: [0.75, 1, 1.25].map(value => _jsxs("option", { value: value, children: [value === 1 ? '1.0' : value, "\u00D7"] }, value)) })] }), _jsxs("label", { children: [t('playlistTimer'), _jsxs("select", { value: minutes, onChange: event => setMinutes(Number(event.target.value)), children: [_jsx("option", { value: 0, children: t('playlistTimerOff') }), [10, 15, 20].map(value => _jsx("option", { value: value, children: t('playlistMinutes').replace('{n}', String(value)) }, value))] })] }), _jsx(Button, { size: "sm", variant: "primary", disabled: !tracks.length, onClick: () => { if (playing || loading)
                            pause();
                        else
                            void resume(); }, children: t(playing || loading ? 'playlistPause' : 'playlistPlay') }), _jsx(Button, { size: "sm", variant: "outline", onClick: stop, children: t('playlistStop') })] }), current && _jsx("p", { className: css.note, role: "status", children: recordings.find(item => item.id === current)?.title }), _jsx("audio", { ref: player, "aria-label": t(titleKey), onEnded: next, onError: () => { stop(); setError(true); } }), error && _jsx("p", { role: "alert", children: t('audioPlaybackFailed') })] });
}
//# sourceMappingURL=english-playlist.js.map