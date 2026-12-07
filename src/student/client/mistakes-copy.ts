export const NS = 'studentMistakes' as const
export const zh = {
  confirmedCount: '已收录错题', awaitingCount: '待核对', linkedCount: '已关联课本', pendingIntake: '待处理录入', reviewIntake: '去核对',
  openSession: '查看解析记录', legacySession: '旧任务未关联会话', received: '已收图，尚未识别', recognizing: '正在识别', recognized: '识别完成，待人工核对', recognitionFailed: '识别失败', started: '开始于',
  subjectNotebook: '学科错题本', emptyCover: '还没有错题', awaiting: '题待核对', collectedInto: '已放入', savedHint: '当前内容与原题出处已保存，手机连接后会同步。', returnNotebook: '返回错题本', viewQuestion: '查看题目', allQuestions: '全部错题', questionSource: '题目 / 来源', judgment: '核对结论',
  shelf: '错题书架', shelfHint: '每科一本，打开就能继续整理。', backShelf: '返回错题书架', collected: '题已收录', noPending: '没有待处理录入', mathNotebook: '数学错题本', chineseNotebook: '语文错题本', englishNotebook: '英语错题本', otherNotebook: '其他错题本',
  photo: '照片', x: '左侧', y: '顶部', width: '宽度', height: '高度', title: '错题本', pending: '待处理', empty: '暂无确认的错题。请从手机拍试卷或单题录入。', search: '搜索题目、答案、来源', refresh: '刷新',
  original: '原题出处', back: '返回',
  number: '题号', stem: '题干', answer: '孩子答案', reference: '参考答案（可选）', note: '错因或备注（可选）',
  wrong: '错题', partial: '半对', unknown: '待核对', teacher: '老师批改', parent: '家长核对', self: '自行核对',
  edit: '核对与编辑', confirm: '确认并收录', draft: '保存待核对', cancel: '取消编辑', save: '保存确认内容',
  remove: '移除', deletePrompt: '移除后不能恢复。其他题引用的照片仍保留。', finish: '结束本次录入', finishPrompt: '保留已确认错题和引用照片，清理其余候选及照片。此操作不能撤销。',
  link: '关联课本', linkSearch: '搜索课本、章节或知识点', unlinked: '尚未关联课本', stale: '关联需重新确认',
  changed: '电脑或手机已有新内容。核对当前内容后可保留本次编辑并重新保存。', useCurrent: '采用已保存内容', useDraft: '保留本次编辑',
  paperHint: '同次录入的照片作为一份试卷一起识别，跨页题保留所有出处；请先拍全并同步。重新识别保留人工核对内容。', retry: '识别整份试卷', manual: '手动补题', failed: '操作失败，请重试', loading: '正在读取', correct: '请核对题干、孩子答案与批改结果',
  regions: '原题所在照片（跨页题可选多张）', crop: '在原图上拖动框选题目，保留图形和孩子答案', preciseCrop: '精确范围（左、上、宽、高，0 到 1）', wholePhoto: '使用整张照片', discardPrompt: '放弃本次未保存的编辑？', discard: '放弃编辑', continueEdit: '继续编辑', related: '本课相关错题', openBook: '查看关联课页',
  copy: '复制', copied: '已复制', noText: '课页尚未同步', all: '全部科目', math: '数学', chinese: '语文', english: '英语', other: '其他',
} as const
export const en: Record<keyof typeof zh, string> = {
  confirmedCount: 'Confirmed questions', awaitingCount: 'Awaiting review', linkedCount: 'Linked to textbooks', pendingIntake: 'Pending intake', reviewIntake: 'Review intake',
  openSession: 'View recognition record', legacySession: 'No session link for this older task', received: 'Photo received, recognition not started', recognizing: 'Recognizing', recognized: 'Recognized, awaiting human review', recognitionFailed: 'Recognition failed', started: 'Started',
  subjectNotebook: 'Subject notebook', emptyCover: 'No mistakes yet', awaiting: 'to review', collectedInto: 'Saved to', savedHint: 'Current content and original source are saved. The phone will sync when connected.', returnNotebook: 'Back to notebook', viewQuestion: 'View question', allQuestions: 'All questions', questionSource: 'Question / source', judgment: 'Marking',
  shelf: 'Mistake shelf', shelfHint: 'Subject notebooks retain the original exam or question photo', backShelf: 'Back to mistake shelf', collected: 'confirmed', noPending: 'No pending intake', mathNotebook: 'Math notebook', chineseNotebook: 'Chinese notebook', englishNotebook: 'English notebook', otherNotebook: 'Other notebook',
  photo:'Photo',x:'Left',y:'Top',width:'Width',height:'Height',title:'Mistakes',pending:'Pending',empty:'No confirmed mistakes. Capture an exam or question on your phone.',search:'Search questions, answers, sources',refresh:'Refresh',
  original:'Original source',back:'Back',number:'Question number',stem:'Question',answer:'Student answer',reference:'Reference answer (optional)',note:'Reason or note (optional)',wrong:'Incorrect',partial:'Partly correct',unknown:'Needs review',teacher:'Teacher marked',parent:'Parent reviewed',self:'Self reviewed',edit:'Review and edit',confirm:'Confirm and collect',draft:'Save draft',cancel:'Cancel edit',save:'Save confirmed content',remove:'Remove',deletePrompt:'Cannot be undone. Photos used by other questions are retained.',finish:'Finish intake',finishPrompt:'Keep confirmed questions and referenced photos. Discard other candidates and photos. Cannot be undone.',link:'Link textbook',linkSearch:'Search textbooks, chapters, concepts',unlinked:'No textbook link',stale:'Link needs confirmation',changed:'Content changed on another device. Compare before saving your edit again.',useCurrent:'Use saved content',useDraft:'Keep my edit',paperHint:'All photos in this intake form one paper. Capture and sync every page first; cross-page questions retain their sources. Human edits are preserved.',retry:'Recognize whole paper',manual:'Add question manually',failed:'Failed. Please retry.',loading:'Loading',correct:'Check the question, student answer and marking',regions:'Source photos (select multiple for cross-page questions)',crop:'Drag on the photo to select the question, diagram and student answer',preciseCrop:'Exact region (left, top, width, height; 0 to 1)',wholePhoto:'Use whole photo',discardPrompt:'Discard unsaved edits?',discard:'Discard edits',continueEdit:'Continue editing',related:'Related mistakes',openBook:'Open linked textbook page',copy:'Copy',copied:'Copied',noText:'Textbook page unavailable',all:'All subjects',math:'Math',chinese:'Chinese',english:'English',other:'Other',
}
export type Translate = (key: keyof typeof zh) => string

declare module '@deepseek-ai/dsh-client-ui-slots' { interface LocaleNamespaceMap { studentMistakes: keyof typeof zh } }
