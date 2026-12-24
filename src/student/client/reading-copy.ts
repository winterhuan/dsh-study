/** Localized copy for the extracurricular Chinese reading shelf, private passage library, and 5-genre balance view. */
import type {} from '@deepseek-ai/dsh-client-ui-slots'

export const READING_NS = 'studentReading'

/** Simplified Chinese strings for the extracurricular reading library. */
export const readingZh = {
  title: '课外阅读', subtitle: '整本在读书架 · 私家短文库（支持 .md / .txt 批量导入）· 5 大体裁均衡防偏食',
  tabBookshelf: '在读书架', tabPassages: '短文阅读库', tabCatalog: '快乐读书吧推荐',
  statBooksReading: '正在读 {n} 本', statBooksFinished: '已读完 {n} 本', statMonthChars: '本月约 {chars} 字 · {count} 篇',
  statPassages: '私家短文 {priv} 篇 · 练习册短文 {wb} 篇',
  genreTitle: '阅读体裁均衡（防偏食）', genreStory: '故事／童话', genreScience: '科普／自然', genreFable: '寓言／历史', genrePoem: '古诗／儿歌',
  genreInfo: '百科／信息', genreLeastHint: '最近「{genre}」读得最少，换换口味更长语感', genreGenerateMissing: '生成 1 篇{genre}短文',
  bookAddSummary: '添加家里正在读的实体书', bookTitleLabel: '书名', bookTitlePh: '例如：小鲤鱼跳龙门 / 神奇校车', bookAuthorLabel: '作者（可选）',
  bookAuthorPh: '例如：金近', bookGenreLabel: '体裁分类', bookTotalPagesLabel: '总页数', bookCurrentPageLabel: '已读到第几页',
  bookAddBtn: '加入在读书架', bookAdded: '已加入在读书架', bookEmpty: '书架还是空的：可以从上方《快乐读书吧》一键加入，或登记家里正在读的实体书',
  bookProgress: '第 {cur} / {total} 页 · {pct}%', bookStatusReading: '在读', bookStatusFinished: '已读完', bookPlus5: '+5 页',
  bookPlus10: '+10 页', bookSavePage: '更新页码', bookUpdated: '进度已更新，新增阅读量已自动计入统计', bookChat: '聊书 2 分钟', bookRemove: '移出',
  bookRemoved: '已从书架移除',
  catalogTitle: '《快乐读书吧》与分级推荐书单', catalogHelp: '已按孩子当前年级优先排序，覆盖故事、科普、寓言、古诗与百科 5 大体裁', catalogAdd: '加入书架',
  catalogOnShelf: '已在书架', catalogPages: '约 {n} 页',
  importTitle: '批量导入私家短文（.md / .txt）', importHelp: '支持一次选多个文件；单个文件若含多个「## 标题」段落会自动拆分成多篇短文', importGenre: '导入体裁',
  importPickFiles: '选择 .md / .txt 文件', importImporting: '正在导入…', importSuccess: '已导入 {n} 篇短文到私家阅读库',
  importEmpty: '没有新增短文（可能内容为空或已导入过相同篇目）',
  pasteSummary: '或直接粘贴 1 篇短文', pasteTitle: '标题', pasteTitlePh: '例如：会唱歌的石头', pasteContent: '正文（支持 汉字(pīnyīn) 格式，阅读器自动显示注音）',
  pasteContentPh: '粘贴绘本、报纸或收藏的好短文…', pasteSave: '保存到私家库',
  filterAll: '全部', filterSourceAll: '全部来源', filterSourcePrivate: '私家导入', filterSourceWorkbook: '练习册短文',
  passagesEmpty: '当前筛选下没有短文，可从上方批量导入 .md / .txt 文件或切换来源', passageChars: '约 {n} 字', passageReadCount: '已读 {n} 次',
  passageUnread: '未读', passageOpen: '进入阅读', passageRemove: '删除', passageRemoved: '已删除短文',
  readerBack: '返回短文列表', readerShowPinyin: '显示拼音', readerHidePinyin: '隐藏拼音', readerSpeak: '朗读全文', readerStopSpeak: '停止朗读',
  readerMarkRead: '我读完了（记入阅读量）', readerMarked: '已记入今日阅读量', readerChat: '聊这篇（2 分钟）',
  readerSelectHint: '在下方正文用鼠标选中喜欢的词语或句子，即可一键收进语文字词本', readerSaveSelection: '收录「{term}」到字词本',
  readerSavedWord: '已收录「{term}」到语文字词本',
  loading: '正在加载课外阅读库…', failed: '加载课外阅读库失败', retry: '重试',
} as const

