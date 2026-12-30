import type { GraphCommand, GraphFocus, GraphNode } from '../../knowledge/graph-schema.ts';
import { type adjacency } from './graph-map.tsx';
export type GraphActions = {
    zh: boolean;
    onPractice: (questionIds: string[]) => void;
    onMistake: (mistakeId: string) => void;
    onLesson: (lesson: GraphFocus['lessons'][number]) => void;
};
type Props = {
    zh: boolean;
    focus: GraphFocus;
    node: GraphNode;
    run: (command: GraphCommand) => Promise<boolean>;
};
export declare function GraphEditor({ zh, focus, node, nodes, links, run, open }: Props & {
    nodes: Map<string, GraphNode>;
    links: ReturnType<typeof adjacency>;
    open: (id: string) => void;
}): import("react").JSX.Element;
export declare function GraphEvidence({ node, focus, zh, run, onLesson, onPractice, onMistake }: Props & GraphActions): import("react").JSX.Element;
export {};
//# sourceMappingURL=graph-details.d.ts.map