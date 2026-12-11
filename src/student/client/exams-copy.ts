import type {} from '@deepseek-ai/dsh-client-ui-slots'

export const EXAM_NS = 'studentExams'
export const examZh = {
  selectPhoto: '选用这张照片', manualReview: '手动核验', transcribe: '识别答案草稿', saved: '已保存', choose: '请选择', workspace: '学习工作区', close: '返回学习会话', copy: '复制', copied: '已复制', footnotes: '注释', result: '查看结果', editDraft: '编辑草稿', restore: '放弃修改并载入已存版本', unsaved: '有未保存的修改，请先保存', paperName: '姓名：____________　日期：____________', printHelp: '打开系统打印对话框，选择 A4；打开对话框不表示已经出纸', printLong: '题目内容超出卷面，请另存新版本并缩短题干或选项后打印',
  chinese: '语文', math: '数学', english: '英语', other: '其他', retryGeneration: '重新生成（可能再次调用模型）',
  title: '考试与测验', back: '返回试卷', workbench: '学习工作台', create: '新建试卷', refresh: '刷新',
  intro: '从已核对的教材知识点出卷。家长检查题目和评分标准后，固定版本再开始作答。', empty: '还没有试卷。先从一册已确认的教材出题。',
  papers: '试卷', attempts: '最近作答', draft: '草稿', sealed: '已固定', online: '在线作答', paper: '纸面作答',
  titleLabel: '试卷名称', book: '教材', lesson: '章节或课文', concepts: '知识点', kinds: '题型', count: '题量', total: '总分',
  quiz: '测验', exam: '考试', quizHelp: '可以使用提示，逐题核对', examHelp: '交卷后统一查看结果，不提供作答前提示',
  minutes: '限时分钟（0 表示不限时）', hintAllowed: '允许使用提示', firstMode: '首次作答方式', generate: '生成题目草稿', generating: '正在根据课文生成题目',
  sourceRequired: '请先选择已确认的课本、课文和知识点', noBook: '没有可用的教材知识目录，请先到知识库确认教材', noConcept: '所选课文没有可关联的已审核知识点',
  preview: '试卷预览', studentPaper: '学生卷', answerGuide: '答案与评分标准', edit: '修改题目', save: '保存草稿', seal: '检查完成并固定版本', newVersion: '修改并另存新版本',
  question: '题目', addQuestion: '添加题目', removeQuestion: '删除题目', prompt: '题干', answer: '标准答案', rubric: '评分标准', hint: '提示', options: '选项（每行一个）', points: '分值', concept: '关联知识点',
  singleChoice: '单选题', trueFalse: '判断题', fill: '填空题', calculation: '简单计算',
  studentPrint: '学生卷仅显示题目，不含答案与评分标准。', print: '打印学生卷', start: '开始作答', retake: '重新作答', retakeHelp: '会创建新的作答编号，之前的结果继续保留。',
  startOnline: '在线作答', startPaper: '纸面作答', attemptCode: '作答编号', started: '已开始', inProgress: '进行中', awaitingPages: '等待补齐页面', review: '待核验', confirmed: '已确认', submitted: '已交卷',
  page: '页', of: '共', phoneGrant: 'Phone 交卷授权', phoneGrantHelp: '配对二维码只用于连接工作区；试卷二维码只标识试卷、作答和页码。',
  answerInput: '我的答案', submit: '交卷并查看待核验结果', saveAnswer: '保存答案', useHint: '查看提示', hintShown: '已记录本次提示',
  uploadState: 'Phone 回收状态', missingPages: '仍缺 {n} 页；缺页不能确认为空白。', pagesComplete: '卷面页数已齐，可以开始核对。',
  prepareReview: '确认收齐并开始核验', noPhoto: '尚未收到照片', reviewTitle: '逐题核验', sourceImage: '卷面照片', noImage: '这是一份线上作答，没有卷面照片。',
  response: '孩子的答案', status: '核验结果', score: '本题得分', reason: '核验说明', correct: '答对', incorrect: '答错', partial: '部分正确', blank: '确认未作答', unreadable: '字迹无法辨认', pending: '待核对',
  unresolved: '还有 {n} 题未完成核验；未核验的题目不会计入正式成绩。', verifiedScore: '已核验分数', confirm: '确认并保存本次结果', finalScore: '本次成绩',
  resultSaved: '成绩已保存，并已关联错题本与学习档案。', openMistakes: '查看错题本', openProfile: '查看学习档案', original: '查看本次作答', sourceExam: 'Study 试卷作答', reprint: '补打这份试卷', workspaceQrPending: '正在读取学习工作区编号，稍后再打印以包含可用的 Phone 定位码', retryTranscription: '明确重新发起答案转写',
  correction: '更正结果', corrected: '已保存更正', regrade: '保存更正',
  loading: '正在读取', failed: '操作失败，请刷新后重试', conflict: '内容已在其他页面更新，请刷新后核对',
  noCurrentBooks: '没有已确认的教材知识目录', none: '—', mode: '方式', date: '实际作答日期（可留空）', duration: '实际用时分钟（可留空）',
} as const
export const examEn: Record<keyof typeof examZh, string> = {
  selectPhoto: 'Use this photo', manualReview: 'Review manually', transcribe: 'Transcribe answer draft', saved: 'Saved', choose: 'Choose', workspace: 'Learning workspace', close: 'Back to learning session', copy: 'Copy', copied: 'Copied', footnotes: 'Notes', result: 'View result', editDraft: 'Edit draft', restore: 'Discard edits and load saved version', unsaved: 'Save your changes first', paperName: 'Name: ____________　Date: ____________', printHelp: 'Open the system print dialog and choose A4. Opening the dialog does not mean pages were printed.', printLong: 'Questions overflow the paper. Create a new version with shorter prompts or options before printing.',
  chinese: 'Chinese', math: 'Math', english: 'English', other: 'Other', retryGeneration: 'Generate again (may call the model again)',
  title: 'Exams and quizzes', back: 'Back to papers', workbench: 'Learning workbench', create: 'New paper', refresh: 'Refresh',
  intro: 'Build a paper from reviewed textbook concepts. A parent checks every question and scoring guide before sealing a version.', empty: 'No papers yet. Start with a confirmed textbook.',
  papers: 'Papers', attempts: 'Recent attempts', draft: 'Draft', sealed: 'Sealed', online: 'Online', paper: 'On paper',
  titleLabel: 'Paper title', book: 'Textbook', lesson: 'Unit or lesson', concepts: 'Concepts', kinds: 'Question types', count: 'Questions', total: 'Total points',
  quiz: 'Quiz', exam: 'Exam', quizHelp: 'Hints and per-question feedback may be available', examHelp: 'Review answers after submission; no hint before submission',
  minutes: 'Time limit in minutes (0 for none)', hintAllowed: 'Allow hints', firstMode: 'First attempt mode', generate: 'Generate question draft', generating: 'Generating questions from the textbook',
  sourceRequired: 'Choose a confirmed textbook, lesson and concept first', noBook: 'No usable textbook index. Confirm a textbook in the knowledge library first.', noConcept: 'The selected lesson has no reviewed concepts to associate',
  preview: 'Paper preview', studentPaper: 'Student paper', answerGuide: 'Answers and scoring guide', edit: 'Edit questions', save: 'Save draft', seal: 'Review and seal version', newVersion: 'Edit into a new version',
  question: 'Question', addQuestion: 'Add question', removeQuestion: 'Remove question', prompt: 'Prompt', answer: 'Accepted answer', rubric: 'Scoring guide', hint: 'Hint', options: 'Options (one per line)', points: 'Points', concept: 'Linked concept',
  singleChoice: 'Single choice', trueFalse: 'True or false', fill: 'Fill in', calculation: 'Simple calculation',
  studentPrint: 'The student paper includes questions only. Answers and scoring guides stay separate.', print: 'Print student paper', start: 'Start attempt', retake: 'Retake', retakeHelp: 'This creates a new attempt ID and keeps earlier results.',
  startOnline: 'Start online attempt', startPaper: 'Start paper attempt', attemptCode: 'Attempt code', started: 'Started', inProgress: 'In progress', awaitingPages: 'Waiting for pages', review: 'Needs review', confirmed: 'Confirmed', submitted: 'Submitted',
  page: 'page', of: 'of', phoneGrant: 'Phone return grant', phoneGrantHelp: 'The pairing QR connects the workspace. A paper QR only identifies its paper, attempt and page.',
  answerInput: 'My answer', submit: 'Submit for review', saveAnswer: 'Save answer', useHint: 'Show hint', hintShown: 'This hint use was recorded',
  uploadState: 'Phone return status', missingPages: '{n} pages are missing. A missing page cannot be confirmed blank.', pagesComplete: 'All paper pages have arrived. Review can begin.',
  prepareReview: 'Confirm pages and start review', noPhoto: 'No photo received yet', reviewTitle: 'Review each question', sourceImage: 'Paper photo', noImage: 'This is an online attempt with no paper photo.',
  response: 'Learner answer', status: 'Review status', score: 'Points', reason: 'Review note', correct: 'Correct', incorrect: 'Incorrect', partial: 'Partly correct', blank: 'Confirmed blank', unreadable: 'Unreadable', pending: 'Pending review',
  unresolved: '{n} questions still need review. Unreviewed answers do not count toward the final score.', verifiedScore: 'Verified points', confirm: 'Confirm and save result', finalScore: 'Final score',
  resultSaved: 'The result is saved and linked to mistakes and the learning profile.', openMistakes: 'Open mistake notebook', openProfile: 'Open learning profile', original: 'Open this attempt', sourceExam: 'Study paper attempt', reprint: 'Reprint this paper', workspaceQrPending: 'Loading the workspace identifier. Wait before printing so the Phone locator is valid.', retryTranscription: 'Explicitly retry transcription',
  correction: 'Correct result', corrected: 'Correction saved', regrade: 'Save correction',
  loading: 'Loading', failed: 'Operation failed. Refresh and retry.', conflict: 'Content changed elsewhere. Refresh and review it.',
  noCurrentBooks: 'No confirmed textbook index', none: '—', mode: 'Mode', date: 'Actual attempt date (optional)', duration: 'Actual duration in minutes (optional)',
}
declare module '@deepseek-ai/dsh-client-ui-slots' { interface LocaleNamespaceMap { studentExams: keyof typeof examZh } }

/** Typed copy shared by the exam form, paper and review components. */
export type ExamTranslate = (key: keyof typeof examZh) => string
