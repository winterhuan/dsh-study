import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** Host environment diagnostics for animated explainers and local MP4 video export. */
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { useCallback, useEffect, useRef, useState } from 'react';
import css from './openmaic-settings.module.css';
/** Display browser, FFmpeg, and optional HyperFrames CLI readiness in Study Settings. */
export function VideoSettings({ doctor, t, }) {
    const [report, setReport] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const controllerRef = useRef(null);
    const check = useCallback(async () => {
        if (!doctor)
            return;
        controllerRef.current?.abort();
        const ctrl = new AbortController();
        controllerRef.current = ctrl;
        setLoading(true);
        setError('');
        try {
            const next = await doctor(ctrl.signal);
            if (!ctrl.signal.aborted)
                setReport(next);
        }
        catch (reason) {
            if (!ctrl.signal.aborted)
                setError(reason instanceof Error ? reason.message : t('videoCheckFailed'));
        }
        finally {
            if (controllerRef.current === ctrl) {
                controllerRef.current = null;
                setLoading(false);
            }
        }
    }, [doctor, t]);
    useEffect(() => {
        void check();
        return () => { controllerRef.current?.abort(); };
    }, [check]);
    return (_jsxs("section", { className: css.section, "aria-label": t('videoTitle'), children: [_jsx("h3", { className: css.title, children: t('videoTitle') }), _jsx("p", { className: css.description, children: t('videoHint') }), _jsxs("div", { style: { display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13 }, children: [_jsxs("div", { children: ["\u2022 ", t('videoInlineReady')] }), report && (_jsxs(_Fragment, { children: [_jsxs("div", { children: ["\u2022 ", t('videoBrowser'), ": ", report.browser.available ? `${t('videoReady')} (${report.browser.detail ?? report.browser.path})` : t('videoMissing')] }), _jsxs("div", { children: ["\u2022 ", t('videoFfmpeg'), ": ", report.ffmpeg.available ? `${t('videoReady')} (${report.ffmpeg.path ?? 'ffmpeg'})` : t('videoMissing')] }), _jsxs("div", { children: ["\u2022 ", t('videoHyperframesCli'), ": ", report.hyperframesCli.available ? `${t('videoReady')} (${report.hyperframesCli.path})` : t('videoOptionalMissing')] }), _jsx("div", { style: { fontWeight: 600 }, children: t(report.mp4Ready ? 'videoMp4Ready' : 'videoMp4Unavailable') })] })), error && _jsx("div", { className: css.error, role: "alert", children: error }), doctor && (_jsx("div", { children: _jsx(Button, { type: "button", size: "sm", variant: "outline", disabled: loading, onClick: () => void check(), children: t(loading ? 'videoChecking' : 'videoRecheck') }) }))] })] }));
}
//# sourceMappingURL=video-settings.js.map