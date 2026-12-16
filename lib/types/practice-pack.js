/** Declarative multi-step practice pack tool (`study_practice_pack`) for zero-wait local stepping and progressive hints. */
import { defineTool } from '@deepseek-ai/dsh-tools';
import { z } from 'zod';
import { PRACTICE_PACK_TOOL_NAME, practicePackMetaFrom, practicePackMetaSchema } from "./practice-pack-meta.js";
export { PRACTICE_PACK_TOOL_NAME, practicePackMetaFrom, practicePackMetaSchema } from "./practice-pack-meta.js";
const DESCRIPTION = 'Deliver 1–5 structured practice questions (choice, fill, or calc) rendered natively without iframes. ' +
    'The client unlocks one question at a time without spoiling later items, opens progressive local hints in 0 ms, ' +
    'checks objective answers deterministically, and escalates misses or open questions back to the tutor. ' +
    'Use this for multi-item drills, variant sets, and quick comprehension checks instead of rewriting inline HTML each turn. ' +
    'Keep openmaic_render / openmaic_widget for custom visual manipulatives (ten-frames, number lines, geometric dissections).';
/** Build the `study_practice_pack` tool definition.
 * @returns The tool definition to register on `ctx.tools`.
 */
export function studyPracticePackTool() {
    return defineTool({
        name: PRACTICE_PACK_TOOL_NAME,
        description: DESCRIPTION,
        parameters: {
            title: {
                type: 'string',
                required: true,
                description: 'Concise pack title (e.g. "变式巩固 · 两位数减法").',
            },
            subject: {
                type: 'string',
                enum: ['chinese', 'math', 'english', 'other'],
                description: 'Subject for normalized checking and symbol helpers.',
            },
            itemsJson: {
                type: 'string',
                required: true,
                description: 'JSON array of 1–5 items: [{ id, prompt, kind: "choice"|"fill"|"calc", checkKind: "english-spell"|"chinese-dictate"|"math-expr"|"exact"|"self-check", options?, acceptedAnswers?, displayAnswer?, hints: [non-spoiler step hints], explanation?, speakText?, speakLanguage?, targetId?, conceptId?, mathDiagram? }].',
            },
        },
        output: {
            schema: {
                type: 'object',
                additionalProperties: false,
                properties: {
                    title: { type: 'string', required: true },
                    subject: { type: 'string', required: true },
                    count: { type: 'integer', required: true },
                    items: { type: 'json', required: true },
                },
            },
            render: (_args, value) => [{
                    type: 'text',
                    text: `Delivered native practice pack "${value.title}" with ${value.count} sequential item(s). Wait for the learner to complete or escalate before sending new questions.`,
                }],
            presentationMeta: (_args, value) => ({
                kind: 'study-practice-pack',
                title: value.title,
                subject: value.subject,
                items: value.items,
            }),
        },
        isConcurrencySafe: () => true,
        async execute(args) {
            const title = args.title.trim() || '闯关小练';
            const subject = args.subject === 'chinese' || args.subject === 'math' || args.subject === 'english' ? args.subject : 'other';
            let rawItems;
            try {
                rawItems = JSON.parse(args.itemsJson);
            }
            catch {
                throw new Error('itemsJson 必须是合法的 JSON 数组');
            }
            const parsed = practicePackMetaSchema.parse({ kind: 'study-practice-pack', title, subject, items: rawItems });
            return { title: parsed.title, subject: parsed.subject, count: parsed.items.length, items: z.json().parse(JSON.parse(JSON.stringify(parsed.items))) };
        },
        presentCall: () => ({
            card: 'generic',
            title: '练习卡',
            kind: 'other',
        }),
        presentResult(_args, result) {
            if (result.isError)
                return undefined;
            const meta = practicePackMetaFrom(result.meta);
            if (!meta)
                return undefined;
            return { card: 'generic', title: `练习卡 · ${meta.title}` };
        },
    });
}
//# sourceMappingURL=practice-pack.js.map