/** English strings for the extracurricular reading library. */
export const readingEn: Record<keyof typeof readingZh, string> = {
  title: 'Extra reading',
  subtitle: 'Paper reading shelf · Private passage library (.md / .txt batch import) · 5-genre balance',
  tabBookshelf: 'Reading shelf', tabPassages: 'Passages', tabCatalog: 'Curated list',
  statBooksReading: '{n} reading', statBooksFinished: '{n} finished',
  statMonthChars: '~{chars} chars this month · {count} logged', statPassages: '{priv} private · {wb} from workbooks',
  genreTitle: 'Reading genre balance', genreStory: 'Stories & fables', genreScience: 'Science & nature',
  genreFable: 'Fables & history', genrePoem: 'Poetry & rhymes', genreInfo: 'Encyclopedia & info',
  genreLeastHint: 'Least read lately: {genre}. Try one short piece to keep reading balanced',
  genreGenerateMissing: 'Generate 1 {genre} passage',
  bookAddSummary: 'Add a paper book you are reading at home', bookTitleLabel: 'Book title',
  bookTitlePh: 'e.g. The Magic School Bus', bookAuthorLabel: 'Author (optional)', bookAuthorPh: 'e.g. Joanna Cole',
  bookGenreLabel: 'Genre', bookTotalPagesLabel: 'Total pages', bookCurrentPageLabel: 'Current page',
  bookAddBtn: 'Add to shelf', bookAdded: 'Added to reading shelf',
  bookEmpty: 'Your reading shelf is empty. Pick from the curated list or add a paper book from home',
  bookProgress: 'Page {cur} / {total} · {pct}%', bookStatusReading: 'Reading', bookStatusFinished: 'Finished',
  bookPlus5: '+5 pages', bookPlus10: '+10 pages', bookSavePage: 'Save page',
  bookUpdated: 'Progress saved and new reading volume logged', bookChat: '2-min book chat', bookRemove: 'Remove',
  bookRemoved: 'Removed from shelf',
  catalogTitle: 'Curated grade-level reading catalog',
  catalogHelp: 'Sorted for the learner’s grade across all five reading genres', catalogAdd: 'Add to shelf',
  catalogOnShelf: 'On shelf', catalogPages: '~{n} pages',
  importTitle: 'Batch import passages (.md / .txt)',
  importHelp: 'Select multiple files at once; files with multiple "## Heading" sections auto-split into separate passages',
  importGenre: 'Genre', importPickFiles: 'Choose .md / .txt files', importImporting: 'Importing…',
  importSuccess: 'Imported {n} passages into private library',
  importEmpty: 'No new passages imported (empty or already present)',
  pasteSummary: 'Or paste one passage directly', pasteTitle: 'Title', pasteTitlePh: 'Passage title',
  pasteContent: 'Body (inline 汉字(pīnyīn) annotations render as ruby pinyin automatically)',
  pasteContentPh: 'Paste a favorite story, article or poem…', pasteSave: 'Save passage',
  filterAll: 'All', filterSourceAll: 'All sources', filterSourcePrivate: 'Private library',
  filterSourceWorkbook: 'Workbooks',
  passagesEmpty: 'No passages match this filter. Batch import .md / .txt files above or switch sources',
  passageChars: '~{n} chars', passageReadCount: 'Read {n}×', passageUnread: 'Unread', passageOpen: 'Read',
  passageRemove: 'Delete', passageRemoved: 'Passage removed',
  readerBack: 'Back to passages', readerShowPinyin: 'Show pinyin', readerHidePinyin: 'Hide pinyin',
  readerSpeak: 'Read aloud', readerStopSpeak: 'Stop', readerMarkRead: 'Mark finished (+1)',
  readerMarked: 'Logged to today’s reading volume', readerChat: '2-min chat',
  readerSelectHint: 'Highlight any phrase in the passage below to save it into the Chinese wordbook',
  readerSaveSelection: 'Save “{term}” to wordbook', readerSavedWord: 'Saved “{term}” to Chinese wordbook',
  loading: 'Loading extra reading library…', failed: 'Could not load extra reading library', retry: 'Retry',
}

/** Bound translator function for the reading library namespace. */
export type ReadingTranslate = (key: keyof typeof readingZh) => string

declare module '@deepseek-ai/dsh-client-ui-slots' { interface LocaleNamespaceMap { studentReading: keyof typeof readingZh } }
