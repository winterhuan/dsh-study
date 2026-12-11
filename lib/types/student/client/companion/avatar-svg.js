import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import css from './companion.module.css';
function mouthPath(open, mood, cx, cy) {
    const clamped = Math.max(0, Math.min(1, open));
    if (clamped > 0.14) {
        const rx = 5 + clamped * 4.5;
        const ry = 2.2 + clamped * 6.5;
        return {
            d: `M ${cx - rx} ${cy} Q ${cx} ${cy - ry * 0.55} ${cx + rx} ${cy} Q ${cx} ${cy + ry * 1.45} ${cx - rx} ${cy} Z`,
            fill: true,
            ry,
        };
    }
    if (mood === 'thinking')
        return { d: `M ${cx - 4.5} ${cy + 1.5} Q ${cx} ${cy - 0.5} ${cx + 4.5} ${cy + 1.5}`, fill: false, ry: 0 };
    if (mood === 'celebrating' || mood === 'encouraging')
        return { d: `M ${cx - 7.5} ${cy - 1} Q ${cx} ${cy + 7.5} ${cx + 7.5} ${cy - 1}`, fill: false, ry: 0 };
    return { d: `M ${cx - 6} ${cy} Q ${cx} ${cy + 5} ${cx + 6} ${cy}`, fill: false, ry: 0 };
}
function Eyes({ lx, rx, cy, mood, ink }) {
    if (mood === 'celebrating') {
        return _jsxs("g", { stroke: ink, strokeWidth: "2.4", strokeLinecap: "round", fill: "none", children: [_jsx("path", { d: `M ${lx - 5} ${cy + 1} Q ${lx} ${cy - 5} ${lx + 5} ${cy + 1}` }), _jsx("path", { d: `M ${rx - 5} ${cy + 1} Q ${rx} ${cy - 5} ${rx + 5} ${cy + 1}` })] });
    }
    const dy = mood === 'thinking' ? -1.5 : 0;
    return _jsxs("g", { className: css.blinkGroup, children: [_jsx("circle", { cx: lx, cy: cy + dy, r: "3.4", fill: ink }), _jsx("circle", { cx: rx, cy: cy + dy, r: "3.4", fill: ink }), _jsx("circle", { cx: lx + 1.1, cy: cy + dy - 1.1, r: "1.1", fill: "#ffffff" }), _jsx("circle", { cx: rx + 1.1, cy: cy + dy - 1.1, r: "1.1", fill: "#ffffff" })] });
}
function MoodDecor({ mood }) {
    if (mood === 'thinking') {
        return _jsxs("g", { className: css.floatDecor, fill: "var(--dsw-alias-state-business-primary)", opacity: "0.82", children: [_jsx("circle", { cx: "96", cy: "24", r: "2.6" }), _jsx("circle", { cx: "104", cy: "17", r: "3.8" }), _jsx("circle", { cx: "113", cy: "11", r: "5" })] });
    }
    if (mood === 'listening') {
        return _jsxs("g", { className: css.waveDecor, stroke: "var(--dsw-alias-state-business-primary)", strokeWidth: "2.2", strokeLinecap: "round", fill: "none", children: [_jsx("path", { d: "M 98 46 Q 105 56 98 66" }), _jsx("path", { d: "M 105 40 Q 115 56 105 72", opacity: "0.65" })] });
    }
    if (mood === 'celebrating' || mood === 'encouraging') {
        return _jsxs("g", { className: css.floatDecor, fill: "#f2b84b", children: [_jsx("path", { d: "M 104 14 l 2.4 5.2 5.4.8-4 3.8 1 5.4-4.8-2.6-4.8 2.6 1-5.4-4-3.8 5.4-.8 Z" }), _jsx("circle", { cx: "20", cy: "24", r: "3", fill: "#70b79e" }), _jsx("circle", { cx: "111", cy: "40", r: "2.4", fill: "#e6927c" })] });
    }
    return null;
}
function TeacherAvatar({ mood, mouthOpen }) {
    const mouth = mouthPath(mouthOpen, mood, 60, 74);
    return _jsxs(_Fragment, { children: [_jsx("circle", { cx: "60", cy: "62", r: "52", fill: "color-mix(in srgb, var(--dsw-alias-state-business-primary) 12%, var(--dsw-alias-bg-layer-2))" }), _jsx("path", { d: "M 24 114 C 26 92 42 86 60 86 C 78 86 94 92 96 114 Z", fill: "#4f7cac" }), _jsx("path", { d: "M 48 87 L 60 98 L 72 87 L 68 114 L 52 114 Z", fill: "#f7f4ec" }), _jsx("path", { d: "M 55 93 L 60 99 L 65 93 L 60 105 Z", fill: "#e07a5f" }), _jsx("path", { d: "M 27 56 C 25 32 41 18 60 18 C 79 18 95 32 93 56 C 94 74 90 85 84 90 L 36 90 C 30 85 26 74 27 56 Z", fill: "#4a372f" }), _jsx("rect", { x: "53", y: "79", width: "14", height: "12", rx: "6", fill: "#f7d6bc" }), _jsx("ellipse", { cx: "60", cy: "58", rx: "26", ry: "27", fill: "#fce1cb" }), _jsx("path", { d: "M 33 52 C 35 30 50 22 60 22 C 74 22 86 32 87 52 C 80 42 71 39 60 40 C 50 41 41 44 33 52 Z", fill: "#4a372f" }), _jsx("ellipse", { cx: "43", cy: "66", rx: "4.5", ry: "2.6", fill: "#ea9b8a", opacity: "0.55" }), _jsx("ellipse", { cx: "77", cy: "66", rx: "4.5", ry: "2.6", fill: "#ea9b8a", opacity: "0.55" }), _jsxs("g", { stroke: "#5b4a42", strokeWidth: "1.8", fill: "rgba(255,255,255,0.22)", children: [_jsx("circle", { cx: "48", cy: "58", r: "8.5" }), _jsx("circle", { cx: "72", cy: "58", r: "8.5" }), _jsx("path", { d: "M 56.5 58 H 63.5", fill: "none" })] }), _jsxs("g", { stroke: "#4a372f", strokeWidth: "1.9", strokeLinecap: "round", fill: "none", children: [_jsx("path", { d: mood === 'thinking' ? 'M 42 46 Q 48 43 54 46' : 'M 42 47 Q 48 45 54 47' }), _jsx("path", { d: mood === 'thinking' ? 'M 66 44 Q 72 41 78 45' : 'M 66 47 Q 72 45 78 47' })] }), _jsx(Eyes, { lx: 48, rx: 72, cy: 58, mood: mood, ink: "#3b2f2a" }), mouth.fill ? _jsx("path", { d: mouth.d, fill: "#c85c5c", stroke: "#8a3d3d", strokeWidth: "1.4" }) : _jsx("path", { d: mouth.d, fill: "none", stroke: "#8a3d3d", strokeWidth: "2.1", strokeLinecap: "round" })] });
}
function OtterAvatar({ mood, mouthOpen }) {
    const mouth = mouthPath(mouthOpen, mood, 60, 74);
    return _jsxs(_Fragment, { children: [_jsx("circle", { cx: "60", cy: "62", r: "52", fill: "color-mix(in srgb, #68b0ab 18%, var(--dsw-alias-bg-layer-2))" }), _jsx("ellipse", { cx: "60", cy: "103", rx: "31", ry: "20", fill: "#a8744e" }), _jsx("ellipse", { cx: "60", cy: "105", rx: "19", ry: "14", fill: "#ecd2b0" }), _jsx("circle", { cx: "34", cy: "39", r: "9.5", fill: "#8f5f3f" }), _jsx("circle", { cx: "86", cy: "39", r: "9.5", fill: "#8f5f3f" }), _jsx("circle", { cx: "34", cy: "39", r: "5", fill: "#d9b28c" }), _jsx("circle", { cx: "86", cy: "39", r: "5", fill: "#d9b28c" }), _jsx("ellipse", { cx: "60", cy: "59", rx: "31", ry: "26", fill: "#b98459" }), _jsx("path", { d: "M 35 61 Q 47 50 60 59 Q 73 50 85 61 C 84 77 73 84 60 84 C 47 84 36 77 35 61 Z", fill: "#f6e3c6" }), _jsx("ellipse", { cx: "60", cy: "64.5", rx: "4.8", ry: "3.4", fill: "#463a33" }), _jsx("ellipse", { cx: "40", cy: "67", rx: "4.5", ry: "2.6", fill: "#db9c82", opacity: "0.65" }), _jsx("ellipse", { cx: "80", cy: "67", rx: "4.5", ry: "2.6", fill: "#db9c82", opacity: "0.65" }), _jsxs("g", { stroke: "#805e4b", strokeWidth: "1.3", strokeLinecap: "round", opacity: "0.7", children: [_jsx("path", { d: "M 32 66 L 23 64 M 33 70 L 24 72" }), _jsx("path", { d: "M 88 66 L 97 64 M 87 70 L 96 72" })] }), _jsx(Eyes, { lx: 47, rx: 73, cy: 56, mood: mood, ink: "#3c312b" }), mouth.fill ? _jsx("path", { d: mouth.d, fill: "#c45c5c", stroke: "#6d4739", strokeWidth: "1.4" }) : _jsx("path", { d: mouth.d, fill: "none", stroke: "#6d4739", strokeWidth: "2.1", strokeLinecap: "round" }), _jsx("path", { d: "M 52 103 Q 60 93 68 103 Q 60 112 52 103 Z", fill: "#f0b9a3", stroke: "#c88d7a", strokeWidth: "1.3" })] });
}
function FoxAvatar({ mood, mouthOpen }) {
    const mouth = mouthPath(mouthOpen, mood, 60, 75);
    return _jsxs(_Fragment, { children: [_jsx("circle", { cx: "60", cy: "62", r: "52", fill: "color-mix(in srgb, #7ea86e 18%, var(--dsw-alias-bg-layer-2))" }), _jsx("path", { d: "M 29 114 C 33 90 45 86 60 86 C 75 86 87 90 91 114 Z", fill: "#cf8a52" }), _jsx("path", { d: "M 48 89 L 60 114 L 72 89 Z", fill: "#f7ebd4" }), _jsx("path", { d: "M 33 50 L 27 21 L 51 37 Z", fill: "#cf8a52" }), _jsx("path", { d: "M 87 50 L 93 21 L 69 37 Z", fill: "#cf8a52" }), _jsx("path", { d: "M 35 45 L 32 28 L 46 38 Z", fill: "#f2cbb0" }), _jsx("path", { d: "M 85 45 L 88 28 L 74 38 Z", fill: "#f2cbb0" }), _jsx("path", { d: "M 30 57 C 30 39 43 32 60 32 C 77 32 90 39 90 57 C 90 74 75 86 60 86 C 45 86 30 74 30 57 Z", fill: "#d9945b" }), _jsx("path", { d: "M 32 61 Q 46 58 60 72 Q 74 58 88 61 C 86 75 74 86 60 86 C 46 86 34 75 32 61 Z", fill: "#f7ebd4" }), _jsx("ellipse", { cx: "60", cy: "66.5", rx: "4.2", ry: "3", fill: "#4e3c30" }), _jsx(Eyes, { lx: 46, rx: 74, cy: 56, mood: mood, ink: "#45362c" }), mouth.fill ? _jsx("path", { d: mouth.d, fill: "#c45c5c", stroke: "#6c4b39", strokeWidth: "1.4" }) : _jsx("path", { d: mouth.d, fill: "none", stroke: "#6c4b39", strokeWidth: "2", strokeLinecap: "round" })] });
}
function AstronautAvatar({ mood, mouthOpen }) {
    const mouth = mouthPath(mouthOpen, mood, 60, 73);
    return _jsxs(_Fragment, { children: [_jsx("circle", { cx: "60", cy: "62", r: "52", fill: "color-mix(in srgb, #6e6ba8 18%, var(--dsw-alias-bg-layer-2))" }), _jsx("line", { x1: "60", y1: "22", x2: "60", y2: "12", stroke: "#9aa0c4", strokeWidth: "2.4", strokeLinecap: "round" }), _jsx("circle", { cx: "60", cy: "10", r: "3.6", fill: mood === 'thinking' || mood === 'speaking' ? '#f5b841' : '#8cb8d6' }), _jsx("path", { d: "M 24 114 C 26 91 42 86 60 86 C 78 86 94 91 96 114 Z", fill: "#ece8df", stroke: "#b9b5c9", strokeWidth: "1.8" }), _jsx("rect", { x: "49", y: "96", width: "22", height: "12", rx: "4", fill: "#8faec4" }), _jsx("circle", { cx: "55", cy: "102", r: "2.2", fill: "#f4d58d" }), _jsx("circle", { cx: "64", cy: "102", r: "2.2", fill: "#e07a5f" }), _jsx("circle", { cx: "60", cy: "57", r: "34", fill: "#f3efe6", stroke: "#b9b5c9", strokeWidth: "2" }), _jsx("ellipse", { cx: "60", cy: "59", rx: "25", ry: "22", fill: "#2d3a54" }), _jsx("ellipse", { cx: "60", cy: "61", rx: "20", ry: "17", fill: "#fce1cb" }), _jsx("path", { d: "M 41 55 C 44 43 53 41 60 41 C 69 41 76 45 79 55 C 72 49 66 48 60 48 C 53 48 47 50 41 55 Z", fill: "#4f4359" }), _jsx("ellipse", { cx: "47", cy: "66", rx: "3.6", ry: "2.1", fill: "#ea9b8a", opacity: "0.6" }), _jsx("ellipse", { cx: "73", cy: "66", rx: "3.6", ry: "2.1", fill: "#ea9b8a", opacity: "0.6" }), _jsx(Eyes, { lx: 51, rx: 69, cy: 59, mood: mood, ink: "#312b38" }), mouth.fill ? _jsx("path", { d: mouth.d, fill: "#c85c5c", stroke: "#7d3b3b", strokeWidth: "1.3" }) : _jsx("path", { d: mouth.d, fill: "none", stroke: "#7d3b3b", strokeWidth: "2", strokeLinecap: "round" }), _jsx("path", { d: "M 40 48 Q 46 40 55 41", fill: "none", stroke: "#ffffff", strokeWidth: "2.4", strokeLinecap: "round", opacity: "0.5" })] });
}
const personas = {
    teacher: TeacherAvatar,
    otter: OtterAvatar,
    fox: FoxAvatar,
    astronaut: AstronautAvatar,
};
/** Default layered SVG avatar renderer implementing the AvatarRenderer contract.
 * @param props - Active persona, emotional state, live mouth openness and accessibility label.
 * @returns Animated inline SVG figure.
 */
export function SvgCompanionAvatar({ character, mood, mouthOpen, speaking, label }) {
    const Persona = personas[character];
    return _jsx("svg", { className: css.avatarSvg + (speaking ? ' ' + css.avatarSpeaking : ''), viewBox: "0 0 120 120", role: "img", "aria-label": label, "data-companion-character": character, "data-companion-mood": mood, children: _jsxs("g", { className: css.breatheGroup, children: [_jsx(Persona, { mood: mood, mouthOpen: mouthOpen }), _jsx(MoodDecor, { mood: mood })] }) });
}
//# sourceMappingURL=avatar-svg.js.map