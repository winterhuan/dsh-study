import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useRef, useState } from 'react';
import { Button, IconLoadingOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { adjacency, chain, GraphMap } from "./graph-map.js";
import { GraphEditor, GraphEvidence } from "./graph-details.js";
import css from './graph.module.css';
/** Remount at the navigation boundary so a new entry never shows the previous point while loading. */
export function KnowledgeGraph(props) {
    return _jsx(Explorer, { ...props }, JSON.stringify([props.pointId, props.mistakeId]));
}
function Explorer(props) {
    const { request, notify, zh, pointId, mistakeId } = props;
    const [reply, setReply] = useState();
    const [busy, setBusy] = useState(true);
    const [failed, setFailed] = useState();
    const [query, setQuery] = useState('');
    const [origin, setOrigin] = useState([]);
    const sequence = useRef(0);
    async function run(command) {
        const ticket = ++sequence.current;
        const writing = command.action !== 'browse' && command.action !== 'mistake';
        setBusy(true);
        setFailed(undefined);
        try {
            const next = await request(command);
            if (ticket !== sequence.current)
                return false;
            setReply(next);
            if (command.action === 'mistake')
                setOrigin(next.mistakePointIds);
            if (command.action === 'merge')
                setOrigin(ids => [...new Set(ids.map(id => id === command.aliasId ? command.pointId : id))]);
            if (writing)
                notify(zh ? '已更新知识图谱' : 'Graph updated', true);
            return true;
        }
        catch (error) {
            if (ticket !== sequence.current)
                return false;
            if (writing)
                notify(error instanceof Error && error.message ? error.message : (zh ? '未能保存更改' : 'Could not save changes'), false);
            else
                setFailed(command);
            return false;
        }
        finally {
            if (ticket === sequence.current)
                setBusy(false);
        }
    }
    useEffect(() => {
        void run(pointId ? { action: 'browse', pointId } : mistakeId ? { action: 'mistake', mistakeId } : { action: 'browse' });
        return () => { sequence.current++; };
    }, []);
    function open(id) {
        setQuery('');
        void run({ action: 'browse', pointId: id });
    }
    const nodes = new Map(reply?.nodes.map(n => [n.id, n]));
    const focus = reply?.focus;
    const node = focus && nodes.get(focus.id);
    const filter = query.normalize('NFKC').trim().toLowerCase();
    const choices = reply?.nodes.filter(n => [n.name, ...n.aliases].some(name => name.normalize('NFKC').toLowerCase().includes(filter))) ?? [];
    const subjects = zh ? { math: '数学', chinese: '语文', english: '英语' } : { math: 'Math', chinese: 'Chinese', english: 'English' };
    const links = adjacency(reply?.edges ?? []);
    const review = [];
    if (node) {
        for (const id of chain(links, node.id, 'requires', false).keys()) {
            const prerequisite = nodes.get(id);
            if (prerequisite?.retry)
                review.push(prerequisite);
        }
    }
    return _jsxs("div", { className: `${css.root} study-surface`, "aria-busy": busy, children: [busy && !reply && _jsx("div", { className: css.loading, role: "status", "aria-label": zh ? '加载中' : 'Loading', children: _jsx(IconLoadingOutlineRegular, { size: 24 }) }), failed && _jsxs("div", { role: "alert", className: css.row, children: [zh ? '未能读取知识图谱' : 'Could not load the graph', _jsx(Button, { size: "sm", onClick: () => void run(failed), children: zh ? '重试' : 'Retry' })] }), reply && _jsx("fieldset", { disabled: busy, className: css.stack, children: !reply.nodes.length ? _jsxs(_Fragment, { children: [_jsx("p", { children: zh ? '当前档案还没有知识点' : 'No knowledge points in this profile' }), _jsx("p", { children: zh ? '导入课本并完成目录审核后，知识点会显示在这里' : 'Import a textbook and review its catalog to see knowledge points here' })] }) : _jsxs(_Fragment, { children: [_jsxs("div", { className: css.row, children: [_jsxs("label", { children: [zh ? '搜索名称或别名' : 'Search names and aliases', _jsx("input", { type: "search", value: query, onChange: e => setQuery(e.target.value) })] }), _jsxs("label", { children: [zh ? '知识点' : 'Knowledge point', " \u00B7 ", choices.length, _jsxs("select", { value: choices.some(n => n.id === node?.id) ? node?.id : '', onChange: e => open(e.target.value), children: [_jsx("option", { value: "", disabled: true, children: choices.length ? (zh ? '选择知识点' : 'Choose a point') : (zh ? '没有匹配项' : 'No matches') }), choices.map(n => _jsxs("option", { value: n.id, children: [subjects[n.subject], " \u00B7 ", n.name, n.retry ? ` · ${zh ? '待复习' : 'Review'} ${n.retry}` : ''] }, n.id))] })] })] }), origin.length > 1 && _jsxs("div", { className: css.row, children: [_jsx("small", { children: zh ? '错题关联' : 'Linked to the mistake' }), origin.map(id => _jsx("button", { className: css.link, disabled: id === node?.id, onClick: () => open(id), children: nodes.get(id)?.name }, id))] }), node && focus ? _jsxs(_Fragment, { children: [_jsx(GraphMap, { id: node.id, nodes: nodes, edges: reply.edges, links: links, zh: zh, open: open }), _jsx("div", { className: css.row, children: _jsx("small", { children: zh ? `已确认作答 · 正确 ${node.correct} · 部分正确 ${node.partial} · 错误 ${node.wrong}` : `Confirmed answers · ${node.correct} correct · ${node.partial} partial · ${node.wrong} wrong` }) }), node.retry > 0 && _jsx("p", { children: zh ? `建议复习本知识点：${node.retry} 道题最近一次确认作答未全对` : `Review this point: ${node.retry} questions were not fully correct on the last confirmed attempt` }), !!review.length && _jsxs("div", { className: css.row, children: [_jsx("small", { children: zh ? '建议复习的前置知识' : 'Prerequisites to review' }), review.map(n => _jsxs("button", { className: css.link, onClick: () => open(n.id), children: [n.name, " \u00B7 ", n.retry, " ", zh ? '题' : n.retry === 1 ? 'question' : 'questions'] }, n.id))] }), _jsx(GraphEditor, { zh: zh, focus: focus, node: node, nodes: nodes, links: links, open: open, run: run }, `edit:${node.id}`), _jsx(GraphEvidence, { ...props, focus: focus, node: node, run: run }, `evidence:${node.id}`)] }) : _jsx("p", { children: zh ? '这道错题尚未关联知识点' : 'This mistake has no linked knowledge points' })] }) })] });
}
//# sourceMappingURL=graph.js.map