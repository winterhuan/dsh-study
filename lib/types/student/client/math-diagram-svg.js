import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
function ClockSvg({ diagram }) {
    const cx = 84, cy = 84, r = 68;
    const minuteAngle = (diagram.minute * 6 - 90) * Math.PI / 180;
    const hourAngle = (((diagram.hour % 12) + diagram.minute / 60) * 30 - 90) * Math.PI / 180;
    const ticks = Array.from({ length: 60 }, (_, i) => {
        const a = (i * 6 - 90) * Math.PI / 180;
        const major = i % 5 === 0;
        const r1 = major ? r - 9 : r - 4;
        return _jsx("line", { x1: cx + Math.cos(a) * r1, y1: cy + Math.sin(a) * r1, x2: cx + Math.cos(a) * r, y2: cy + Math.sin(a) * r, stroke: "currentColor", strokeWidth: major ? 2 : 1, opacity: major ? 0.9 : 0.45 }, i);
    });
    const nums = diagram.showNumbers ? Array.from({ length: 12 }, (_, idx) => {
        const n = idx + 1;
        const a = (n * 30 - 90) * Math.PI / 180;
        return _jsx("text", { x: cx + Math.cos(a) * (r - 20), y: cy + Math.sin(a) * (r - 20) + 4, textAnchor: "middle", fontSize: "11", fill: "currentColor", children: n }, n);
    }) : null;
    return _jsxs("svg", { viewBox: "0 0 168 168", width: "168", height: "168", role: "img", "aria-label": diagram.caption || `钟面 ${diagram.hour}:${String(diagram.minute).padStart(2, '0')}`, "data-math-diagram": "clock", children: [_jsx("circle", { cx: cx, cy: cy, r: r, fill: "none", stroke: "currentColor", strokeWidth: "2" }), ticks, nums, _jsx("line", { x1: cx, y1: cy, x2: cx + Math.cos(hourAngle) * 34, y2: cy + Math.sin(hourAngle) * 34, stroke: "currentColor", strokeWidth: "3.5", strokeLinecap: "round" }), _jsx("line", { x1: cx, y1: cy, x2: cx + Math.cos(minuteAngle) * 52, y2: cy + Math.sin(minuteAngle) * 52, stroke: "currentColor", strokeWidth: "2", strokeLinecap: "round" }), _jsx("circle", { cx: cx, cy: cy, r: "3.5", fill: "currentColor" })] });
}
function NumberLineSvg({ diagram }) {
    const width = 360, height = 86, pad = 26, y = 56;
    const span = diagram.max - diagram.min;
    const xOf = (v) => pad + ((v - diagram.min) / span) * (width - pad * 2);
    const tickCount = Math.floor(span / diagram.step);
    const ticks = Array.from({ length: tickCount + 1 }, (_, i) => Number((diagram.min + i * diagram.step).toFixed(6)));
    return _jsxs("svg", { viewBox: `0 0 ${width} ${height}`, style: { width: '100%', maxWidth: 360, height: 'auto' }, role: "img", "aria-label": diagram.caption || '数轴', "data-math-diagram": "number-line", children: [_jsx("line", { x1: pad - 8, y1: y, x2: width - pad + 10, y2: y, stroke: "currentColor", strokeWidth: "1.8" }), _jsx("polygon", { points: `${width - pad + 14},${y} ${width - pad + 6},${y - 4} ${width - pad + 6},${y + 4}`, fill: "currentColor" }), ticks.map((val, idx) => {
                const x = xOf(val);
                return _jsxs("g", { children: [_jsx("line", { x1: x, y1: y - 5, x2: x, y2: y + 5, stroke: "currentColor", strokeWidth: "1.4" }), _jsx("text", { x: x, y: y + 18, textAnchor: "middle", fontSize: "10", fill: "currentColor", children: val })] }, idx);
            }), diagram.marks.map((m, idx) => _jsx("circle", { cx: xOf(m), cy: y, r: "4", fill: "#2563eb", stroke: "currentColor", strokeWidth: "1" }, idx)), diagram.hops.map((hop, idx) => {
                const x1 = xOf(hop.from), x2 = xOf(hop.to), mid = (x1 + x2) / 2, arcY = 18;
                return _jsxs("g", { children: [_jsx("path", { d: `M ${x1} ${y - 6} Q ${mid} ${arcY} ${x2} ${y - 6}`, fill: "none", stroke: "#2563eb", strokeWidth: "1.6", strokeDasharray: "3 2" }), hop.label && _jsx("text", { x: mid, y: arcY + 4, textAnchor: "middle", fontSize: "10", fill: "#2563eb", children: hop.label })] }, idx);
            })] });
}
function GridShapeSvg({ diagram }) {
    const cell = 24, pad = 12;
    const w = diagram.cols * cell + pad * 2, h = diagram.rows * cell + pad * 2 + 16;
    const filled = new Set(diagram.cells.map(([r, c]) => `${r}:${c}`));
    return _jsxs("svg", { viewBox: `0 0 ${w} ${h}`, style: { width: '100%', maxWidth: Math.min(340, w), height: 'auto' }, role: "img", "aria-label": diagram.caption || '方格图形', "data-math-diagram": "grid-shape", children: [Array.from({ length: diagram.rows }, (_, r) => Array.from({ length: diagram.cols }, (_, c) => (_jsx("rect", { x: pad + c * cell, y: pad + r * cell, width: cell, height: cell, fill: filled.has(`${r}:${c}`) ? 'rgba(59, 130, 246, 0.35)' : 'none', stroke: "currentColor", strokeWidth: filled.has(`${r}:${c}`) ? 1.4 : 0.7, opacity: filled.has(`${r}:${c}`) ? 1 : 0.45 }, `${r}:${c}`)))), _jsxs("text", { x: pad, y: h - 4, fontSize: "10", fill: "currentColor", children: ["\u6BCF\u683C\u8FB9\u957F\uFF1A", diagram.unitLabel] })] });
}
function LabeledShapeSvg({ diagram }) {
    const { shape, labels } = diagram;
    const pts = shape === 'square'
        ? '65,24 175,24 175,134 65,134'
        : shape === 'triangle'
            ? '120,24 205,134 35,134'
            : shape === 'trapezoid'
                ? '75,28 165,28 205,134 35,134'
                : shape === 'parallelogram'
                    ? '70,28 205,28 170,134 35,134'
                    : '40,30 200,30 200,130 40,130';
    const showHeight = !!labels.height && shape !== 'rect' && shape !== 'square';
    return _jsxs("svg", { viewBox: "0 0 240 160", width: "240", height: "160", role: "img", "aria-label": diagram.caption || shape, "data-math-diagram": "labeled-shape", children: [_jsx("polygon", { points: pts, fill: "rgba(59, 130, 246, 0.1)", stroke: "currentColor", strokeWidth: "2" }), showHeight && _jsx("line", { x1: "120", y1: "28", x2: "120", y2: "134", stroke: "currentColor", strokeWidth: "1.2", strokeDasharray: "4 3" }), labels.top && _jsx("text", { x: "120", y: "18", textAnchor: "middle", fontSize: "11", fill: "currentColor", children: labels.top }), labels.bottom && _jsx("text", { x: "120", y: "150", textAnchor: "middle", fontSize: "11", fill: "currentColor", children: labels.bottom }), labels.left && _jsx("text", { x: "26", y: "84", textAnchor: "end", fontSize: "11", fill: "currentColor", children: labels.left }), labels.right && _jsx("text", { x: "210", y: "84", textAnchor: "start", fontSize: "11", fill: "currentColor", children: labels.right }), labels.height && _jsx("text", { x: "126", y: "84", textAnchor: "start", fontSize: "11", fill: "currentColor", children: labels.height })] });
}
function BarModelSvg({ diagram }) {
    const labelW = 58, barMaxW = 240, rowH = 34, pad = 12;
    const maxRowTotal = Math.max(1, ...diagram.rows.map(row => row.segments.reduce((sum, s) => sum + s.value, 0)));
    const w = labelW + barMaxW + (diagram.totalLabel ? 64 : 16);
    const h = diagram.rows.length * rowH + pad * 2;
    return _jsxs("svg", { viewBox: `0 0 ${w} ${h}`, style: { width: '100%', maxWidth: w, height: 'auto' }, role: "img", "aria-label": diagram.caption || '线段图', "data-math-diagram": "bar-model", children: [diagram.rows.map((row, rIdx) => {
                const y = pad + rIdx * rowH;
                let x = labelW;
                return _jsxs("g", { children: [_jsx("text", { x: labelW - 6, y: y + 16, textAnchor: "end", fontSize: "11", fill: "currentColor", children: row.label }), row.segments.map((seg, sIdx) => {
                            const sw = Math.max(28, (seg.value / maxRowTotal) * barMaxW);
                            const rect = _jsxs("g", { children: [_jsx("rect", { x: x, y: y + 2, width: sw, height: 22, fill: seg.unknown ? 'rgba(245, 158, 11, 0.22)' : 'rgba(59, 130, 246, 0.14)', stroke: "currentColor", strokeWidth: "1.4", strokeDasharray: seg.unknown ? '4 2' : undefined }), _jsx("text", { x: x + sw / 2, y: y + 17, textAnchor: "middle", fontSize: "10.5", fill: "currentColor", children: seg.text || (seg.unknown ? '?' : '') })] }, sIdx);
                            x += sw;
                            return rect;
                        })] }, rIdx);
            }), diagram.totalLabel && _jsxs("g", { children: [_jsx("path", { d: `M ${labelW + barMaxW + 8} ${pad + 4} Q ${labelW + barMaxW + 18} ${h / 2} ${labelW + barMaxW + 8} ${h - pad - 4}`, fill: "none", stroke: "currentColor", strokeWidth: "1.4" }), _jsx("text", { x: labelW + barMaxW + 20, y: h / 2 + 4, fontSize: "11", fill: "currentColor", children: diagram.totalLabel })] })] });
}
function BarChartSvg({ diagram }) {
    const w = 340, h = 175, left = 38, bottom = 144, top = 26, plotH = bottom - top, plotW = w - left - 18;
    const maxVal = Math.max(1, ...diagram.items.map(i => i.value));
    const slot = plotW / diagram.items.length;
    const barW = Math.min(34, slot * 0.56);
    return _jsxs("svg", { viewBox: `0 0 ${w} ${h}`, style: { width: '100%', maxWidth: w, height: 'auto' }, role: "img", "aria-label": diagram.title || diagram.caption || '条形统计图', "data-math-diagram": "bar-chart", children: [diagram.title && _jsx("text", { x: w / 2, y: "15", textAnchor: "middle", fontSize: "11.5", fontWeight: "600", fill: "currentColor", children: diagram.title }), _jsx("line", { x1: left, y1: top, x2: left, y2: bottom, stroke: "currentColor", strokeWidth: "1.4" }), _jsx("line", { x1: left, y1: bottom, x2: w - 12, y2: bottom, stroke: "currentColor", strokeWidth: "1.4" }), diagram.yLabel && _jsx("text", { x: left - 4, y: top - 6, textAnchor: "end", fontSize: "9.5", fill: "currentColor", children: diagram.yLabel }), diagram.items.map((item, idx) => {
                const bh = (item.value / maxVal) * (plotH - 12);
                const x = left + idx * slot + (slot - barW) / 2;
                const y = bottom - bh;
                return _jsxs("g", { children: [_jsx("rect", { x: x, y: y, width: barW, height: bh, fill: "rgba(59, 130, 246, 0.35)", stroke: "currentColor", strokeWidth: "1.2" }), _jsx("text", { x: x + barW / 2, y: y - 4, textAnchor: "middle", fontSize: "10", fill: "currentColor", children: item.value }), _jsx("text", { x: x + barW / 2, y: bottom + 14, textAnchor: "middle", fontSize: "10", fill: "currentColor", children: item.label })] }, idx);
            })] });
}
/** Render one validated deterministic primary-math diagram as crisp inline SVG. */
export function MathDiagramSvg({ diagram }) {
    return _jsxs("figure", { style: { margin: '6px 0', display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 4 }, children: [diagram.kind === 'clock' && _jsx(ClockSvg, { diagram: diagram }), diagram.kind === 'number-line' && _jsx(NumberLineSvg, { diagram: diagram }), diagram.kind === 'grid-shape' && _jsx(GridShapeSvg, { diagram: diagram }), diagram.kind === 'labeled-shape' && _jsx(LabeledShapeSvg, { diagram: diagram }), diagram.kind === 'bar-model' && _jsx(BarModelSvg, { diagram: diagram }), diagram.kind === 'bar-chart' && _jsx(BarChartSvg, { diagram: diagram }), diagram.caption && _jsx("figcaption", { style: { fontSize: 11, opacity: 0.78 }, children: diagram.caption })] });
}
//# sourceMappingURL=math-diagram-svg.js.map