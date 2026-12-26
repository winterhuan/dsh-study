---
description: "教材保留、受保护 SQLite 数据表、互动课程持久化与一次性数据切换。"
---

# Student 存储

[English](storage-v2.md) | 中文

## 概述

Student 保留已导入教材的工作区文件和数据库位置，并在每个工作区的一个受保护 SQLite 数据库中保存互动课程、音频分句、错题、学习档案、奖励、生词与 Study 试卷。Host 只清理一次旧版 v1 学习记录，不提供备份或恢复操作。

## 目录

- [存储归属](#ownership)
- [课程持久化](#courses)
- [学习记录与考试](#learning-data)
- [流程切换](#cutover)
- [延伸阅读](#further-exploration)

<a id="ownership"></a>
## 存储归属

[记录库](../src/student/records/store.ts)按规范化工作区打开 `$DSH_HOME/student-records/<workspace-hash>/records.sqlite`，默认 home 为 `~/.dsh`。普通 Agent 不能写入该路径；Host 核对工作区、沙箱策略和已观察修订号。SQLite 启用外键、WAL 和完整同步提交。

已导入书籍、页、目录和文件元数据保留现有数据表。原图、已确认 Markdown 和裁图仍位于 `.study/textbooks/`。教材校订使用替换日志和前一份字节恢复中断写入；这是单次编辑的故障恢复，不是学习备份功能。

<a id="courses"></a>
## 课程持久化

`interactive_courses` 按原生会话与请求 ID 保存一门受理课程。受理信息包含选定目录修订和页码，正文与转换后的页图在外部提交前保存。相同请求 ID 携带不同输入摘要时拒绝。档案可选，无档案工作区使用稳定的默认身份。

已保存任务绑定原 Student 身份、官方账号和服务原点。已受理任务继续时仅轮询；明确拒绝允许在同一课程重试。提交响应丢失时保留未知结果并阻止再次提交。题目快照保留原课堂身份。

结果保存每个提供方回答 ID、题干与选项、原回答、官方评分和反馈。重复读取按回答 ID 合并，拒绝原回答变化。后补官方反馈可补齐未评分回答，读取未返回该评价时不会抹去已有评分。Student 不独立判分、计算掌握度或另建重学记录。学习档案分别保存课堂和课文进度。旧档案按课堂打开时间和最近打开的课堂恢复学习中状态，保留已学完标记。同步结果不改变进度。

<a id="learning-data"></a>
## 学习记录与考试

原生 DSH 会话保存对话辅导消息、材料附件和教学卡片。受保护 SQLite 数据表保存由 Host 管理的结构化 Study 状态：

- **音频与分句**：`textbook_audio` 保存随课示范音频元数据；`learning_transcripts` 将逐句文本和时间修订绑定到原音摘要；`learning_receipts` 对辅助请求去重。
- **错题**：`mistake_current` 与 `mistake_clock` 保存当前已确认错题、课本关联和单调修订号，不保留删除历史。
- **学习档案与奖励**：`learning_profiles` 与 `learning_assessments` 保存基本资料、家长观察和辅导判断；`learning_rewards` 与 `learning_reward_receipts` 保存探险主题进度、亲子约定和去重后的成长收据。
- **生词、语文字词与数学方法本**：`vocabulary_entries` 与 `vocabulary_receipts` 保存英语生词及请求回执；`chinese_wordbook_entries` 与 `chinese_wordbook_receipts` 独立保存语文字词积累（含分类、可选拼音、释义、来源和修订）及请求回执；`math_notebook_entries` 与 `math_notebook_receipts` 独立保存数学公式与方法本条目（含分类、表达式或要点、例题、备注、来源和修订）及请求回执。课页变化不删除条目，删除不可恢复。
- **Study 试卷**：`exam_papers`、`exam_versions`、`exam_attempts`、`exam_photos`、`exam_transcriptions`、`exam_generations`、`exam_corrections`、`exam_hints` 与 `exam_operations` 独立保存固定版本试卷、线上与纸面作答、上传照片、家长确认结果和更正历史，与 OpenMAIC 官方课堂成绩分开。

<a id="cutover"></a>
## 流程切换

缺少 `interactive-course-cutover` 标记时，Host 清除旧课程、题目、学习次数、提交、回答、评分和复核凭证。学习者设置、教材元数据和文件保留。旧表仅用于识别已安装 v2 结构，新课堂写入使用 `interactive_courses`。

同次切换删除数据库旁的 `backups/`，以及工作区 `.study/` 内的 `backups`、`blocks`、`plans`、`worksheets`、`archives`、`requests`、`course-sources`、`activity-context`、`cleanup`、`state.json`、`v1-original.json`、`collections.json`、`openmaic-lessons.json`、旧 OpenMAIC cookie/header 与生成响应文件，以及带数字后缀的 `state.json.bak-*` 文件。不跟随符号链接 `.study` 目录，也不删除无关运维备份。

清理和完整性检查完成后才提交标记，中断后可再次执行。之后启动保留新课程和结果。更早的不兼容数据库版本保持原样并被拒绝，不支持原位降级。

<a id="further-exploration"></a>
## 延伸阅读

- [包说明](../README.zh.md)——制课、授权和限制。
- [教材记录](../src/student/records/textbooks.ts)——文件元数据和章节归属。
- [学习工作台与个人档案](learning-profile-spec.zh.md)——证据派生与会话权限校验。
- [考试与测验](exams-spec.zh.md)——固定试卷版本、确认事务与更正记录。

## 开发备注

无。
