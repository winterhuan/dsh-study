---
description: "教材保留、互动课程持久化与旧学习数据一次性清理。"
---

# Student 存储

[English](storage-v2.md) | 中文

## 概述

Student 保留已导入教材的工作区文件和数据库位置。新互动课程保存所选材料、官方生成任务和原始结果。Host 只清理一次旧学习记录，不提供备份或恢复操作。

## 目录

- [存储归属](#ownership)
- [课程持久化](#courses)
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

结果保存每个提供方回答 ID、题干与选项、原回答、官方评分和反馈。重复读取按回答 ID 合并，拒绝原回答变化。后补官方反馈可补齐未评分回答，读取未返回该评价时不会抹去已有评分。Student 不独立判分、计算掌握度、标记完成或另建重学记录。

### 对话辅导与音频

原生 DSH 会话保存辅导消息、材料附件和教学卡片。课堂结果与原错题分别归各自的记录库。

逐句文本和时间的修订绑定对应音频摘要。已有数据库内的旧短活动记录保留。

<a id="cutover"></a>
## 流程切换

缺少 `interactive-course-cutover` 标记时，Host 清除旧课程、题目、学习次数、提交、回答、评分和复核凭证。学习者设置、教材元数据和文件保留。旧表仅用于识别已安装 v2 结构，新课堂写入使用 `interactive_courses`。

同次切换删除数据库旁的 `backups/`，以及工作区 `.study/` 内的 `backups`、`blocks`、`plans`、`worksheets`、`archives`、`requests`、`course-sources`、`activity-context`、`cleanup`、`state.json`、`v1-original.json`、`collections.json`、`openmaic-lessons.json`、旧 OpenMAIC cookie/header 与生成响应文件，以及带数字后缀的 `state.json.bak-*` 文件。不跟随符号链接 `.study` 目录，也不删除无关运维备份。

清理和完整性检查完成后才提交标记，中断后可再次执行。之后启动保留新课程和结果。更早的不兼容数据库版本保持原样并被拒绝，不支持原位降级。

<a id="further-exploration"></a>
## 延伸阅读

- [包说明](../README.zh.md)——制课、授权和限制。
- [教材记录](../src/student/records/textbooks.ts)——文件元数据和章节归属。

## 开发备注

无。
