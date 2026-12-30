import type { GraphEdge, GraphNode } from '../../knowledge/graph-schema.ts';
type Link = {
    id: string;
    type: GraphEdge['type'];
    incoming: boolean;
};
export declare function relationName(link: Pick<Link, 'type' | 'incoming'>, zh: boolean): "相关知识" | "Related" | "后续知识" | "Depends on this" | "前置知识" | "Prerequisite" | "下位类别" | "Subtype" | "上位类别" | "Parent category";
export declare function adjacency(edges: GraphEdge[]): Map<string, Link[]>;
/** One breadth-first layer per hop in the chosen direction, including shared prerequisites only once. */
export declare function chain(links: Map<string, Link[]>, start: string, type: 'is_a' | 'requires', incoming: boolean): Map<string, number>;
type MapProps = {
    id: string;
    nodes: Map<string, GraphNode>;
    edges: GraphEdge[];
    links: Map<string, Link[]>;
    zh: boolean;
    open: (id: string) => void;
};
export declare function GraphMap(props: MapProps): import("react").JSX.Element;
export {};
//# sourceMappingURL=graph-map.d.ts.map