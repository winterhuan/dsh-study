/** Deterministic JSON-to-SVG schema for primary math figures (clocks, number lines, grids, shapes, bar models, charts). */
import { z } from 'zod';
/** Analog clock face showing exact hour and minute hands. */
export const clockDiagramSchema = z.object({
    kind: z.literal('clock'),
    hour: z.number().int().min(1).max(12),
    minute: z.number().int().min(0).max(59),
    showNumbers: z.boolean().default(true),
    caption: z.string().trim().max(200).optional(),
}).strict();
/** Number line with ticks, highlighted points and optional jump arcs. */
export const numberLineDiagramSchema = z.object({
    kind: z.literal('number-line'),
    min: z.number().finite(),
    max: z.number().finite(),
    step: z.number().positive(),
    marks: z.array(z.number().finite()).max(16).default([]),
    hops: z.array(z.object({
        from: z.number().finite(),
        to: z.number().finite(),
        label: z.string().trim().max(40).optional(),
    }).strict()).max(10).default([]),
    caption: z.string().trim().max(200).optional(),
}).strict().refine(d => d.max > d.min && (d.max - d.min) / d.step <= 40, '数轴范围与刻度步长需合理（最多 40 格）');
/** Unit-square grid figure for perimeter and area counting. */
export const gridShapeDiagramSchema = z.object({
    kind: z.literal('grid-shape'),
    rows: z.number().int().min(1).max(12),
    cols: z.number().int().min(1).max(12),
    cells: z.array(z.tuple([z.number().int().min(0).max(11), z.number().int().min(0).max(11)])).min(1).max(144),
    unitLabel: z.string().trim().max(40).default('1 厘米'),
    caption: z.string().trim().max(200).optional(),
}).strict().refine(d => d.cells.every(([r, c]) => r < d.rows && c < d.cols), '填充格坐标不能超出网格尺寸');
/** Standard plane geometry figure with exact side and height labels. */
export const labeledShapeDiagramSchema = z.object({
    kind: z.literal('labeled-shape'),
    shape: z.enum(['rect', 'square', 'triangle', 'trapezoid', 'parallelogram']),
    labels: z.object({
        top: z.string().trim().max(40).optional(),
        right: z.string().trim().max(40).optional(),
        bottom: z.string().trim().max(40).optional(),
        left: z.string().trim().max(40).optional(),
        height: z.string().trim().max(40).optional(),
    }).strict(),
    caption: z.string().trim().max(200).optional(),
}).strict();
/** Proportional bar model (tape diagram) for word problems (sum, difference, multiple, part-whole). */
export const barModelDiagramSchema = z.object({
    kind: z.literal('bar-model'),
    rows: z.array(z.object({
        label: z.string().trim().min(1).max(40),
        segments: z.array(z.object({
            value: z.number().positive().max(10000).default(1),
            text: z.string().trim().max(40).default(''),
            unknown: z.boolean().default(false),
        }).strict()).min(1).max(8),
    }).strict()).min(1).max(5),
    totalLabel: z.string().trim().max(40).optional(),
    caption: z.string().trim().max(200).optional(),
}).strict();
/** Simple primary-school bar chart for reading and comparing data. */
export const barChartDiagramSchema = z.object({
    kind: z.literal('bar-chart'),
    title: z.string().trim().max(80).optional(),
    yLabel: z.string().trim().max(40).optional(),
    items: z.array(z.object({
        label: z.string().trim().min(1).max(24),
        value: z.number().min(0).max(10000),
    }).strict()).min(2).max(8),
    caption: z.string().trim().max(200).optional(),
}).strict();
/** Union of all six deterministic primary-math vector diagram specs. */
export const mathDiagramSchema = z.discriminatedUnion('kind', [
    clockDiagramSchema,
    numberLineDiagramSchema,
    gridShapeDiagramSchema,
    labeledShapeDiagramSchema,
    barModelDiagramSchema,
    barChartDiagramSchema,
]);
/** Preset sample specs parents can insert in one click during draft editing. */
export const MATH_DIAGRAM_PRESETS = {
    clock: { kind: 'clock', hour: 8, minute: 35, showNumbers: true, caption: '写出钟面上的时刻' },
    'number-line': { kind: 'number-line', min: 0, max: 20, step: 2, marks: [6, 14], hops: [{ from: 6, to: 14, label: '+8' }], caption: '观察数轴上的跳跃' },
    'grid-shape': { kind: 'grid-shape', rows: 4, cols: 6, cells: [[1, 1], [1, 2], [1, 3], [2, 1], [2, 2], [2, 3]], unitLabel: '1 cm', caption: '求涂色部分的周长与面积' },
    'labeled-shape': { kind: 'labeled-shape', shape: 'rect', labels: { bottom: '8 cm', right: '5 cm' }, caption: '计算图形周长或面积' },
    'bar-model': { kind: 'bar-model', rows: [{ label: '苹果', segments: [{ value: 2, text: '24 个', unknown: false }] }, { label: '梨', segments: [{ value: 2, text: '24 个', unknown: false }, { value: 1, text: '多 9 个', unknown: false }] }], totalLabel: '共 ? 个', caption: '看线段图列式' },
    'bar-chart': { kind: 'bar-chart', title: '二(1)班最喜欢的课外书', yLabel: '人数', items: [{ label: '绘本', value: 14 }, { label: '科普', value: 18 }, { label: '故事', value: 10 }, { label: '漫画', value: 8 }], caption: '根据统计图回答问题' },
};
//# sourceMappingURL=math-diagram.js.map