import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useId, useLayoutEffect, useRef, useState } from 'react';
import css from './graph.module.css';
export function relationName(link, zh) {
    if (link.type === 'related')
        return zh ? '相关知识' : 'Related';
    if (link.type === 'requires')
        return link.incoming ? (zh ? '后续知识' : 'Depends on this') : (zh ? '前置知识' : 'Prerequisite');
    return link.incoming ? (zh ? '下位类别' : 'Subtype') : (zh ? '上位类别' : 'Parent category');
}
export function adjacency(edges) {
    const links = new Map();
    function add(from, link) {
        const list = links.get(from) ?? [];
        list.push(link);
        links.set(from, list);
    }
    for (const { from, to, type } of edges) {
        add(from, { id: to, type, incoming: false });
        add(to, { id: from, type, incoming: true });
    }
    return links;
}
/** One breadth-first layer per hop in the chosen direction, including shared prerequisites only once. */
export function chain(links, start, type, incoming) {
    const levels = new Map([[start, 0]]);
    for (const [id, level] of levels) {
        for (const link of links.get(id) ?? []) {
            if (link.type === type && link.incoming === incoming && !levels.has(link.id))
                levels.set(link.id, level + 1);
        }
    }
    levels.delete(start);
    return levels;
}
const dx = 206, dy = 104, width = 166, height = 84;
function layout({ id, links, zh }, mode) {
    const columns = new Map([[0, [id]]]);
    const labels = new Map([[id, [zh ? '当前知识点' : 'Selected']]]);
    function add(target, level, label) {
        const previous = labels.get(target);
        if (previous) {
            previous.push(label);
            return;
        }
        labels.set(target, [label]);
        const column = columns.get(level) ?? [];
        column.push(target);
        columns.set(level, column);
    }
    if (mode === 'all' || mode === 'related') {
        for (const link of links.get(id) ?? []) {
            if (mode === 'related' && link.type !== mode)
                continue;
            const left = link.type === 'related' ? (columns.get(-1)?.length ?? 0) < (columns.get(1)?.length ?? 0) : link.incoming;
            add(link.id, left ? -1 : 1, relationName(link, zh));
        }
    }
    else {
        for (const incoming of [true, false]) {
            for (const [target, depth] of chain(links, id, mode, incoming)) {
                add(target, incoming ? -depth : depth, `${relationName({ type: mode, incoming }, zh)} · ${depth}`);
            }
        }
    }
    const min = Math.min(...columns.keys()), max = Math.max(...columns.keys());
    const rows = Math.max(...[...columns.values()].map(c => c.length));
    const positions = new Map();
    for (const [level, ids] of columns) {
        ids.forEach((target, i) => positions.set(target, {
            x: (level - min) * dx + 12, y: ((rows - ids.length) / 2 + i) * dy + 10, label: labels.get(target).join(' · '),
        }));
    }
    return { positions, w: (max - min) * dx + width + 24, h: rows * dy };
}
export function GraphMap(props) {
    const { id, nodes, edges, zh, open } = props;
    const [mode, setMode] = useState('all');
    const arrow = useId();
    const scroller = useRef(null);
    const { positions, w, h } = layout(props, mode);
    const center = positions.get(id);
    useLayoutEffect(() => {
        const el = scroller.current;
        if (!el)
            return;
        el.scrollLeft = center.x + (width - el.clientWidth) / 2;
        el.scrollTop = center.y + (height - el.clientHeight) / 2;
    }, [id, mode, center.x, center.y]);
    const modes = { all: zh ? '邻接' : 'Neighbors', requires: zh ? '前置链' : 'Prerequisites', is_a: zh ? '类别层级' : 'Categories', related: zh ? '相关' : 'Related' };
    return _jsxs("section", { className: css.stack, children: [_jsx("div", { className: css.tabs, role: "group", "aria-label": zh ? '图谱关系' : 'Graph relationships', children: ['all', 'requires', 'is_a', 'related'].map(key => _jsx("button", { type: "button", "aria-pressed": mode === key, onClick: () => setMode(key), children: modes[key] }, key)) }), _jsx("div", { className: css.map, ref: scroller, role: "region", "aria-label": zh ? '知识图谱' : 'Knowledge graph', tabIndex: 0, children: _jsxs("div", { className: css.canvas, style: { width: w, height: h }, children: [_jsxs("svg", { "aria-hidden": "true", width: w, height: h, children: [_jsx("defs", { children: _jsx("marker", { id: arrow, markerWidth: "7", markerHeight: "7", refX: "6", refY: "3", orient: "auto", children: _jsx("path", { d: "M0 0L6 3L0 6Z", fill: "currentColor" }) }) }), edges.map(({ from, to, type }) => {
                                    if (mode === 'all' || mode === 'related') {
                                        if (from !== id && to !== id)
                                            return null;
                                    }
                                    if (mode !== 'all' && type !== mode)
                                        return null;
                                    const a = positions.get(from), b = positions.get(to);
                                    if (!a || !b)
                                        return null;
                                    const x1 = a.x + (a.x <= b.x ? width : 0), x2 = b.x + (a.x >= b.x ? width : 0);
                                    const y1 = a.y + height / 2, y2 = b.y + height / 2;
                                    const control = a.x === b.x ? x1 + 22 : (x1 + x2) / 2;
                                    return _jsx("path", { d: `M${x1} ${y1}C${control} ${y1},${control} ${y2},${x2} ${y2}`, fill: "none", stroke: "currentColor", strokeWidth: "1.5", strokeDasharray: type === 'related' ? '4 3' : undefined, markerEnd: type === 'related' ? undefined : `url(#${arrow})` }, `${from}:${to}:${type}`);
                                })] }), [...positions].map(([key, { x, y, label }]) => {
                            const node = nodes.get(key);
                            return _jsxs("button", { type: "button", className: css.node, style: { left: x, top: y, width, height }, "aria-current": id === key, disabled: id === key, onClick: () => open(key), children: [_jsx("small", { children: label }), _jsx("span", { children: node.name }), _jsxs("small", { children: [node.questions, " ", zh ? '题' : 'questions', " \u00B7 ", node.retry, " ", zh ? '待复习' : 'to review'] })] }, key);
                        })] }) }), positions.size === 1 && _jsx("small", { children: zh ? '暂无此类关系' : 'No connections in this view' })] });
}
//# sourceMappingURL=graph-map.js.map