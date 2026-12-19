export declare const READING_NS = "studentReading";
/** Simplified Chinese strings for the extracurricular reading library. */
export declare const readingZh: {
    readonly title: "课外阅读";
    readonly subtitle: "整本在读书架 · 私家短文库（支持 .md / .txt 批量导入）· 5 大体裁均衡防偏食";
    readonly tabBookshelf: "在读书架";
    readonly tabPassages: "短文阅读库";
    readonly tabCatalog: "快乐读书吧推荐";
    readonly statBooksReading: "正在读 {n} 本";
    readonly statBooksFinished: "已读完 {n} 本";
    readonly statMonthChars: "本月约 {chars} 字 · {count} 篇";
    readonly statPassages: "私家短文 {priv} 篇 · 练习册短文 {wb} 篇";
    readonly genreTitle: "阅读体裁均衡（防偏食）";
    readonly genreStory: "故事／童话";
    readonly genreScience: "科普／自然";
    readonly genreFable: "寓言／历史";
    readonly genrePoem: "古诗／儿歌";
    readonly genreInfo: "百科／信息";
    readonly genreLeastHint: "最近「{genre}」读得最少，换换口味更长语感";
    readonly genreGenerateMissing: "生成 1 篇{genre}短文";
    readonly bookAddSummary: "添加家里正在读的实体书";
    readonly bookTitleLabel: "书名";
    readonly bookTitlePh: "例如：小鲤鱼跳龙门 / 神奇校车";
    readonly bookAuthorLabel: "作者（可选）";
    readonly bookAuthorPh: "例如：金近";
    readonly bookGenreLabel: "体裁分类";
    readonly bookTotalPagesLabel: "总页数";
    readonly bookCurrentPageLabel: "已读到第几页";
    readonly bookAddBtn: "加入在读书架";
    readonly bookAdded: "已加入在读书架";
    readonly bookEmpty: "书架还是空的：可以从上方《快乐读书吧》一键加入，或登记家里正在读的实体书";
    readonly bookProgress: "第 {cur} / {total} 页 · {pct}%";
    readonly bookStatusReading: "在读";
    readonly bookStatusFinished: "已读完";
    readonly bookPlus5: "+5 页";
    readonly bookPlus10: "+10 页";
    readonly bookSavePage: "更新页码";
    readonly bookUpdated: "进度已更新，新增阅读量已自动计入统计";
    readonly bookChat: "聊书 2 分钟";
    readonly bookRemove: "移出";
    readonly bookRemoved: "已从书架移除";
    readonly catalogTitle: "《快乐读书吧》与分级推荐书单";
    readonly catalogHelp: "已按孩子当前年级优先排序，覆盖故事、科普、寓言、古诗与百科 5 大体裁";
    readonly catalogAdd: "加入书架";
    readonly catalogOnShelf: "已在书架";
    readonly catalogPages: "约 {n} 页";
    readonly importTitle: "批量导入私家短文（.md / .txt）";
    readonly importHelp: "支持一次选多个文件；单个文件若含多个「## 标题」段落会自动拆分成多篇短文";
    readonly importGenre: "导入体裁";
    readonly importPickFiles: "选择 .md / .txt 文件";
    readonly importImporting: "正在导入…";
    readonly importSuccess: "已导入 {n} 篇短文到私家阅读库";
    readonly importEmpty: "没有新增短文（可能内容为空或已导入过相同篇目）";
    readonly pasteSummary: "或直接粘贴 1 篇短文";
    readonly pasteTitle: "标题";
    readonly pasteTitlePh: "例如：会唱歌的石头";
    readonly pasteContent: "正文（支持 汉字(pīnyīn) 格式，阅读器自动显示注音）";
    readonly pasteContentPh: "粘贴绘本、报纸或收藏的好短文…";
    readonly pasteSave: "保存到私家库";
    readonly filterAll: "全部";
    readonly filterSourceAll: "全部来源";
    readonly filterSourcePrivate: "私家导入";
    readonly filterSourceWorkbook: "练习册短文";
    readonly passagesEmpty: "当前筛选下没有短文，可从上方批量导入 .md / .txt 文件或切换来源";
    readonly passageChars: "约 {n} 字";
    readonly passageReadCount: "已读 {n} 次";
    readonly passageUnread: "未读";
    readonly passageOpen: "进入阅读";
    readonly passageRemove: "删除";
    readonly passageRemoved: "已删除短文";
    readonly readerBack: "返回短文列表";
    readonly readerShowPinyin: "显示拼音";
    readonly readerHidePinyin: "隐藏拼音";
    readonly readerSpeak: "朗读全文";
    readonly readerStopSpeak: "停止朗读";
    readonly readerMarkRead: "我读完了（记入阅读量）";
    readonly readerMarked: "已记入今日阅读量";
    readonly readerChat: "聊这篇（2 分钟）";
    readonly readerSelectHint: "在下方正文用鼠标选中喜欢的词语或句子，即可一键收进语文字词本";
    readonly readerSaveSelection: "收录「{term}」到字词本";
    readonly readerSavedWord: "已收录「{term}」到语文字词本";
    readonly readerNoWordbook: "当前会话暂不可写入字词本";
    readonly loading: "正在加载课外阅读库…";
    readonly failed: "加载课外阅读库失败";
    readonly retry: "重试";
};
/** English strings for the extracurricular reading library. */
export declare const readingEn: Record<keyof typeof readingZh, string>;
/** Bound translator function for the reading library namespace. */
export type ReadingTranslate = (key: keyof typeof readingZh) => string;
declare module '@deepseek-ai/dsh-client-ui-slots' {
    interface LocaleNamespaceMap {
        studentReading: keyof typeof readingZh;
    }
}
//# sourceMappingURL=reading-copy.d.ts.map