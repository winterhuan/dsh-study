import type { GraphCommand, GraphReply } from '../../knowledge/graph-schema.ts';
import { type GraphActions } from './graph-details.tsx';
export type KnowledgeGraphProps = GraphActions & {
    pointId?: string | undefined;
    mistakeId?: string | undefined;
    request: (command: GraphCommand) => Promise<GraphReply>;
    notify: (message: string, success: boolean) => void;
};
/** Remount at the navigation boundary so a new entry never shows the previous point while loading. */
export declare function KnowledgeGraph(props: KnowledgeGraphProps): import("react").JSX.Element;
//# sourceMappingURL=graph.d.ts.map