import { conceptGroup, conceptName, consolidateConcepts } from "../knowledge/concepts.js";
import { digest, ProcessingError, question, REVIEW_MODEL } from "./reviewer.js";
const skill = ({ name, definition }) => ({ name, definition });
/** Compare each proposed alias with its representative on its own source page.
 * A disputed group stays separate. Transport and budget failures must propagate. */
export async function reviewMerges(subject, input, texts, check) {
    const groups = new Map();
    for (const item of input) {
        const key = conceptGroup(subject, item);
        const group = groups.get(key) ?? [];
        group.push(item);
        groups.set(key, group);
    }
    const separate = new Set();
    for (const group of groups.values()) {
        const first = group[0], target = { name: conceptName(subject, first.name), definition: first.definition };
        try {
            for (const item of group) {
                if (item.name === target.name && item.definition === target.definition)
                    continue;
                for (const { pageId } of item.sources) {
                    const source = texts.get(pageId);
                    if (!source)
                        throw new ProcessingError('stale', '知识点来源页缺失。');
                    await check({ model: REVIEW_MODEL, state: { source, original: skill(item), target }, questions: {
                            equivalent: question('The original and target describe the same learning objective, operation, conditions and unknown. Different contexts or examples are allowed; related but distinct skills are not equivalent.'),
                            source: question(`本页有学习或练习“${target.name}”的依据。`),
                        } }, pageId);
                }
            }
        }
        catch (error) {
            if (!(error instanceof ProcessingError && error.state === 'needs-correction'))
                throw error;
            for (const item of group)
                separate.add(item.id);
        }
    }
    const concepts = consolidateConcepts(subject, input, digest, separate);
    return { concepts, separate };
}
/** Unchanged fields on the same reviewed source retain their evidence. */
export async function reviewSkill(c, concepts, texts, prior, check) {
    const source = c.sources.map(s => texts.get(s.pageId));
    const first = c.sources[0].pageId;
    const previous = prior?.concepts.find(o => o.name === c.name && o.definition === c.definition && o.sources.some(s => s.pageId === first));
    const questions = {};
    if (!previous)
        questions.definition = question(`“${c.name}”是对教材内容的准确概括：${c.definition}`);
    if (!previous || previous.foundation !== c.foundation)
        questions.foundation = question(`“${c.foundation}”正确且有助于理解“${c.name}”。`);
    if (!previous || previous.example !== c.example || !previous.sources.every(s => c.sources.some(t => t.pageId === s.pageId))) {
        if (!source.some(text => text.includes(c.example)))
            questions.example = question(`教材支持这个例子：${c.example}`);
        questions.unanswered = question(`只比较以下例子和教材，例子没有新增原文中不存在的答案或解题步骤。仅引用题干、保留原有空白或原文已有的解答均不算新增。例子：${c.example}`);
    }
    if (Object.keys(questions).length)
        await check({ model: REVIEW_MODEL, state: { source, concept: skill(c) }, questions }, first);
    for (const s of c.sources) {
        if (previous?.sources.some(t => t.pageId === s.pageId))
            continue;
        await check({ model: REVIEW_MODEL, state: { source: texts.get(s.pageId), concept: skill(c) }, questions: { source: question(`本页有学习或练习“${c.name}”的依据。`) } }, s.pageId);
    }
    for (const id of [...c.related]) {
        const target = concepts.find(item => item.id === id);
        if (previous?.related.some(key => prior.concepts.some(o => o.id === key && o.name === target.name && o.definition === target.definition)))
            continue;
        try {
            await check({ model: REVIEW_MODEL, state: { from: skill(c), to: skill(target) }, questions: { relation: question(`“${c.name}”和“${target.name}”之间存在有助于学习的知识联系。`) } }, first);
        }
        catch (error) {
            if (!(error instanceof ProcessingError && error.state === 'needs-correction'))
                throw error;
            c.related = c.related.filter(key => key !== id);
        }
    }
}
//# sourceMappingURL=catalog-review.js.map