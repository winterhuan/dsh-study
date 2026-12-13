/** Deterministic JSON-to-SVG schema for primary math figures (clocks, number lines, grids, shapes, bar models, charts). */
import { z } from 'zod';
/** Analog clock face showing exact hour and minute hands. */
export declare const clockDiagramSchema: z.ZodObject<{
    kind: z.ZodLiteral<"clock">;
    hour: z.ZodNumber;
    minute: z.ZodNumber;
    showNumbers: z.ZodDefault<z.ZodBoolean>;
    caption: z.ZodOptional<z.ZodString>;
}, z.core.$strict>;
/** Number line with ticks, highlighted points and optional jump arcs. */
export declare const numberLineDiagramSchema: z.ZodObject<{
    kind: z.ZodLiteral<"number-line">;
    min: z.ZodNumber;
    max: z.ZodNumber;
    step: z.ZodNumber;
    marks: z.ZodDefault<z.ZodArray<z.ZodNumber>>;
    hops: z.ZodDefault<z.ZodArray<z.ZodObject<{
        from: z.ZodNumber;
        to: z.ZodNumber;
        label: z.ZodOptional<z.ZodString>;
    }, z.core.$strict>>>;
    caption: z.ZodOptional<z.ZodString>;
}, z.core.$strict>;
/** Unit-square grid figure for perimeter and area counting. */
export declare const gridShapeDiagramSchema: z.ZodObject<{
    kind: z.ZodLiteral<"grid-shape">;
    rows: z.ZodNumber;
    cols: z.ZodNumber;
    cells: z.ZodArray<z.ZodTuple<[z.ZodNumber, z.ZodNumber], null>>;
    unitLabel: z.ZodDefault<z.ZodString>;
    caption: z.ZodOptional<z.ZodString>;
}, z.core.$strict>;
/** Standard plane geometry figure with exact side and height labels. */
export declare const labeledShapeDiagramSchema: z.ZodObject<{
    kind: z.ZodLiteral<"labeled-shape">;
    shape: z.ZodEnum<{
        rect: "rect";
        square: "square";
        triangle: "triangle";
        trapezoid: "trapezoid";
        parallelogram: "parallelogram";
    }>;
    labels: z.ZodObject<{
        top: z.ZodOptional<z.ZodString>;
        right: z.ZodOptional<z.ZodString>;
        bottom: z.ZodOptional<z.ZodString>;
        left: z.ZodOptional<z.ZodString>;
        height: z.ZodOptional<z.ZodString>;
    }, z.core.$strict>;
    caption: z.ZodOptional<z.ZodString>;
}, z.core.$strict>;
/** Proportional bar model (tape diagram) for word problems (sum, difference, multiple, part-whole). */
export declare const barModelDiagramSchema: z.ZodObject<{
    kind: z.ZodLiteral<"bar-model">;
    rows: z.ZodArray<z.ZodObject<{
        label: z.ZodString;
        segments: z.ZodArray<z.ZodObject<{
            value: z.ZodDefault<z.ZodNumber>;
            text: z.ZodDefault<z.ZodString>;
            unknown: z.ZodDefault<z.ZodBoolean>;
        }, z.core.$strict>>;
    }, z.core.$strict>>;
    totalLabel: z.ZodOptional<z.ZodString>;
    caption: z.ZodOptional<z.ZodString>;
}, z.core.$strict>;
/** Simple primary-school bar chart for reading and comparing data. */
export declare const barChartDiagramSchema: z.ZodObject<{
    kind: z.ZodLiteral<"bar-chart">;
    title: z.ZodOptional<z.ZodString>;
    yLabel: z.ZodOptional<z.ZodString>;
    items: z.ZodArray<z.ZodObject<{
        label: z.ZodString;
        value: z.ZodNumber;
    }, z.core.$strict>>;
    caption: z.ZodOptional<z.ZodString>;
}, z.core.$strict>;
/** Union of all six deterministic primary-math vector diagram specs. */
export declare const mathDiagramSchema: z.ZodDiscriminatedUnion<[z.ZodObject<{
    kind: z.ZodLiteral<"clock">;
    hour: z.ZodNumber;
    minute: z.ZodNumber;
    showNumbers: z.ZodDefault<z.ZodBoolean>;
    caption: z.ZodOptional<z.ZodString>;
}, z.core.$strict>, z.ZodObject<{
    kind: z.ZodLiteral<"number-line">;
    min: z.ZodNumber;
    max: z.ZodNumber;
    step: z.ZodNumber;
    marks: z.ZodDefault<z.ZodArray<z.ZodNumber>>;
    hops: z.ZodDefault<z.ZodArray<z.ZodObject<{
        from: z.ZodNumber;
        to: z.ZodNumber;
        label: z.ZodOptional<z.ZodString>;
    }, z.core.$strict>>>;
    caption: z.ZodOptional<z.ZodString>;
}, z.core.$strict>, z.ZodObject<{
    kind: z.ZodLiteral<"grid-shape">;
    rows: z.ZodNumber;
    cols: z.ZodNumber;
    cells: z.ZodArray<z.ZodTuple<[z.ZodNumber, z.ZodNumber], null>>;
    unitLabel: z.ZodDefault<z.ZodString>;
    caption: z.ZodOptional<z.ZodString>;
}, z.core.$strict>, z.ZodObject<{
    kind: z.ZodLiteral<"labeled-shape">;
    shape: z.ZodEnum<{
        rect: "rect";
        square: "square";
        triangle: "triangle";
        trapezoid: "trapezoid";
        parallelogram: "parallelogram";
    }>;
    labels: z.ZodObject<{
        top: z.ZodOptional<z.ZodString>;
        right: z.ZodOptional<z.ZodString>;
        bottom: z.ZodOptional<z.ZodString>;
        left: z.ZodOptional<z.ZodString>;
        height: z.ZodOptional<z.ZodString>;
    }, z.core.$strict>;
    caption: z.ZodOptional<z.ZodString>;
}, z.core.$strict>, z.ZodObject<{
    kind: z.ZodLiteral<"bar-model">;
    rows: z.ZodArray<z.ZodObject<{
        label: z.ZodString;
        segments: z.ZodArray<z.ZodObject<{
            value: z.ZodDefault<z.ZodNumber>;
            text: z.ZodDefault<z.ZodString>;
            unknown: z.ZodDefault<z.ZodBoolean>;
        }, z.core.$strict>>;
    }, z.core.$strict>>;
    totalLabel: z.ZodOptional<z.ZodString>;
    caption: z.ZodOptional<z.ZodString>;
}, z.core.$strict>, z.ZodObject<{
    kind: z.ZodLiteral<"bar-chart">;
    title: z.ZodOptional<z.ZodString>;
    yLabel: z.ZodOptional<z.ZodString>;
    items: z.ZodArray<z.ZodObject<{
        label: z.ZodString;
        value: z.ZodNumber;
    }, z.core.$strict>>;
    caption: z.ZodOptional<z.ZodString>;
}, z.core.$strict>], "kind">;
/** Validated deterministic math diagram specification rendered as inline SVG. */
export type MathDiagram = z.infer<typeof mathDiagramSchema>;
/** Preset sample specs parents can insert in one click during draft editing. */
export declare const MATH_DIAGRAM_PRESETS: Record<MathDiagram['kind'], MathDiagram>;
//# sourceMappingURL=math-diagram.d.ts.map