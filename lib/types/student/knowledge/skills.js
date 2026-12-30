/** Check exercise lines separately so a later task cannot hide an earlier skill. */
export function pageSkills(subject, text) {
    const skills = new Map();
    for (const line of text.split(/\r?\n/u)) {
        const task = line.replace(/^\s*(?:#{1,6}|[-*]|\d+[.、])\s*/u, '');
        const hint = skillHint(subject, task);
        if (hint)
            skills.set(hint.name, hint);
        if (subject === 'math')
            for (const sum of task.matchAll(/(?<!\d)\d{2}\s*[+＋]\s*\d{2}(?!\d)\s*[=＝]/gu)) {
                const arithmetic = skillHint(subject, sum[0]);
                if (arithmetic)
                    skills.set(arithmetic.name, arithmetic);
            }
    }
    return [...skills.values()];
}
export function skillHint(subject, stem, reference = '') {
    const task = stem.trim().slice(-240);
    if (subject === 'math') {
        const sum = /^\s*(\d{2})\s*[+＋]\s*(\d{2})\s*[=＝?？\s]*$/u.exec(stem);
        if (sum)
            return Number(sum[1]) % 10 + Number(sum[2]) % 10 >= 10
                ? { name: '两位数进位加法', matches: /(?<!不)进位加法|加法满十进一/u, fallback: /^加减法竖式$/u }
                : { name: '两位数不进位加法', matches: /不进位.*加法|加法.*不进位/u, fallback: /^加减法竖式$/u };
        if (/真话|假话|说谎/u.test(task))
            return { name: '真假推理', matches: /真假推理|真假判断|逻辑推理/u, extension: true };
    }
    if (subject !== 'chinese')
        return;
    if (/加上?标点|填[上写]?标点|标点符号/u.test(task))
        return { name: '标点符号', matches: /标点|问号|感叹号/u };
    if (/被字句|(?:句式|改写|改成)[\s\S]*被/u.test(task))
        return { name: '被字句转换', matches: /被字句|主动句与被动句/u };
    if (/ABB\s*式/iu.test(task) || (/照样子|仿写|词语/u.test(task) && /([\p{Script=Han}])(?!\1)([\p{Script=Han}])\2/u.test(task + ' ' + reference)))
        return { name: 'ABB 式词语', matches: /ABB/iu };
    if (/古诗[\s\S]*(创作|作者)|诗名[\s\S]*作者/u.test(task))
        return { name: '古诗与作者', matches: /古诗.*作者|诗人.*作品|作者.*诗/u };
    if (/大江|大河|江河/u.test(task) && /写一写|列举/u.test(task))
        return { name: '江河名称', matches: /江河名称|河流名称/u, extension: true };
    if (/看图写词/u.test(task))
        return { name: '看图写词', matches: /看图写词/u, fallback: /识字与写字/u };
    if (/会.*说些?什么|想象.*说/u.test(task))
        return { name: '想象人物语言', matches: /想象.*语言|补写.*对话|情境.*说话/u };
    if (/根据课文内容填空|读短文填空/u.test(task))
        return { name: '提取文本信息', matches: /提取.*信息|提取.*细节|课文内容填空/u };
}
//# sourceMappingURL=skills.js.map